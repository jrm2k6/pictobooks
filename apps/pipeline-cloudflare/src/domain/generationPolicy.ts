export const DEFAULT_INITIAL_CANDIDATE_COUNT = 2;
export const MIN_INITIAL_CANDIDATE_COUNT = 1;
export const MAX_INITIAL_CANDIDATE_COUNT = 3;
export const REPAIR_CANDIDATE_COUNT = 2;
export const MAX_REPAIR_ROUNDS = 2;

export const DEFAULT_PAGE_CONCURRENCY = 3;
export const MIN_PAGE_CONCURRENCY = 1;
export const MAX_PAGE_CONCURRENCY = 4;

export const resolvePageConcurrency = (
  value: string | number | undefined
): number => {
  if (value === undefined) return DEFAULT_PAGE_CONCURRENCY;
  const parsed =
    typeof value === "number"
      ? value
      : /^-?\d+$/.test(value.trim())
        ? Number(value.trim())
        : Number.NaN;
  if (!Number.isSafeInteger(parsed)) return DEFAULT_PAGE_CONCURRENCY;
  return Math.min(MAX_PAGE_CONCURRENCY, Math.max(MIN_PAGE_CONCURRENCY, parsed));
};

export const maximumCandidateCount = (initialCandidateCount: number): number =>
  initialCandidateCount + REPAIR_CANDIDATE_COUNT * MAX_REPAIR_ROUNDS;

export const maximumPageCostMicros = (
  initialCandidateCount: number,
  candidateCostMicros: number,
  styleJudgeCostMicros: number
): number =>
  maximumCandidateCount(initialCandidateCount) *
  (candidateCostMicros + styleJudgeCostMicros);
