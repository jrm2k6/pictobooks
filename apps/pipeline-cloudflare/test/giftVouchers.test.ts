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
  VOUCHER_CODE_ALPHABET,
  generateVoucherCode,
  generateVoucherToken,
  normalizeVoucherCode,
  normalizeVoucherLookup,
  validateGiftVoucherPageCount,
  validateOptionalGiftEmail,
  validateOptionalGiftText,
} from "../src/api/giftVouchers.js";
import type { BookRunLauncher } from "../src/api/pipelineApi.js";
import { handleApiRequest, type RuntimeEnv } from "../src/api/router.js";
import {
  computeStripeWebhookSignature,
  type CreateCheckoutSessionInput,
  type CreateGiftVoucherCheckoutSessionInput,
  type StripeClient,
} from "../src/api/stripe.js";

const MINI_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAC0lEQVQImWNgwAIAABUAAbJuDnMAAAAASUVORK5CYII="
  ),
  char => char.charCodeAt(0)
);
const MINI_THUMB = new TextEncoder().encode("synthetic-thumb-webp");
const PHOTO_BYTES = new TextEncoder().encode("synthetic-family-photo");
const WEBHOOK_SECRET = "whsec_prepaid_gift_voucher_test_secret";

let testKeyPair: CryptoKeyPair;
let testPublicJwk: JsonWebKey & { kid: string };
const TEST_KID = "gift-voucher-test-kid-001";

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
  readonly started: string[] = [];

  async start(runId: string): Promise<void> {
    this.started.push(runId);
  }
}

class FakeStripeClient implements StripeClient {
  readonly bookCalls: CreateCheckoutSessionInput[] = [];
  readonly voucherCalls: CreateGiftVoucherCheckoutSessionInput[] = [];
  private seq = 0;

  async createCheckoutSession(input: CreateCheckoutSessionInput) {
    this.bookCalls.push(input);
    this.seq += 1;
    const sessionId = `cs_book_${this.seq}`;
    return {
      sessionId,
      url: `https://checkout.stripe.test/pay/${sessionId}`,
    };
  }

  async createGiftVoucherCheckoutSession(
    input: CreateGiftVoucherCheckoutSessionInput
  ) {
    this.voucherCalls.push(input);
    this.seq += 1;
    const sessionId = `cs_voucher_${this.seq}`;
    return {
      sessionId,
      url: `https://checkout.stripe.test/pay/${sessionId}`,
    };
  }
}

const digestBytes = async (bytes: Uint8Array): Promise<string> => {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
};

async function sendSignedWebhook(
  runtimeEnv: RuntimeEnv,
  launcher: FakeLauncher,
  stripe: FakeStripeClient,
  event: Record<string, unknown>
): Promise<Response> {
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
    runtimeEnv,
    { launcher, stripeClient: stripe }
  );
  expect(res).not.toBeNull();
  return res!;
}

async function approveAllPagesOnRun(
  runId: string,
  reviewerId: string
): Promise<void> {
  const pages = await env.PIPELINE_DB.prepare(
    "SELECT page_id FROM pages WHERE run_id = ? ORDER BY page_id"
  )
    .bind(runId)
    .all<{ page_id: string }>();
  const now = new Date().toISOString();
  const pngSha = await digestBytes(MINI_PNG);
  const thumbSha = await digestBytes(MINI_THUMB);

  for (const row of pages.results) {
    const pageId = row.page_id;
    const opId = `op-${pageId}`;
    const candId = `cand-${pageId}`;
    const cleanArtId = `clean-${pageId}`;
    const thumbArtId = `thumb-${pageId}`;
    const revId = `rev-${pageId}`;
    const cleanKey = `books/test/runs/${runId}/pages/${pageId}/clean.png`;
    const thumbKey = `books/test/runs/${runId}/pages/${pageId}/thumb.webp`;

    await env.PIPELINE_ARTIFACTS.put(cleanKey, MINI_PNG, {
      httpMetadata: { contentType: "image/png" },
      customMetadata: { artifactId: cleanArtId, sha256: pngSha },
    });
    await env.PIPELINE_ARTIFACTS.put(thumbKey, MINI_THUMB, {
      httpMetadata: { contentType: "image/webp" },
      customMetadata: { artifactId: thumbArtId, sha256: thumbSha },
    });

    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        "UPDATE pages SET state = 'analyzing', updated_at = ? WHERE page_id = ?"
      ).bind(now, pageId),
      env.PIPELINE_DB.prepare(
        "UPDATE pages SET state = 'generating', updated_at = ? WHERE page_id = ?"
      ).bind(now, pageId),
      env.PIPELINE_DB.prepare(
        `INSERT INTO operations
           (operation_id, run_id, page_id, operation_kind, status,
            semantic_attempt, infrastructure_retry_count, outcome_json,
            failure_class, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, 'generate_initial', 'completed', 0, 0, '{}', NULL, ?, ?, ?)`
      ).bind(opId, runId, pageId, now, now, now),
      env.PIPELINE_DB.prepare(
        `INSERT INTO artifacts
           (artifact_id, run_id, page_id, producing_operation_id, object_key,
            artifact_kind, schema_version, sha256, byte_size, mime_type,
            provider, model, retention_class, deleted_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'candidate_clean', '2026-11-10', ?, ?, 'image/png',
                 'mock', 'mock-v1', 'derived', NULL, ?)`
      ).bind(
        cleanArtId,
        runId,
        pageId,
        opId,
        cleanKey,
        pngSha,
        MINI_PNG.byteLength,
        now
      ),
      env.PIPELINE_DB.prepare(
        `INSERT INTO artifacts
           (artifact_id, run_id, page_id, producing_operation_id, object_key,
            artifact_kind, schema_version, sha256, byte_size, mime_type,
            provider, model, retention_class, deleted_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'candidate_thumb', '2026-11-10', ?, ?, 'image/webp',
                 'mock', 'mock-v1', 'derived', NULL, ?)`
      ).bind(
        thumbArtId,
        runId,
        pageId,
        opId,
        thumbKey,
        thumbSha,
        MINI_THUMB.byteLength,
        now
      ),
      env.PIPELINE_DB.prepare(
        `INSERT INTO candidates
           (candidate_id, page_id, operation_id, repair_round_id,
            generation_kind, ordinal, raw_artifact_id, clean_artifact_id, thumb_artifact_id, created_at)
         VALUES (?, ?, ?, NULL, 'initial', 1, NULL, ?, ?, ?)`
      ).bind(candId, pageId, opId, cleanArtId, thumbArtId, now),
      env.PIPELINE_DB.prepare(
        "UPDATE pages SET state = 'print_qa', updated_at = ? WHERE page_id = ?"
      ).bind(now, pageId),
      env.PIPELINE_DB.prepare(
        "UPDATE pages SET state = 'style_qa', updated_at = ? WHERE page_id = ?"
      ).bind(now, pageId),
      env.PIPELINE_DB.prepare(
        "UPDATE pages SET state = 'needs_human_review', updated_at = ? WHERE page_id = ?"
      ).bind(now, pageId),
      env.PIPELINE_DB.prepare(
        `INSERT INTO reviews
           (review_id, page_id, candidate_id, reviewer_id, decision, notes, created_at)
         VALUES (?, ?, ?, ?, 'approved', NULL, ?)`
      ).bind(revId, pageId, candId, reviewerId, now),
      env.PIPELINE_DB.prepare(
        `UPDATE pages
         SET state = 'approved', approved_candidate_id = ?, approval_source = 'human', updated_at = ?
         WHERE page_id = ?`
      ).bind(candId, now, pageId),
    ]);
  }
}

