import { describe, expect, it } from "vitest";
import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
  calculateBookPriceCents,
  calculateRegenerationLimit,
  formatBookPrice,
  formatUsd,
} from "./pricing.js";

describe("pricing constants", () => {
  it("matches the locked Christmas launch pricing contract", () => {
    expect(BASE_INCLUDED_PAGES).toBe(5);
    expect(MAX_BOOK_PAGES).toBe(30);
    expect(BASE_PRICE_CENTS).toBe(499);
    expect(EXTRA_PAGE_CENTS).toBe(75);
  });
});

describe("calculateBookPriceCents", () => {
  it.each([
    [1, 499, "$4.99"],
    [4, 499, "$4.99"],
    [5, 499, "$4.99"],
    [6, 574, "$5.74"],
    [10, 874, "$8.74"],
    [12, 1024, "$10.24"],
    [15, 1249, "$12.49"],
    [20, 1624, "$16.24"],
    [30, 2374, "$23.74"],
  ])(
    "prices %i pages at %i cents (%s)",
    (pages, expectedCents, expectedUsd) => {
      const cents = calculateBookPriceCents(pages);
      expect(cents).toBe(expectedCents);
      expect(formatUsd(cents)).toBe(expectedUsd);
    }
  );

  it("supports custom server-driven pricing overrides", () => {
    expect(
      calculateBookPriceCents(10, {
        baseIncludedPages: 5,
        basePriceCents: 599,
        extraPageCents: 100,
      })
    ).toBe(1099);
  });
});

describe("formatUsd", () => {
  it("formats cents with two decimal places", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(75)).toBe("$0.75");
    expect(formatUsd(499)).toBe("$4.99");
    expect(formatUsd(2374)).toBe("$23.74");
  });
});

describe("formatBookPrice", () => {
  it("formats USD in English and EUR in French", () => {
    expect(formatBookPrice(499, "en")).toBe("$4.99");
    expect(formatBookPrice(75, "en")).toBe("$0.75");
    expect(formatBookPrice(499, "fr")).toBe("4,99 €");
    expect(formatBookPrice(75, "fr")).toBe("0,75 €");
  });
});

describe("calculateRegenerationLimit", () => {
  it("grants 1 preview regeneration before payment and scales with paid pages after payment", () => {
    expect(calculateRegenerationLimit(null)).toBe(1);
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
      calculateRegenerationLimit({ status: "paid", paidPageCount: 25 })
    ).toBe(5);
    expect(
      calculateRegenerationLimit({ status: "paid", paidPageCount: 30 })
    ).toBe(6);
  });
});
