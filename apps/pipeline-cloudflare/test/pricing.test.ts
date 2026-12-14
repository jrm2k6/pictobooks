import { describe, expect, it } from "vitest";
import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
  MIN_PAID_REGENERATION_LIMIT,
  PAID_PAGES_PER_REGENERATION,
  PREVIEW_REGENERATION_LIMIT,
  calculateBookPriceCents,
  calculateRegenerationLimit,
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

  it("calculates regeneration limits before and after payment", () => {
    expect(PREVIEW_REGENERATION_LIMIT).toBe(1);
    expect(MIN_PAID_REGENERATION_LIMIT).toBe(3);
    expect(PAID_PAGES_PER_REGENERATION).toBe(5);

    expect(calculateRegenerationLimit(null)).toBe(1);
    expect(calculateRegenerationLimit(undefined)).toBe(1);
    expect(
      calculateRegenerationLimit({ status: "pending", paidPageCount: 25 })
    ).toBe(1);

    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 5 })
    ).toBe(3);
    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 15 })
    ).toBe(3);
    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 16 })
    ).toBe(4);
    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 20 })
    ).toBe(4);
    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 25 })
    ).toBe(5);
    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 30 })
    ).toBe(6);
  });
});
