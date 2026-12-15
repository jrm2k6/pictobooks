import { env } from "cloudflare:workers";
import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  CloudflareEmailClient,
  InMemoryEmailClient,
  escapeHtml,
  renderBuyerGiftConfirmationEmail,
  renderRecipientGiftEmail,
  sanitizeEmailError,
  sanitizeEmailHeader,
  sanitizeEmailUrl,
  type EmailClient,
  type EmailMessageInput,
} from "../src/api/email.js";
import type { BookRunLauncher } from "../src/api/pipelineApi.js";
import { handleApiRequest, type RuntimeEnv } from "../src/api/router.js";
import {
  computeStripeWebhookSignature,
  type CreateCheckoutSessionInput,
  type CreateGiftVoucherCheckoutSessionInput,
  type StripeClient,
} from "../src/api/stripe.js";

const WEBHOOK_SECRET = "whsec_gift_voucher_email_test_secret";
const TEST_KID = "gift-voucher-email-test-kid-001";

let testKeyPair: CryptoKeyPair;
let testPublicJwk: JsonWebKey & { kid: string };

const encodeBase64Url = (data: unknown): string =>
  btoa(JSON.stringify(data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const signJwt = async (
  sub: string,
  overrides: { exp?: number; email?: string } = {}
): Promise<string> => {
  const exp = overrides.exp ?? Math.floor(Date.now() / 1000) + 3600;
  const jti = crypto.randomUUID();
  const headerB64 = encodeBase64Url({ alg: "RS256", kid: TEST_KID });
  const payloadB64 = encodeBase64Url({
    sub,
    exp,
    jti,
    ...(overrides.email !== undefined ? { email: overrides.email } : {}),
  });
  const sigInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const rawSig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    testKeyPair.privateKey,
    sigInput
  );
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(rawSig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${headerB64}.${payloadB64}.${sigB64}`;
};

class FakeLauncher implements BookRunLauncher {
  async start(): Promise<void> {}
}

class FakeStripeClient implements StripeClient {
  private seq = 0;

  async createCheckoutSession(_input: CreateCheckoutSessionInput) {
    this.seq += 1;
    return {
      sessionId: `cs_book_${this.seq}`,
      url: `https://checkout.stripe.test/book/${this.seq}`,
    };
  }

  async createGiftVoucherCheckoutSession(
    _input: CreateGiftVoucherCheckoutSessionInput
  ) {
    this.seq += 1;
    const sessionId = `cs_gift_email_${this.seq}`;
    return {
      sessionId,
      url: `https://checkout.stripe.test/gift/${sessionId}`,
    };
  }
}

