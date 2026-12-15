import { BASE_INCLUDED_PAGES, MAX_BOOK_PAGES } from "./pricing.js";

export const MIN_GIFT_VOUCHER_PAGES = BASE_INCLUDED_PAGES;
export const MAX_GIFT_VOUCHER_PAGES = MAX_BOOK_PAGES;
export const GIFT_VOUCHER_CHECKOUT_RATE_LIMIT_MAX = 5;
export const GIFT_VOUCHER_CHECKOUT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export const VOUCHER_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const VOUCHER_CODE_CHARS_RE = /^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{8}$/;
const VOUCHER_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const GIFT_VOUCHER_STATUSES = [
  "pending_payment",
  "active",
  "claimed",
  "redeemed",
  "expired",
  "refunded",
  "disputed",
] as const;

export type GiftVoucherStatus = (typeof GIFT_VOUCHER_STATUSES)[number];

export type VoucherLookup =
  | { kind: "code"; normalizedCode: string }
  | { kind: "token"; token: string };

const bytesToBase64Url = (bytes: Uint8Array): string => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
};

/**
 * Generates a high-entropy URL-safe voucher token (24 random bytes -> 32 base64url chars).
 */
export const generateVoucherToken = (byteLength = 24): string => {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
};

/**
 * Generates a human-readable voucher code `PICTO-XXXX-XXXX` using an unambiguous
 * 30-character Crockford-style alphabet with rejection sampling to avoid modulo bias.
 */
export const generateVoucherCode = (): string => {
  const alphabetLength = VOUCHER_CODE_ALPHABET.length; // 30
  const maxValidByte = 256 - (256 % alphabetLength); // 240
  const chars: string[] = [];
  const pool = new Uint8Array(16);

  while (chars.length < 8) {
    crypto.getRandomValues(pool);
    for (let i = 0; i < pool.length && chars.length < 8; i += 1) {
      const byte = pool[i]!;
      if (byte < maxValidByte) {
        chars.push(VOUCHER_CODE_ALPHABET[byte % alphabetLength]!);
      }
    }
  }

  return `PICTO-${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}`;
};

/**
 * Normalizes a human-entered voucher code (case-insensitive, ignoring spaces/hyphens,
 * with or without the leading `PICTO` prefix) into canonical `PICTO-XXXX-XXXX` format.
 * Returns null if the input does not match a valid voucher code.
 */
export const normalizeVoucherCode = (input: string): string | null => {
  const stripped = input
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
  if (!stripped) return null;

  const body = stripped.startsWith("PICTO") ? stripped.slice(5) : stripped;
  if (!VOUCHER_CODE_CHARS_RE.test(body)) {
    return null;
  }
  return `PICTO-${body.slice(0, 4)}-${body.slice(4, 8)}`;
};

/**
 * Classifies a path parameter as either a normalized `PICTO-XXXX-XXXX` code
 * or a high-entropy URL token. Returns null for invalid inputs.
 */
export const normalizeVoucherLookup = (input: string): VoucherLookup | null => {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 128) return null;

  const normalizedCode = normalizeVoucherCode(trimmed);
  if (normalizedCode) {
    return { kind: "code", normalizedCode };
  }

  if (VOUCHER_TOKEN_RE.test(trimmed)) {
    return { kind: "token", token: trimmed };
  }

  return null;
};

export const validateGiftVoucherPageCount = (input: unknown): number | null => {
  if (
    typeof input !== "number" ||
    !Number.isInteger(input) ||
    input < MIN_GIFT_VOUCHER_PAGES ||
    input > MAX_GIFT_VOUCHER_PAGES
  ) {
    return null;
  }
  return input;
};

/**
 * Returns:
 * - `null` if omitted/null/blank
 * - trimmed string if valid
 * - `undefined` if wrong type or exceeds maxLength
 */
export const validateOptionalGiftText = (
  input: unknown,
  maxLength: number
): string | null | undefined => {
  if (input === undefined || input === null) return null;
  if (typeof input !== "string") return undefined;
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > maxLength) return undefined;
  return trimmed;
};

export const validateOptionalGiftEmail = (
  input: unknown
): string | null | undefined => {
  if (input === undefined || input === null) return null;
  if (typeof input !== "string") return undefined;
  const trimmed = input.trim().toLowerCase();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 254 || !SIMPLE_EMAIL_RE.test(trimmed)) {
    return undefined;
  }
  return trimmed;
};
