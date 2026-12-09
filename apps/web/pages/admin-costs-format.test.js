import { describe, expect, it } from "vitest";
import {
  computeAverageCostMicros,
  formatBookLabel,
  formatBudgetUtilization,
  formatCostBasisNote,
  formatLatencyMs,
  formatMicrosUsd,
  formatOptionalMicrosUsd,
  formatRegenerationKind,
  formatRunStatus,
  formatShortDate,
  formatTokenCount,
} from "./admin-costs-format.js";

describe("formatMicrosUsd", () => {
  it("formats zero and invalid values as $0.00", () => {
    expect(formatMicrosUsd(0)).toBe("$0.00");
    expect(formatMicrosUsd(null)).toBe("$0.00");
    expect(formatMicrosUsd(undefined)).toBe("$0.00");
    expect(formatMicrosUsd(Number.NaN)).toBe("$0.00");
  });

  it("preserves sub-cent precision for small non-zero amounts", () => {
    expect(formatMicrosUsd(5000)).toBe("$0.0050");
    expect(formatMicrosUsd(1000)).toBe("$0.0010");
  });

  it("formats standard USD amounts with two decimals and grouping", () => {
    expect(formatMicrosUsd(80000)).toBe("$0.08");
    expect(formatMicrosUsd(285000)).toBe("$0.29");
    expect(formatMicrosUsd(1250000)).toBe("$1.25");
    expect(formatMicrosUsd(1234560000)).toBe("$1,234.56");
  });
});

describe("computeAverageCostMicros", () => {
  it("returns 0 when totalBooks is zero or negative", () => {
    expect(computeAverageCostMicros(500000, 0)).toBe(0);
    expect(computeAverageCostMicros(500000, -1)).toBe(0);
    expect(computeAverageCostMicros(null, 3)).toBe(0);
  });

  it("rounds average micro-dollars to the nearest integer", () => {
    expect(computeAverageCostMicros(285000, 3)).toBe(95000);
    expect(computeAverageCostMicros(100000, 3)).toBe(33333);
  });
});

describe("formatRegenerationKind", () => {
  it("maps known regeneration kinds to readable labels", () => {
    expect(formatRegenerationKind("primary")).toBe("Primary");
    expect(formatRegenerationKind("page_addition")).toBe("Added photos");
    expect(formatRegenerationKind("candidate_regeneration")).toBe(
      "Regeneration"
    );
    expect(formatRegenerationKind("photo_replacement")).toBe(
      "Photo replacement"
    );
    expect(formatRegenerationKind("custom_kind")).toBe("custom_kind");
  });
});

describe("formatRunStatus", () => {
  it("maps known run statuses to readable labels", () => {
    expect(formatRunStatus("created")).toBe("Created");
    expect(formatRunStatus("running")).toBe("Running");
    expect(formatRunStatus("partially_completed")).toBe("Partial");
    expect(formatRunStatus("completed")).toBe("Completed");
    expect(formatRunStatus("failed")).toBe("Failed");
    expect(formatRunStatus("cancelled")).toBe("Cancelled");
  });
});

describe("formatBudgetUtilization", () => {
  it("computes label and clamped percentage", () => {
    expect(formatBudgetUtilization(80000, 500000)).toEqual({
      label: "$0.08 / $0.50",
      percent: 16,
    });
    expect(formatBudgetUtilization(600000, 500000)).toEqual({
      label: "$0.60 / $0.50",
      percent: 100,
    });
    expect(formatBudgetUtilization(0, 0)).toEqual({
      label: "$0.00 / $0.00",
      percent: 0,
    });
  });
});

describe("formatBookLabel", () => {
  it("prefers title, falls back to childName, then Untitled book", () => {
    expect(formatBookLabel({ title: "Summer Trip", childName: "Maya" })).toBe(
      "Summer Trip"
    );
    expect(formatBookLabel({ title: null, childName: "Leo" })).toBe(
      "Leo's book"
    );
    expect(formatBookLabel({ title: "  ", childName: null })).toBe(
      "Untitled book"
    );
  });
});

describe("formatShortDate", () => {
  it("formats ISO dates in UTC and handles empty/invalid inputs", () => {
    expect(formatShortDate("2026-11-01T10:00:00.000Z")).toBe("Nov 1, 2026");
    expect(formatShortDate(null)).toBe("—");
    expect(formatShortDate("not-a-date")).toBe("—");
  });
});

describe("formatOptionalMicrosUsd", () => {
  it("returns em dash for null/undefined/NaN and formats numbers as USD", () => {
    expect(formatOptionalMicrosUsd(null)).toBe("—");
    expect(formatOptionalMicrosUsd(undefined)).toBe("—");
    expect(formatOptionalMicrosUsd(Number.NaN)).toBe("—");
    expect(formatOptionalMicrosUsd(0)).toBe("$0.00");
    expect(formatOptionalMicrosUsd(50400)).toBe("$0.05");
    expect(formatOptionalMicrosUsd(3200)).toBe("$0.0032");
  });
});

describe("formatTokenCount", () => {
  it("formats token counts compactly", () => {
    expect(formatTokenCount(0)).toBe("0");
    expect(formatTokenCount(null)).toBe("0");
    expect(formatTokenCount(850)).toBe("850");
    expect(formatTokenCount(12_500)).toBe("12.5k");
    expect(formatTokenCount(2_000)).toBe("2k");
    expect(formatTokenCount(1_250_000)).toBe("1.25M");
  });
});

describe("formatLatencyMs", () => {
  it("formats milliseconds and seconds and returns em dash when missing", () => {
    expect(formatLatencyMs(null)).toBe("—");
    expect(formatLatencyMs(undefined)).toBe("—");
    expect(formatLatencyMs(420)).toBe("420 ms");
    expect(formatLatencyMs(2_350)).toBe("2.4s");
  });
});

describe("formatCostBasisNote", () => {
  it("explains configured_estimates clearly", () => {
    const note = formatCostBasisNote("configured_estimates");
    expect(note).toContain("configured per-call provider estimates");
    expect(note).toContain("GEMINI_CANDIDATE_COST_MICROS");
  });

  it("explains usage_and_estimates clearly", () => {
    const note = formatCostBasisNote("usage_and_estimates");
    expect(note).toContain("Usage-derived spend");
    expect(note).toContain("versioned rate card");
    expect(note).toContain("—");
  });
});