describe("Gift voucher email templates and CloudflareEmailClient", () => {
  it("renders English buyer confirmation and recipient gift emails", () => {
    const buyer = renderBuyerGiftConfirmationEmail({
      locale: "en",
      buyerName: "Grandma Rose",
      recipientName: "Maya",
      recipientEmail: "maya@example.com",
      pageCount: 15,
      totalCents: 1249,
      currency: "usd",
      voucherCode: "PICTO-7K9M-4X2P",
      redeemUrl: "https://studio.pictobook.app/redeem/tok_abc123",
      manageUrl: "https://studio.pictobook.app/gifts/gv_123",
    });

    expect(buyer.subject).toBe(
      "Your Pictobook gift is ready (15 coloring pages)"
    );
    expect(buyer.html).toContain("Hi Grandma Rose,");
    expect(buyer.html).toContain("$12.49");
    expect(buyer.html).toContain("PICTO-7K9M-4X2P");
    expect(buyer.html).toContain(
      "https://studio.pictobook.app/redeem/tok_abc123"
    );
    expect(buyer.html).toContain("https://studio.pictobook.app/gifts/gv_123");
    expect(buyer.html).toContain("maya@example.com");
    expect(buyer.text).toContain("PICTO-7K9M-4X2P");
    expect(buyer.text).toContain("$12.49");
    expect(buyer.text).toContain("https://studio.pictobook.app/gifts/gv_123");

    const recipient = renderRecipientGiftEmail({
      locale: "en",
      buyerName: "Grandma Rose",
      recipientName: "Maya",
      giftMessage: "Happy birthday!\nHave fun coloring.",
      pageCount: 15,
      voucherCode: "PICTO-7K9M-4X2P",
      redeemUrl: "https://studio.pictobook.app/redeem/tok_abc123",
    });

    expect(recipient.subject).toBe(
      "Grandma Rose sent you a Pictobook coloring book gift!"
    );
    expect(recipient.html).toContain("Hi Maya,");
    expect(recipient.html).toContain("Happy birthday!<br />Have fun coloring.");
    expect(recipient.html).toContain("Claim Your Coloring Book");
    expect(recipient.html).toContain("PICTO-7K9M-4X2P");
    expect(recipient.text).toContain("Happy birthday!\nHave fun coloring.");
    expect(recipient.text).toContain(
      "https://studio.pictobook.app/redeem/tok_abc123"
    );
  });

  it("renders French buyer confirmation and recipient gift emails", () => {
    const buyer = renderBuyerGiftConfirmationEmail({
      locale: "fr",
      buyerName: "Mamie Claire",
      recipientName: "Léo",
      recipientEmail: null,
      pageCount: 10,
      totalCents: 874,
      currency: "eur",
      voucherCode: "PICTO-ABCD-2345",
      redeemUrl: "https://studio.pictobook.app/redeem/tok_fr",
      manageUrl: "https://studio.pictobook.app/gifts/gv_fr",
    });

    expect(buyer.subject).toBe(
      "Votre cadeau Pictobook est prêt (10 pages à colorier)"
    );
    expect(buyer.html).toContain('lang="fr"');
    expect(buyer.html).toContain("Bonjour Mamie Claire,");
    expect(buyer.html).toContain("8,74 €");
    expect(buyer.html).toContain("Voir le cadeau et imprimer la carte");
    expect(buyer.text).toContain("8,74 €");
    expect(buyer.text).toContain("PICTO-ABCD-2345");

    const recipient = renderRecipientGiftEmail({
      locale: "fr",
      buyerName: "Mamie Claire",
      recipientName: "Léo",
      giftMessage: "Joyeux anniversaire !",
      pageCount: 10,
      voucherCode: "PICTO-ABCD-2345",
      redeemUrl: "https://studio.pictobook.app/redeem/tok_fr",
    });

    expect(recipient.subject).toBe(
      "Mamie Claire vous a offert un livre à colorier Pictobook !"
    );
    expect(recipient.html).toContain('lang="fr"');
    expect(recipient.html).toContain("Bonjour Léo,");
    expect(recipient.html).toContain("Réclamer votre livre à colorier");
    expect(recipient.html).toContain("Joyeux anniversaire !");
    expect(recipient.text).toContain("« Joyeux anniversaire ! »");
  });

  it("escapes HTML and strips CR/LF header injection in all user-supplied fields", () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;"
    );
    expect(sanitizeEmailHeader("Alice\r\nBcc: attacker@evil.test\n")).toBe(
      "Alice Bcc: attacker@evil.test"
    );
    expect(sanitizeEmailError(new Error("a".repeat(300))).length).toBe(240);

    const rendered = renderRecipientGiftEmail({
      locale: "en",
      buyerName: `<b>Evil</b>\r\nBcc: leak@evil.test`,
      recipientName: `<img src=x onerror=alert(1)>`,
      giftMessage: `<script>steal()</script>\rLine 2\r\nLine 3`,
      pageCount: 5,
      voucherCode: "PICTO-2222-3333",
      redeemUrl: "https://studio.pictobook.app/redeem/tok_safe",
    });

    expect(rendered.subject).not.toMatch(/[\r\n]/);
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).not.toContain("<img ");
    expect(rendered.html).not.toContain("<b>Evil</b>");
    expect(rendered.html).toContain(
      "&lt;script&gt;steal()&lt;/script&gt;<br />Line 2<br />Line 3"
    );
    expect(rendered.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("rejects non-http(s) URL schemes and embedded credentials in email templates", () => {
    expect(() => sanitizeEmailUrl("javascript:alert(1)")).toThrow(
      "invalid_email_url"
    );
    expect(() => sanitizeEmailUrl("data:text/html,<script>1</script>")).toThrow(
      "invalid_email_url"
    );
    expect(() =>
      sanitizeEmailUrl("https://user:pass@studio.pictobook.app/redeem/tok")
    ).toThrow("invalid_email_url");

    expect(() =>
      renderRecipientGiftEmail({
        locale: "en",
        pageCount: 5,
        voucherCode: "PICTO-2222-3333",
        redeemUrl: "javascript:alert(1)",
      })
    ).toThrow("invalid_email_url");

    expect(() =>
      renderBuyerGiftConfirmationEmail({
        locale: "en",
        pageCount: 5,
        totalCents: 499,
        currency: "usd",
        voucherCode: "PICTO-2222-3333",
        redeemUrl: "https://studio.pictobook.app/redeem/tok",
        manageUrl: "javascript:alert(1)",
      })
    ).toThrow("invalid_email_url");
  });

  it("invokes Cloudflare SendEmail binding with EmailMessageBuilder payload and omits blank replyTo", async () => {
    const calls: EmailMessageBuilder[] = [];
    const mockBinding: SendEmail = {
      async send(arg: EmailMessage | EmailMessageBuilder) {
        calls.push(arg as EmailMessageBuilder);
        return { messageId: `cf-msg-00${calls.length}` };
      },
    };

    const client = new CloudflareEmailClient(
      mockBinding,
      "gifts@pictobook.app",
      "Pictobook"
    );
    const outcome = await client.sendEmail({
      to: "recipient@example.com\r\n",
      toName: "Maya\r\nBcc: bad@example.com",
      subject: "Hello\r\nInjected: yes",
      html: "<p>Hi</p>",
      text: "Hi",
      replyTo: "support@pictobook.app",
    });

    expect(outcome).toEqual({ messageId: "cf-msg-001" });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({
      from: { email: "gifts@pictobook.app", name: "Pictobook" },
      to: { email: "recipient@example.com", name: "Maya Bcc: bad@example.com" },
      subject: "Hello Injected: yes",
      html: "<p>Hi</p>",
      text: "Hi",
      replyTo: "support@pictobook.app",
    });

    await client.sendEmail({
      to: "recipient@example.com",
      subject: "No reply-to",
      html: "<p>Hi</p>",
      text: "Hi",
      replyTo: " \r\n\t ",
    });
    expect(calls).toHaveLength(2);
    expect("replyTo" in calls[1]!).toBe(false);
  });
});

