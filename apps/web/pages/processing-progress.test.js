import { describe, expect, it } from "vitest";
import {
  RUNNING_PROGRESS_FLOOR,
  buildProgressSummary,
  computeRunProgress,
  getPageStageMeta,
} from "./processing-progress.js";

describe("getPageStageMeta", () => {
  it("maps every pipeline page state to its expected label, tone, weight, and flags", () => {
    expect(getPageStageMeta("created")).toEqual({
      label: "Queued",
      tone: "queued",
      weight: 0,
      isActive: false,
      isDone: false,
    });
    expect(getPageStageMeta("analyzing")).toEqual({
      label: "Checking photo…",
      tone: "active",
      weight: 0.15,
      isActive: true,
      isDone: false,
    });
    expect(getPageStageMeta("generating")).toEqual({
      label: "Drawing…",
      tone: "active",
      weight: 0.45,
      isActive: true,
      isDone: false,
    });
    for (const state of ["print_qa", "style_qa"]) {
      expect(getPageStageMeta(state)).toEqual({
        label: "Checking quality…",
        tone: "active",
        weight: 0.72,
        isActive: true,
        isDone: false,
      });
    }
    expect(getPageStageMeta("repairing")).toEqual({
      label: "Polishing lines…",
      tone: "active",
      weight: 0.85,
      isActive: true,
      isDone: false,
    });
    for (const state of ["approved", "needs_human_review"]) {
      expect(getPageStageMeta(state)).toEqual({
        label: "Ready",
        tone: "done",
        weight: 1,
        isActive: false,
        isDone: true,
      });
    }
    for (const state of ["intake_needs_review", "intake_rejected"]) {
      expect(getPageStageMeta(state)).toEqual({
        label: "Needs new photo",
        tone: "attention",
        weight: 1,
        isActive: false,
        isDone: true,
      });
    }
    for (const state of ["provider_failed", "budget_exhausted", "rejected"]) {
      expect(getPageStageMeta(state)).toEqual({
        label: "Needs review",
        tone: "attention",
        weight: 1,
        isActive: false,
        isDone: true,
      });
    }
  });

  it("falls back to queued for unknown or missing states", () => {
    expect(getPageStageMeta(undefined)).toEqual(getPageStageMeta("created"));
    expect(getPageStageMeta(null)).toEqual(getPageStageMeta("created"));
    expect(getPageStageMeta("unexpected_state")).toEqual(
      getPageStageMeta("created")
    );
  });
});

describe("buildProgressSummary", () => {
  it("handles empty or starting runs", () => {
    expect(
      buildProgressSummary({
        total: 0,
        completedCount: 0,
        activeCount: 0,
        queuedCount: 0,
      })
    ).toBe("Starting your book…");

    expect(
      buildProgressSummary({
        total: 8,
        completedCount: 0,
        activeCount: 0,
        queuedCount: 8,
      })
    ).toBe("Starting your book…");
  });

  it("formats active, done, and queued counts with singular/plural grammar", () => {
    expect(
      buildProgressSummary({
        total: 10,
        completedCount: 2,
        activeCount: 3,
        queuedCount: 5,
      })
    ).toBe("Working on 3 pages now · 2 done · 5 queued");

    expect(
      buildProgressSummary({
        total: 4,
        completedCount: 0,
        activeCount: 1,
        queuedCount: 3,
      })
    ).toBe("Working on 1 page now · 3 queued");

    expect(
      buildProgressSummary({
        total: 5,
        completedCount: 3,
        activeCount: 0,
        queuedCount: 2,
      })
    ).toBe("3 done · 2 queued");
  });

  it("returns dedicated copy for the last page and full completion", () => {
    expect(
      buildProgressSummary({
        total: 6,
        completedCount: 5,
        activeCount: 1,
        queuedCount: 0,
      })
    ).toBe("Finishing up the last page…");

    expect(
      buildProgressSummary({
        total: 6,
        completedCount: 6,
        activeCount: 0,
        queuedCount: 0,
      })
    ).toBe("Wrapping up your book…");
  });
});

describe("computeRunProgress", () => {
  it("handles null or loading runs gracefully", () => {
    expect(computeRunProgress(null)).toEqual({
      totalPages: 0,
      completedCount: 0,
      activeCount: 0,
      queuedCount: 0,
      attentionCount: 0,
      weightedProgress: 0,
      summaryText: "Starting your book…",
      pages: [],
    });
  });

  it("applies the running progress floor when running with all pages still queued", () => {
    const result = computeRunProgress({
      status: "running",
      totalPageCount: 4,
      readyPageCount: 0,
      pages: [
        { pageId: "p1", state: "created" },
        { pageId: "p2", state: "created" },
        { pageId: "p3", state: "created" },
        { pageId: "p4", state: "created" },
      ],
    });

    expect(result.weightedProgress).toBe(RUNNING_PROGRESS_FLOOR);
    expect(result.completedCount).toBe(0);
    expect(result.activeCount).toBe(0);
    expect(result.queuedCount).toBe(4);
    expect(result.attentionCount).toBe(0);
    expect(result.summaryText).toBe("Starting your book…");
  });

  it("does not apply the running floor when status is created", () => {
    const result = computeRunProgress({
      status: "created",
      totalPageCount: 2,
      readyPageCount: 0,
      pages: [
        { pageId: "p1", state: "created" },
        { pageId: "p2", state: "created" },
      ],
    });

    expect(result.weightedProgress).toBe(0);
  });

  it("computes weighted progress, terminal attention counts, and per-page items", () => {
    const result = computeRunProgress({
      status: "running",
      totalPageCount: 5,
      readyPageCount: 1,
      pages: [
        { pageId: "p1", state: "approved" }, // 1.0 (done)
        { pageId: "p2", state: "intake_rejected" }, // 1.0 (attention, done)
        { pageId: "p3", state: "generating" }, // 0.45 (active)
        { pageId: "p4", state: "repairing" }, // 0.85 (active)
        { pageId: "p5", state: "created" }, // 0.0 (queued)
      ],
    });

    // (1 + 1 + 0.45 + 0.85 + 0) / 5 = 3.3 / 5 = 0.66
    expect(result.weightedProgress).toBeCloseTo(0.66, 5);
    expect(result.totalPages).toBe(5);
    expect(result.completedCount).toBe(2);
    expect(result.activeCount).toBe(2);
    expect(result.queuedCount).toBe(1);
    expect(result.attentionCount).toBe(1);
    expect(result.summaryText).toBe(
      "Working on 2 pages now · 2 done · 1 queued"
    );
    expect(result.pages.map(p => [p.pageNumber, p.label, p.tone])).toEqual([
      [1, "Ready", "done"],
      [2, "Needs new photo", "attention"],
      [3, "Drawing…", "active"],
      [4, "Polishing lines…", "active"],
      [5, "Queued", "queued"],
    ]);
  });

  it("falls back to totalPageCount and readyPageCount when pages array is absent", () => {
    const result = computeRunProgress({
      status: "running",
      totalPageCount: 4,
      readyPageCount: 1,
    });

    expect(result.totalPages).toBe(4);
    expect(result.completedCount).toBe(1);
    expect(result.queuedCount).toBe(3);
    expect(result.weightedProgress).toBe(0.25);
    expect(result.pages).toEqual([]);
  });
});
