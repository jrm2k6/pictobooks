import type { CheckoutLocale } from "./pricing.js";

export const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 5 * 60;
// Digital Finished Artwork - downloaded - non subscription - with permanent rights
export const STRIPE_DIGITAL_ARTWORK_TAX_CODE = "txcd_10505001";

export type StripeCheckoutLineItem = {
  name: string;
  description?: string;
  unitAmountCents: number;
  quantity: number;
  currency: string;
  taxCode?: string;
};

export type CreateCheckoutSessionInput = {
  orderId: string;
  bookId: string;
  runId: string;
  userId: string;
  customerEmail?: string;
  isGift?: boolean;
  mode: "preview_only" | "full_book";
  lineItems: StripeCheckoutLineItem[];
  successUrl: string;
  cancelUrl: string;
  locale?: CheckoutLocale;
  idempotencyKey?: string;
  marketingConsent?: boolean;
  fbp?: string;
  fbc?: string;
  clientUserAgent?: string;
};

export type CreateGiftVoucherCheckoutSessionInput = {
  voucherId: string;
  buyerUserId: string;
  pageCount: number;
  customerEmail?: string;
  lineItems: StripeCheckoutLineItem[];
  successUrl: string;
  cancelUrl: string;
  locale?: CheckoutLocale;
  idempotencyKey?: string;
};

export type CreateCheckoutSessionResult = {
  sessionId: string;
  url: string;
};

export interface StripeClient {
  createCheckoutSession(
    input: CreateCheckoutSessionInput
  ): Promise<CreateCheckoutSessionResult>;
  createGiftVoucherCheckoutSession?(
    input: CreateGiftVoucherCheckoutSessionInput
  ): Promise<CreateCheckoutSessionResult>;
}

export type StripeWebhookEvent = {
  id?: string;
  type: string;
  data?: {
    object?: {
      id?: string;
      payment_intent?: string | { id?: string } | null;
      payment_status?: string;
      customer_email?: string | null;
      charge?: string | { id?: string } | null;
      refunded?: boolean;
      amount_refunded?: number;
      reason?: string;
      status?: string;
      metadata?: Record<string, string | undefined>;
      customer_details?: {
        email?: string | null;
        name?: string | null;
      } | null;
    };
  };
};

export class HttpStripeClient implements StripeClient {
  constructor(
    private readonly secretKey: string,
    private readonly fetchImpl: typeof fetch = (input, init) =>
      fetch(input, init),
    private readonly apiBase = "https://api.stripe.com"
  ) {}

  private appendLineItems(
    params: URLSearchParams,
    lineItems: StripeCheckoutLineItem[]
  ): void {
    lineItems.forEach((item, index) => {
      params.set(
        `line_items[${index}][price_data][currency]`,
        item.currency.toLowerCase()
      );
      params.set(
        `line_items[${index}][price_data][unit_amount]`,
        String(item.unitAmountCents)
      );
      params.set(
        `line_items[${index}][price_data][product_data][name]`,
        item.name
      );
      params.set(
        `line_items[${index}][price_data][product_data][tax_code]`,
        item.taxCode ?? STRIPE_DIGITAL_ARTWORK_TAX_CODE
      );
      if (item.description) {
        params.set(
          `line_items[${index}][price_data][product_data][description]`,
          item.description
        );
      }
      params.set(`line_items[${index}][quantity]`, String(item.quantity));
    });
  }

