import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import sharp from "sharp";
import { runCleanupOperation } from "./cleanupOperation.js";
import {
  NORMALIZE_SCHEMA_VERSION,
  type NormalizeOperationRequest,
} from "./normalizeOperation.js";
import { runPrintQaOperation } from "./printQaOperation.js";
import type {
  ImmutablePutResult,
  ObjectMetadata,
  ObjectStorage,
  PutObjectInput,
  StoredObject,
} from "./storage.js";

type MemoryObject = StoredObject & { byteSize: number };

class MemoryStorage implements ObjectStorage {
  private readonly objects = new Map<string, MemoryObject>();

  async get(key: string): Promise<StoredObject | null> {
    return this.objects.get(key) ?? null;
  }

  async head(key: string): Promise<ObjectMetadata | null> {
    const object = this.objects.get(key);
    return object
      ? {
          byteSize: object.byteSize,
          contentType: object.contentType,
          metadata: object.metadata,
        }
      : null;
  }

  async putImmutable(input: PutObjectInput): Promise<ImmutablePutResult> {
    const existing = await this.head(input.key);
    if (existing) return { created: false, object: existing };
    const object = {
      body: Uint8Array.from(input.body),
      byteSize: input.body.byteLength,
      contentType: input.contentType,
      metadata: { ...input.metadata },
    };
    this.objects.set(input.key, object);
    return { created: true, object };
  }

  seed(key: string, body: Uint8Array, contentType = "image/png"): void {
    this.objects.set(key, {
      body,
      byteSize: body.byteLength,
      contentType,
      metadata: {},
    });
  }
}

test("cleanup matches the local black-and-white transform and replays", async () => {
  const input = await sharp({
    create: {
      width: 32,
      height: 24,
      channels: 3,
      background: { r: 170, g: 200, b: 230 },
    },
  })
    .png()
    .toBuffer();
  const storage = new MemoryStorage();
  const request = operation("cleanup", input, "candidate.png", "cleaned.png");
  storage.seed(request.input.objectKey, input);
  const expected = await sharp(input, { failOn: "none" })
    .rotate()
    .flatten({ background: "#ffffff" })
    .grayscale()
    .threshold(220)
    .png()
    .toBuffer();

  const created = await runCleanupOperation(request, storage);
  const replay = await runCleanupOperation(request, storage);
  const output = await storage.get(request.output.objectKey);

  assert.equal(created.status, "created");
  assert.equal(created.thumbnail, undefined);
  assert.equal(replay.status, "reused");
  assert.equal(replay.thumbnail, undefined);
  assert.deepEqual(Buffer.from(output?.body ?? []), expected);
});

