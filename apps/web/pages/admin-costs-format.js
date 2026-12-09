const USD_STANDARD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const USD_SUBCENT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const SHORT_DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Format integer micro-dollars (1 USD = 1,000,000 micros) as a USD string.
 * Sub-cent non-zero amounts show 4 decimal places so small judge calls do not
 * collapse to $0.00.
 */
export function formatMicrosUsd(micros) {
  if (typeof micros !== "number" || !Number.isFinite(micros) || micros === 0) {
    return "$0.00";
  }
  const usd = micros / 1_000_000;
  if (Math.abs(usd) < 0.01) {
    return USD_SUBCENT.format(usd);
  }
  return USD_STANDARD.format(usd);
}

/**
 * Format an optional usage-derived micro-dollar cost, returning "—" for legacy
 * rows without usage metadata.
 */
export function formatOptionalMicrosUsd(micros) {
  if (typeof micros !== "number" || !Number.isFinite(micros)) {
    return "—";
  }
  return formatMicrosUsd(micros);
}

/**
 * Format token counts compactly (e.g. 850, 12.5k, 1.25M).
 */
export function formatTokenCount(count) {
  if (typeof count !== "number" || !Number.isFinite(count) || count <= 0) {
    return "0";
  }
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(Math.round(count));
}

/**
 * Format average latency in milliseconds, returning "—" when unavailable.
 */
export function formatLatencyMs(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) {
    return "—";
  }
  if (ms >= 1_000) {
    return `${(ms / 1_000).toFixed(1)}s`;
  }
  return `${Math.round(ms)} ms`;
}

/**
 * Compute average cost in micro-dollars per book, returning 0 when there are no books.
 */
export function computeAverageCostMicros(totalCostMicros, totalBooks) {
  if (
    typeof totalBooks !== "number" ||
    !Number.isFinite(totalBooks) ||
    totalBooks <= 0
  ) {
    return 0;
  }
  if (
    typeof totalCostMicros !== "number" ||
    !Number.isFinite(totalCostMicros)
  ) {
    return 0;
  }
  return Math.round(totalCostMicros / totalBooks);
}

export function formatRegenerationKind(kind) {
  switch (kind) {
    case "primary":
      return "Primary";
    case "page_addition":
      return "Added photos";
    case "candidate_regeneration":
      return "Regeneration";
    case "photo_replacement":
      return "Photo replacement";
    default:
      return kind || "Primary";
  }
}

export function formatRunStatus(status) {
  switch (status) {
    case "created":
      return "Created";
    case "running":
      return "Running";
    case "partially_completed":
      return "Partial";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return status || "Unknown";
  }
}

export function formatBudgetUtilization(spentMicros, ceilingMicros) {
  const safeSpent =
    typeof spentMicros === "number" && Number.isFinite(spentMicros)
      ? Math.max(0, spentMicros)
      : 0;
  const safeCeiling =
    typeof ceilingMicros === "number" && Number.isFinite(ceilingMicros)
      ? Math.max(0, ceilingMicros)
      : 0;
  const percent =
    safeCeiling > 0
      ? Math.min(100, Math.round((safeSpent / safeCeiling) * 100))
      : 0;
  return {
    label: `${formatMicrosUsd(safeSpent)} / ${formatMicrosUsd(safeCeiling)}`,
    percent,
  };
}

export function formatBookLabel(book) {
  const title = book?.title?.trim();
  if (title) return title;
  const childName = book?.childName?.trim();
  if (childName) return `${childName}'s book`;
  return "Untitled book";
}

export function formatShortDate(iso) {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return SHORT_DATE.format(parsed);
}

export function formatCostBasisNote(costBasis) {
  if (costBasis === "usage_and_estimates") {
    return "Usage-derived spend is calculated from Gemini response metadata using the versioned rate card alongside configured per-call budget estimates (GEMINI_CANDIDATE_COST_MICROS and GEMINI_STYLE_JUDGE_COST_MICROS). Legacy runs without usage metadata show —.";
  }
  if (costBasis === "configured_estimates") {
    return "Costs reflect configured per-call provider estimates (GEMINI_CANDIDATE_COST_MICROS and GEMINI_STYLE_JUDGE_COST_MICROS), not live provider billing invoices.";
  }
  return `Cost basis: ${costBasis || "unknown"}.`;
}
