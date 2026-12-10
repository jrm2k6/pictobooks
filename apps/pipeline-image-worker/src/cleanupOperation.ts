import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  NORMALIZE_SCHEMA_VERSION,
  OperationConflictError,
  OperationInputError,
  type ImageArtifactMetadata,
  type NormalizeOperationRequest,
} from "./normalizeOperation.js";
import type { ObjectMetadata, ObjectStorage } from "./storage.js";

const DEFAULT_THUMBNAIL_WIDTH_PX = 400;

export type CleanupThumbnailRequest = {
  artifactId: string;
  objectKey: string;
  widthPx?: number;
};

export type CleanupOperationRequest = NormalizeOperationRequest & {
  thumbnail?: CleanupThumbnailRequest;
};

export type CleanupOperationResult = {
  schemaVersion: typeof NORMALIZE_SCHEMA_VERSION;
  operationId: string;
  status: "created" | "reused";
  artifact: ImageArtifactMetadata;
  thumbnail?: ImageArtifactMetadata;
};

export const runCleanupOperation = async (
  request: CleanupOperationRequest,
  storage: ObjectStorage
): Promise<CleanupOperationResult> => {
  validateRequest(request);
  const existing = await storage.head(request.output.objectKey);
  if (existing) {
    const cleanResult = resultFromObject(request, existing, "reused");
    if (!request.thumbnail) return cleanResult;
    const existingThumb = await storage.head(request.thumbnail.objectKey);
    if (existingThumb) {
      return {
        ...cleanResult,
        thumbnail: thumbnailFromObject(
          request,
          request.thumbnail,
          existingThumb
        ),
      };
    }
    const existingClean = await storage.get(request.output.objectKey);
    if (!existingClean) {
      throw new OperationInputError(
        `Clean Artifact ${request.output.artifactId} is missing`
      );
    }
    const thumbnail = await generateAndPutThumbnail(
      request,
      request.thumbnail,
      existingClean.body,
      storage
    );
    return {
      ...cleanResult,
      thumbnail,
    };
  }

  const input = await storage.get(request.input.objectKey);
  if (!input) {
    throw new OperationInputError(
      `Input Artifact ${request.input.artifactId} is missing`
    );
  }
  if (sha256Hex(input.body) !== request.input.sha256) {
    throw new OperationInputError(
      `Input Artifact ${request.input.artifactId} checksum does not match`
    );
  }

  const { data, info } = await sharp(input.body, { failOn: "none" })
    .rotate()
    .flatten({ background: "#ffffff" })
    .grayscale()
    .threshold(220)
    .png()
    .toBuffer({ resolveWithObject: true });
  const outputSha256 = sha256Hex(data);
  const metadata = {
    operationid: request.operationId,
    operationtype: "cleanup",
    artifactid: request.output.artifactId,
    sourceartifactid: request.input.artifactId,
    sourcesha256: request.input.sha256,
    sha256: outputSha256,
    widthpx: String(info.width),
    heightpx: String(info.height),
    schemaversion: NORMALIZE_SCHEMA_VERSION,
  };
  const put = await storage.putImmutable({
    key: request.output.objectKey,
    body: data,
    contentType: "image/png",
    checksumSha256Base64: Buffer.from(outputSha256, "hex").toString("base64"),
    metadata,
  });
  const result = resultFromObject(
    request,
    put.object,
    put.created ? "created" : "reused"
  );
  if (!request.thumbnail) return result;
  const thumbnail = await generateAndPutThumbnail(
    request,
    request.thumbnail,
    data,
    storage
  );
  return {
    ...result,
    thumbnail,
  };
};

const generateAndPutThumbnail = async (
  request: CleanupOperationRequest,
  thumbnailRequest: CleanupThumbnailRequest,
  cleanPngBuffer: Uint8Array,
  storage: ObjectStorage
): Promise<ImageArtifactMetadata> => {
  const { data, info } = await sharp(cleanPngBuffer)
    .resize({
      width: thumbnailRequest.widthPx ?? DEFAULT_THUMBNAIL_WIDTH_PX,
      withoutEnlargement: true,
    })
    .webp({ nearLossless: true, quality: 80 })
    .toBuffer({ resolveWithObject: true });
  const thumbSha256 = sha256Hex(data);
  const put = await storage.putImmutable({
    key: thumbnailRequest.objectKey,
    body: data,
    contentType: "image/webp",
    checksumSha256Base64: Buffer.from(thumbSha256, "hex").toString("base64"),
    metadata: {
      operationid: request.operationId,
      operationtype: "cleanup_thumb",
      artifactid: thumbnailRequest.artifactId,
      sourceartifactid: request.output.artifactId,
      sha256: thumbSha256,
      widthpx: String(info.width),
      heightpx: String(info.height),
      schemaversion: NORMALIZE_SCHEMA_VERSION,
    },
  });
  return thumbnailFromObject(request, thumbnailRequest, put.object);
};

