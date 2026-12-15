import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GIFT_DRAFT_STORAGE_KEY,
  clampGiftPageCount,
  clearGiftDraft,
  isSafeCheckoutUrl,
  loadGiftDraft,
  resolveRedeemUrl,
  saveGiftDraft,
  toSafeRedirectPath,
  validateGiftForm,
} from "./gift-voucher-helpers.js";

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key),
  };
}

describe("gift-voucher-helpers", () => {
  it("clamps gift page counts into 5..30", () => {
    expect(clampGiftPageCount(1)).toBe(5);
    expect(clampGiftPageCount(5)).toBe(5);
    expect(clampGiftPageCount(15)).toBe(15);
    expect(clampGiftPageCount(42)).toBe(30);
    expect(clampGiftPageCount(Number.NaN)).toBe(10);
  });

  it("validates buyer name, page count, message length, and email delivery", () => {
    expect(
      validateGiftForm({
        pageCount: 15,
        currency: "usd",
        buyerName: "Grandma",
        recipientName: "Leo",
        giftMessage: "Happy birthday!",
        deliveryMode: "self",
        recipientEmail: "",
      })
    ).toEqual({});

    expect(
      validateGiftForm({
        pageCount: 10,
        currency: "eur",
        buyerName: "   ",
        recipientName: "",
        giftMessage: "",
        deliveryMode: "email",
        recipientEmail: "not-an-email",
      })
    ).toEqual({
      buyerName: "buyGift.validation.buyerNameRequired",
      recipientEmail: "buyGift.validation.recipientEmailInvalid",
    });

    expect(
      validateGiftForm({
        pageCount: 10,
        currency: "usd",
        buyerName: "Alex",
        recipientName: "",
        giftMessage: "x".repeat(501),
        deliveryMode: "email",
        recipientEmail: "",
      })
    ).toEqual({
      giftMessage: "buyGift.validation.messageTooLong",
      recipientEmail: "buyGift.validation.recipientEmailRequired",
    });
  });

  it("persists, restores, and clears drafts in sessionStorage", () => {
    const storage = createMemoryStorage();
    saveGiftDraft(
      {
        pageCount: 20,
        currency: "eur",
        buyerName: "Mamie",
        recipientName: "Chloé",
        giftMessage: "Joyeux anniversaire !",
        deliveryMode: "email",
        recipientEmail: "parents@example.com",
      },
      storage
    );

    expect(storage.getItem(GIFT_DRAFT_STORAGE_KEY)).toBeTruthy();
    expect(loadGiftDraft(storage)).toEqual({
      pageCount: 20,
      currency: "eur",
      buyerName: "Mamie",
      recipientName: "Chloé",
      giftMessage: "Joyeux anniversaire !",
      deliveryMode: "email",
      recipientEmail: "parents@example.com",
    });

    clearGiftDraft(storage);
    expect(loadGiftDraft(storage)).toBeNull();
  });

  it("resolves redeem URLs from voucher.redeemUrl or voucherToken", () => {
    expect(
      resolveRedeemUrl(
        { redeemUrl: "https://studio.pictobook.app/redeem/tok123" },
        "http://localhost:5173"
      )
    ).toBe("https://studio.pictobook.app/redeem/tok123");

    expect(
      resolveRedeemUrl(
        { voucherToken: "tok_abc" },
        "https://studio.pictobook.app/"
      )
    ).toBe("https://studio.pictobook.app/redeem/tok_abc");

    expect(
      resolveRedeemUrl({ voucherToken: null }, "https://studio.pictobook.app")
    ).toBeNull();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles SecurityError on sessionStorage access and corrupt JSON gracefully", () => {
    const throwingStorage = {
      getItem: () => {
        throw new DOMException("Blocked", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("Blocked", "SecurityError");
      },
      removeItem: () => {
        throw new DOMException("Blocked", "SecurityError");
      },
    };

    expect(() =>
      saveGiftDraft({ pageCount: 10 }, throwingStorage)
    ).not.toThrow();
    expect(loadGiftDraft(throwingStorage)).toBeNull();
    expect(() => clearGiftDraft(throwingStorage)).not.toThrow();

    const corruptStorage = createMemoryStorage();
    corruptStorage.setItem(GIFT_DRAFT_STORAGE_KEY, "{not-valid-json");
    expect(loadGiftDraft(corruptStorage)).toBeNull();

    // Simulate locked-down browser where reading window.sessionStorage throws SecurityError
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        get sessionStorage() {
          throw new DOMException("Blocked", "SecurityError");
        },
      },
    });
    try {
      expect(() => saveGiftDraft({ pageCount: 10 })).not.toThrow();
      expect(loadGiftDraft()).toBeNull();
      expect(() => clearGiftDraft()).not.toThrow();
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow,
      });
    }
  });

  it("only accepts safe relative redirect paths and blocks open-redirect bypasses", () => {
    expect(toSafeRedirectPath("/gift?resume=1")).toBe("/gift?resume=1");
    expect(toSafeRedirectPath("/gifts/voucher-1#card")).toBe(
      "/gifts/voucher-1#card"
    );
    expect(toSafeRedirectPath("//evil.example/phish")).toBeNull();
    expect(toSafeRedirectPath("/\\evil.com")).toBeNull();
    expect(toSafeRedirectPath("/\t/evil.com")).toBeNull();
    expect(toSafeRedirectPath("/\n/evil.com")).toBeNull();
    expect(toSafeRedirectPath("javascript:alert(1)")).toBeNull();
    expect(toSafeRedirectPath("https://evil.example")).toBeNull();
    expect(toSafeRedirectPath("")).toBeNull();
    expect(toSafeRedirectPath(undefined)).toBeNull();
  });

  it("validates checkout redirect URLs with isSafeCheckoutUrl", () => {
    expect(
      isSafeCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_123")
    ).toBe(true);
    expect(
      isSafeCheckoutUrl("http://127.0.0.1:8787/local-checkout/session-1")
    ).toBe(true);
    expect(
      isSafeCheckoutUrl("http://localhost:8787/local-checkout/session-1")
    ).toBe(true);
    expect(isSafeCheckoutUrl("http://evil.com/checkout")).toBe(false);
    expect(isSafeCheckoutUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeCheckoutUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false
    );
    expect(
      isSafeCheckoutUrl("https://user:pass@checkout.stripe.com/c/pay/cs")
    ).toBe(false);
    expect(isSafeCheckoutUrl("")).toBe(false);
    expect(isSafeCheckoutUrl(null)).toBe(false);
  });
});
