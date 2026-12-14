import { env } from "cloudflare:workers";
import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import { PDFDocument } from "pdf-lib";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { sha256Hex } from "../src/api/auth.js";
import type { BookRunLauncher } from "../src/api/pipelineApi.js";
import { handleApiRequest, type RuntimeEnv } from "../src/api/router.js";
import {
  computeStripeWebhookSignature,
  type CreateCheckoutSessionInput,
  type StripeClient,
} from "../src/api/stripe.js";

const MINI_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAC0lEQVQImWNgwAIAABUAAbJuDnMAAAAASUVORK5CYII="
  ),
  char => char.charCodeAt(0)
);

const PHOTO_BYTES = new TextEncoder().encode("synthetic-christmas-photo");
const WEBHOOK_SECRET = "whsec_christmas_test_secret";

let testKeyPair: CryptoKeyPair;
let testPublicJwk: JsonWebKey & { kid: string };
const TEST_KID = "checkout-test-kid-001";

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
  readonly calls: CreateCheckoutSessionInput[] = [];
  private seq = 0;

  async createCheckoutSession(input: CreateCheckoutSessionInput) {
    this.calls.push(input);
    this.seq += 1;
    const sessionId = `cs_test_${this.seq}`;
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

async function approveAllPagesOnRun(
  runId: string,
  reviewerId: string
): Promise<string[]> {
  const pages = await env.PIPELINE_DB.prepare(
    "SELECT page_id FROM pages WHERE run_id = ? ORDER BY page_id"
  )
    .bind(runId)
    .all<{ page_id: string }>();
  const now = new Date().toISOString();
  const pngSha = await digestBytes(MINI_PNG);
  const pageIds: string[] = [];

  for (const row of pages.results) {
    const pageId = row.page_id;
    pageIds.push(pageId);
    const opId = `op-${pageId}`;
    const candId = `cand-${pageId}`;
    const artId = `clean-${pageId}`;
    const revId = `rev-${pageId}`;
    const objectKey = `books/test/runs/${runId}/pages/${pageId}/clean.png`;

    await env.PIPELINE_ARTIFACTS.put(objectKey, MINI_PNG, {
      httpMetadata: { contentType: "image/png" },
      customMetadata: { artifactId: artId, sha256: pngSha },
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
        artId,
        runId,
        pageId,
        opId,
        objectKey,
        pngSha,
        MINI_PNG.byteLength,
        now
      ),
      env.PIPELINE_DB.prepare(
        `INSERT INTO candidates
           (candidate_id, page_id, operation_id, repair_round_id,
            generation_kind, ordinal, raw_artifact_id, clean_artifact_id, created_at)
         VALUES (?, ?, ?, NULL, 'initial', 1, NULL, ?, ?)`
      ).bind(candId, pageId, opId, artId, now),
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
  return pageIds;
}

async function createBookAndStartRun(
  jwt: string,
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
      body: JSON.stringify({ title: "Christmas Memories" }),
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
    uploads: Array<{
      uploadIntentId: string;
      photoId: string;
      artifactId: string;
      uploadUrl: string;
    }>;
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

  return { bookId, runId, uploads };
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

describe("Christmas launch checkout, queued remainder, PDF gating & public signup", () => {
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
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates only 5 preview pages for a 12-photo upload, queues photos 6..12, and exposes pricing config", async () => {
    const jwt = await signJwt("user-preview", {
      email: "preview@example.com",
    });

    const configRes = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      runtimeEnv
    );
    expect(configRes?.status).toBe(200);
    expect(await configRes!.json()).toMatchObject({
      minPhotosPerRun: 5,
      maxPhotosPerRun: 30,
      previewPageCount: 5,
      maxBookPages: 30,
      basePriceCents: 499,
      extraPageCents: 75,
    });

    const { bookId, runId, uploads } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      12,
      "twelve-photos"
    );
    expect(uploads).toHaveLength(12);
    expect(launcher.started).toEqual([runId]);

    const photoCount = await env.PIPELINE_DB.prepare(
      "SELECT count(*) AS count FROM photos WHERE run_id = ?"
    )
      .bind(runId)
      .first<{ count: number }>();
    const pageCount = await env.PIPELINE_DB.prepare(
      "SELECT count(*) AS count FROM pages WHERE run_id = ?"
    )
      .bind(runId)
      .first<{ count: number }>();
    expect(photoCount?.count).toBe(12);
    expect(pageCount?.count).toBe(5);

    const runRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/runs/${runId}`, {
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      runtimeEnv
    );
    expect(runRes?.status).toBe(200);
    const runBody = (await runRes!.json()) as Record<string, unknown>;
    expect(runBody).toMatchObject({
      totalPageCount: 5,
      queuedPhotoCount: 7,
      previewPageCount: 5,
      maxBookPages: 30,
      order: null,
      printablePdfEnabled: false,
    });
    expect(runBody.pages).toHaveLength(5);
    expect(runBody.photos).toHaveLength(12);

    const listRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      runtimeEnv
    );
    expect(listRes?.status).toBe(200);
    const listBody = (await listRes!.json()) as {
      books: Array<Record<string, unknown>>;
    };
    expect(listBody.books[0]).toMatchObject({
      bookId,
      queuedPhotoCount: 7,
      previewPageCount: 5,
      maxBookPages: 30,
      order: null,
    });
  });

  it("handles preview_only checkout (with 4-page removal floor at $4.99), webhook auth, PDF unlock, and paid-book guardrails", async () => {
    const userId = "user-preview-only";
    const jwt = await signJwt(userId, { email: "buyer@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      8,
      "preview-only"
    );

    // Checkout before preview approval fails with 409 preview_not_approved
    const unapprovedCheckout = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "checkout-before-approval",
        },
        body: JSON.stringify({ runId, mode: "preview_only" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(unapprovedCheckout?.status).toBe(409);
    expect(await unapprovedCheckout!.json()).toMatchObject({
      code: "preview_not_approved",
    });

    const pageIds = await approveAllPagesOnRun(runId, userId);

    // Remove 1 of the 5 preview pages -> 4 included pages still costs $4.99
    const excludeRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/pages/${pageIds[4]}/inclusion`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${jwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": "exclude-page-5",
          },
          body: JSON.stringify({ included: false }),
        }
      ),
      runtimeEnv
    );
    expect(excludeRes?.status).toBe(200);

    // Unpaid PDF download is blocked when PRINTABLE_PDF_ENABLED is false
    const unpaidPdf = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        { headers: { Authorization: `Bearer ${jwt}` } }
      ),
      runtimeEnv
    );
    expect(unpaidPdf?.status).toBe(404);

    // Create preview_only checkout
    const checkoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "checkout-preview-only-001",
        },
        body: JSON.stringify({ runId, mode: "preview_only" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(checkoutRes?.status).toBe(201);
    const checkoutBody = (await checkoutRes!.json()) as {
      orderId: string;
      checkoutUrl: string;
      mode: string;
      paidPageCount: number;
      totalCents: number;
      currency: string;
    };
    expect(checkoutBody).toMatchObject({
      mode: "preview_only",
      paidPageCount: 4,
      totalCents: 499,
      currency: "usd",
    });
    expect(stripe.calls).toHaveLength(1);
    expect(stripe.calls[0]!.lineItems).toEqual([
      {
        name: "Pictobook Printable Coloring Book (5 pages)",
        unitAmountCents: 499,
        quantity: 1,
        currency: "usd",
      },
    ]);

    // Webhook rejects invalid signature without requiring Clerk JWT
    const webhookPayload = JSON.stringify({
      id: "evt_preview_only",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          payment_intent: "pi_test_1",
          payment_status: "paid",
          metadata: { orderId: checkoutBody.orderId },
        },
      },
    });
    const badSigRes = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": "t=123,v1=deadbeef",
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher }
    );
    expect(badSigRes?.status).toBe(400);

    // Valid webhook marks order paid and does NOT launch remainder run
    const validSig = await computeStripeWebhookSignature(
      webhookPayload,
      Math.floor(Date.now() / 1000),
      WEBHOOK_SECRET
    );
    const webhookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": validSig,
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher }
    );
    expect(webhookRes?.status).toBe(200);
    expect(await webhookRes!.json()).toEqual({ received: true });
    expect(launcher.started).toEqual([runId]); // No remainder run launched

    // GET /v1/books/:bookId/orders lists the paid order
    const ordersRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/orders`, {
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      runtimeEnv
    );
    expect(ordersRes?.status).toBe(200);
    expect(await ordersRes!.json()).toMatchObject({
      orders: [
        {
          orderId: checkoutBody.orderId,
          mode: "preview_only",
          status: "paid",
          paidPageCount: 4,
          totalCents: 499,
          remainderRunId: null,
        },
      ],
    });

    // Printable PDF is now unlocked!
    const paidPdfRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        { headers: { Authorization: `Bearer ${jwt}` } }
      ),
      runtimeEnv
    );
    expect(paidPdfRes?.status).toBe(200);
    const pdf = await PDFDocument.load(await paidPdfRes!.arrayBuffer());
    expect(pdf.getPageCount()).toBe(6); // cover + 4 included pages + back

    // Second checkout on already-paid book fails with 409 already_paid
    const secondCheckout = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "checkout-preview-only-002",
        },
        body: JSON.stringify({ runId, mode: "full_book" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(secondCheckout?.status).toBe(409);
    expect(await secondCheckout!.json()).toMatchObject({
      code: "already_paid",
    });

    // Adding new pages to a paid book is blocked with 409 book_already_paid
    const addPagesRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/pages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${jwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": "add-pages-after-paid",
          },
          body: JSON.stringify({
            photos: [
              {
                contentType: "image/jpeg",
                byteSize: PHOTO_BYTES.byteLength,
                sha256: await digestBytes(PHOTO_BYTES),
              },
            ],
          }),
        }
      ),
      runtimeEnv
    );
    expect(addPagesRes?.status).toBe(409);
    expect(await addPagesRes!.json()).toMatchObject({
      code: "book_already_paid",
    });
  });

  it("handles full_book checkout, idempotently launches remainder run for photos 6..12, and unlocks PDF once approved", async () => {
    const userId = "user-full-book";
    const jwt = await signJwt(userId, { email: "fullbook@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      12,
      "full-book"
    );

    await approveAllPagesOnRun(runId, userId);

    const checkoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "checkout-full-book-001",
        },
        body: JSON.stringify({ runId, mode: "full_book" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(checkoutRes?.status).toBe(201);
    const checkoutBody = (await checkoutRes!.json()) as {
      orderId: string;
      paidPageCount: number;
      totalCents: number;
    };
    expect(checkoutBody).toMatchObject({
      paidPageCount: 12,
      totalCents: 1024,
    });
    expect(stripe.calls[0]!.lineItems).toEqual([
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
    ]);

    const webhookPayload = JSON.stringify({
      id: "evt_full_book",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          payment_intent: "pi_test_full",
          payment_status: "paid",
          metadata: { orderId: checkoutBody.orderId },
        },
      },
    });
    const sig = await computeStripeWebhookSignature(
      webhookPayload,
      Math.floor(Date.now() / 1000),
      WEBHOOK_SECRET
    );

    // First webhook delivery marks paid and launches remainder run
    const firstWebhook = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": sig,
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher }
    );
    expect(firstWebhook?.status).toBe(200);
    expect(launcher.started).toHaveLength(2);
    const remainderRunId = launcher.started[1]!;

    // Replaying the webhook is idempotent (no second remainder run!)
    const replayWebhook = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": sig,
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher }
    );
    expect(replayWebhook?.status).toBe(200);
    expect(launcher.started).toHaveLength(2);

    // Remainder run has 7 pages reusing existing source_artifact_ids; queuedPhotoCount is now 0
    const remainderPages = await env.PIPELINE_DB.prepare(
      "SELECT count(*) AS count FROM pages WHERE run_id = ?"
    )
      .bind(remainderRunId)
      .first<{ count: number }>();
    expect(remainderPages?.count).toBe(7);

    const runAfterWebhook = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/runs/${runId}`, {
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      runtimeEnv
    );
    expect(await runAfterWebhook!.json()).toMatchObject({
      queuedPhotoCount: 0,
      printablePdfEnabled: true,
      order: {
        orderId: checkoutBody.orderId,
        mode: "full_book",
        status: "paid",
        paidPageCount: 12,
        totalCents: 1024,
        remainderRunId,
      },
    });

    // PDF is 409 printable_pdf_not_ready while remainder pages are still unapproved
    const pdfPending = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        { headers: { Authorization: `Bearer ${jwt}` } }
      ),
      runtimeEnv
    );
    expect(pdfPending?.status).toBe(409);
    expect(await pdfPending!.json()).toMatchObject({
      code: "printable_pdf_not_ready",
    });

    // Approve all 7 remainder pages -> PDF unlocks with all 12 coloring pages + cover + back
    await approveAllPagesOnRun(remainderRunId, userId);
    const pdfReady = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
        { headers: { Authorization: `Bearer ${jwt}` } }
      ),
      runtimeEnv
    );
    expect(pdfReady?.status).toBe(200);
    const pdf = await PDFDocument.load(await pdfReady!.arrayBuffer());
    expect(pdf.getPageCount()).toBe(14); // cover + 12 coloring pages + back
  });

  it("counts only unpaid books toward MAX_BOOKS_PER_USER so paying resets the cap", async () => {
    const userId = "user-capped";
    const jwt = await signJwt(userId, { email: "capped@example.com" });
    const cappedEnv: RuntimeEnv = {
      ...runtimeEnv,
      MAX_BOOKS_PER_USER: "1",
    };

    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      cappedEnv,
      launcher,
      5,
      "cap-reset"
    );

    // Second book blocked while first is unpaid
    const blocked = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Idempotency-Key": "cap-book-2-blocked",
        },
      }),
      cappedEnv
    );
    expect(blocked?.status).toBe(403);
    expect(await blocked!.json()).toMatchObject({ code: "book_limit_reached" });

    // Pay for book 1
    await approveAllPagesOnRun(runId, userId);
    const checkoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "cap-book-1-checkout",
        },
        body: JSON.stringify({ runId, mode: "preview_only" }),
      }),
      cappedEnv,
      { stripeClient: stripe, launcher }
    );
    expect(checkoutRes?.status).toBe(201);
    const { orderId } = (await checkoutRes!.json()) as { orderId: string };

    const webhookPayload = JSON.stringify({
      id: "evt_cap_paid",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          payment_intent: "pi_cap_1",
          payment_status: "paid",
          metadata: { orderId },
        },
      },
    });
    const sig = await computeStripeWebhookSignature(
      webhookPayload,
      Math.floor(Date.now() / 1000),
      WEBHOOK_SECRET
    );
    const webhookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": sig,
        },
        body: webhookPayload,
      }),
      cappedEnv,
      { launcher }
    );
    expect(webhookRes?.status).toBe(200);

    // Now the customer can immediately create a second book!
    const allowed = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Idempotency-Key": "cap-book-2-allowed",
        },
      }),
      cappedEnv
    );
    expect(allowed?.status).toBe(201);
  });

  it("bypasses alpha invite gate when PUBLIC_SIGNUP_ENABLED=true while keeping /v1/admin/* admin-only", async () => {
    const uninvitedJwt = await signJwt("user-public", {
      email: "newcustomer@example.com",
    });
    const gatedEnv: RuntimeEnv = {
      ...runtimeEnv,
      ALPHA_ALLOWED_EMAILS: "invited@example.com",
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
    };

    // Blocked when PUBLIC_SIGNUP_ENABLED is not "true"
    const gatedRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${uninvitedJwt}` },
      }),
      gatedEnv
    );
    expect(gatedRes?.status).toBe(403);
    expect(await gatedRes!.json()).toMatchObject({
      code: "alpha_access_required",
    });

    // Allowed on customer routes when PUBLIC_SIGNUP_ENABLED === "true"
    const publicEnv: RuntimeEnv = {
      ...gatedEnv,
      PUBLIC_SIGNUP_ENABLED: "true",
    };
    const publicBooksRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${uninvitedJwt}` },
      }),
      publicEnv
    );
    expect(publicBooksRes?.status).toBe(200);

    // Admin routes remain strictly admin-only even when PUBLIC_SIGNUP_ENABLED === "true"
    const adminRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${uninvitedJwt}` },
      }),
      publicEnv
    );
    expect(adminRes?.status).toBe(403);
    expect(await adminRes!.json()).toMatchObject({
      code: "admin_access_required",
    });
  });

  it("returns 503 on Stripe webhook when STRIPE_WEBHOOK_SECRET is not configured", async () => {
    const noSecretEnv: RuntimeEnv = {
      ...runtimeEnv,
      STRIPE_WEBHOOK_SECRET: undefined,
    };
    const res = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        body: "{}",
      }),
      noSecretEnv
    );
    expect(res?.status).toBe(503);
    expect(await res!.json()).toMatchObject({
      code: "stripe_webhook_not_configured",
    });
  });

  it("keeps preview pages attached to the top 5 photos when photo order changes before start", async () => {
    const jwt = await signJwt("user-reorder", { email: "reorder@example.com" });
    const createBookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Idempotency-Key": "reorder-book",
        },
      }),
      runtimeEnv
    );
    const { bookId } = (await createBookRes!.json()) as { bookId: string };
    const photoSha = await sha256Hex("reorder-photo");
    const createRunRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/runs`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "reorder-run",
        },
        body: JSON.stringify({
          photos: Array.from({ length: 7 }, () => ({
            contentType: "image/jpeg",
            byteSize: 100,
            sha256: photoSha,
          })),
        }),
      }),
      runtimeEnv
    );
    const { runId, uploads } = (await createRunRes!.json()) as {
      runId: string;
      uploads: Array<{ photoId: string }>;
    };
    const reversedPhotoIds = uploads.map(u => u.photoId).reverse();

    const reorderRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${runId}/photo-order`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${jwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": "reorder-photos",
          },
          body: JSON.stringify({ photoIds: reversedPhotoIds }),
        }
      ),
      runtimeEnv
    );
    expect(reorderRes?.status).toBe(200);

    const pagePhotoRows = await env.PIPELINE_DB.prepare(
      `SELECT p.photo_id, ph.ordinal
       FROM pages p
       JOIN photos ph ON ph.photo_id = p.photo_id
       WHERE p.run_id = ?
       ORDER BY ph.ordinal ASC`
    )
      .bind(runId)
      .all<{ photo_id: string; ordinal: number }>();

    expect(pagePhotoRows.results.map(r => r.ordinal)).toEqual([1, 2, 3, 4, 5]);
    expect(pagePhotoRows.results.map(r => r.photo_id)).toEqual(
      reversedPhotoIds.slice(0, 5)
    );
  });

  it("marks order paid when 100%-off promo code completes with payment_status=no_payment_required", async () => {
    const userId = "user-promo-free";
    const jwt = await signJwt(userId, { email: "promo@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      5,
      "promo-free"
    );
    await approveAllPagesOnRun(runId, userId);

    const checkoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "promo-free-checkout",
        },
        body: JSON.stringify({ runId, mode: "preview_only" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(checkoutRes?.status).toBe(201);
    const { orderId } = (await checkoutRes!.json()) as { orderId: string };

    const webhookPayload = JSON.stringify({
      id: "evt_promo_free",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          payment_intent: null,
          payment_status: "no_payment_required",
          metadata: { orderId },
        },
      },
    });
    const sig = await computeStripeWebhookSignature(
      webhookPayload,
      Math.floor(Date.now() / 1000),
      WEBHOOK_SECRET
    );
    const webhookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": sig,
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher }
    );
    expect(webhookRes?.status).toBe(200);

    const orderRow = await env.PIPELINE_DB.prepare(
      `SELECT status FROM orders WHERE order_id = ?`
    )
      .bind(orderId)
      .first<{ status: string }>();
    expect(orderRow?.status).toBe("paid");
  });

  it("creates a localized French EUR checkout session and stores currency='eur' in D1", async () => {
    const userId = "user-fr-checkout";
    const jwt = await signJwt(userId, { email: "parent-fr@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      8,
      "fr-eur"
    );
    await approveAllPagesOnRun(runId, userId);

    const checkoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "fr-eur-checkout-1",
        },
        body: JSON.stringify({
          runId,
          mode: "full_book",
          currency: "EUR",
          locale: "FR",
        }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(checkoutRes?.status).toBe(201);
    const body = (await checkoutRes!.json()) as {
      orderId: string;
      checkoutUrl: string;
      mode: string;
      paidPageCount: number;
      totalCents: number;
      currency: string;
    };
    expect(body).toMatchObject({
      mode: "full_book",
      paidPageCount: 8,
      totalCents: 499 + 3 * 75,
      currency: "eur",
    });

    expect(stripe.calls).toHaveLength(1);
    expect(stripe.calls[0]!.locale).toBe("fr");
    expect(stripe.calls[0]!.lineItems).toEqual([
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
    ]);

    const orderRow = await env.PIPELINE_DB.prepare(
      `SELECT currency, total_cents FROM orders WHERE order_id = ?`
    )
      .bind(body.orderId)
      .first<{ currency: string; total_cents: number }>();
    expect(orderRow).toEqual({ currency: "eur", total_cents: 724 });
  });

  it("defaults checkout currency to usd and locale to en when omitted", async () => {
    const userId = "user-default-usd";
    const jwt = await signJwt(userId, { email: "parent-en@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      5,
      "default-usd"
    );
    await approveAllPagesOnRun(runId, userId);

    const checkoutRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "default-usd-checkout-1",
        },
        body: JSON.stringify({ runId, mode: "preview_only" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(checkoutRes?.status).toBe(201);
    const body = (await checkoutRes!.json()) as {
      orderId: string;
      currency: string;
      totalCents: number;
    };
    expect(body.currency).toBe("usd");
    expect(body.totalCents).toBe(499);
    expect(stripe.calls).toHaveLength(1);
    expect(stripe.calls[0]!.locale).toBe("en");
    expect(stripe.calls[0]!.lineItems).toEqual([
      {
        name: "Pictobook Printable Coloring Book (5 pages)",
        unitAmountCents: 499,
        quantity: 1,
        currency: "usd",
      },
    ]);

    const orderRow = await env.PIPELINE_DB.prepare(
      `SELECT currency FROM orders WHERE order_id = ?`
    )
      .bind(body.orderId)
      .first<{ currency: string }>();
    expect(orderRow?.currency).toBe("usd");
  });

  it("rejects unsupported currency or locale with 400 ApiProblem", async () => {
    const userId = "user-invalid-checkout";
    const jwt = await signJwt(userId, { email: "invalid@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      jwt,
      runtimeEnv,
      launcher,
      5,
      "invalid-curr"
    );
    await approveAllPagesOnRun(runId, userId);

    const badCurrencyRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "bad-currency-key-1",
        },
        body: JSON.stringify({ runId, mode: "preview_only", currency: "gbp" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(badCurrencyRes?.status).toBe(400);
    expect(await badCurrencyRes!.json()).toMatchObject({
      code: "invalid_checkout_currency",
    });

    const badLocaleRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "bad-locale-key-1",
        },
        body: JSON.stringify({ runId, mode: "preview_only", locale: "de" }),
      }),
      runtimeEnv,
      { stripeClient: stripe, launcher }
    );
    expect(badLocaleRes?.status).toBe(400);
    expect(await badLocaleRes!.json()).toMatchObject({
      code: "invalid_checkout_locale",
    });
    expect(stripe.calls).toHaveLength(0);
  });
});