async function createBookWithApprovedPreview(
  jwt: string,
  userId: string,
  runtimeEnv: RuntimeEnv,
  launcher: FakeLauncher,
  photoCount: number,
  keyPrefix: string
) {
  const createBookRes = await handleApiRequest(
    new Request("https://api.invalid/v1/books", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `${keyPrefix}-book`,
      },
      body: JSON.stringify({
        title: "Gifted Coloring Book",
        childName: "Maya",
      }),
    }),
    runtimeEnv,
    { launcher }
  );
  expect(createBookRes?.status).toBe(201);
  const { bookId } = (await createBookRes!.json()) as { bookId: string };

  const photoSha = await digestBytes(PHOTO_BYTES);
  const photos = Array.from({ length: photoCount }, () => ({
    contentType: "image/jpeg" as const,
    byteSize: PHOTO_BYTES.byteLength,
    sha256: photoSha,
  }));

  const createRunRes = await handleApiRequest(
    new Request(`https://api.invalid/v1/books/${bookId}/runs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `${keyPrefix}-run`,
      },
      body: JSON.stringify({ photos }),
    }),
    runtimeEnv,
    { launcher }
  );
  expect(createRunRes?.status).toBe(201);
  const { runId, uploads } = (await createRunRes!.json()) as {
    runId: string;
    uploads: Array<{ uploadUrl: string }>;
  };

  for (const upload of uploads) {
    const putRes = await handleApiRequest(
      new Request(`https://api.invalid${upload.uploadUrl}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "image/jpeg",
        },
        body: PHOTO_BYTES,
      }),
      runtimeEnv,
      { launcher }
    );
    expect(putRes?.status).toBe(201);
  }

  const startRes = await handleApiRequest(
    new Request(`https://api.invalid/v1/books/${bookId}/runs/${runId}/start`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `${keyPrefix}-start`,
      },
      body: "{}",
    }),
    runtimeEnv,
    { launcher }
  );
  expect(startRes?.status).toBe(202);

  await approveAllPagesOnRun(runId, userId);
  return { bookId, runId };
}

beforeAll(async () => {
  testKeyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"]
  );
  const rawPublicJwk = await crypto.subtle.exportKey(
    "jwk",
    testKeyPair.publicKey
  );
  testPublicJwk = { ...rawPublicJwk, kid: TEST_KID };
});

describe("giftVouchers helper utilities", () => {
  it("generates high-entropy URL-safe tokens and unambiguous PICTO-XXXX-XXXX codes", () => {
    const token = generateVoucherToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(generateVoucherToken()).not.toBe(token);

    for (let i = 0; i < 20; i += 1) {
      const code = generateVoucherCode();
      expect(code).toMatch(/^PICTO-[2-9A-HJ-NP-TV-Z]{4}-[2-9A-HJ-NP-TV-Z]{4}$/);
      for (const ch of code.slice(6).replace("-", "")) {
        expect(VOUCHER_CODE_ALPHABET.includes(ch)).toBe(true);
      }
    }
  });

  it("normalizes voucher codes and classifies token vs code lookups", () => {
    expect(normalizeVoucherCode("picto-7k9m-4x2p")).toBe("PICTO-7K9M-4X2P");
    expect(normalizeVoucherCode("  PICTO 7K9M 4X2P  ")).toBe("PICTO-7K9M-4X2P");
    expect(normalizeVoucherCode("7k9m4x2p")).toBe("PICTO-7K9M-4X2P");
    expect(normalizeVoucherCode("PICTO-0O1I-L234")).toBeNull();
    expect(normalizeVoucherCode("short")).toBeNull();

    expect(normalizeVoucherLookup("picto 7k9m 4x2p")).toEqual({
      kind: "code",
      normalizedCode: "PICTO-7K9M-4X2P",
    });
    const token = generateVoucherToken();
    expect(normalizeVoucherLookup(token)).toEqual({
      kind: "token",
      token,
    });
    expect(normalizeVoucherLookup("bad!")).toBeNull();
  });

  it("validates page count, optional text, and optional email", () => {
    expect(validateGiftVoucherPageCount(5)).toBe(5);
    expect(validateGiftVoucherPageCount(30)).toBe(30);
    expect(validateGiftVoucherPageCount(4)).toBeNull();
    expect(validateGiftVoucherPageCount(31)).toBeNull();
    expect(validateGiftVoucherPageCount(10.5)).toBeNull();
    expect(validateGiftVoucherPageCount("10")).toBeNull();

    expect(validateOptionalGiftText(undefined, 80)).toBeNull();
    expect(validateOptionalGiftText("   ", 80)).toBeNull();
    expect(validateOptionalGiftText("  Grandma  ", 80)).toBe("Grandma");
    expect(validateOptionalGiftText("a".repeat(81), 80)).toBeUndefined();
    expect(validateOptionalGiftText(123, 80)).toBeUndefined();

    expect(validateOptionalGiftEmail(undefined)).toBeNull();
    expect(validateOptionalGiftEmail("  Mom@Example.com ")).toBe(
      "mom@example.com"
    );
    expect(validateOptionalGiftEmail("not-an-email")).toBeUndefined();
  });
});

