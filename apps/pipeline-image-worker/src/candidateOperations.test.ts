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

test("cleanup emits a lossless 1-bit DeviceGray PNG matching the black-and-white transform and replays", async () => {
  // Use a non-multiple-of-8 width with mixed black/white regions to exercise bit packing.
  const input = await sharp({
    create: {
      width: 37,
      height: 29,
      channels: 3,
      background: { r: 245, g: 245, b: 245 },
    },
  })
    .composite([
      {
        input: {
          create: {
            width: 13,
            height: 17,
            channels: 3,
            background: { r: 170, g: 200, b: 230 },
          },
        },
        left: 5,
        top: 4,
      },
      {
        input: {
          create: {
            width: 9,
            height: 29,
            channels: 3,
            background: { r: 10, g: 10, b: 10 },
          },
        },
        left: 28,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  const storage = new MemoryStorage();
  const request = operation("cleanup", input, "candidate.png", "cleaned.png");
  storage.seed(request.input.objectKey, input);
  const expectedRaw = await sharp(input, { failOn: "none" })
    .rotate()
    .flatten({ background: "#ffffff" })
    .grayscale()
    .threshold(220)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const created = await runCleanupOperation(request, storage);
  const replay = await runCleanupOperation(request, storage);
  const output = await storage.get(request.output.objectKey);

  assert.equal(created.status, "created");
  assert.equal(created.thumbnail, undefined);
  assert.equal(replay.status, "reused");
  assert.equal(replay.thumbnail, undefined);
  assert.ok(output);

  // Verify PNG header: 1-bit DeviceGray, non-interlaced.
  assert.equal(output.body[24], 1);
  assert.equal(output.body[25], 0);
  assert.equal(output.body[26], 0);
  assert.equal(output.body[27], 0);
  assert.equal(output.body[28], 0);

  // Verify lossless pixel equivalence when decoded through sharp.
  const decodedRaw = await sharp(output.body)
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(decodedRaw.info.width, expectedRaw.info.width);
  assert.equal(decodedRaw.info.height, expectedRaw.info.height);
  assert.deepEqual(decodedRaw.data, expectedRaw.data);
});

test("cleanup 1-bit PNG is smaller than 8-bit, generates a WebP thumbnail, and passes Print QA", async () => {
  // Build a 2K portrait coloring-page-like synthetic image (~12% black linework).
  const width = 1696;
  const height = 2528;
  const raw = Buffer.alloc(width * height, 255);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * width;
    for (let x = 0; x < width; x += 1) {
      const border = x < 40 || x >= width - 40 || y < 40 || y >= height - 40;
      const grid = (x % 97 < 6 || y % 113 < 6) && (x + y) % 19 < 11;
      const diag = Math.abs(((x * 7 + y * 5) % 211) - 105) < 4;
      if (border || grid || diag) {
        raw[rowStart + x] = 0;
      }
    }
  }
  const input = await sharp(raw, {
    raw: { width, height, channels: 1 },
  })
    .png()
    .toBuffer();

  const eightBitPng = await sharp(input, { failOn: "none" })
    .rotate()
    .flatten({ background: "#ffffff" })
    .grayscale()
    .threshold(220)
    .png()
    .toBuffer();

  const storage = new MemoryStorage();
  const cleanupRequest = {
    ...operation("cleanup-1bit-qa", input, "candidate.png", "clean.png"),
    thumbnail: {
      artifactId: "thumb:1bit-qa",
      objectKey: "books/book-001/pages/page-001/thumb-1bit.webp",
      widthPx: 400,
    },
  };
  storage.seed(cleanupRequest.input.objectKey, input);

  const cleaned = await runCleanupOperation(cleanupRequest, storage);
  const storedClean = await storage.get(cleanupRequest.output.objectKey);
  assert.ok(storedClean);
  assert.equal(storedClean.body[24], 1);
  assert.equal(storedClean.body[25], 0);
  assert.ok(
    storedClean.body.byteLength < eightBitPng.byteLength * 0.6,
    `Expected 1-bit PNG (${storedClean.body.byteLength}B) to be significantly smaller than 8-bit PNG (${eightBitPng.byteLength}B)`
  );

  // Verify thumbnail decoded cleanly from the 1-bit PNG.
  assert.ok(cleaned.thumbnail);
  const storedThumb = await storage.get(cleanupRequest.thumbnail.objectKey);
  assert.ok(storedThumb);
  const thumbMeta = await sharp(storedThumb.body).metadata();
  assert.equal(thumbMeta.format, "webp");
  assert.equal(thumbMeta.width, 400);

  // Verify Print QA decodes the 1-bit PNG cleanly and passes.
  const qaRequest = operation(
    "print-qa-1bit",
    storedClean.body,
    "clean.png",
    "print-qa-1bit.json"
  );
  const qaResult = await runPrintQaOperation(qaRequest, storage);
  assert.equal(qaResult.status, "created");
  assert.equal(qaResult.assessment.status, "passed");
  assert.equal(qaResult.assessment.widthPx, width);
  assert.equal(qaResult.assessment.heightPx, height);
  assert.equal(qaResult.assessment.grayPixelRatio, 0);
  assert.equal(qaResult.assessment.isBlackAndWhiteOnly, true);
  assert.equal(qaResult.assessment.isCorrectAspectRatio, true);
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