describe("Gift voucher webhook email delivery and resend endpoint", () => {
  let runtimeEnv: RuntimeEnv;
  let launcher: FakeLauncher;
  let stripe: FakeStripeClient;
  let emailClient: InMemoryEmailClient;
  let nowMs: number;
  let buyerToken: string;
  let otherUserToken: string;

  beforeAll(async () => {
    testKeyPair = (await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"]
    )) as CryptoKeyPair;
    const exported = (await crypto.subtle.exportKey(
      "jwk",
      testKeyPair.publicKey
    )) as JsonWebKey;
    testPublicJwk = { ...exported, kid: TEST_KID };
  });

  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes(".well-known/jwks.json")) {
          return Response.json({ keys: [testPublicJwk] });
        }
        throw new Error(`Unexpected outbound fetch in test: ${url}`);
      })
    );

    nowMs = Date.parse("2026-12-15T15:00:00.000Z");
    launcher = new FakeLauncher();
    stripe = new FakeStripeClient();
    emailClient = new InMemoryEmailClient();

    runtimeEnv = {
      ...(env as unknown as RuntimeEnv),
      LOCAL_CUSTOMER_API: "false",
      PUBLIC_SIGNUP_ENABLED: "true",
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      APP_BASE_URL: "https://studio.pictobook.app",
      EMAIL_FROM: "gifts@pictobook.app",
    };

    buyerToken = await signJwt("buyer_email_1", {
      email: "buyer@example.com",
    });
    otherUserToken = await signJwt("other_user_1", {
      email: "other@example.com",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const apiOptions = (
    overrides: {
      emailClient?: EmailClient | null;
      now?: () => Date;
    } = {}
  ) => ({
    launcher,
    stripeClient: stripe,
    emailClient:
      overrides.emailClient !== undefined ? overrides.emailClient : emailClient,
    now: overrides.now ?? (() => new Date(nowMs)),
  });

  async function createVoucherCheckout(
    body: Record<string, unknown>,
    token = buyerToken
  ): Promise<{ voucherId: string; checkoutSessionId: string }> {
    const res = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `idem-${crypto.randomUUID()}`,
        },
        body: JSON.stringify(body),
      }),
      runtimeEnv,
      apiOptions()
    );
    expect(res?.status).toBe(201);
    const data = (await res!.json()) as {
      voucherId: string;
      checkoutUrl: string;
    };
    const row = await env.PIPELINE_DB.prepare(
      "SELECT stripe_checkout_session_id FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(data.voucherId)
      .first<{ stripe_checkout_session_id: string }>();
    return {
      voucherId: data.voucherId,
      checkoutSessionId: row!.stripe_checkout_session_id,
    };
  }

  async function sendCheckoutCompletedWebhook(
    voucherId: string,
    checkoutSessionId: string,
    optionsOverride: {
      emailClient?: EmailClient | null;
      envOverride?: RuntimeEnv;
      customerEmail?: string | null;
    } = {}
  ): Promise<Response> {
    const customerEmail =
      optionsOverride.customerEmail === undefined
        ? "buyer@example.com"
        : optionsOverride.customerEmail;
    const event = {
      id: `evt_${crypto.randomUUID()}`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: checkoutSessionId,
          payment_status: "paid",
          payment_intent: `pi_${voucherId}`,
          metadata: {
            checkoutKind: "gift_voucher",
            voucherId,
          },
          customer_details: {
            ...(customerEmail ? { email: customerEmail } : {}),
            name: "Grandma Rose",
          },
        },
      },
    };
    const rawBody = JSON.stringify(event);
    const signature = await computeStripeWebhookSignature(
      rawBody,
      Math.floor(Date.now() / 1000),
      WEBHOOK_SECRET
    );
    const res = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "stripe-signature": signature,
        },
        body: rawBody,
      }),
      optionsOverride.envOverride ?? runtimeEnv,
      {
        launcher,
        stripeClient: stripe,
        ...(optionsOverride.emailClient !== undefined
          ? { emailClient: optionsOverride.emailClient }
          : optionsOverride.envOverride
            ? {}
            : { emailClient }),
        now: () => new Date(nowMs),
      }
    );
    expect(res).not.toBeNull();
    return res!;
  }

  async function resendVoucher(
    voucherId: string,
    token = buyerToken,
    optionsOverride: { emailClient?: EmailClient | null } = {}
  ): Promise<Response> {
    const res = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/sent/${voucherId}/resend`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      ),
      runtimeEnv,
      apiOptions(optionsOverride)
    );
    expect(res).not.toBeNull();
    return res!;
  }

  it("sends buyer and recipient emails once on webhook activation and does not double-send on replay", async () => {
    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 15,
      currency: "usd",
      locale: "en",
      buyerName: "Grandma Rose",
      recipientName: "Maya",
      recipientEmail: "maya@example.com",
      giftMessage: "Enjoy your coloring book!",
    });

    const first = await sendCheckoutCompletedWebhook(
      voucherId,
      checkoutSessionId
    );
    expect(first.status).toBe(200);
    expect(emailClient.sent).toHaveLength(2);

    const buyerEmail = emailClient.sent.find(m => m.to === "buyer@example.com");
    const recipientEmail = emailClient.sent.find(
      m => m.to === "maya@example.com"
    );
    expect(buyerEmail).toBeDefined();
    expect(buyerEmail!.subject).toContain("15 coloring pages");
    expect(recipientEmail).toBeDefined();
    expect(recipientEmail!.subject).toContain("Grandma Rose");
    expect(recipientEmail!.html).toContain("Enjoy your coloring book!");

    // Timestamps recorded in D1
    const dbRow = await env.PIPELINE_DB.prepare(
      "SELECT status, buyer_email_sent_at, recipient_email_sent_at, recipient_email_last_error FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucherId)
      .first<{
        status: string;
        buyer_email_sent_at: string | null;
        recipient_email_sent_at: string | null;
        recipient_email_last_error: string | null;
      }>();
    expect(dbRow?.status).toBe("active");
    expect(dbRow?.buyer_email_sent_at).not.toBeNull();
    expect(dbRow?.recipient_email_sent_at).not.toBeNull();
    expect(dbRow?.recipient_email_last_error).toBeNull();

    // Replay the exact same webhook -> no duplicate emails sent
    const replay = await sendCheckoutCompletedWebhook(
      voucherId,
      checkoutSessionId
    );
    expect(replay.status).toBe(200);
    expect(emailClient.sent).toHaveLength(2);
  });

  it("uses env.EMAIL binding automatically when not in local mode and skips sending in local mode", async () => {
    const sentViaBinding: EmailMessageBuilder[] = [];
    const mockBinding: SendEmail = {
      async send(arg: EmailMessage | EmailMessageBuilder) {
        sentViaBinding.push(arg as EmailMessageBuilder);
        return { messageId: `binding-${sentViaBinding.length}` };
      },
    };

    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 5,
      currency: "eur",
      locale: "fr",
      buyerName: "Claire",
      recipientEmail: "leo@example.com",
    });

    const prodLikeEnv: RuntimeEnv = {
      ...runtimeEnv,
      LOCAL_CUSTOMER_API: "false",
      EMAIL: mockBinding,
    };
    const res = await sendCheckoutCompletedWebhook(
      voucherId,
      checkoutSessionId,
      { envOverride: prodLikeEnv }
    );
    expect(res.status).toBe(200);
    expect(sentViaBinding).toHaveLength(2);
    expect(sentViaBinding[0]!.from).toEqual({
      email: "gifts@pictobook.app",
      name: "Pictobook",
    });

    // Local mode should NOT invoke env.EMAIL binding
    const localVoucher = await createVoucherCheckout({
      pageCount: 5,
      recipientEmail: "local@example.com",
    });
    const localEnv: RuntimeEnv = {
      ...runtimeEnv,
      LOCAL_CUSTOMER_API: "true",
      EMAIL: mockBinding,
    };
    const localRes = await sendCheckoutCompletedWebhook(
      localVoucher.voucherId,
      localVoucher.checkoutSessionId,
      { envOverride: localEnv }
    );
    expect(localRes.status).toBe(200);
    expect(sentViaBinding).toHaveLength(2);
  });

  it("still activates voucher on transient email failure, stores recipient_email_last_error, and clears it on resend", async () => {
    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 10,
      buyerName: "Uncle Sam",
      recipientName: "Noah",
      recipientEmail: "noah@example.com",
    });

    let failRecipient = true;
    const flakyClient: EmailClient = {
      async sendEmail(message: EmailMessageInput) {
        if (message.to === "noah@example.com" && failRecipient) {
          throw new Error("SMTP 421 temporary deferral\r\nretry later");
        }
        return emailClient.sendEmail(message);
      },
    };

    // Webhook must succeed (200) and activate voucher even when recipient send throws
    const webhookRes = await sendCheckoutCompletedWebhook(
      voucherId,
      checkoutSessionId,
      { emailClient: flakyClient }
    );
    expect(webhookRes.status).toBe(200);

    // Buyer email succeeded, recipient email failed and stored sanitized error
    expect(emailClient.sent).toHaveLength(1);
    expect(emailClient.sent[0]!.to).toBe("buyer@example.com");

    const afterFailure = await env.PIPELINE_DB.prepare(
      "SELECT status, buyer_email_sent_at, recipient_email_sent_at, recipient_email_last_error FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucherId)
      .first<{
        status: string;
        buyer_email_sent_at: string | null;
        recipient_email_sent_at: string | null;
        recipient_email_last_error: string | null;
      }>();
    expect(afterFailure?.status).toBe("active");
    expect(afterFailure?.buyer_email_sent_at).not.toBeNull();
    expect(afterFailure?.recipient_email_sent_at).toBeNull();
    expect(afterFailure?.recipient_email_last_error).toBe(
      "SMTP 421 temporary deferral retry later"
    );

    // Provider recovers -> buyer triggers resend (allowed immediately since recipient_email_sent_at is NULL)
    failRecipient = false;
    const resendRes = await resendVoucher(voucherId, buyerToken, {
      emailClient: flakyClient,
    });
    expect(resendRes.status).toBe(200);
    expect(resendRes.headers.get("cache-control")).toBe("private, no-store");
    const body = (await resendRes.json()) as {
      voucherId: string;
      recipientEmailSentAt: string | null;
      recipientEmailResendCount: number;
    };
    expect(body.voucherId).toBe(voucherId);
    expect(body.recipientEmailSentAt).not.toBeNull();
    expect(body.recipientEmailResendCount).toBe(1);

    const afterRecovery = await env.PIPELINE_DB.prepare(
      "SELECT recipient_email_sent_at, recipient_email_last_error, recipient_email_resend_count FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucherId)
      .first<{
        recipient_email_sent_at: string | null;
        recipient_email_last_error: string | null;
        recipient_email_resend_count: number;
      }>();
    expect(afterRecovery?.recipient_email_sent_at).not.toBeNull();
    expect(afterRecovery?.recipient_email_last_error).toBeNull();
    expect(afterRecovery?.recipient_email_resend_count).toBe(1);
    expect(emailClient.sent).toHaveLength(2);
    expect(emailClient.sent[1]!.to).toBe("noah@example.com");
  });

  it("enforces auth ownership, active status, recipient email, configured client, 60s cooldown, and 3-resend cap", async () => {
    // 1. Voucher with recipient email -> activate via webhook
    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 10,
      buyerName: "Auntie Jo",
      recipientName: "Liam",
      recipientEmail: "liam@example.com",
    });

    // Pending payment voucher -> 409 voucher_not_resendable
    const pendingRes = await resendVoucher(voucherId);
    expect(pendingRes.status).toBe(409);
    expect(((await pendingRes.json()) as { code: string }).code).toBe(
      "voucher_not_resendable"
    );

    // Activate voucher
    await sendCheckoutCompletedWebhook(voucherId, checkoutSessionId);
    expect(emailClient.sent).toHaveLength(2);

    // Another user -> 404 gift_voucher_not_found
    const otherUserRes = await resendVoucher(voucherId, otherUserToken);
    expect(otherUserRes.status).toBe(404);
    expect(((await otherUserRes.json()) as { code: string }).code).toBe(
      "gift_voucher_not_found"
    );

    // Nonexistent voucher -> 404 gift_voucher_not_found
    const missingVoucherRes = await resendVoucher("gv_does_not_exist");
    expect(missingVoucherRes.status).toBe(404);
    expect(((await missingVoucherRes.json()) as { code: string }).code).toBe(
      "gift_voucher_not_found"
    );

    // Email client not configured -> 503 email_not_configured
    const unconfiguredRes = await resendVoucher(voucherId, buyerToken, {
      emailClient: null,
    });
    expect(unconfiguredRes.status).toBe(503);
    expect(((await unconfiguredRes.json()) as { code: string }).code).toBe(
      "email_not_configured"
    );

    // Immediately after webhook send (within 60s cooldown) -> 429 resend_cooldown_active
    nowMs += 59_000;
    const tooSoonRes = await resendVoucher(voucherId);
    expect(tooSoonRes.status).toBe(429);
    expect(((await tooSoonRes.json()) as { code: string }).code).toBe(
      "resend_cooldown_active"
    );

    // Advance past 60s -> resend #1 succeeds
    nowMs += 1_000;
    const resend1 = await resendVoucher(voucherId);
    expect(resend1.status).toBe(200);
    expect(
      ((await resend1.json()) as { recipientEmailResendCount: number })
        .recipientEmailResendCount
    ).toBe(1);

    // Cooldown applies again after resend #1
    nowMs += 30_000;
    const cooldownAgain = await resendVoucher(voucherId);
    expect(cooldownAgain.status).toBe(429);
    expect(((await cooldownAgain.json()) as { code: string }).code).toBe(
      "resend_cooldown_active"
    );

    // Resend #2 succeeds after 60s
    nowMs += 30_000;
    const resend2 = await resendVoucher(voucherId);
    expect(resend2.status).toBe(200);
    expect(
      ((await resend2.json()) as { recipientEmailResendCount: number })
        .recipientEmailResendCount
    ).toBe(2);

    // Resend #3 succeeds after 60s
    nowMs += 60_000;
    const resend3 = await resendVoucher(voucherId);
    expect(resend3.status).toBe(200);
    expect(
      ((await resend3.json()) as { recipientEmailResendCount: number })
        .recipientEmailResendCount
    ).toBe(3);

    // Resend #4 after cooldown -> 429 resend_limit_reached
    nowMs += 120_000;
    const resend4 = await resendVoucher(voucherId);
    expect(resend4.status).toBe(429);
    expect(((await resend4.json()) as { code: string }).code).toBe(
      "resend_limit_reached"
    );

    // 2 initial emails + 3 resends = 5 total
    expect(emailClient.sent).toHaveLength(5);

    // 2. Voucher without recipient email -> 400 recipient_email_missing
    const noRecipient = await createVoucherCheckout({
      pageCount: 5,
      buyerName: "Auntie Jo",
    });
    await sendCheckoutCompletedWebhook(
      noRecipient.voucherId,
      noRecipient.checkoutSessionId
    );
    const missingRecipientRes = await resendVoucher(noRecipient.voucherId);
    expect(missingRecipientRes.status).toBe(400);
    expect(((await missingRecipientRes.json()) as { code: string }).code).toBe(
      "recipient_email_missing"
    );

    // 3. Claimed voucher -> 409 voucher_not_resendable
    const claimedVoucher = await createVoucherCheckout({
      pageCount: 5,
      recipientEmail: "claimed@example.com",
    });
    await sendCheckoutCompletedWebhook(
      claimedVoucher.voucherId,
      claimedVoucher.checkoutSessionId
    );
    const voucherRow = await env.PIPELINE_DB.prepare(
      "SELECT voucher_token FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(claimedVoucher.voucherId)
      .first<{ voucher_token: string }>();
    const claimRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${voucherRow!.voucher_token}/claim`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${otherUserToken}` },
        }
      ),
      runtimeEnv,
      apiOptions()
    );
    expect(claimRes?.status).toBe(200);

    nowMs += 120_000;
    const claimedResendRes = await resendVoucher(claimedVoucher.voucherId);
    expect(claimedResendRes.status).toBe(409);
    expect(((await claimedResendRes.json()) as { code: string }).code).toBe(
      "voucher_not_resendable"
    );
  });

  it("rolls back resend counter and sent_at if provider throws during resend so immediate retry succeeds", async () => {
    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 5,
      recipientEmail: "rollback@example.com",
    });
    await sendCheckoutCompletedWebhook(voucherId, checkoutSessionId);

    const beforeResend = await env.PIPELINE_DB.prepare(
      "SELECT recipient_email_sent_at FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucherId)
      .first<{ recipient_email_sent_at: string | null }>();
    expect(beforeResend?.recipient_email_sent_at).not.toBeNull();

    nowMs += 65_000;
    const failingClient: EmailClient = {
      async sendEmail() {
        throw new Error("provider outage 503");
      },
    };
    const failedRes = await resendVoucher(voucherId, buyerToken, {
      emailClient: failingClient,
    });
    expect(failedRes.status).toBe(502);
    expect(((await failedRes.json()) as { code: string }).code).toBe(
      "email_delivery_failed"
    );

    const afterFailure = await env.PIPELINE_DB.prepare(
      "SELECT recipient_email_resend_count, recipient_email_sent_at, recipient_email_last_error FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucherId)
      .first<{
        recipient_email_resend_count: number;
        recipient_email_sent_at: string | null;
        recipient_email_last_error: string | null;
      }>();
    expect(afterFailure?.recipient_email_resend_count).toBe(0);
    expect(afterFailure?.recipient_email_sent_at).toBe(
      beforeResend?.recipient_email_sent_at
    );
    expect(afterFailure?.recipient_email_last_error).toBe(
      "provider outage 503"
    );

    // Immediate retry (without advancing clock) succeeds because sent_at was rolled back
    const retryRes = await resendVoucher(voucherId, buyerToken);
    expect(retryRes.status).toBe(200);
    const retryBody = (await retryRes.json()) as {
      recipientEmailResendCount: number;
    };
    expect(retryBody.recipientEmailResendCount).toBe(1);
  });

  it("prevents duplicate emails when identical checkout.session.completed webhooks arrive concurrently", async () => {
    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 10,
      buyerName: "Grandma Rose",
      recipientName: "Maya",
      recipientEmail: "maya-concurrent@example.com",
    });

    const delayedClient: EmailClient = {
      async sendEmail(message: EmailMessageInput) {
        await new Promise(resolve => setTimeout(resolve, 25));
        return emailClient.sendEmail(message);
      },
    };

    const [resA, resB] = await Promise.all([
      sendCheckoutCompletedWebhook(voucherId, checkoutSessionId, {
        emailClient: delayedClient,
      }),
      sendCheckoutCompletedWebhook(voucherId, checkoutSessionId, {
        emailClient: delayedClient,
      }),
    ]);

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect(emailClient.sent).toHaveLength(2);
    expect(
      emailClient.sent.filter(m => m.to === "buyer@example.com")
    ).toHaveLength(1);
    expect(
      emailClient.sent.filter(m => m.to === "maya-concurrent@example.com")
    ).toHaveLength(1);
  });

  it("prevents duplicate emails when concurrent resend requests race", async () => {
    const { voucherId, checkoutSessionId } = await createVoucherCheckout({
      pageCount: 10,
      recipientEmail: "race-resend@example.com",
    });
    await sendCheckoutCompletedWebhook(voucherId, checkoutSessionId);
    emailClient.clear();

    nowMs += 65_000;
    const delayedClient: EmailClient = {
      async sendEmail(message: EmailMessageInput) {
        await new Promise(resolve => setTimeout(resolve, 25));
        return emailClient.sendEmail(message);
      },
    };

    const [resA, resB] = await Promise.all([
      resendVoucher(voucherId, buyerToken, { emailClient: delayedClient }),
      resendVoucher(voucherId, buyerToken, { emailClient: delayedClient }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 429]);
    const rejectedRes = resA.status === 429 ? resA : resB;
    expect(((await rejectedRes.json()) as { code: string }).code).toBe(
      "resend_cooldown_active"
    );
    expect(emailClient.sent).toHaveLength(1);
    expect(emailClient.sent[0]!.to).toBe("race-resend@example.com");
  });

  it("handles missing buyer_email or missing recipient_email cleanly on webhook activation", async () => {
    // Missing buyer_email: skips buyer email, still sends recipient email
    const noEmailBuyerToken = await signJwt("buyer_without_email");
    const noBuyerEmailVoucher = await createVoucherCheckout(
      {
        pageCount: 5,
        buyerName: "Secret Santa",
        recipientEmail: "only-recipient@example.com",
      },
      noEmailBuyerToken
    );

    const res1 = await sendCheckoutCompletedWebhook(
      noBuyerEmailVoucher.voucherId,
      noBuyerEmailVoucher.checkoutSessionId,
      { customerEmail: null }
    );
    expect(res1.status).toBe(200);
    expect(emailClient.sent).toHaveLength(1);
    expect(emailClient.sent[0]!.to).toBe("only-recipient@example.com");

    // Missing recipient_email: sends only buyer confirmation email
    emailClient.clear();
    const noRecipientVoucher = await createVoucherCheckout({
      pageCount: 5,
      buyerName: "Grandma Rose",
    });

    const res2 = await sendCheckoutCompletedWebhook(
      noRecipientVoucher.voucherId,
      noRecipientVoucher.checkoutSessionId
    );
    expect(res2.status).toBe(200);
    expect(emailClient.sent).toHaveLength(1);
    expect(emailClient.sent[0]!.to).toBe("buyer@example.com");
  });
});
