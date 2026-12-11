export const BASE_INCLUDED_PAGES = 5;
export const MAX_BOOK_PAGES = 30;
export const BASE_PRICE_CENTS = 499; // $4.99 for up to 5 pages
export const EXTRA_PAGE_CENTS = 75; // $0.75 per page beyond 5

export function calculateBookPriceCents(pageCount: number): number {
  const extraPages = Math.max(0, pageCount - BASE_INCLUDED_PAGES);
  return BASE_PRICE_CENTS + extraPages * EXTRA_PAGE_CENTS;
}
