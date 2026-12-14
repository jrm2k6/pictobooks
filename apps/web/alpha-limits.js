import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
} from "./pricing.js";

export const DEFAULT_PIPELINE_CONFIG = Object.freeze({
  minPhotosPerRun: BASE_INCLUDED_PAGES,
  maxPhotosPerRun: MAX_BOOK_PAGES,
  maxBooksPerUser: null,
  previewPageCount: BASE_INCLUDED_PAGES,
  basePriceCents: BASE_PRICE_CENTS,
  extraPageCents: EXTRA_PAGE_CENTS,
  printablePdfEnabled: false,
});

/**
 * Merge server pipeline config with safe fallback defaults.
 *
 * @param {Partial<{
 *   minPhotosPerRun: number,
 *   maxPhotosPerRun: number,
 *   maxBooksPerUser: number | null,
 *   previewPageCount: number,
 *   basePriceCents: number,
 *   extraPageCents: number,
 *   printablePdfEnabled: boolean,
 * }> | null | undefined} data
 */
export function normalizePipelineConfig(data) {
  if (!data || typeof data !== "object") {
    return { ...DEFAULT_PIPELINE_CONFIG };
  }

  const minPhotosPerRun =
    typeof data.minPhotosPerRun === "number" &&
    Number.isInteger(data.minPhotosPerRun) &&
    data.minPhotosPerRun > 0
      ? data.minPhotosPerRun
      : DEFAULT_PIPELINE_CONFIG.minPhotosPerRun;

  const maxPhotosPerRun =
    typeof data.maxPhotosPerRun === "number" &&
    Number.isInteger(data.maxPhotosPerRun) &&
    data.maxPhotosPerRun >= minPhotosPerRun
      ? data.maxPhotosPerRun
      : Math.max(minPhotosPerRun, DEFAULT_PIPELINE_CONFIG.maxPhotosPerRun);

  const maxBooksPerUser =
    typeof data.maxBooksPerUser === "number" &&
    Number.isInteger(data.maxBooksPerUser) &&
    data.maxBooksPerUser > 0
      ? data.maxBooksPerUser
      : null;

  const previewPageCount =
    typeof data.previewPageCount === "number" &&
    Number.isInteger(data.previewPageCount) &&
    data.previewPageCount > 0
      ? data.previewPageCount
      : DEFAULT_PIPELINE_CONFIG.previewPageCount;

  const basePriceCents =
    typeof data.basePriceCents === "number" &&
    Number.isInteger(data.basePriceCents) &&
    data.basePriceCents >= 0
      ? data.basePriceCents
      : DEFAULT_PIPELINE_CONFIG.basePriceCents;

  const extraPageCents =
    typeof data.extraPageCents === "number" &&
    Number.isInteger(data.extraPageCents) &&
    data.extraPageCents >= 0
      ? data.extraPageCents
      : DEFAULT_PIPELINE_CONFIG.extraPageCents;

  const printablePdfEnabled = data.printablePdfEnabled === true;

  return {
    minPhotosPerRun,
    maxPhotosPerRun,
    maxBooksPerUser,
    previewPageCount,
    basePriceCents,
    extraPageCents,
    printablePdfEnabled,
  };
}

/**
 * Determine whether the user has reached their unpaid book cap.
 * Cancelled books and paid books do not count toward the limit.
 *
 * @param {Array<{ status?: string, order?: { status?: string } | null }> | null | undefined} books
 * @param {number | null | undefined} maxBooksPerUser
 * @returns {boolean}
 */
export function hasReachedBookLimit(books, maxBooksPerUser) {
  if (
    typeof maxBooksPerUser !== "number" ||
    !Number.isFinite(maxBooksPerUser) ||
    maxBooksPerUser <= 0
  ) {
    return false;
  }
  if (!Array.isArray(books)) {
    return false;
  }
  const activeCount = books.filter(
    book => book?.status !== "cancelled" && book?.order?.status !== "paid"
  ).length;
  return activeCount >= maxBooksPerUser;
}

/**
 * Map API error codes to parent-friendly copy.
 *
 * @param {{ code?: string, message?: string } | null | undefined} error
 * @param {object} [opts]
 * @param {number} [opts.minPhotosPerRun]
 * @param {number} [opts.maxPhotosPerRun]
 * @param {string} [opts.fallback]
 * @returns {string}
 */
export function formatApiError(
  error,
  {
    minPhotosPerRun = DEFAULT_PIPELINE_CONFIG.minPhotosPerRun,
    maxPhotosPerRun = DEFAULT_PIPELINE_CONFIG.maxPhotosPerRun,
    fallback,
    t,
  } = {}
) {
  const defaultFallback =
    typeof t === "function"
      ? t("errors.generic")
      : "Something went wrong. Please try again.";
  const effectiveFallback = fallback ?? defaultFallback;

  if (error?.code === "alpha_access_required") {
    return typeof t === "function"
      ? t("errors.alphaAccessRequired")
      : "Pictobook is currently in invite-only alpha. Contact us if you received an invite.";
  }
  if (error?.code === "book_limit_reached") {
    return typeof t === "function"
      ? t("errors.bookLimitReached")
      : "You've already created your free alpha book.";
  }
  if (error?.code === "invalid_photo_count") {
    return typeof t === "function"
      ? t("errors.invalidPhotoCount", {
          min: minPhotosPerRun,
          max: maxPhotosPerRun,
        })
      : `Please choose between ${minPhotosPerRun} and ${maxPhotosPerRun} photos.`;
  }
  return error?.message ?? effectiveFallback;
}

/**
 * Subtle header note shown on the bookshelf when the alpha book cap is reached.
 *
 * @param {number | null | undefined} maxBooksPerUser
 * @param {(key: string, options?: object) => string} [t]
 * @returns {string}
 */
export function formatBookLimitNote(maxBooksPerUser, t) {
  if (typeof t === "function") {
    return t("books.limitNote", { count: maxBooksPerUser });
  }
  if (maxBooksPerUser === 1) {
    return "Alpha includes 1 free book — open yours below";
  }
  return `Alpha includes ${maxBooksPerUser} free books — open yours below`;
}
