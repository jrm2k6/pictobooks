import { describe, expect, it } from "vitest";
import {
  HttpMetaCapiClient,
  META_CAPI_API_VERSION,
  sanitizeMetaIdentifier,
  sanitizeMetaUserAgent,
  sha256NormalizedHex,
  type MetaCapiClient,
  type MetaCapiPurchaseInput,
} from "../src/api/metaCapi.js";
import { PipelineApi } from "../src/api/pipelineApi.js";
import { R2Presigner } from "../src/api/r2Presigner.js";
import { HttpStripeClient } from "../src/api/stripe.js";

describe("Meta CAPI client", () => {
  it("sends access_token in JSON body (not URL), attaches timeout signal, and hashes email", async () => {
    let capturedUrl = "";
    let capturedBody: Record<string, unknown> | null = null;
    let capturedSignal: AbortSignal | null | undefined = null;

    const fakeFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedSignal = init?.signal;
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return new Response(JSON.stringify({ events_received: 1 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const client = new HttpMetaCapiClient(
      "1234567890",
      "secret-token",
      fakeFetch
    );
    await client.sendPurchase({
      eventId: "order-abc-123",
      eventTimeSeconds: 1734210000,
      eventSourceUrl: "https://studio.pictobook.app/books/new/preview",
      valueCents: 1999,
      currency: "eur",
      customerEmail: "  Parent@Example.COM ",
      fbp: "fb.1.1700000000.123456",
      fbc: "fb.1.1700000001.AbCdEf",
      clientUserAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      numItems: 1,
    });

    expect(capturedUrl).toBe(
      `https://graph.facebook.com/${META_CAPI_API_VERSION}/1234567890/events`
    );
    expect(capturedUrl.includes("access_token")).toBe(false);
    expect(capturedSignal).toBeInstanceOf(AbortSignal);

    const expectedEmailHash = await sha256NormalizedHex("parent@example.com");
    expect(capturedBody).toEqual({
      data: [
        {
          event_name: "Purchase",
          event_time: 1734210000,
          event_id: "order-abc-123",
          action_source: "website",
          event_source_url: "https://studio.pictobook.app/books/new/preview",
          user_data: {
            em: [expectedEmailHash],
            fbp: "fb.1.1700000000.123456",
            fbc: "fb.1.1700000001.AbCdEf",
            client_user_agent:
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
          },
          custom_data: {
            value: 19.99,
            currency: "EUR",
            num_items: 1,
          },
        },
      ],
      access_token: "secret-token",
    });
  });

  it("skips fetch when user_data would be empty", async () => {
    let called = false;
    const fakeFetch: typeof fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };
    const client = new HttpMetaCapiClient("123", "token", fakeFetch);
    await client.sendPurchase({
      eventId: "order-empty-user-data",
      eventTimeSeconds: 1734210000,
      eventSourceUrl: "https://studio.pictobook.app/books/new/preview",
      valueCents: 499,
      currency: "usd",
    });
    expect(called).toBe(false);
  });

  it("sanitizes Meta identifiers and caps User-Agent length", () => {
    expect(sanitizeMetaIdentifier("  fb.1.123  ")).toBe("fb.1.123");
    expect(sanitizeMetaIdentifier("")).toBeUndefined();
    expect(sanitizeMetaIdentifier("bad\r\nvalue")).toBeUndefined();
    expect(sanitizeMetaIdentifier(123)).toBeUndefined();

    expect(sanitizeMetaUserAgent("  Agent/1.0\r\nExtra ")).toBe(
      "Agent/1.0 Extra"
    );
    expect(sanitizeMetaUserAgent("a".repeat(300))?.length).toBe(256);
    expect(sanitizeMetaUserAgent("   ")).toBeUndefined();
  });

  it("only attaches marketingConsent/fbp/fbc/clientUserAgent Stripe metadata when marketingConsent is true", async () => {
    const bodies: URLSearchParams[] = [];
    const fakeFetch: typeof fetch = async (_input, init) => {
      bodies.push(new URLSearchParams(String(init?.body ?? "")));
      return new Response(
        JSON.stringify({
          id: "cs_test_1",
          url: "https://checkout.stripe.com/1",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const stripe = new HttpStripeClient("sk_test_123", fakeFetch);
    await stripe.createCheckoutSession({
      orderId: "order-1",
      bookId: "book-1",
      runId: "run-1",
      userId: "user-1",
      mode: "full_book",
      lineItems: [
        { name: "Book", unitAmountCents: 1999, quantity: 1, currency: "usd" },
      ],
      successUrl: "https://studio.pictobook.app/success",
      cancelUrl: "https://studio.pictobook.app/cancel",
      marketingConsent: false,
      fbp: "fb.1.should-not-be-sent",
      clientUserAgent: "ShouldNotSend/1.0",
    });

    await stripe.createCheckoutSession({
      orderId: "order-2",
      bookId: "book-1",
      runId: "run-1",
      userId: "user-1",
      mode: "full_book",
      lineItems: [
        { name: "Book", unitAmountCents: 1999, quantity: 1, currency: "usd" },
      ],
      successUrl: "https://studio.pictobook.app/success",
      cancelUrl: "https://studio.pictobook.app/cancel",
      marketingConsent: true,
      fbp: "fb.1.consented",
      fbc: "fb.1.click",
      clientUserAgent: "Mozilla/5.0",
    });

    expect(bodies[0].get("metadata[marketingConsent]")).toBeNull();
    expect(bodies[0].get("metadata[fbp]")).toBeNull();
    expect(bodies[0].get("metadata[clientUserAgent]")).toBeNull();

    expect(bodies[1].get("metadata[marketingConsent]")).toBe("true");
    expect(bodies[1].get("metadata[fbp]")).toBe("fb.1.consented");
    expect(bodies[1].get("metadata[fbc]")).toBe("fb.1.click");
    expect(bodies[1].get("metadata[clientUserAgent]")).toBe("Mozilla/5.0");
  });

  it("fires Meta CAPI via waitUntil only on atomic pending -> paid transition", async () => {
    const sent: MetaCapiPurchaseInput[] = [];
    const metaCapi: MetaCapiClient = {
      async sendPurchase(input) {
        sent.push(input);
      },
    };

    let currentStatus: "pending" | "paid" | "cancelled" = "pending";
    const fakeDb = {
      async batch(statements: Array<{ run(): Promise<unknown> }>) {
        const results = [];
        for (const stmt of statements) {
          results.push(await stmt.run());
        }
        return results;
      },
      prepare(sql: string) {
        return {
          bind(..._args: unknown[]) {
            return {
              async first() {
                if (sql.includes("FROM orders")) {
                  return {
                    order_id: "order-1",
                    book_id: "book-1",
                    run_id: "run-1",
                    mode: "preview_only",
                    status: currentStatus,
                    total_cents: 499,
                    currency: "usd",
                    remainder_run_id: null,
                  };
                }
                return null;
              },
              async run() {
                if (
                  sql.includes("WHERE order_id = ?") &&
                  sql.includes("AND status = 'pending'")
                ) {
                  if (currentStatus === "pending") {
                    currentStatus = "paid";
                    return { success: true, meta: { changes: 1 } };
                  }
                  return { success: true, meta: { changes: 0 } };
                }
                return { success: true, meta: { changes: 0 } };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const api = new PipelineApi(
      fakeDb,
      {} as R2Bucket,
      new R2Presigner("local", "local", "http://127.0.0.1", "local"),
      async () => {},
      () => new Date("2026-12-14T21:00:00.000Z"),
      undefined,
      true,
      5,
      30,
      false,
      null,
      null,
      "https://studio.pictobook.app",
      null,
      metaCapi
    );

    const webhookEvent = {
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          payment_status: "paid",
          customer_details: { email: "buyer@example.com" },
          metadata: {
            orderId: "order-1",
            marketingConsent: "true",
            fbp: "fb.1.123",
            clientUserAgent: "TestAgent/1.0",
          },
        },
      },
    };

    const backgroundTasks: Promise<unknown>[] = [];
    await api.handleStripeWebhookEvent(webhookEvent, {
      waitUntil: promise => backgroundTasks.push(promise),
    });
    expect(backgroundTasks.length).toBe(1);
    await Promise.all(backgroundTasks);
    expect(sent.length).toBe(1);
    expect(sent[0].eventId).toBe("order-1");
    expect(sent[0].clientUserAgent).toBe("TestAgent/1.0");

    // Duplicate webhook delivery after already paid must NOT send again
    await api.handleStripeWebhookEvent(webhookEvent, {
      waitUntil: promise => backgroundTasks.push(promise),
    });
    expect(backgroundTasks.length).toBe(1);
    expect(sent.length).toBe(1);

    // Terminal non-paid order (e.g. cancelled) must NOT send
    currentStatus = "cancelled";
    await api.handleStripeWebhookEvent(webhookEvent, {
      waitUntil: promise => backgroundTasks.push(promise),
    });
    expect(backgroundTasks.length).toBe(1);
    expect(sent.length).toBe(1);
  });
});
