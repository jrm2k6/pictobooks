import { describe, expect, it } from "vitest";
import {
  HttpStripeClient,
  computeStripeWebhookSignature,
  verifyStripeWebhookSignature,
} from "../src/api/stripe.js";

describe("Stripe webhook signature verification", () => {
  const secret = "whsec_test_signing_secret_12345";
  const payload = JSON.stringify({
    id: "evt_123",
    type: "checkout.session.completed",
    data: { object: { id: "cs_test_123" } },
  });
  const nowSeconds = 1_765_000_000;

  it("accepts a valid HMAC-SHA256 signature within tolerance", async () => {
    const header = await computeStripeWebhookSignature(
      payload,
      nowSeconds - 30,
      secret
    );
    expect(
      await verifyStripeWebhookSignature(payload, header, secret, nowSeconds)
    ).toBe(true);
  });

  it("accepts a valid v1 signature alongside rotated signatures", async () => {
    const valid = await computeStripeWebhookSignature(
      payload,
      nowSeconds,
      secret
    );
    const v1 = valid.split(",")[1]!;
    const header = `t=${nowSeconds},v1=${"0".repeat(64)},${v1}`;
    expect(
      await verifyStripeWebhookSignature(payload, header, secret, nowSeconds)
    ).toBe(true);
  });

  it("rejects a tampered payload or wrong secret", async () => {
    const header = await computeStripeWebhookSignature(
      payload,
      nowSeconds,
      secret
    );
    expect(
      await verifyStripeWebhookSignature(
        `${payload} `,
        header,
        secret,
        nowSeconds
      )
    ).toBe(false);
    expect(
      await verifyStripeWebhookSignature(
        payload,
        header,
        "whsec_wrong",
        nowSeconds
      )
    ).toBe(false);
  });

  it("rejects expired or far-future timestamps outside 5-minute tolerance", async () => {
    const expired = await computeStripeWebhookSignature(
      payload,
      nowSeconds - 301,
      secret
    );
    expect(
      await verifyStripeWebhookSignature(payload, expired, secret, nowSeconds)
    ).toBe(false);

    const future = await computeStripeWebhookSignature(
      payload,
      nowSeconds + 301,
      secret
    );
    expect(
      await verifyStripeWebhookSignature(payload, future, secret, nowSeconds)
    ).toBe(false);
  });

  it("rejects missing or malformed signature headers", async () => {
    expect(
      await verifyStripeWebhookSignature(payload, null, secret, nowSeconds)
    ).toBe(false);
    expect(
      await verifyStripeWebhookSignature(
        payload,
        "t=notanumber,v1=abc",
        secret,
        nowSeconds
      )
    ).toBe(false);
    expect(
      await verifyStripeWebhookSignature(
        payload,
        `t=${nowSeconds}`,
        secret,
        nowSeconds
      )
    ).toBe(false);
  });
});