const thumbnailFromObject = (
  request: CleanupOperationRequest,
  thumbnailRequest: CleanupThumbnailRequest,
  object: ObjectMetadata
): ImageArtifactMetadata => {
  const metadata = object.metadata;
  if (
    object.contentType !== "image/webp" ||
    metadata.operationid !== request.operationId ||
    metadata.operationtype !== "cleanup_thumb" ||
    metadata.artifactid !== thumbnailRequest.artifactId ||
    metadata.sourceartifactid !== request.output.artifactId ||
    !isSha256(metadata.sha256) ||
    !isPositiveInteger(metadata.widthpx) ||
    !isPositiveInteger(metadata.heightpx)
  ) {
    throw new OperationConflictError(
      `Thumbnail key ${thumbnailRequest.objectKey} belongs to a different operation or Artifact`
    );
  }
  return {
    artifactId: thumbnailRequest.artifactId,
    objectKey: thumbnailRequest.objectKey,
    sourceArtifactId: request.output.artifactId,
    sha256: metadata.sha256,
    byteSize: object.byteSize,
    mimeType: "image/webp",
    widthPx: Number(metadata.widthpx),
    heightPx: Number(metadata.heightpx),
  };
};

const resultFromObject = (
  request: CleanupOperationRequest,
  object: ObjectMetadata,
  status: "created" | "reused"
): CleanupOperationResult => {
  const metadata = object.metadata;
  if (
    object.contentType !== "image/png" ||
    metadata.operationid !== request.operationId ||
    metadata.operationtype !== "cleanup" ||
    metadata.artifactid !== request.output.artifactId ||
    metadata.sourceartifactid !== request.input.artifactId ||
    metadata.sourcesha256 !== request.input.sha256 ||
    !isSha256(metadata.sha256) ||
    !isPositiveInteger(metadata.widthpx) ||
    !isPositiveInteger(metadata.heightpx)
  ) {
    throw new OperationConflictError(
      `Output key ${request.output.objectKey} belongs to a different operation or Artifact`
    );
  }
  return {
    schemaVersion: NORMALIZE_SCHEMA_VERSION,
    operationId: request.operationId,
    status,
    artifact: {
      artifactId: request.output.artifactId,
      objectKey: request.output.objectKey,
      sourceArtifactId: request.input.artifactId,
      sha256: metadata.sha256,
      byteSize: object.byteSize,
      mimeType: "image/png",
      widthPx: Number(metadata.widthpx),
      heightPx: Number(metadata.heightpx),
    },
  };
};

const validateRequest = (request: CleanupOperationRequest): void => {
  if (request.schemaVersion !== NORMALIZE_SCHEMA_VERSION) {
    throw new OperationInputError("Unsupported cleanup-operation schema");
  }
  for (const value of [
    request.operationId,
    request.input.artifactId,
    request.output.artifactId,
  ]) {
    if (!/^[a-zA-Z0-9:_-]{1,200}$/.test(value)) {
      throw new OperationInputError("Operation or Artifact ID is invalid");
    }
  }
  if (
    !isObjectKey(request.input.objectKey) ||
    !isObjectKey(request.output.objectKey) ||
    !isSha256(request.input.sha256)
  ) {
    throw new OperationInputError("Artifact key or checksum is invalid");
  }
  if (request.thumbnail) {
    if (!/^[a-zA-Z0-9:_-]{1,200}$/.test(request.thumbnail.artifactId)) {
      throw new OperationInputError("Thumbnail Artifact ID is invalid");
    }
    if (!isObjectKey(request.thumbnail.objectKey)) {
      throw new OperationInputError("Thumbnail object key is invalid");
    }
    if (
      request.thumbnail.widthPx !== undefined &&
      (!Number.isInteger(request.thumbnail.widthPx) ||
        request.thumbnail.widthPx <= 0)
    ) {
      throw new OperationInputError("Thumbnail widthPx is invalid");
    }
  }
};

const isObjectKey = (value: string): boolean =>
  value.length > 0 &&
  value.length <= 1024 &&
  !value.startsWith("/") &&
  !value.includes("..") &&
  !value.includes("\\");

const isSha256 = (value: string | undefined): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

const isPositiveInteger = (value: string | undefined): boolean =>
  value !== undefined && /^\d+$/.test(value) && Number(value) > 0;

const sha256Hex = (body: Uint8Array): string =>
  createHash("sha256").update(body).digest("hex");