test("cleanup generates a WebP thumbnail alongside clean.png and reuses both idempotently", async () => {
  const input = await sharp({
    create: {
      width: 1200,
      height: 1800,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite([
      {
        input: {
          create: {
            width: 200,
            height: 1800,
            channels: 3,
            background: { r: 0, g: 0, b: 0 },
          },
        },
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  const storage = new MemoryStorage();
  const request = {
    ...operation("cleanup-thumb", input, "candidate.png", "clean.png"),
    thumbnail: {
      artifactId: "thumb:candidate-1",
      objectKey: "books/book-001/pages/page-001/thumb.webp",
      widthPx: 400,
    },
  };
  storage.seed(request.input.objectKey, input);

  const created = await runCleanupOperation(request, storage);
  assert.equal(created.status, "created");
  assert.equal(created.artifact.mimeType, "image/png");
  assert.equal(created.artifact.widthPx, 1200);
  assert.ok(created.thumbnail);
  assert.equal(created.thumbnail.artifactId, "thumb:candidate-1");
  assert.equal(created.thumbnail.objectKey, request.thumbnail.objectKey);
  assert.equal(created.thumbnail.sourceArtifactId, request.output.artifactId);
  assert.equal(created.thumbnail.mimeType, "image/webp");
  assert.equal(created.thumbnail.widthPx, 400);
  assert.equal(created.thumbnail.heightPx, 600);
  assert.ok(created.thumbnail.byteSize > 0);

  const storedThumb = await storage.get(request.thumbnail.objectKey);
  assert.ok(storedThumb);
  assert.equal(storedThumb.contentType, "image/webp");
  assert.equal(storedThumb.metadata.operationtype, "cleanup_thumb");
  assert.equal(storedThumb.metadata.artifactid, "thumb:candidate-1");
  assert.equal(
    storedThumb.metadata.sourceartifactid,
    request.output.artifactId
  );
  const thumbInfo = await sharp(storedThumb.body).metadata();
  assert.equal(thumbInfo.format, "webp");
  assert.equal(thumbInfo.width, 400);
  assert.equal(thumbInfo.height, 600);

  const replay = await runCleanupOperation(request, storage);
  assert.equal(replay.status, "reused");
  assert.deepEqual(replay.artifact, created.artifact);
  assert.deepEqual(replay.thumbnail, created.thumbnail);
});

test("cleanup backfills thumbnail when clean.png already exists without a thumbnail", async () => {
  const input = await sharp({
    create: {
      width: 800,
      height: 1200,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .png()
    .toBuffer();
  const storage = new MemoryStorage();
  const baseRequest = operation(
    "cleanup-backfill",
    input,
    "candidate.png",
    "clean.png"
  );
  storage.seed(baseRequest.input.objectKey, input);

  const first = await runCleanupOperation(baseRequest, storage);
  assert.equal(first.status, "created");
  assert.equal(first.thumbnail, undefined);

  const withThumbRequest = {
    ...baseRequest,
    thumbnail: {
      artifactId: "thumb:candidate-backfill",
      objectKey: "books/book-001/pages/page-001/thumb-backfill.webp",
    },
  };
  const backfilled = await runCleanupOperation(withThumbRequest, storage);
  assert.equal(backfilled.status, "reused");
  assert.deepEqual(backfilled.artifact, first.artifact);
  assert.ok(backfilled.thumbnail);
  assert.equal(backfilled.thumbnail.mimeType, "image/webp");
  assert.equal(backfilled.thumbnail.widthPx, 400);
  assert.equal(backfilled.thumbnail.heightPx, 600);
  assert.equal(
    backfilled.thumbnail.sourceArtifactId,
    baseRequest.output.artifactId
  );
});

test("Print QA matches the local metric thresholds and persists its result", async () => {
  const input = await sharp({
    create: {
      width: 2480,
      height: 3508,
      channels: 3,
      background: "white",
    },
  })
    .composite([
      {
        input: {
          create: {
            width: 300,
            height: 3508,
            channels: 3,
            background: "black",
          },
        },
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  const storage = new MemoryStorage();
  const request = operation("print-qa", input, "cleaned.png", "print-qa.json");
  storage.seed(request.input.objectKey, input);

  const created = await runPrintQaOperation(request, storage);
  const replay = await runPrintQaOperation(request, storage);

  assert.equal(created.status, "created");
  assert.equal(created.assessment.status, "passed");
  assert.equal(created.assessment.blackPixelRatio, 0.120968);
  assert.equal(created.assessment.grayPixelRatio, 0);
  assert.equal(replay.status, "reused");
  assert.deepEqual(replay.assessment, created.assessment);
});

test("Print QA accepts Gemini 2K 2:3 portrait dimensions and rejects landscape or low-res", async () => {
  const makeTestPng = (width: number, height: number) =>
    sharp({
      create: { width, height, channels: 3, background: "white" },
    })
      .composite([
        {
          input: {
            create: {
              width: Math.round(width * 0.12),
              height,
              channels: 3,
              background: "black",
            },
          },
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toBuffer();

  const geminiPortrait = await makeTestPng(1696, 2528);
  const landscape = await makeTestPng(2528, 1696);
  const lowRes = await makeTestPng(600, 900);

  const storage = new MemoryStorage();
  for (const [name, body, expectedStatus, expectedAspect] of [
    ["gemini-2k", geminiPortrait, "passed", true],
    ["landscape", landscape, "needs_review", false],
    ["low-res", lowRes, "needs_review", false],
  ] as const) {
    const req = operation(
      `print-qa-${name}`,
      body,
      `${name}.png`,
      `${name}.json`
    );
    storage.seed(req.input.objectKey, body);
    const result = await runPrintQaOperation(req, storage);
    assert.equal(result.assessment.status, expectedStatus, name);
    assert.equal(result.assessment.isCorrectAspectRatio, expectedAspect, name);
  }
});

const operation = (
  name: string,
  body: Uint8Array,
  inputKey: string,
  outputKey: string
): NormalizeOperationRequest => ({
  schemaVersion: NORMALIZE_SCHEMA_VERSION,
  operationId: `${name}:page-001:attempt-1`,
  input: {
    artifactId: `${name}-input:page-001`,
    objectKey: `books/book-001/pages/page-001/${inputKey}`,
    sha256: sha256(body),
  },
  output: {
    artifactId: `${name}-output:page-001`,
    objectKey: `books/book-001/pages/page-001/${outputKey}`,
  },
});

const sha256 = (body: Uint8Array): string =>
  createHash("sha256").update(body).digest("hex");
