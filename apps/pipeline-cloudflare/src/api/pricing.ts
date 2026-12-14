export const BASE_INCLUDED_PAGES = 5;
export const MAX_BOOK_PAGES = 30;
export const BASE_PRICE_CENTS = 499; // $4.99 / €4.99 for up to 5 pages
export const EXTRA_PAGE_CENTS = 75; // $0.75 / €0.75 per page beyond 5
export const PREVIEW_REGENERATION_LIMIT = 1;
export const MIN_PAID_REGENERATION_LIMIT = 3;
export const PAID_PAGES_PER_REGENERATION = 5;

export const SUPPORTED_CHECKOUT_CURRENCIES = ["usd", "eur"] as const;
export type CheckoutCurrency = (typeof SUPPORTED_CHECKOUT_CURRENCIES)[number];
export const DEFAULT_CHECKOUT_CURRENCY: CheckoutCurrency = "usd";

export const SUPPORTED_CHECKOUT_LOCALES = ["en", "fr"] as const;
export type CheckoutLocale = (typeof SUPPORTED_CHECKOUT_LOCALES)[number];
export const DEFAULT_CHECKOUT_LOCALE: CheckoutLocale = "en";

export function normalizeCheckoutCurrency(
  input: unknown
): CheckoutCurrency | null {
  if (typeof input !== "string") return null;
  const normalized = input.trim().toLowerCase();
  if (normalized === "usd" || normalized === "eur") {
    return normalized;
  }
  return null;
}

export function normalizeCheckoutLocale(input: unknown): CheckoutLocale | null {
  if (typeof input !== "string") return null;
  const normalized = input.trim().toLowerCase();
  if (normalized === "en" || normalized === "fr") {
    return normalized;
  }
  return null;
}

export function calculateBookPriceCents(pageCount: number): number {
  const extraPages = Math.max(0, pageCount - BASE_INCLUDED_PAGES);
  return BASE_PRICE_CENTS + extraPages * EXTRA_PAGE_CENTS;
}

export function calculateRegenerationLimit(
  order:
    | { status?: string | null; paidPageCount?: number | null }
    | null
    | undefined
): number {
  if (order?.status !== "paid") {
    return PREVIEW_REGENERATION_LIMIT;
  }
  const paidPages =
    typeof order.paidPageCount === "number" &&
    Number.isFinite(order.paidPageCount) &&
    order.paidPageCount > 0
      ? order.paidPageCount
      : BASE_INCLUDED_PAGES;
  return Math.max(
    MIN_PAID_REGENERATION_LIMIT,
    Math.ceil(paidPages / PAID_PAGES_PER_REGENERATION)
  );
}
