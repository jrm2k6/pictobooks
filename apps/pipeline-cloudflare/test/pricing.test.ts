import { describe, expect, it } from "vitest";
import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
  calculateBookPriceCents,
} from "../src/api/pricing.js";

describe("canonical book pricing", () => {
  it("exports the canonical pricing constants", () => {
    expect(BASE_INCLUDED_PAGES).toBe(5);
    expect(MAX_BOOK_PAGES).toBe(30);
    expect(BASE_PRICE_CENTS).toBe(499);
    expect(EXTRA_PAGE_CENTS).toBe(75);
  });

  it("calculates prices accurately across preview and full-book page counts", () => {
    expect(calculateBookPriceCents(1)).toBe(499);
    expect(calculateBookPriceCents(4)).toBe(499);
    expect(calculateBookPriceCents(5)).toBe(499);
    expect(calculateBookPriceCents(6)).toBe(574);
    expect(calculateBookPriceCents(10)).toBe(874);
    expect(calculateBookPriceCents(12)).toBe(1024);
    expect(calculateBookPriceCents(20)).toBe(1624);
    expect(calculateBookPriceCents(30)).toBe(2374);
  });
});
