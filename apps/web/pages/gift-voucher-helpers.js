import { formatPrice } from "@pictobook/shared/i18n";
import { BASE_INCLUDED_PAGES, MAX_BOOK_PAGES } from "../pricing.js";

export const GIFT_DRAFT_STORAGE_KEY = "pictobook_gift_draft";
export const GIFT_QUICK_TIERS = [5, 10, 15, 20, 30];
export const GIFT_NAME_MAX = 80;
export const GIFT_MESSAGE_MAX = 500;
export const GIFT_EMAIL_MAX = 254;
export const GIFT_RESEND_MAX = 3;

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Clamp a page count into the supported 5..30 range.
 *
 * @param {number} value
 * @returns {number}
 */
export function clampGiftPageCount(value) {
  const numeric = Math.round(Number(value));
  if (!Number.isFinite(numeric)) return 10;
  return Math.min(MAX_BOOK_PAGES, Math.max(BASE_INCLUDED_PAGES, numeric));
}

/**
 * Format integer cents in a specific currency ("usd" | "eur") and locale ("en" | "fr").
 *
 * @param {number} cents
 * @param {string} currency
 * @param {string} locale
 * @returns {string}
 */
export function formatVoucherPrice(cents, currency, locale) {
  const code = (currency || "usd").toUpperCase();
  return formatPrice(cents, code, locale);
}

/**
 * Format an ISO timestamp for display in the active locale.
 *
 * @param {string | null | undefined} isoString
 * @param {string} locale
 * @param {{ includeTime?: boolean }} [options]
 * @returns {string | null}
 */
export function formatVoucherDate(
  isoString,
  locale,
  { includeTime = false } = {}
) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

/**
 * Resolve a shareable redeem URL for a buyer voucher object.
 *
 * @param {{ redeemUrl?: string | null, voucherToken?: string | null } | null | undefined} voucher
 * @param {string} [origin]
 * @returns {string | null}
 */
export function resolveRedeemUrl(
  voucher,
  origin = typeof window !== "undefined" ? window.location.origin : ""
) {
  if (!voucher) return null;
  if (voucher.redeemUrl) return voucher.redeemUrl;
  if (voucher.voucherToken && origin) {
    return `${origin.replace(/\/+$/, "")}/redeem/${encodeURIComponent(voucher.voucherToken)}`;
  }
  return null;
}

/**
 * Client-side validation for the `/gift` configurator form.
 * Returns a map of field error keys (i18n keys under `buyGift.validation.*`)
 * or an empty object when valid.
 *
 * @param {{
 *   pageCount: number,
 *   currency: string,
 *   buyerName: string,
 *   recipientName: string,
 *   giftMessage: string,
 *   deliveryMode: "self" | "email",
 *   recipientEmail: string,
 * }} form
 * @returns {Record<string, string>}
 */
export function validateGiftForm(form) {
  const errors = {};
  const pages = Number(form.pageCount);
  if (
    !Number.isInteger(pages) ||
    pages < BASE_INCLUDED_PAGES ||
    pages > MAX_BOOK_PAGES
  ) {
    errors.pageCount = "buyGift.validation.invalidPageCount";
  }

  if (form.currency !== "usd" && form.currency !== "eur") {
    errors.currency = "buyGift.validation.invalidCurrency";
  }

  const trimmedBuyer = (form.buyerName ?? "").trim();
  if (!trimmedBuyer) {
    errors.buyerName = "buyGift.validation.buyerNameRequired";
  } else if (trimmedBuyer.length > GIFT_NAME_MAX) {
    errors.buyerName = "buyGift.validation.nameTooLong";
  }

  const trimmedRecipient = (form.recipientName ?? "").trim();
  if (trimmedRecipient.length > GIFT_NAME_MAX) {
    errors.recipientName = "buyGift.validation.nameTooLong";
  }

  const trimmedMessage = (form.giftMessage ?? "").trim();
  if (trimmedMessage.length > GIFT_MESSAGE_MAX) {
    errors.giftMessage = "buyGift.validation.messageTooLong";
  }

  if (form.deliveryMode === "email") {
    const trimmedEmail = (form.recipientEmail ?? "").trim();
    if (!trimmedEmail) {
      errors.recipientEmail = "buyGift.validation.recipientEmailRequired";
    } else if (
      trimmedEmail.length > GIFT_EMAIL_MAX ||
      !SIMPLE_EMAIL_RE.test(trimmedEmail)
    ) {
      errors.recipientEmail = "buyGift.validation.recipientEmailInvalid";
    }
  }

  return errors;
}

function getDefaultSessionStorage() {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Persist a `/gift` configurator draft to sessionStorage before auth redirect.
 *
 * @param {object} draft
 * @param {Storage | null} [storage]
 */
export function saveGiftDraft(draft, storage) {
  const target = storage === undefined ? getDefaultSessionStorage() : storage;
  if (!target) return;
  try {
    target.setItem(GIFT_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota/privacy-mode failures
  }
}

/**
 * Load a previously saved `/gift` configurator draft from sessionStorage.
 *
 * @param {Storage | null} [storage]
 * @returns {object | null}
 */
export function loadGiftDraft(storage) {
  const target = storage === undefined ? getDefaultSessionStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(GIFT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      pageCount: clampGiftPageCount(parsed.pageCount),
      currency:
        parsed.currency === "eur" || parsed.currency === "usd"
          ? parsed.currency
          : null,
      buyerName: typeof parsed.buyerName === "string" ? parsed.buyerName : "",
      recipientName:
        typeof parsed.recipientName === "string" ? parsed.recipientName : "",
      giftMessage:
        typeof parsed.giftMessage === "string" ? parsed.giftMessage : "",
      deliveryMode: parsed.deliveryMode === "email" ? "email" : "self",
      recipientEmail:
        typeof parsed.recipientEmail === "string" ? parsed.recipientEmail : "",
    };
  } catch {
    return null;
  }
}

/**
 * Clear any persisted `/gift` draft from sessionStorage.
 *
 * @param {Storage | null} [storage]
 */
export function clearGiftDraft(storage) {
  const target = storage === undefined ? getDefaultSessionStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(GIFT_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

const UNSAFE_REDIRECT_CHARS_RE = /[\\\u0000-\u001f\u007f]/;
const REDIRECT_SENTINEL_ORIGIN = "https://pictobook.invalid";

/**
 * Sanitize a `redirect_url` query parameter so only safe same-origin relative
 * paths (starting with `/` and not `//`, with no backslashes or control chars)
 * are accepted for post-auth redirects.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function toSafeRedirectPath(value) {
  if (typeof value !== "string") return null;
  if (UNSAFE_REDIRECT_CHARS_RE.test(value)) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, REDIRECT_SENTINEL_ORIGIN);
    if (
      parsed.origin !== REDIRECT_SENTINEL_ORIGIN ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/**
 * Validate a checkout redirect URL returned by the API before navigating.
 * Allows `https:` URLs and loopback `http:` (`127.0.0.1` / `localhost`) only.
 *
 * @param {unknown} url
 * @returns {boolean}
 */
export function isSafeCheckoutUrl(url) {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url);
    if (parsed.username !== "" || parsed.password !== "") return false;
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
