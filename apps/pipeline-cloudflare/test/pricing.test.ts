import { describe, expect, it } from "vitest";
import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  DEFAULT_CHECKOUT_CURRENCY,
  DEFAULT_CHECKOUT_LOCALE,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
  MIN_PAID_REGENERATION_LIMIT,
  PAID_PAGES_PER_REGENERATION,
  PREVIEW_REGENERATION_LIMIT,
  SUPPORTED_CHECKOUT_CURRENCIES,
  SUPPORTED_CHECKOUT_LOCALES,
  calculateBookPriceCents,
  calculateRegenerationLimit,
  normalizeCheckoutCurrency,
  normalizeCheckoutLocale,
} from "../src/api/pricing.js";

describe("canonical book pricing", () => {
  it("exports the canonical pricing constants", () => {
    expect(BASE_INCLUDED_PAGES).toBe(5);
    expect(MAX_BOOK_PAGES).toBe(30);
    expect(BASE_PRICE_CENTS).toBe(499);
    expect(EXTRA_PAGE_CENTS).toBe(75);
    expect(SUPPORTED_CHECKOUT_CURRENCIES).toEqual(["usd", "eur"]);
    expect(DEFAULT_CHECKOUT_CURRENCY).toBe("usd");
    expect(SUPPORTED_CHECKOUT_LOCALES).toEqual(["en", "fr"]);
    expect(DEFAULT_CHECKOUT_LOCALE).toBe("en");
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

  it("normalizes supported checkout currencies case-insensitively and rejects invalid values", () => {
    expect(normalizeCheckoutCurrency("usd")).toBe("usd");
    expect(normalizeCheckoutCurrency("USD")).toBe("usd");
    expect(normalizeCheckoutCurrency(" eur ")).toBe("eur");
    expect(normalizeCheckoutCurrency("EUR")).toBe("eur");
    expect(normalizeCheckoutCurrency("gbp")).toBeNull();
    expect(normalizeCheckoutCurrency("")).toBeNull();
    expect(normalizeCheckoutCurrency(null)).toBeNull();
    expect(normalizeCheckoutCurrency(123)).toBeNull();
  });

  it("normalizes supported checkout locales case-insensitively and rejects invalid values", () => {
    expect(normalizeCheckoutLocale("en")).toBe("en");
    expect(normalizeCheckoutLocale("EN")).toBe("en");
    expect(normalizeCheckoutLocale(" fr ")).toBe("fr");
    expect(normalizeCheckoutLocale("FR")).toBe("fr");
    expect(normalizeCheckoutLocale("de")).toBeNull();
    expect(normalizeCheckoutLocale("fr-FR")).toBeNull();
    expect(normalizeCheckoutLocale("")).toBeNull();
    expect(normalizeCheckoutLocale(undefined)).toBeNull();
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