  private async postCheckoutSession(
    params: URLSearchParams,
    idempotencyKey?: string
  ): Promise<CreateCheckoutSessionResult> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    };
    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }

    const response = await this.fetchImpl(
      `${this.apiBase}/v1/checkout/sessions`,
      {
        method: "POST",
        headers,
        body: params.toString(),
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Stripe Checkout session creation failed (${response.status}): ${errorText.slice(0, 300)}`
      );
    }

    const body = (await response.json()) as { id?: unknown; url?: unknown };
    if (typeof body.id !== "string" || typeof body.url !== "string") {
      throw new Error("Stripe Checkout session response missing id or url");
    }

    return {
      sessionId: body.id,
      url: body.url,
    };
  }

  async createCheckoutSession(
    input: CreateCheckoutSessionInput
  ): Promise<CreateCheckoutSessionResult> {
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("managed_payments[enabled]", "true");
    params.set("allow_promotion_codes", "true");
    params.set("success_url", input.successUrl);
    params.set("cancel_url", input.cancelUrl);
    params.set("client_reference_id", input.orderId);
    if (input.customerEmail) {
      params.set("customer_email", input.customerEmail);
    }
    if (input.locale) {
      params.set("locale", input.locale);
    }
    params.set("metadata[orderId]", input.orderId);
    params.set("metadata[bookId]", input.bookId);
    params.set("metadata[runId]", input.runId);
    params.set("metadata[userId]", input.userId);
    params.set("metadata[mode]", input.mode);
    if (input.isGift) {
      params.set("metadata[isGift]", "true");
    }
    if (input.marketingConsent === true) {
      params.set("metadata[marketingConsent]", "true");
      if (input.fbp) {
        params.set("metadata[fbp]", input.fbp);
      }
      if (input.fbc) {
        params.set("metadata[fbc]", input.fbc);
      }
      if (input.clientUserAgent) {
        params.set("metadata[clientUserAgent]", input.clientUserAgent);
      }
    }

    this.appendLineItems(params, input.lineItems);
    return this.postCheckoutSession(params, input.idempotencyKey);
  }

  async createGiftVoucherCheckoutSession(
    input: CreateGiftVoucherCheckoutSessionInput
  ): Promise<CreateCheckoutSessionResult> {
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("managed_payments[enabled]", "true");
    params.set("allow_promotion_codes", "true");
    params.set("success_url", input.successUrl);
    params.set("cancel_url", input.cancelUrl);
    params.set("client_reference_id", input.voucherId);
    if (input.customerEmail) {
      params.set("customer_email", input.customerEmail);
    }
    if (input.locale) {
      params.set("locale", input.locale);
    }
    params.set("metadata[checkoutKind]", "gift_voucher");
    params.set("metadata[voucherId]", input.voucherId);
    params.set("metadata[buyerUserId]", input.buyerUserId);
    params.set("metadata[pageCount]", String(input.pageCount));
    params.set("payment_method_options[card][request_three_d_secure]", "any");

    this.appendLineItems(params, input.lineItems);
    return this.postCheckoutSession(params, input.idempotencyKey);
  }
}

const computeHmacSha256Hex = async (
  secret: string,
  payload: string
): Promise<string> => {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );
  return Array.from(new Uint8Array(signature), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
};

const constantTimeEqualHex = (left: string, right: string): boolean => {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
};

export const computeStripeWebhookSignature = async (
  rawBody: string,
  timestampSeconds: number,
  webhookSecret: string
): Promise<string> => {
  const digest = await computeHmacSha256Hex(
    webhookSecret,
    `${timestampSeconds}.${rawBody}`
  );
  return `t=${timestampSeconds},v1=${digest}`;
};

export const verifyStripeWebhookSignature = async (
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  toleranceSeconds: number = STRIPE_WEBHOOK_TOLERANCE_SECONDS
): Promise<boolean> => {
  if (!signatureHeader || !webhookSecret) return false;

  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const part of signatureHeader.split(",")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === "t") {
      if (!/^\d+$/.test(value)) return false;
      timestamp = Number(value);
    } else if (key === "v1" && /^[a-f0-9]{64}$/i.test(value)) {
      signatures.push(value.toLowerCase());
    }
  }

  if (
    timestamp === null ||
    !Number.isSafeInteger(timestamp) ||
    signatures.length === 0
  ) {
    return false;
  }

  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return false;
  }

  const expected = await computeHmacSha256Hex(
    webhookSecret,
    `${timestamp}.${rawBody}`
  );

  let matched = false;
  for (const candidate of signatures) {
    if (constantTimeEqualHex(candidate, expected)) {
      matched = true;
    }
  }
  return matched;
};
