import { describe, expect, it, vi } from "vitest";
import {
  addPhotosSequence,
  applyOptimisticInclusion,
  applyOptimisticKeep,
  replacePhotoSequence,
} from "./use-page-review.js";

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

function makeBookPagesData() {
  return {
    book: { bookId: "book-1", title: "Summer Trip" },
    printablePdfEnabled: true,
    regenerationsUsed: 1,
    replacementsUsed: 0,
    slots: [
      {
        originalPageId: "orig-1",
        included: true,
        currentRunId: "run-1",
        currentPageId: "page-1",
        sourceArtifactId: "art-1",
        currentPage: {
          pageId: "page-1",
          state: "needs_human_review",
          approvalSource: null,
          approvedCandidateId: null,
          candidates: [{ candidateId: "cand-1" }, { candidateId: "cand-2" }],
        },
      },
      {
        originalPageId: "orig-2",
        included: true,
        currentRunId: "run-2",
        currentPageId: "page-2-regen",
        sourceArtifactId: "art-2",
        currentPage: {
          pageId: "page-2-regen",
          state: "approved",
          approvalSource: "qa",
          approvedCandidateId: "cand-a",
          candidates: [{ candidateId: "cand-a" }],
        },
      },
    ],
  };
}

describe("applyOptimisticKeep", () => {
  it("marks the matching slot as human-approved with the chosen candidate without mutating input", () => {
    const data = makeBookPagesData();
    const originalSlot0 = data.slots[0];
    const originalPage0 = data.slots[0].currentPage;
    const originalSlot1 = data.slots[1];

    const next = applyOptimisticKeep(data, {
      pageId: "page-1",
      candidateId: "cand-2",
    });

    expect(next).not.toBe(data);
    expect(next.slots).not.toBe(data.slots);
    expect(next.book).toBe(data.book);
    expect(next.regenerationsUsed).toBe(1);
    expect(next.printablePdfEnabled).toBe(true);

    expect(next.slots[0]).not.toBe(originalSlot0);
    expect(next.slots[0].currentPage).not.toBe(originalPage0);
    expect(next.slots[0].currentPage).toEqual({
      pageId: "page-1",
      state: "approved",
      approvalSource: "human",
      approvedCandidateId: "cand-2",
      candidates: [{ candidateId: "cand-1" }, { candidateId: "cand-2" }],
    });

    // Preserves other slots and leaves input untouched
    expect(next.slots[1]).toBe(originalSlot1);
    expect(originalPage0.state).toBe("needs_human_review");
    expect(originalPage0.approvalSource).toBeNull();
    expect(originalPage0.approvedCandidateId).toBeNull();
  });

  it("is a no-op when data is undefined or null", () => {
    expect(
      applyOptimisticKeep(undefined, {
        pageId: "page-1",
        candidateId: "cand-1",
      })
    ).toBeUndefined();
    expect(
      applyOptimisticKeep(null, { pageId: "page-1", candidateId: "cand-1" })
    ).toBeNull();
  });

  it("is a no-op when no slot matches pageId", () => {
    const data = makeBookPagesData();
    const next = applyOptimisticKeep(data, {
      pageId: "missing-page",
      candidateId: "cand-1",
    });
    expect(next).toBe(data);
  });
});

describe("applyOptimisticInclusion", () => {
  it("updates included on the matching slot without mutating input or other slots", () => {
    const data = makeBookPagesData();
    const originalSlot0 = data.slots[0];
    const originalSlot1 = data.slots[1];

    const removed = applyOptimisticInclusion(data, {
      originalPageId: "orig-2",
      included: false,
    });

    expect(removed).not.toBe(data);
    expect(removed.slots).not.toBe(data.slots);
    expect(removed.book).toBe(data.book);
    expect(removed.slots[0]).toBe(originalSlot0);
    expect(removed.slots[1]).not.toBe(originalSlot1);
    expect(removed.slots[1].included).toBe(false);
    expect(removed.slots[1].currentPage).toBe(originalSlot1.currentPage);
    expect(originalSlot1.included).toBe(true);

    const restored = applyOptimisticInclusion(removed, {
      originalPageId: "orig-2",
      included: true,
    });
    expect(restored.slots[1].included).toBe(true);
    expect(removed.slots[1].included).toBe(false);
  });

  it("is a no-op when data is undefined or null", () => {
    expect(
      applyOptimisticInclusion(undefined, {
        originalPageId: "orig-1",
        included: false,
      })
    ).toBeUndefined();
    expect(
      applyOptimisticInclusion(null, {
        originalPageId: "orig-1",
        included: false,
      })
    ).toBeNull();
  });

  it("is a no-op when no slot matches originalPageId", () => {
    const data = makeBookPagesData();
    const next = applyOptimisticInclusion(data, {
      originalPageId: "missing-orig",
      included: false,
    });
    expect(next).toBe(data);
  });
});
