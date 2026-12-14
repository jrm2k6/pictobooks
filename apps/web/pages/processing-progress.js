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

const STAGE_LABEL_KEYS = Object.freeze({
  created: "processing.stages.queued",
  analyzing: "processing.stages.checkingPhoto",
  generating: "processing.stages.drawing",
  print_qa: "processing.stages.checkingQuality",
  style_qa: "processing.stages.checkingQuality",
  repairing: "processing.stages.polishingLines",
  approved: "processing.stages.ready",
  needs_human_review: "processing.stages.ready",
  intake_needs_review: "processing.stages.needsNewPhoto",
  intake_rejected: "processing.stages.needsNewPhoto",
  provider_failed: "processing.stages.needsReview",
  budget_exhausted: "processing.stages.needsReview",
  rejected: "processing.stages.needsReview",
});

/**
 * Returns stage metadata `{ label, tone, weight, isActive, isDone }` for a
 * pipeline page state. Unknown or missing states default to queued.
 *
 * @param {string | null | undefined} state
 * @param {(key: string, options?: object) => string} [t]
 */
export function getPageStageMeta(state, t) {
  const hasKnown = Boolean(state && Object.hasOwn(PAGE_STAGE_META, state));
  const base = hasKnown ? PAGE_STAGE_META[state] : DEFAULT_STAGE_META;
  if (typeof t !== "function") {
    return base;
  }
  const key = hasKnown ? STAGE_LABEL_KEYS[state] : STAGE_LABEL_KEYS.created;
  return {
    ...base,
    label: t(key),
  };
}

/**
 * Builds crisp human-readable progress copy from live page counts.
 *
 * @param {{ total: number, completedCount: number, activeCount: number, queuedCount: number }} counts
 * @param {(key: string, options?: object) => string} [t]
 */
export function buildProgressSummary(
  { total, completedCount, activeCount, queuedCount },
  t
) {
  const useT = typeof t === "function";

  if (!total || total <= 0) {
    return useT ? t("processing.summary.starting") : "Starting your book…";
  }

  if (completedCount >= total) {
    return useT ? t("processing.summary.wrappingUp") : "Wrapping up your book…";
  }

  if (
    total > 1 &&
    completedCount === total - 1 &&
    activeCount === 1 &&
    queuedCount === 0
  ) {
    return useT
      ? t("processing.summary.lastPage")
      : "Finishing up the last page…";
  }

  if (activeCount === 0 && completedCount === 0) {
    return useT ? t("processing.summary.starting") : "Starting your book…";
  }

  const parts = [];
  if (activeCount > 0) {
    parts.push(
      useT
        ? t("processing.summary.working", { count: activeCount })
        : `Working on ${activeCount} ${activeCount === 1 ? "page" : "pages"} now`
    );
  }
  if (completedCount > 0) {
    parts.push(
      useT
        ? t("processing.summary.done", { count: completedCount })
        : `${completedCount} done`
    );
  }
  if (queuedCount > 0) {
    parts.push(
      useT
        ? t("processing.summary.queued", { count: queuedCount })
        : `${queuedCount} queued`
    );
  }

  return parts.length > 0
    ? parts.join(" · ")
    : useT
      ? t("processing.summary.starting")
      : "Starting your book…";
}

/**
 * Computes weighted progress, page counts, per-page stage items, and summary
 * copy from a book run response.
 *
 * @param {object | null | undefined} run
 * @param {(key: string, options?: object) => string} [t]
 */
export function computeRunProgress(run, t) {
  const rawPages = Array.isArray(run?.pages) ? run.pages : [];
  const totalPages =
    rawPages.length > 0 ? rawPages.length : (run?.totalPageCount ?? 0);

  const pages = rawPages.map((page, index) => {
    const meta = getPageStageMeta(page?.state, t);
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

  const summaryText = buildProgressSummary(
    {
      total: totalPages,
      completedCount,
      activeCount,
      queuedCount,
    },
    t
  );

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