describe("Prepaid Gift Vouchers API (Phase 1)", () => {
  let launcher: FakeLauncher;
  let stripe: FakeStripeClient;
  let runtimeEnv: RuntimeEnv;

  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
    vi.stubGlobal(
      "fetch",
      async (): Promise<Response> =>
        new Response(JSON.stringify({ keys: [testPublicJwk] }), {
          headers: { "Content-Type": "application/json" },
        })
    );
    launcher = new FakeLauncher();
    stripe = new FakeStripeClient();
    runtimeEnv = {
      ...(env as unknown as RuntimeEnv),
      LOCAL_CUSTOMER_API: "true",
      PRINTABLE_PDF_ENABLED: "false",
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      APP_BASE_URL: "https://studio.pictobook.app",
      ALPHA_ALLOWED_USER_IDS: "buyer-1,other-buyer",
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      PUBLIC_SIGNUP_ENABLED: "false",
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function createAndActivateVoucher(
    buyerJwt: string,
    overrides: {
      pageCount?: number;
      currency?: string;
      locale?: string;
      buyerName?: string;
      recipientName?: string;
      recipientEmail?: string;
      giftMessage?: string;
      idempotencyKey?: string;
      paymentIntentId?: string;
    } = {}
  ) {
    const checkoutRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key":
            overrides.idempotencyKey ?? `gift-checkout-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({
          pageCount: overrides.pageCount ?? 15,
          currency: overrides.currency ?? "usd",
          locale: overrides.locale ?? "en",
          buyerName: overrides.buyerName ?? "Grandma Rose",
          recipientName: overrides.recipientName ?? "Maya",
          recipientEmail: overrides.recipientEmail ?? "parent@example.com",
          giftMessage: overrides.giftMessage ?? "Happy 5th Birthday!",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(checkoutRes?.status).toBe(201);
    const created = (await checkoutRes!.json()) as {
      voucherId: string;
      checkoutUrl: string;
      pageCount: number;
      totalCents: number;
      currency: string;
      locale: string;
    };
    const sessionId = created.checkoutUrl.split("/").pop()!;
    const paymentIntentId =
      overrides.paymentIntentId ?? `pi_voucher_${created.voucherId}`;

    const webhookRes = await sendSignedWebhook(runtimeEnv, launcher, stripe, {
      id: `evt_${created.voucherId}`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          payment_status: "paid",
          payment_intent: paymentIntentId,
          metadata: {
            checkoutKind: "gift_voucher",
            voucherId: created.voucherId,
          },
          customer_details: {
            email: "grandma@example.com",
            name: "Grandma Rose",
          },
        },
      },
    });
    expect(webhookRes.status).toBe(200);

    const sentRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/sent/${created.voucherId}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${buyerJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(sentRes?.status).toBe(200);
    const voucher = (await sentRes!.json()) as {
      voucherId: string;
      status: string;
      voucherToken: string;
      voucherCode: string;
      redeemUrl: string;
      pageCount: number;
      totalCents: number;
      currency: string;
      locale: string;
      buyerName: string | null;
      buyerEmail: string | null;
      recipientName: string | null;
      recipientEmail: string | null;
      giftMessage: string | null;
      paidAt: string | null;
    };
    return { created, sessionId, paymentIntentId, voucher };
  }

  it("creates gift voucher checkout (USD/EUR, EN/FR), validates inputs, enforces idempotency & per-user rate limit", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });

    // Missing Idempotency-Key -> 400
    const missingKeyRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pageCount: 10 }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(missingKeyRes?.status).toBe(400);

    // Invalid pageCount (<5, >30) -> 400
    const badPagesRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "bad-pages-key-1",
        },
        body: JSON.stringify({ pageCount: 3 }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(badPagesRes?.status).toBe(400);
    expect(((await badPagesRes!.json()) as { code: string }).code).toBe(
      "invalid_gift_page_count"
    );

    // Invalid email -> 400
    const badEmailRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "bad-email-key-1",
        },
        body: JSON.stringify({ pageCount: 10, recipientEmail: "not-valid" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(badEmailRes?.status).toBe(400);
    expect(((await badEmailRes!.json()) as { code: string }).code).toBe(
      "invalid_recipient_email"
    );

    // Valid EUR / FR 15-page checkout ($4.99 + 10 * $0.75 = 1249 cents)
    const idemKey = "gift-eur-fr-key-001";
    const firstRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          pageCount: 15,
          currency: "eur",
          locale: "fr",
          buyerName: "Mamie",
          recipientName: "Léo",
          recipientEmail: "parent@example.com",
          giftMessage: "Joyeux anniversaire !",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(firstRes?.status).toBe(201);
    const firstBody = (await firstRes!.json()) as {
      voucherId: string;
      checkoutUrl: string;
      totalCents: number;
      currency: string;
      locale: string;
    };
    expect(firstBody.totalCents).toBe(1249);
    expect(firstBody.currency).toBe("eur");
    expect(firstBody.locale).toBe("fr");
    expect(stripe.voucherCalls).toHaveLength(1);
    expect(stripe.voucherCalls[0]!.lineItems).toHaveLength(2);
    expect(stripe.voucherCalls[0]!.lineItems[0]!.unitAmountCents).toBe(499);
    expect(stripe.voucherCalls[0]!.lineItems[1]!.quantity).toBe(10);

    // Idempotent replay returns identical response without calling Stripe again
    const replayRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({ pageCount: 15, currency: "eur", locale: "fr" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(replayRes?.status).toBe(201);
    expect(await replayRes!.json()).toEqual(firstBody);
    expect(stripe.voucherCalls).toHaveLength(1);

    // Pending voucher hides voucherToken/voucherCode on GET /sent/{voucherId}
    const pendingSentRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/sent/${firstBody.voucherId}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${buyerJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(pendingSentRes?.status).toBe(200);
    const pendingSent = (await pendingSentRes!.json()) as {
      status: string;
      voucherToken: string | null;
      voucherCode: string | null;
      redeemUrl: string | null;
    };
    expect(pendingSent.status).toBe("pending_payment");
    expect(pendingSent.voucherToken).toBeNull();
    expect(pendingSent.voucherCode).toBeNull();
    expect(pendingSent.redeemUrl).toBeNull();

    // Another buyer cannot read buyer-1's voucher
    const otherBuyerJwt = await signJwt("other-buyer", {
      email: "other@example.com",
    });
    const otherRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/sent/${firstBody.voucherId}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${otherBuyerJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(otherRes?.status).toBe(404);

    // Create 4 more vouchers (total 5 in 10 min) -> all succeed; 6th hits 429 rate limit
    for (let i = 2; i <= 5; i += 1) {
      const res = await handleApiRequest(
        new Request("https://api.invalid/v1/gift-vouchers/checkout", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${buyerJwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `gift-rate-limit-${i}`,
          },
          body: JSON.stringify({ pageCount: 5 }),
        }),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      );
      expect(res?.status).toBe(201);
    }

    const sixthRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-rate-limit-6",
        },
        body: JSON.stringify({ pageCount: 5 }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(sixthRes?.status).toBe(429);
    expect(((await sixthRes!.json()) as { code: string }).code).toBe(
      "gift_checkout_rate_limited"
    );

    // GET /v1/gift-vouchers/sent lists all 5 created vouchers
    const sentListRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/sent", {
        method: "GET",
        headers: { Authorization: `Bearer ${buyerJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(sentListRes?.status).toBe(200);
    const sentList = (await sentListRes!.json()) as {
      vouchers: Array<{ voucherId: string }>;
    };
    expect(sentList.vouchers).toHaveLength(5);
  });

  it("activates voucher via webhook (idempotent on replay) and serves safe public preview by token or normalized code", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });

    // Create pending voucher without activating yet
    const checkoutRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-public-preview-1",
        },
        body: JSON.stringify({
          pageCount: 10,
          buyerName: "Uncle Sam",
          recipientName: "Eli",
          recipientEmail: "eli-parent@example.com",
          giftMessage: "Enjoy coloring!",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(checkoutRes?.status).toBe(201);
    const { voucherId, checkoutUrl } = (await checkoutRes!.json()) as {
      voucherId: string;
      checkoutUrl: string;
    };
    const sessionId = checkoutUrl.split("/").pop()!;

    // Read raw token from DB while pending_payment -> public endpoint must return 404 with no-store
    const pendingRow = await env.PIPELINE_DB.prepare(
      "SELECT voucher_token, voucher_code FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucherId)
      .first<{ voucher_token: string; voucher_code: string }>();
    expect(pendingRow).not.toBeNull();

    const pendingPublicRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${pendingRow!.voucher_token}`,
        { method: "GET" }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(pendingPublicRes?.status).toBe(404);
    expect(pendingPublicRes?.headers.get("Cache-Control")).toBe(
      "private, no-store"
    );

    // Activate via Stripe webhook
    const webhookEvent = {
      id: "evt_voucher_activate_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          payment_status: "paid",
          payment_intent: "pi_voucher_activate_1",
          metadata: { checkoutKind: "gift_voucher", voucherId },
          customer_details: {
            email: "grandma@example.com",
            name: "Uncle Sam",
          },
        },
      },
    };
    expect(
      (await sendSignedWebhook(runtimeEnv, launcher, stripe, webhookEvent))
        .status
    ).toBe(200);
    // Replay webhook -> still 200 and idempotent
    expect(
      (await sendSignedWebhook(runtimeEnv, launcher, stripe, webhookEvent))
        .status
    ).toBe(200);

    // Public preview by token returns safe fields (no emails, no voucherId)
    const activeByToken = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${pendingRow!.voucher_token}`,
        { method: "GET" }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(activeByToken?.status).toBe(200);
    expect(activeByToken?.headers.get("Cache-Control")).toBe(
      "private, no-store"
    );
    const previewBody = (await activeByToken!.json()) as Record<
      string,
      unknown
    >;
    expect(previewBody).toEqual({
      voucherId,
      status: "active",
      pageCount: 10,
      currency: "usd",
      locale: "en",
      buyerName: "Uncle Sam",
      recipientName: "Eli",
      giftMessage: "Enjoy coloring!",
    });
    expect(previewBody.buyerEmail).toBeUndefined();
    expect(previewBody.recipientEmail).toBeUndefined();
    expect(previewBody.voucherToken).toBeUndefined();
    expect(previewBody.voucherCode).toBeUndefined();

    // Public preview by lowercase/spaced code without prefix also works
    const normalizedInput = pendingRow!.voucher_code
      .replace(/^PICTO-/, "")
      .replace("-", " ")
      .toLowerCase();
    const activeByCode = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${encodeURIComponent(normalizedInput)}`,
        { method: "GET" }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(activeByCode?.status).toBe(200);
    expect(await activeByCode!.json()).toEqual(previewBody);
  });

  it("allows uninvited recipient to claim (alpha-gating bypass + auto-invite), is idempotent for same user, and blocks concurrent/second user claims", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const { voucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 15,
    });

    const recipientJwt = await signJwt("recipient-uninvited", {
      email: "newrecipient@example.com",
    });
    const secondUserJwt = await signJwt("recipient-second", {
      email: "second@example.com",
    });

    // Before claiming, uninvited recipient is blocked by alpha gating on /v1/books
    const blockedBooks = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "GET",
        headers: { Authorization: `Bearer ${recipientJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(blockedBooks?.status).toBe(403);
    expect(((await blockedBooks!.json()) as { code: string }).code).toBe(
      "alpha_access_required"
    );

    // Concurrent race between two users claiming the same voucher
    const [r1, r2] = await Promise.all([
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${recipientJwt}` },
          }
        ),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      ),
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${secondUserJwt}` },
          }
        ),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      ),
    ]);

    const statuses = [r1?.status, r2?.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winnerJwt = r1?.status === 200 ? recipientJwt : secondUserJwt;
    const loserJwt = r1?.status === 200 ? secondUserJwt : recipientJwt;
    const winnerEmail =
      r1?.status === 200 ? "newrecipient@example.com" : "second@example.com";

    // Auto-invite was inserted into alpha_invites for the winner
    const inviteRow = await env.PIPELINE_DB.prepare(
      "SELECT email, note, invited_by FROM alpha_invites WHERE email = ?"
    )
      .bind(winnerEmail)
      .first<{ email: string; note: string; invited_by: string }>();
    expect(inviteRow).toEqual({
      email: winnerEmail,
      note: `gift_voucher:${voucher.voucherId}`,
      invited_by: "gift_voucher",
    });

    // Winner can now access /v1/books and /v1/gift-vouchers/mine
    const booksRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "GET",
        headers: { Authorization: `Bearer ${winnerJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(booksRes?.status).toBe(200);

    const mineRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/mine", {
        method: "GET",
        headers: { Authorization: `Bearer ${winnerJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(mineRes?.status).toBe(200);
    const mine = (await mineRes!.json()) as {
      vouchers: Array<{ voucherId: string; status: string }>;
    };
    expect(mine.vouchers).toHaveLength(1);
    expect(mine.vouchers[0]!.voucherId).toBe(voucher.voucherId);
    expect(mine.vouchers[0]!.status).toBe("claimed");

    // Winner re-claiming is idempotent (200)
    const reclaimRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${voucher.voucherCode}/claim`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${winnerJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(reclaimRes?.status).toBe(200);

    // Loser attempting to claim again gets 409 voucher_already_claimed
    const loserRetry = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${loserJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(loserRetry?.status).toBe(409);
    expect(((await loserRetry!.json()) as { code: string }).code).toBe(
      "voucher_already_claimed"
    );
  });

  it("grants +1 book-limit headroom per claimed/redeemed voucher under MAX_BOOKS_PER_USER=1", async () => {
    runtimeEnv.MAX_BOOKS_PER_USER = "1";
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const recipientJwt = await signJwt("recipient-limit-1", {
      email: "limit-recipient@example.com",
    });

    const { voucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 10,
    });
    const claimRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${recipientJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(claimRes?.status).toBe(200);

    // Pipeline config reflects effective maxBooksPerUser = 2 (1 base + 1 gift)
    const configRes = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        method: "GET",
        headers: { Authorization: `Bearer ${recipientJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(configRes?.status).toBe(200);
    expect(
      ((await configRes!.json()) as { maxBooksPerUser: number }).maxBooksPerUser
    ).toBe(2);

    // Can create 2 draft books, 3rd hits 403 book_limit_reached
    for (let i = 1; i <= 2; i += 1) {
      const bookRes = await handleApiRequest(
        new Request("https://api.invalid/v1/books", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${recipientJwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `headroom-book-${i}`,
          },
          body: JSON.stringify({ title: `Book ${i}` }),
        }),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      );
      expect(bookRes?.status).toBe(201);
    }

    const thirdBookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "headroom-book-3",
        },
        body: JSON.stringify({ title: "Book 3" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(thirdBookRes?.status).toBe(403);
    expect(((await thirdBookRes!.json()) as { code: string }).code).toBe(
      "book_limit_reached"
    );
  });

  it("redeems voucher on preview_only book ($0 order, revokes shares, unlocks PDF, raises regeneration limit, redacts public preview, prevents double redeem)", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const recipientJwt = await signJwt("recipient-redeem-1", {
      email: "redeem1@example.com",
    });

    const { voucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 15,
    });
    expect(
      (
        await handleApiRequest(
          new Request(
            `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${recipientJwt}` },
            }
          ),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(200);

    const { bookId, runId } = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-redeem-1",
      runtimeEnv,
      launcher,
      5,
      "redeem-preview"
    );

    // Create an active read-only share link on the book to verify redemption revokes it
    const shareRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(shareRes?.status).toBe(201);
    const { shareToken } = (await shareRes!.json()) as { shareToken: string };

    // Before redemption, PDF download is locked (404)
    const pdfBefore = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${recipientJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(pdfBefore?.status).toBe(404);

    // Redeem gift voucher on the book
    const redeemKey = "redeem-gift-key-001";
    const redeemRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": redeemKey,
        },
        body: JSON.stringify({
          voucherId: voucher.voucherId,
          mode: "preview_only",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(redeemRes?.status).toBe(201);
    const redeemBody = (await redeemRes!.json()) as {
      orderId: string;
      voucherId: string;
      totalCents: number;
      paidPageCount: number;
      status: string;
      remainderRunId: string | null;
    };
    expect(redeemBody.totalCents).toBe(0);
    expect(redeemBody.paidPageCount).toBe(15);
    expect(redeemBody.status).toBe("paid");
    expect(redeemBody.remainderRunId).toBeNull();

    // Idempotent retry returns the same 201 response
    const redeemReplay = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": redeemKey,
        },
        body: JSON.stringify({
          voucherId: voucher.voucherId,
          mode: "preview_only",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(redeemReplay?.status).toBe(201);
    expect(await redeemReplay!.json()).toEqual(redeemBody);

    // Active share link was revoked
    const shareAfter = await handleApiRequest(
      new Request(`https://api.invalid/v1/shares/${shareToken}`, {
        method: "GET",
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(shareAfter?.status).toBe(404);

    // Printable PDF is now unlocked!
    const pdfAfter = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${recipientJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(pdfAfter?.status).toBe(200);
    expect(pdfAfter?.headers.get("Content-Type")).toBe("application/pdf");

    // Orders list shows $0 paid order with giftVoucherId
    const ordersRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/orders`, {
        method: "GET",
        headers: { Authorization: `Bearer ${recipientJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(ordersRes?.status).toBe(200);
    const ordersBody = (await ordersRes!.json()) as {
      orders: Array<{
        orderId: string;
        totalCents: number;
        giftVoucherId: string | null;
      }>;
    };
    expect(ordersBody.orders[0]!.orderId).toBe(redeemBody.orderId);
    expect(ordersBody.orders[0]!.totalCents).toBe(0);
    expect(ordersBody.orders[0]!.giftVoucherId).toBe(voucher.voucherId);

    // Run details reflect paid regeneration limit (15 pages -> 3 regenerations)
    const runRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/runs/${runId}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${recipientJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(runRes?.status).toBe(200);
    const runBody = (await runRes!.json()) as {
      regenerationLimit: number;
      order: { status: string; totalCents: number; paidPageCount: number };
    };
    expect(runBody.regenerationLimit).toBe(3);
    expect(runBody.order.status).toBe("paid");
    expect(runBody.order.totalCents).toBe(0);
    expect(runBody.order.paidPageCount).toBe(15);

    // Public preview now redacts PII and gift message
    const redactedRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}`,
        { method: "GET" }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(redactedRes?.status).toBe(200);
    expect(await redactedRes!.json()).toEqual({
      status: "redeemed",
      pageCount: 15,
      buyerName: null,
      recipientName: null,
      giftMessage: null,
    });

    // Attempting to redeem the same voucher on a second book returns 409 voucher_already_redeemed
    const secondBook = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-redeem-1",
      runtimeEnv,
      launcher,
      5,
      "redeem-second"
    );
    const doubleRedeemRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${secondBook.bookId}/redeem-gift`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${recipientJwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": "double-redeem-key-002",
          },
          body: JSON.stringify({
            voucherId: voucher.voucherId,
            mode: "preview_only",
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(doubleRedeemRes?.status).toBe(409);
    expect(((await doubleRedeemRes!.json()) as { code: string }).code).toBe(
      "voucher_already_redeemed"
    );
  });

  it("enforces hard page cap (409 gift_page_limit_exceeded) and launches remainder run on full_book redemption", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const recipientJwt = await signJwt("recipient-full-1", {
      email: "fullbook@example.com",
    });

    // 5-page voucher cannot redeem an 8-page full_book
    const { voucher: smallVoucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 5,
    });
    const { voucher: bigVoucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 10,
    });

    for (const v of [smallVoucher, bigVoucher]) {
      expect(
        (
          await handleApiRequest(
            new Request(
              `https://api.invalid/v1/gift-vouchers/${v.voucherToken}/claim`,
              {
                method: "POST",
                headers: { Authorization: `Bearer ${recipientJwt}` },
              }
            ),
            runtimeEnv,
            { launcher, stripeClient: stripe }
          )
        )?.status
      ).toBe(200);
    }

    // Create a book with 8 photos (5 preview pages + 3 queued remainder photos)
    const { bookId } = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-full-1",
      runtimeEnv,
      launcher,
      8,
      "full-book-cap"
    );

    const overCapRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "over-cap-key-001",
        },
        body: JSON.stringify({
          voucherId: smallVoucher.voucherId,
          mode: "full_book",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(overCapRes?.status).toBe(409);
    const overCapBody = (await overCapRes!.json()) as {
      code: string;
      error: string;
      giftPageCount: number;
      bookPageCount: number;
    };
    expect(overCapBody.error).toBe("gift_page_limit_exceeded");
    expect(overCapBody.giftPageCount).toBe(5);
    expect(overCapBody.bookPageCount).toBe(8);

    // 10-page voucher succeeds on full_book and launches remainder run!
    const launchedBefore = launcher.started.length;
    const okRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "full-book-ok-001",
        },
        body: JSON.stringify({
          voucherId: bigVoucher.voucherId,
          mode: "full_book",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(okRes?.status).toBe(201);
    const okBody = (await okRes!.json()) as {
      remainderRunId: string | null;
      totalCents: number;
      paidPageCount: number;
      bookPageCount: number;
    };
    expect(okBody.totalCents).toBe(0);
    expect(okBody.paidPageCount).toBe(10);
    expect(okBody.bookPageCount).toBe(8);
    expect(okBody.remainderRunId).toBeTruthy();
    expect(launcher.started.length).toBe(launchedBefore + 1);
    expect(launcher.started[launcher.started.length - 1]).toBe(
      okBody.remainderRunId
    );
  });

  it("handles charge.refunded and charge.dispute.created webhooks for both unredeemed and redeemed vouchers", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const recipientJwt = await signJwt("recipient-refund-1", {
      email: "refund-recipient@example.com",
    });

    // 1. Unredeemed voucher refunded via charge.refunded
    const unredeemed = await createAndActivateVoucher(buyerJwt, {
      pageCount: 10,
      paymentIntentId: "pi_unredeemed_refund",
    });
    const refundUnredeemedRes = await sendSignedWebhook(
      runtimeEnv,
      launcher,
      stripe,
      {
        id: "evt_refund_unredeemed",
        type: "charge.refunded",
        data: {
          object: {
            id: "ch_1",
            payment_intent: "pi_unredeemed_refund",
            refunded: true,
          },
        },
      }
    );
    expect(refundUnredeemedRes.status).toBe(200);

    // Cannot be claimed anymore
    const claimRefunded = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/${unredeemed.voucher.voucherToken}/claim`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${recipientJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(claimRefunded?.status).toBe(409);
    expect(((await claimRefunded!.json()) as { code: string }).code).toBe(
      "voucher_not_claimable"
    );

    // 2. Redeemed voucher disputed via charge.dispute.created -> locks PDF download!
    const disputed = await createAndActivateVoucher(buyerJwt, {
      pageCount: 5,
      paymentIntentId: "pi_redeemed_dispute",
    });
    expect(
      (
        await handleApiRequest(
          new Request(
            `https://api.invalid/v1/gift-vouchers/${disputed.voucher.voucherToken}/claim`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${recipientJwt}` },
            }
          ),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(200);

    const { bookId, runId } = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-refund-1",
      runtimeEnv,
      launcher,
      5,
      "dispute-book"
    );

    const redeemRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "dispute-redeem-key-1",
        },
        body: JSON.stringify({
          voucherId: disputed.voucher.voucherId,
          mode: "preview_only",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(redeemRes?.status).toBe(201);

    // PDF works before dispute
    const pdfBefore = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${recipientJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(pdfBefore?.status).toBe(200);

    // Dispute webhook marks voucher disputed AND order refunded
    const disputeRes = await sendSignedWebhook(runtimeEnv, launcher, stripe, {
      id: "evt_dispute_redeemed",
      type: "charge.dispute.created",
      data: {
        object: {
          id: "dp_1",
          payment_intent: "pi_redeemed_dispute",
          reason: "fraudulent",
        },
      },
    });
    expect(disputeRes.status).toBe(200);

    const voucherRow = await env.PIPELINE_DB.prepare(
      "SELECT status, redeemed_order_id FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(disputed.voucher.voucherId)
      .first<{ status: string; redeemed_order_id: string }>();
    expect(voucherRow?.status).toBe("disputed");

    const orderRow = await env.PIPELINE_DB.prepare(
      "SELECT status FROM orders WHERE order_id = ?"
    )
      .bind(voucherRow!.redeemed_order_id)
      .first<{ status: string }>();
    expect(orderRow?.status).toBe("refunded");

    // PDF download is immediately locked again!
    const pdfAfter = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${recipientJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(pdfAfter?.status).toBe(404);
  });

  it("supports admin list and revoke endpoints (gated by ADMIN_ALLOWED_EMAILS)", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const adminJwt = await signJwt("admin-1", { email: "admin@pictobook.app" });

    const { voucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 20,
    });

    // Non-admin rejected with 403
    const nonAdminList = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/gift-vouchers", {
        method: "GET",
        headers: { Authorization: `Bearer ${buyerJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(nonAdminList?.status).toBe(403);

    // Admin lists vouchers
    const adminList = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/gift-vouchers", {
        method: "GET",
        headers: { Authorization: `Bearer ${adminJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(adminList?.status).toBe(200);
    expect(adminList?.headers.get("cache-control")).toBe("private, no-store");
    const listBody = (await adminList!.json()) as {
      vouchers: Array<{ voucherId: string; status: string; pageCount: number }>;
    };
    expect(listBody.vouchers).toHaveLength(1);
    expect(listBody.vouchers[0]!.voucherId).toBe(voucher.voucherId);
    expect(listBody.vouchers[0]!.pageCount).toBe(20);

    // Admin revokes unredeemed voucher
    const revokeRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/admin/gift-vouchers/${voucher.voucherId}/revoke`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(revokeRes?.status).toBe(200);
    expect(revokeRes?.headers.get("cache-control")).toBe("private, no-store");
    expect(((await revokeRes!.json()) as { status: string }).status).toBe(
      "refunded"
    );

    // Revoking again is idempotent
    const revokeAgain = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/admin/gift-vouchers/${voucher.voucherId}/revoke`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(revokeAgain?.status).toBe(200);

    // Admin attempting to revoke an already-redeemed voucher returns 409 voucher_already_redeemed
    const recipientJwt = await signJwt("recipient-admin-revoke", {
      email: "admin-revoke-recipient@example.com",
    });
    const { voucher: redeemedVoucher } = await createAndActivateVoucher(
      buyerJwt,
      { pageCount: 5 }
    );
    expect(
      (
        await handleApiRequest(
          new Request(
            `https://api.invalid/v1/gift-vouchers/${redeemedVoucher.voucherToken}/claim`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${recipientJwt}` },
            }
          ),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(200);
    const { bookId } = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-admin-revoke",
      runtimeEnv,
      launcher,
      5,
      "admin-revoke-book"
    );
    expect(
      (
        await handleApiRequest(
          new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${recipientJwt}`,
              "Content-Type": "application/json",
              "Idempotency-Key": "admin-revoke-redeem-1",
            },
            body: JSON.stringify({
              voucherId: redeemedVoucher.voucherId,
              mode: "preview_only",
            }),
          }),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(201);

    const revokeRedeemed = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/admin/gift-vouchers/${redeemedVoucher.voucherId}/revoke`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(revokeRedeemed?.status).toBe(409);
    expect(((await revokeRedeemed!.json()) as { code: string }).code).toBe(
      "voucher_already_redeemed"
    );
  });

  it("handles concurrent Promise.all redemptions atomically (same voucher on 2 books & 2 vouchers on same book)", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const recipientJwt = await signJwt("recipient-race-1", {
      email: "race-recipient@example.com",
    });

    // Case A: Same voucher redeemed concurrently on two books
    const { voucher: sharedVoucher } = await createAndActivateVoucher(
      buyerJwt,
      { pageCount: 5 }
    );
    expect(
      (
        await handleApiRequest(
          new Request(
            `https://api.invalid/v1/gift-vouchers/${sharedVoucher.voucherToken}/claim`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${recipientJwt}` },
            }
          ),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(200);

    const bookA = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-race-1",
      runtimeEnv,
      launcher,
      5,
      "race-book-a"
    );
    const bookB = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-race-1",
      runtimeEnv,
      launcher,
      5,
      "race-book-b"
    );

    const [resA, resB] = await Promise.all([
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${bookA.bookId}/redeem-gift`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${recipientJwt}`,
              "Content-Type": "application/json",
              "Idempotency-Key": "race-same-voucher-a",
            },
            body: JSON.stringify({
              voucherId: sharedVoucher.voucherId,
              mode: "preview_only",
            }),
          }
        ),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      ),
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${bookB.bookId}/redeem-gift`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${recipientJwt}`,
              "Content-Type": "application/json",
              "Idempotency-Key": "race-same-voucher-b",
            },
            body: JSON.stringify({
              voucherId: sharedVoucher.voucherId,
              mode: "preview_only",
            }),
          }
        ),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      ),
    ]);
    expect([resA?.status, resB?.status].sort()).toEqual([201, 409]);

    const paidOrdersForVoucher = await env.PIPELINE_DB.prepare(
      "SELECT count(*) AS count FROM orders WHERE gift_voucher_id = ? AND status = 'paid'"
    )
      .bind(sharedVoucher.voucherId)
      .first<{ count: number }>();
    expect(Number(paidOrdersForVoucher?.count)).toBe(1);

    // Case B: Two different vouchers redeemed concurrently on the same book
    const { voucher: voucher1 } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 5,
    });
    const { voucher: voucher2 } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 5,
    });
    for (const v of [voucher1, voucher2]) {
      expect(
        (
          await handleApiRequest(
            new Request(
              `https://api.invalid/v1/gift-vouchers/${v.voucherToken}/claim`,
              {
                method: "POST",
                headers: { Authorization: `Bearer ${recipientJwt}` },
              }
            ),
            runtimeEnv,
            { launcher, stripeClient: stripe }
          )
        )?.status
      ).toBe(200);
    }

    const bookC = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-race-1",
      runtimeEnv,
      launcher,
      5,
      "race-book-c"
    );

    const [res1, res2] = await Promise.all([
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${bookC.bookId}/redeem-gift`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${recipientJwt}`,
              "Content-Type": "application/json",
              "Idempotency-Key": "race-same-book-v1",
            },
            body: JSON.stringify({
              voucherId: voucher1.voucherId,
              mode: "preview_only",
            }),
          }
        ),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      ),
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${bookC.bookId}/redeem-gift`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${recipientJwt}`,
              "Content-Type": "application/json",
              "Idempotency-Key": "race-same-book-v2",
            },
            body: JSON.stringify({
              voucherId: voucher2.voucherId,
              mode: "preview_only",
            }),
          }
        ),
        runtimeEnv,
        { launcher, stripeClient: stripe }
      ),
    ]);
    expect([res1?.status, res2?.status].sort()).toEqual([201, 409]);

    const loserVoucherId =
      res1?.status === 201 ? voucher2.voucherId : voucher1.voucherId;
    const loserRow = await env.PIPELINE_DB.prepare(
      "SELECT status FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(loserVoucherId)
      .first<{ status: string }>();
    // Losing voucher must remain claimed (not corrupted to redeemed)
    expect(loserRow?.status).toBe("claimed");
  });

  it("invalidates stale pending orders on voucher redemption and ignores late webhook for stale order", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const recipientJwt = await signJwt("recipient-stale-1", {
      email: "stale-recipient@example.com",
    });

    const { voucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 5,
    });
    expect(
      (
        await handleApiRequest(
          new Request(
            `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${recipientJwt}` },
            }
          ),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(200);

    const { bookId } = await createBookWithApprovedPreview(
      recipientJwt,
      "recipient-stale-1",
      runtimeEnv,
      launcher,
      5,
      "stale-pending-book"
    );

    // Create a pending regular Stripe checkout order on the same book
    const bookCheckoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "stale-checkout-key-1",
        },
        body: JSON.stringify({ mode: "preview_only" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(bookCheckoutRes?.status).toBe(201);
    const { orderId: staleOrderId, checkoutUrl: staleCheckoutUrl } =
      (await bookCheckoutRes!.json()) as {
        orderId: string;
        checkoutUrl: string;
      };
    const staleSessionId = staleCheckoutUrl.split("/").pop()!;

    // Now redeem the gift voucher on the book
    const redeemRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${recipientJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "stale-redeem-key-1",
        },
        body: JSON.stringify({
          voucherId: voucher.voucherId,
          mode: "preview_only",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(redeemRes?.status).toBe(201);

    // Stale pending order was marked failed
    const staleRow = await env.PIPELINE_DB.prepare(
      "SELECT status FROM orders WHERE order_id = ?"
    )
      .bind(staleOrderId)
      .first<{ status: string }>();
    expect(staleRow?.status).toBe("failed");

    // Late checkout.session.completed for the stale order does not crash or create a second paid order
    const lateWebhookRes = await sendSignedWebhook(
      runtimeEnv,
      launcher,
      stripe,
      {
        id: "evt_late_stale_order",
        type: "checkout.session.completed",
        data: {
          object: {
            id: staleSessionId,
            payment_status: "paid",
            payment_intent: "pi_late_stale",
            metadata: { orderId: staleOrderId },
          },
        },
      }
    );
    expect(lateWebhookRes.status).toBe(200);

    const paidCount = await env.PIPELINE_DB.prepare(
      "SELECT count(*) AS count FROM orders WHERE book_id = ? AND status = 'paid'"
    )
      .bind(bookId)
      .first<{ count: number }>();
    expect(Number(paidCount?.count)).toBe(1);
  });

  it("ignores partial refunds, supports expanded payment_intent object, and never resurrects revoked/disputed/expired vouchers on late checkout webhook", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });
    const { voucher, sessionId, paymentIntentId } =
      await createAndActivateVoucher(buyerJwt, {
        pageCount: 10,
        paymentIntentId: "pi_partial_and_expanded",
      });

    // Partial refund (refunded: false) must be ignored
    const partialRes = await sendSignedWebhook(runtimeEnv, launcher, stripe, {
      id: "evt_partial_refund",
      type: "charge.refunded",
      data: {
        object: {
          id: "ch_partial",
          payment_intent: { id: paymentIntentId },
          refunded: false,
          amount_refunded: 200,
        },
      },
    });
    expect(partialRes.status).toBe(200);

    const afterPartial = await env.PIPELINE_DB.prepare(
      "SELECT status FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucher.voucherId)
      .first<{ status: string }>();
    expect(afterPartial?.status).toBe("active");

    // Full refund with expanded payment_intent object revokes the voucher
    const fullRefundRes = await sendSignedWebhook(
      runtimeEnv,
      launcher,
      stripe,
      {
        id: "evt_full_refund_expanded",
        type: "charge.refunded",
        data: {
          object: {
            id: "ch_full",
            payment_intent: { id: paymentIntentId },
            refunded: true,
          },
        },
      }
    );
    expect(fullRefundRes.status).toBe(200);

    // Late/replayed checkout.session.completed must NOT resurrect refunded voucher
    const lateCompleteRes = await sendSignedWebhook(
      runtimeEnv,
      launcher,
      stripe,
      {
        id: "evt_late_resurrect",
        type: "checkout.session.completed",
        data: {
          object: {
            id: sessionId,
            payment_status: "paid",
            payment_intent: paymentIntentId,
            metadata: {
              checkoutKind: "gift_voucher",
              voucherId: voucher.voucherId,
            },
          },
        },
      }
    );
    expect(lateCompleteRes.status).toBe(200);

    const afterLate = await env.PIPELINE_DB.prepare(
      "SELECT status FROM gift_vouchers WHERE voucher_id = ?"
    )
      .bind(voucher.voucherId)
      .first<{ status: string }>();
    expect(afterLate?.status).toBe("refunded");
  });

  it("cleans up dangling pending_payment row on Stripe failure, validates redirect URLs, sets no-store on /sent, and supports email-less claimed JWTs without slot inflation", async () => {
    const buyerJwt = await signJwt("buyer-1", { email: "grandma@example.com" });

    // 1. Non-string and cross-origin successUrl/cancelUrl rejected with 400 invalid_checkout_url
    const nonStringUrlRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "bad-url-nonstring-1",
        },
        body: JSON.stringify({ pageCount: 5, successUrl: 12345 }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(nonStringUrlRes?.status).toBe(400);
    expect(((await nonStringUrlRes!.json()) as { code: string }).code).toBe(
      "invalid_checkout_url"
    );

    const crossOriginUrlRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "bad-url-crossorigin-1",
        },
        body: JSON.stringify({
          pageCount: 5,
          cancelUrl: "https://evil.example.com/phish",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(crossOriginUrlRes?.status).toBe(400);
    expect(((await crossOriginUrlRes!.json()) as { code: string }).code).toBe(
      "invalid_checkout_url"
    );

    // Same-origin URL with {VOUCHER_ID} substitution succeeds
    const validUrlRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "good-url-subst-1",
        },
        body: JSON.stringify({
          pageCount: 5,
          successUrl: "https://studio.pictobook.app/gifts/{VOUCHER_ID}?done=1",
        }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(validUrlRes?.status).toBe(201);
    const { voucherId: substVoucherId } = (await validUrlRes!.json()) as {
      voucherId: string;
    };
    expect(
      stripe.voucherCalls[stripe.voucherCalls.length - 1]!.successUrl
    ).toBe(`https://studio.pictobook.app/gifts/${substVoucherId}?done=1`);

    // 2. Stripe failure cleans up dangling pending_payment row so it does not pollute rate limit
    const failingStripe: StripeClient = {
      async createCheckoutSession() {
        throw new Error("stripe down");
      },
      async createGiftVoucherCheckoutSession() {
        throw new Error("stripe down");
      },
    };
    const failRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${buyerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "stripe-fail-cleanup-1",
        },
        body: JSON.stringify({ pageCount: 5 }),
      }),
      runtimeEnv,
      { launcher, stripeClient: failingStripe }
    );
    expect(failRes?.status).toBe(500);
    const totalBuyerVouchers = await env.PIPELINE_DB.prepare(
      "SELECT count(*) AS count FROM gift_vouchers WHERE buyer_user_id = ?"
    )
      .bind("buyer-1")
      .first<{ count: number }>();
    // Only the 1 successful voucher exists; the failed one was cleaned up
    expect(Number(totalBuyerVouchers?.count)).toBe(1);

    // 3. GET /v1/gift-vouchers/sent and /sent/{id} return Cache-Control: private, no-store
    const sentListRes = await handleApiRequest(
      new Request("https://api.invalid/v1/gift-vouchers/sent", {
        method: "GET",
        headers: { Authorization: `Bearer ${buyerJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(sentListRes?.status).toBe(200);
    expect(sentListRes?.headers.get("Cache-Control")).toBe("private, no-store");

    const sentOneRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-vouchers/sent/${substVoucherId}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${buyerJwt}` },
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(sentOneRes?.status).toBe(200);
    expect(sentOneRes?.headers.get("Cache-Control")).toBe("private, no-store");

    // 4. Email-less JWT recipient can claim, passes alpha gating, and redeemed voucher doesn't inflate maxBooksPerUser
    runtimeEnv.MAX_BOOKS_PER_USER = "1";
    const { voucher } = await createAndActivateVoucher(buyerJwt, {
      pageCount: 5,
    });
    const noEmailRecipientJwt = await signJwt("recipient-no-email");

    expect(
      (
        await handleApiRequest(
          new Request(
            `https://api.invalid/v1/gift-vouchers/${voucher.voucherToken}/claim`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${noEmailRecipientJwt}` },
            }
          ),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(200);

    // Passes alpha gating even without email in JWT
    const cfgBeforeRedeem = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        method: "GET",
        headers: { Authorization: `Bearer ${noEmailRecipientJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(cfgBeforeRedeem?.status).toBe(200);
    expect(
      ((await cfgBeforeRedeem!.json()) as { maxBooksPerUser: number })
        .maxBooksPerUser
    ).toBe(2);

    const { bookId } = await createBookWithApprovedPreview(
      noEmailRecipientJwt,
      "recipient-no-email",
      runtimeEnv,
      launcher,
      5,
      "no-email-book"
    );
    expect(
      (
        await handleApiRequest(
          new Request(`https://api.invalid/v1/books/${bookId}/redeem-gift`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${noEmailRecipientJwt}`,
              "Content-Type": "application/json",
              "Idempotency-Key": "no-email-redeem-1",
            },
            body: JSON.stringify({
              voucherId: voucher.voucherId,
              mode: "preview_only",
            }),
          }),
          runtimeEnv,
          { launcher, stripeClient: stripe }
        )
      )?.status
    ).toBe(201);

    // After redemption, maxBooksPerUser returns to 1 (no slot inflation)
    const cfgAfterRedeem = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        method: "GET",
        headers: { Authorization: `Bearer ${noEmailRecipientJwt}` },
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(cfgAfterRedeem?.status).toBe(200);
    expect(
      ((await cfgAfterRedeem!.json()) as { maxBooksPerUser: number })
        .maxBooksPerUser
    ).toBe(1);
  });

  it("preserves pre-existing orders rows when applying migration 0020_gift_vouchers.sql", async () => {
    await reset();
    const allMigrations = Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[];
    const before0020 = allMigrations.filter(m => !m.name.startsWith("0020_"));
    const only0020 = allMigrations.filter(m => m.name.startsWith("0020_"));
    expect(only0020).toHaveLength(1);

    await applyD1Migrations(env.PIPELINE_DB, before0020);

    const now = new Date().toISOString();
    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
         VALUES ('book-pre-0020', 'owner-pre', 'draft', ?, ?)`
      ).bind(now, now),
      env.PIPELINE_DB.prepare(
        `INSERT INTO book_runs
           (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, run_kind, created_at, updated_at)
         VALUES ('run-pre-0020', 'book-pre-0020', 'completed', 'classic', 100000, 0, 'primary', ?, ?)`
      ).bind(now, now),
      env.PIPELINE_DB.prepare(
        `INSERT INTO orders
           (order_id, user_id, book_id, run_id, mode, status, paid_page_count,
            base_included_pages, base_cents, extra_page_cents, total_cents,
            currency, is_gift, payer_name, gift_message, created_at, paid_at)
         VALUES ('order-pre-0020', 'owner-pre', 'book-pre-0020', 'run-pre-0020',
                 'preview_only', 'paid', 5, 5, 499, 75, 499,
                 'usd', 1, 'Aunt Bea', 'Have fun!', ?, ?)`
      ).bind(now, now),
    ]);

    await applyD1Migrations(env.PIPELINE_DB, only0020);

    const preserved = await env.PIPELINE_DB.prepare(
      `SELECT order_id, total_cents, payer_name, gift_message, gift_voucher_id
       FROM orders WHERE order_id = 'order-pre-0020'`
    ).first<{
      order_id: string;
      total_cents: number;
      payer_name: string | null;
      gift_message: string | null;
      gift_voucher_id: string | null;
    }>();
    expect(preserved).toEqual({
      order_id: "order-pre-0020",
      total_cents: 499,
      payer_name: "Aunt Bea",
      gift_message: "Have fun!",
      gift_voucher_id: null,
    });
  });
});
