const DEFAULT_STAGE_META = Object.freeze({
  label: "Queued",
  tone: "queued",
  weight: 0,
  isActive: false,
  isDone: false,
});

export const PAGE_STAGE_META = Object.freeze({
  created: DEFAULT_STAGE_META,
  analyzing: Object.freeze({
    label: "Checking photo…",
    tone: "active",
    weight: 0.15,
    isActive: true,
    isDone: false,
  }),
  generating: Object.freeze({
    label: "Drawing…",
    tone: "active",
    weight: 0.45,
    isActive: true,
    isDone: false,
  }),
  print_qa: Object.freeze({
    label: "Checking quality…",
    tone: "active",
    weight: 0.72,
    isActive: true,
    isDone: false,
  }),
  style_qa: Object.freeze({
    label: "Checking quality…",
    tone: "active",
    weight: 0.72,
    isActive: true,
    isDone: false,
  }),
  repairing: Object.freeze({
    label: "Polishing lines…",
    tone: "active",
    weight: 0.85,
    isActive: true,
    isDone: false,
  }),
  approved: Object.freeze({
    label: "Ready",
    tone: "done",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
  needs_human_review: Object.freeze({
    label: "Ready",
    tone: "done",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
  intake_needs_review: Object.freeze({
    label: "Needs new photo",
    tone: "attention",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
  intake_rejected: Object.freeze({
    label: "Needs new photo",
    tone: "attention",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
  provider_failed: Object.freeze({
    label: "Needs review",
    tone: "attention",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
  budget_exhausted: Object.freeze({
    label: "Needs review",
    tone: "attention",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
  rejected: Object.freeze({
    label: "Needs review",
    tone: "attention",
    weight: 1,
    isActive: false,
    isDone: true,
  }),
});

/** Minimum visible progress when a run is actively running so the bar moves immediately. */
export const RUNNING_PROGRESS_FLOOR = 0.04;

/**
 * Returns stage metadata `{ label, tone, weight, isActive, isDone }` for a
 * pipeline page state. Unknown or missing states default to queued.
 *
 * @param {string | null | undefined} state
 */
export function getPageStageMeta(state) {
  if (state && Object.hasOwn(PAGE_STAGE_META, state)) {
    return PAGE_STAGE_META[state];
  }
  return DEFAULT_STAGE_META;
}

/**
 * Builds crisp human-readable progress copy from live page counts.
 *
 * @param {{ total: number, completedCount: number, activeCount: number, queuedCount: number }} counts
 */
export function buildProgressSummary({
  total,
  completedCount,
  activeCount,
  queuedCount,
}) {
  if (!total || total <= 0) {
    return "Starting your book…";
  }

  if (completedCount >= total) {
    return "Wrapping up your book…";
  }

  if (
    total > 1 &&
    completedCount === total - 1 &&
    activeCount === 1 &&
    queuedCount === 0
  ) {
    return "Finishing up the last page…";
  }

  if (activeCount === 0 && completedCount === 0) {
    return "Starting your book…";
  }

  const parts = [];
  if (activeCount > 0) {
    parts.push(
      `Working on ${activeCount} ${activeCount === 1 ? "page" : "pages"} now`
    );
  }
  if (completedCount > 0) {
    parts.push(`${completedCount} done`);
  }
  if (queuedCount > 0) {
    parts.push(`${queuedCount} queued`);
  }

  return parts.length > 0 ? parts.join(" · ") : "Starting your book…";
}

/**
 * Computes weighted progress, page counts, per-page stage items, and summary
 * copy from a book run response.
 *
 * @param {object | null | undefined} run
 */
export function computeRunProgress(run) {
  const rawPages = Array.isArray(run?.pages) ? run.pages : [];
  const totalPages =
    rawPages.length > 0 ? rawPages.length : (run?.totalPageCount ?? 0);

  const pages = rawPages.map((page, index) => {
    const meta = getPageStageMeta(page?.state);
    return {
      pageId: page?.pageId ?? `page-${index + 1}`,
      pageNumber: index + 1,
      state: page?.state ?? "created",
      ...meta,
    };
  });

  let completedCount = 0;
  let activeCount = 0;
  let queuedCount = 0;
  let attentionCount = 0;
  let weightSum = 0;

  if (pages.length > 0) {
    for (const page of pages) {
      weightSum += page.weight;
      if (page.isDone) {
        completedCount += 1;
        if (page.tone === "attention") {
          attentionCount += 1;
        }
      } else if (page.isActive) {
        activeCount += 1;
      } else {
        queuedCount += 1;
      }
    }
  } else {
    completedCount = Math.min(totalPages, run?.readyPageCount ?? 0);
    queuedCount = Math.max(0, totalPages - completedCount);
    weightSum = completedCount;
  }

  let weightedProgress = totalPages > 0 ? weightSum / totalPages : 0;
  weightedProgress = Math.max(0, Math.min(1, weightedProgress));

  if (run?.status === "running" && totalPages > 0) {
    weightedProgress = Math.max(RUNNING_PROGRESS_FLOOR, weightedProgress);
  }

  const summaryText = buildProgressSummary({
    total: totalPages,
    completedCount,
    activeCount,
    queuedCount,
  });

  return {
    totalPages,
    completedCount,
    activeCount,
    queuedCount,
    attentionCount,
    weightedProgress,
    summaryText,
    pages,
  };
}
