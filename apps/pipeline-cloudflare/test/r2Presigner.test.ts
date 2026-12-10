import { describe, expect, it } from "vitest";
import { R2Presigner } from "../src/api/r2Presigner.js";
import { IMMUTABLE_ARTIFACT_CACHE_CONTROL } from "../src/storage/r2ArtifactStore.js";

const createPresigner = (now: () => Date) =>
  new R2Presigner(
    "test-access-key-id",
    "test-secret-access-key",
    "https://example.r2.cloudflarestorage.com",
    "pictobook-artifacts",
    now
  );

describe("R2Presigner.signDownload", () => {
  const objectKey = "books/book_1/runs/run_1/pages/page_1/final/v1.png";

  it("produces identical URLs and expiresAt within the same 15-minute UTC bucket", async () => {
    const first = await createPresigner(
      () => new Date("2026-12-10T17:01:10.000Z")
    ).signDownload({ objectKey, expiresInSeconds: 900 });

    const second = await createPresigner(
      () => new Date("2026-12-10T17:14:50.000Z")
    ).signDownload({ objectKey, expiresInSeconds: 900 });

    expect(first.url).toBe(second.url);
    expect(first.expiresAt).toBe(second.expiresAt);
    expect(first.expiresAt).toBe("2026-12-10T17:30:00.000Z");

    const parsed = new URL(first.url);
    expect(parsed.searchParams.get("X-Amz-Date")).toBe("20261210T170000Z");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("1800");
  });

  it("rotates the signed URL and expiresAt in the next 15-minute UTC bucket", async () => {
    const previousBucket = await createPresigner(
      () => new Date("2026-12-10T17:14:59.000Z")
    ).signDownload({ objectKey, expiresInSeconds: 900 });

    const nextBucket = await createPresigner(
      () => new Date("2026-12-10T17:15:00.000Z")
    ).signDownload({ objectKey, expiresInSeconds: 900 });

    expect(nextBucket.url).not.toBe(previousBucket.url);
    expect(nextBucket.expiresAt).not.toBe(previousBucket.expiresAt);
    expect(nextBucket.expiresAt).toBe("2026-12-10T17:45:00.000Z");

    const parsed = new URL(nextBucket.url);
    expect(parsed.searchParams.get("X-Amz-Date")).toBe("20261210T171500Z");
  });

  it("includes response-cache-control for immutable browser caching", async () => {
    const signed = await createPresigner(
      () => new Date("2026-12-10T17:05:00.000Z")
    ).signDownload({ objectKey, expiresInSeconds: 900 });

    const parsed = new URL(signed.url);
    expect(parsed.searchParams.get("response-cache-control")).toBe(
      IMMUTABLE_ARTIFACT_CACHE_CONTROL
    );
  });

  it("keeps expiresAt between 15 and 30 minutes after now for default short expiries", async () => {
    const timestamps = [
      "2026-12-10T17:00:00.000Z",
      "2026-12-10T17:07:30.000Z",
      "2026-12-10T17:14:59.999Z",
    ];

    for (const iso of timestamps) {
      const now = new Date(iso);
      const signed = await createPresigner(() => now).signDownload({
        objectKey,
        expiresInSeconds: 900,
      });
      const remainingMs = new Date(signed.expiresAt).getTime() - now.getTime();
      expect(remainingMs).toBeGreaterThanOrEqual(15 * 60 * 1000);
      expect(remainingMs).toBeLessThanOrEqual(30 * 60 * 1000);
    }
  });

  it("respects expiresInSeconds larger than the 30-minute floor", async () => {
    const signed = await createPresigner(
      () => new Date("2026-12-10T17:05:00.000Z")
    ).signDownload({ objectKey, expiresInSeconds: 3600 });

    expect(signed.expiresAt).toBe("2026-12-10T18:00:00.000Z");
    const parsed = new URL(signed.url);
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("3600");
  });
});
