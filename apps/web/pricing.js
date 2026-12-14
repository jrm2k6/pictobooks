import {
  DEFAULT_LOCALE,
  currencyForLocale,
  formatPrice,
  normalizeLocale,
} from "@pictobook/shared/i18n";

export const BASE_INCLUDED_PAGES = 5;
export const MAX_BOOK_PAGES = 30;
export const BASE_PRICE_CENTS = 499; // $4.99 for up to 5 pages
export const EXTRA_PAGE_CENTS = 75; // $0.75 per extra page beyond 5

/**
 * Canonical book pricing formula (mirrors server source of truth for display).
 * Minimum charge is BASE_PRICE_CENTS even when pageCount < BASE_INCLUDED_PAGES.
 *
 * @param {number} pageCount
 * @param {{ baseIncludedPages?: number, basePriceCents?: number, extraPageCents?: number }} [options]
 * @returns {number}
 */
export function calculateBookPriceCents(
  pageCount,
  {
    baseIncludedPages = BASE_INCLUDED_PAGES,
    basePriceCents = BASE_PRICE_CENTS,
    extraPageCents = EXTRA_PAGE_CENTS,
  } = {}
) {
  const safeCount = Number.isFinite(pageCount) ? pageCount : 0;
  const extraPages = Math.max(0, safeCount - baseIncludedPages);
  return basePriceCents + extraPages * extraPageCents;
}

/**
 * Formats integer USD cents as "$X.XX".
 *
 * @param {number} cents
 * @returns {string}
 */
export function formatUsd(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * Formats integer cents in the currency and number format for the active locale
 * (`USD` / `$4.99` in English, `EUR` / `4,99 €` in French).
 *
 * @param {number} cents
 * @param {string} [locale]
 * @returns {string}
 */
export function formatBookPrice(cents, locale = DEFAULT_LOCALE) {
  const activeLocale = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  return formatPrice(cents, currencyForLocale(activeLocale), activeLocale);
}