describe("HttpStripeClient", () => {
  it("creates a Stripe Checkout Session via form-urlencoded POST", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return Response.json({
        id: "cs_test_session_001",
        url: "https://checkout.stripe.com/c/pay/cs_test_session_001",
      });
    };

    const client = new HttpStripeClient("sk_test_123", mockFetch);
    const result = await client.createCheckoutSession({
      orderId: "order-abc",
      bookId: "book-1",
      runId: "run-1",
      userId: "user-1",
      customerEmail: "parent@example.com",
      mode: "full_book",
      lineItems: [
        {
          name: "Pictobook Printable Coloring Book (5 pages)",
          unitAmountCents: 499,
          quantity: 1,
          currency: "usd",
        },
        {
          name: "Additional Coloring Pages",
          unitAmountCents: 75,
          quantity: 7,
          currency: "usd",
        },
      ],
      successUrl: "https://studio.pictobook.app/success",
      cancelUrl: "https://studio.pictobook.app/cancel",
      idempotencyKey: "order-abc",
    });

    expect(result).toEqual({
      sessionId: "cs_test_session_001",
      url: "https://checkout.stripe.com/c/pay/cs_test_session_001",
    });
    expect(capturedUrl).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(capturedInit?.method).toBe("POST");
    const headers = capturedInit?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer sk_test_123");
    expect(headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(headers["Idempotency-Key"]).toBe("order-abc");
    const params = new URLSearchParams(String(capturedInit?.body));
    expect(params.get("mode")).toBe("payment");
    expect(params.get("managed_payments[enabled]")).toBe("true");
    expect(params.get("allow_promotion_codes")).toBe("true");
    expect(params.get("customer_email")).toBe("parent@example.com");
    expect(params.get("metadata[orderId]")).toBe("order-abc");
    expect(params.get("line_items[0][price_data][unit_amount]")).toBe("499");
    expect(
      params.get("line_items[0][price_data][product_data][tax_code]")
    ).toBe("txcd_10505001");
    expect(params.get("line_items[0][quantity]")).toBe("1");
    expect(params.get("line_items[1][price_data][unit_amount]")).toBe("75");
    expect(
      params.get("line_items[1][price_data][product_data][tax_code]")
    ).toBe("txcd_10505001");
    expect(params.get("line_items[1][quantity]")).toBe("7");
    expect(params.get("locale")).toBeNull();
  });

  it("sends locale and EUR line items when creating a localized French Checkout Session", async () => {
    let capturedBody = "";
    const mockFetch: typeof fetch = async (_input, init) => {
      capturedBody = String(init?.body ?? "");
      return Response.json({
        id: "cs_test_session_fr",
        url: "https://checkout.stripe.com/c/pay/cs_test_session_fr",
      });
    };

    const client = new HttpStripeClient("sk_test_123", mockFetch);
    await client.createCheckoutSession({
      orderId: "order-fr",
      bookId: "book-1",
      runId: "run-1",
      userId: "user-1",
      mode: "full_book",
      locale: "fr",
      lineItems: [
        {
          name: "Livre de coloriage imprimable Pictobook (5 pages)",
          unitAmountCents: 499,
          quantity: 1,
          currency: "eur",
        },
        {
          name: "Pages de coloriage supplémentaires",
          unitAmountCents: 75,
          quantity: 3,
          currency: "eur",
        },
      ],
      successUrl: "https://studio.pictobook.app/success",
      cancelUrl: "https://studio.pictobook.app/cancel",
      idempotencyKey: "order-fr",
    });

    const params = new URLSearchParams(capturedBody);
    expect(params.get("locale")).toBe("fr");
    expect(params.get("line_items[0][price_data][currency]")).toBe("eur");
    expect(params.get("line_items[0][price_data][product_data][name]")).toBe(
      "Livre de coloriage imprimable Pictobook (5 pages)"
    );
    expect(params.get("line_items[1][price_data][currency]")).toBe("eur");
    expect(params.get("line_items[1][price_data][product_data][name]")).toBe(
      "Pages de coloriage supplémentaires"
    );
  });

  it("creates a Gift Voucher Checkout Session with gift metadata and 3DS", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return Response.json({
        id: "cs_gift_voucher_001",
        url: "https://checkout.stripe.com/c/pay/cs_gift_voucher_001",
      });
    };

    const client = new HttpStripeClient("sk_test_123", mockFetch);
    const result = await client.createGiftVoucherCheckoutSession({
      voucherId: "voucher-abc",
      buyerUserId: "user-buyer-1",
      pageCount: 15,
      customerEmail: "grandma@example.com",
      locale: "en",
      lineItems: [
        {
          name: "Pictobook Coloring Book Gift Voucher (5 pages)",
          unitAmountCents: 499,
          quantity: 1,
          currency: "usd",
        },
        {
          name: "Additional Coloring Pages",
          unitAmountCents: 75,
          quantity: 10,
          currency: "usd",
        },
      ],
      successUrl:
        "https://studio.pictobook.app/gifts/voucher-abc?checkout=success",
      cancelUrl: "https://studio.pictobook.app/gift?checkout=cancelled",
      idempotencyKey: "voucher-abc",
    });

    expect(result).toEqual({
      sessionId: "cs_gift_voucher_001",
      url: "https://checkout.stripe.com/c/pay/cs_gift_voucher_001",
    });
    expect(capturedUrl).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(capturedInit?.method).toBe("POST");
    const headers = capturedInit?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe("voucher-abc");

    const params = new URLSearchParams(String(capturedInit?.body ?? ""));
    expect(params.get("mode")).toBe("payment");
    expect(params.get("managed_payments[enabled]")).toBe("true");
    expect(params.get("client_reference_id")).toBe("voucher-abc");
    expect(params.get("customer_email")).toBe("grandma@example.com");
    expect(params.get("metadata[checkoutKind]")).toBe("gift_voucher");
    expect(params.get("metadata[voucherId]")).toBe("voucher-abc");
    expect(params.get("metadata[buyerUserId]")).toBe("user-buyer-1");
    expect(params.get("metadata[pageCount]")).toBe("15");
    expect(
      params.get("payment_method_options[card][request_three_d_secure]")
    ).toBe("any");
    expect(params.get("line_items[0][price_data][unit_amount]")).toBe("499");
    expect(params.get("line_items[1][price_data][unit_amount]")).toBe("75");
    expect(params.get("line_items[1][quantity]")).toBe("10");
  });
});
