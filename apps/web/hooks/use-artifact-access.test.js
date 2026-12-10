import { describe, expect, it, vi } from "vitest";
import {
  canLoadArtifactDirectly,
  computeArtifactStaleTime,
  resolveArtifactEntry,
} from "./use-artifact-access.js";

describe("use-artifact-access helpers", () => {
  describe("canLoadArtifactDirectly", () => {
    it("returns true for presigned external GET URLs with no custom headers", () => {
      expect(
        canLoadArtifactDirectly({
          url: "https://bucket.r2.cloudflarestorage.com/obj?X-Amz-Signature=abc",
          method: "GET",
          headers: {},
        })
      ).toBe(true);
    });

    it("returns false for relative local URLs that require Bearer auth", () => {
      expect(
        canLoadArtifactDirectly({
          url: "/v1/artifacts/art-1/content",
          method: "GET",
          headers: {},
        })
      ).toBe(false);
    });

    it("returns false when custom headers or non-GET method are required", () => {
      expect(
        canLoadArtifactDirectly({
          url: "https://example.com/file.png",
          method: "GET",
          headers: { Authorization: "Bearer secret" },
        })
      ).toBe(false);

      expect(
        canLoadArtifactDirectly({
          url: "https://example.com/file.png",
          method: "POST",
          headers: {},
        })
      ).toBe(false);
    });
  });

  describe("computeArtifactStaleTime", () => {
    it("returns Infinity for blob URLs and refreshes presigned URLs 60s before expiry", () => {
      expect(
        computeArtifactStaleTime({
          url: "blob:https://studio.pictobook.app/123",
          isDirect: false,
          expiresAtMs: null,
        })
      ).toBe(Infinity);

      const now = 1_700_000_000_000;
      expect(
        computeArtifactStaleTime(
          {
            url: "https://bucket.r2.cloudflarestorage.com/obj",
            isDirect: true,
            expiresAtMs: now + 5 * 60_000,
          },
          now
        )
      ).toBe(4 * 60_000);

      expect(
        computeArtifactStaleTime(
          {
            url: "https://bucket.r2.cloudflarestorage.com/obj",
            isDirect: true,
            expiresAtMs: now + 30_000,
          },
          now
        )
      ).toBe(0);
    });
  });

  describe("resolveArtifactEntry", () => {
    it("returns the presigned URL directly without calling fetchArtifactBlob", async () => {
      const expiresAt = "2026-12-10T12:05:00.000Z";
      const api = {
        getArtifactAccess: vi.fn().mockResolvedValue({
          access: {
            url: "https://bucket.r2.cloudflarestorage.com/clean.png?X-Amz-Signature=1",
            method: "GET",
            headers: {},
            expiresAt,
          },
        }),
        fetchArtifactBlob: vi.fn(),
      };

      const entry = await resolveArtifactEntry(api, "clean:page-1");

      expect(api.getArtifactAccess).toHaveBeenCalledWith("clean:page-1");
      expect(api.fetchArtifactBlob).not.toHaveBeenCalled();
      expect(entry).toEqual({
        url: "https://bucket.r2.cloudflarestorage.com/clean.png?X-Amz-Signature=1",
        isDirect: true,
        expiresAtMs: Date.parse(expiresAt),
      });
    });

    it("falls back to fetchArtifactBlob + createObjectURL for local relative URLs", async () => {
      const fakeBlob = new Blob(["png"], { type: "image/png" });
      const createSpy = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:http://127.0.0.1/abc");
      const api = {
        getArtifactAccess: vi.fn().mockResolvedValue({
          access: {
            url: "/v1/artifacts/clean%3Apage-1/content",
            method: "GET",
            headers: {},
            expiresAt: "2026-12-10T12:05:00.000Z",
          },
        }),
        fetchArtifactBlob: vi.fn().mockResolvedValue(fakeBlob),
      };

      try {
        const entry = await resolveArtifactEntry(api, "clean:page-1");
        expect(api.fetchArtifactBlob).toHaveBeenCalledTimes(1);
        expect(createSpy).toHaveBeenCalledWith(fakeBlob);
        expect(entry).toEqual({
          url: "blob:http://127.0.0.1/abc",
          isDirect: false,
          expiresAtMs: null,
        });
      } finally {
        createSpy.mockRestore();
      }
    });
  });
});
