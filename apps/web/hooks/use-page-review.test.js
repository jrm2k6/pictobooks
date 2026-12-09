import { describe, expect, it, vi } from "vitest";
import { addPhotosSequence, replacePhotoSequence } from "./use-page-review.js";

describe("replacePhotoSequence", () => {
  it("uploads then starts the run, in order", async () => {
    const calls = [];
    const api = {
      createPhotoReplacement: vi.fn(async () => {
        calls.push("createPhotoReplacement");
        return {
          runId: "run-x",
          upload: { uploadUrl: "https://x", requiredHeaders: {} },
        };
      }),
      uploadPhoto: vi.fn(async () => {
        calls.push("uploadPhoto");
      }),
      startBookRun: vi.fn(async () => {
        calls.push("startBookRun");
      }),
    };
    await replacePhotoSequence({
      api,
      bookId: "book-1",
      pageId: "page-1",
      file: { type: "image/jpeg", size: 100 },
      sha256Hex: async () => "a".repeat(64),
    });
    expect(calls).toEqual([
      "createPhotoReplacement",
      "uploadPhoto",
      "startBookRun",
    ]);
    expect(api.startBookRun).toHaveBeenCalledWith("book-1", "run-x");
  });

  it("does not start the run when the upload fails", async () => {
    const api = {
      createPhotoReplacement: vi.fn(async () => ({
        runId: "run-x",
        upload: { uploadUrl: "https://x", requiredHeaders: {} },
      })),
      uploadPhoto: vi.fn(async () => {
        throw new Error("network drop");
      }),
      startBookRun: vi.fn(async () => {}),
    };
    await expect(
      replacePhotoSequence({
        api,
        bookId: "book-1",
        pageId: "page-1",
        file: { type: "image/jpeg", size: 100 },
        sha256Hex: async () => "a".repeat(64),
      })
    ).rejects.toThrow("network drop");
    expect(api.startBookRun).not.toHaveBeenCalled();
  });
});

describe("addPhotosSequence", () => {
  it("hashes files, registers page_addition run, uploads each file, then starts the child run", async () => {
    const calls = [];
    const api = {
      addBookRunPages: vi.fn(async () => {
        calls.push("addBookRunPages");
        return {
          runId: "run-add-1",
          uploadIntents: [
            { uploadUrl: "https://upload/1", requiredHeaders: { "X-A": "1" } },
            { uploadUrl: "https://upload/2", requiredHeaders: { "X-B": "2" } },
          ],
        };
      }),
      uploadPhoto: vi.fn(async url => {
        calls.push(`uploadPhoto:${url}`);
      }),
      startBookRun: vi.fn(async () => {
        calls.push("startBookRun");
      }),
    };
    const fileA = { type: "image/jpeg", size: 120 };
    const fileB = { type: "image/png", size: 240 };
    await addPhotosSequence({
      api,
      bookId: "book-1",
      primaryRunId: "run-primary",
      files: [fileA, fileB],
      sha256Hex: async file =>
        file === fileA ? "a".repeat(64) : "b".repeat(64),
    });
    expect(api.addBookRunPages).toHaveBeenCalledWith("book-1", "run-primary", {
      photos: [
        { contentType: "image/jpeg", byteSize: 120, sha256: "a".repeat(64) },
        { contentType: "image/png", byteSize: 240, sha256: "b".repeat(64) },
      ],
    });
    expect(api.uploadPhoto).toHaveBeenCalledWith(
      "https://upload/1",
      { "X-A": "1" },
      fileA
    );
    expect(api.uploadPhoto).toHaveBeenCalledWith(
      "https://upload/2",
      { "X-B": "2" },
      fileB
    );
    expect(api.startBookRun).toHaveBeenCalledWith("book-1", "run-add-1");
    expect(calls[0]).toBe("addBookRunPages");
    expect(calls[calls.length - 1]).toBe("startBookRun");
  });
});
