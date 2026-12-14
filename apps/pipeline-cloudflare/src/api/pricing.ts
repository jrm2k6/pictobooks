export const BASE_INCLUDED_PAGES = 5;
export const MAX_BOOK_PAGES = 30;
export const BASE_PRICE_CENTS = 499; // $4.99 for up to 5 pages
export const EXTRA_PAGE_CENTS = 75; // $0.75 per page beyond 5
export const PREVIEW_REGENERATION_LIMIT = 1;
export const MIN_PAID_REGENERATION_LIMIT = 3;
export const PAID_PAGES_PER_REGENERATION = 5;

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
