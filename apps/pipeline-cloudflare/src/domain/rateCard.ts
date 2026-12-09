/**
 * Versioned Gemini API rate card for usage-derived cost estimation.
 *
 * Units: integer micro-dollars (1 USD = 1,000,000 micros).
 *
 * Sources (reviewed 2026-12-09):
 * - Nano Banana 2.1 pricing: https://aistudio.google.com/docs/pricing#gemini-nano-banana-2.1
 *   - Standard 2K image output: $0.0504 / image (50,400 micros; 2 candidates = $0.1008)
 * - Nano Banana 3 pricing: https://aistudio.google.com/docs/pricing#gemini-nano-banana-3
 *   - Standard 2K image output: $0.0504 / image (50,400 micros; 2 candidates = $0.1008)
 * - Gemini 3.8 Flash pricing: https://aistudio.google.com/docs/pricing#gemini-3.8-flash
 *   - Note: Revisit Gemini 3.8 Flash standard token rates when scheduled pricing changes take effect on 2027-01-01.
 * - Release changelog: https://aistudio.google.com/docs/changelog#10-06-2026
 */

export const RATE_CARD_VERSION = "2026-11-23";
export const RATE_CARD_EFFECTIVE_DATE = "2026-11-23";

export type ImageResolution = "1K" | "2K" | "4K";

export type ModelRate = {
  /** Micro-dollars per 1,000,000 input tokens. */
  inputPerMillionMicros: number;
  /** Micro-dollars per 1,000,000 output tokens. */
  outputPerMillionMicros: number;
  /** Micro-dollars per 1,000,000 thinking tokens. */
  thinkingPerMillionMicros: number;
  /** Optional micro-dollars per generated output image keyed by resolution. */
  imageOutputMicros?: Partial<Record<ImageResolution, number>>;
  /** Effective date (ISO YYYY-MM-DD) for this model entry. */
  effectiveDate: string;
  /** Pricing documentation source URL. */
  sourceUrl: string;
};

export const MODEL_RATE_CARD: Readonly<Record<string, ModelRate>> = {
  "gemini-nano-banana-2.1": {
    inputPerMillionMicros: 250_000, // $0.25 / 1M input tokens
    outputPerMillionMicros: 1_500_000, // $1.50 / 1M text output tokens
    thinkingPerMillionMicros: 1_500_000, // $1.50 / 1M thinking tokens
    imageOutputMicros: {
      "1K": 33_600, // $0.0336 / 1K image
      "2K": 50_400, // $0.0504 / 2K image (2 candidates = $0.1008)
      "4K": 100_800, // $0.1008 / 4K image
    },
    effectiveDate: RATE_CARD_EFFECTIVE_DATE,
    sourceUrl:
      "https://aistudio.google.com/docs/pricing#gemini-nano-banana-2.1",
  },
  "gemini-nano-banana-3": {
    inputPerMillionMicros: 1_500_000, // $1.50 / 1M input tokens
    outputPerMillionMicros: 7_500_000, // $7.50 / 1M text output tokens
    thinkingPerMillionMicros: 7_500_000, // $7.50 / 1M thinking tokens
    imageOutputMicros: {
      "1K": 33_600, // $0.0336 / 1K image
      "2K": 50_400, // $0.0504 / 2K image (2 candidates = $0.1008)
      "4K": 113_000, // $0.1130 / 4K image
    },
    effectiveDate: "2026-12-09",
    sourceUrl: "https://aistudio.google.com/docs/pricing#gemini-nano-banana-3",
  },
  "gemini-3.8-flash": {
    inputPerMillionMicros: 300_000, // $0.30 / 1M input tokens
    outputPerMillionMicros: 2_500_000, // $2.50 / 1M output tokens
    thinkingPerMillionMicros: 2_500_000, // $2.50 / 1M thinking tokens
    effectiveDate: RATE_CARD_EFFECTIVE_DATE,
    sourceUrl: "https://aistudio.google.com/docs/pricing#gemini-3.8-flash",
  },
};

export type UsageCostInput = {
  model: string | null | undefined;
  resolution?: string | null;
  imageCount?: number | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  thinkingTokens?: number | null;
};

const normalizeModelId = (model: string): string =>
  model.trim().replace(/^models\//, "");

/**
 * Look up a rate card entry by exact model ID or versioned snapshot prefix
 * (e.g. "gemini-3.8-flash-001" or "models/gemini-3.8-flash").
 */
export const resolveModelRate = (
  model: string | null | undefined
): ModelRate | null => {
  if (!model) return null;
  const normalized = normalizeModelId(model);
  if (!normalized) return null;
  const exact = MODEL_RATE_CARD[normalized];
  if (exact) return exact;
  for (const [key, rate] of Object.entries(MODEL_RATE_CARD)) {
    if (normalized.startsWith(`${key}-`)) {
      return rate;
    }
  }
  return null;
};

const isValidNonNegative = (
  value: number | null | undefined
): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/**
 * Calculate integer micro-dollar cost for a Gemini call from its rate card entry
 * and observed usage metadata. Returns `null` when the model is unknown or when
 * no billable usage data (neither tokens nor rated images) is present.
 */
export const calculateUsageCostMicros = (
  input: UsageCostInput
): number | null => {
  const rate = resolveModelRate(input.model);
  if (!rate) return null;

  const inputTokens = isValidNonNegative(input.inputTokens)
    ? input.inputTokens
    : null;
  const outputTokens = isValidNonNegative(input.outputTokens)
    ? input.outputTokens
    : null;
  const thinkingTokens = isValidNonNegative(input.thinkingTokens)
    ? input.thinkingTokens
    : null;

  const imageCount =
    isValidNonNegative(input.imageCount) && input.imageCount > 0
      ? Math.round(input.imageCount)
      : 0;
  const resolutionKey =
    input.resolution &&
    (input.resolution === "1K" ||
      input.resolution === "2K" ||
      input.resolution === "4K")
      ? input.resolution
      : null;
  const imageRate =
    resolutionKey && rate.imageOutputMicros
      ? rate.imageOutputMicros[resolutionKey]
      : undefined;
  const hasRatedImages = imageCount > 0 && typeof imageRate === "number";

  if (
    inputTokens === null &&
    outputTokens === null &&
    thinkingTokens === null &&
    !hasRatedImages
  ) {
    return null;
  }

  let totalMicros = 0;
  if (inputTokens !== null) {
    totalMicros += (inputTokens * rate.inputPerMillionMicros) / 1_000_000;
  }
  if (outputTokens !== null) {
    totalMicros += (outputTokens * rate.outputPerMillionMicros) / 1_000_000;
  }
  if (thinkingTokens !== null) {
    totalMicros += (thinkingTokens * rate.thinkingPerMillionMicros) / 1_000_000;
  }
  if (hasRatedImages) {
    totalMicros += imageCount * imageRate;
  }

  return Math.round(totalMicros);
};
