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
  computeBookVersionHash,
  generateUrlSafeToken,
} from "../src/api/bookVersion.js";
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
const MINI_THUMB = new TextEncoder().encode("synthetic-thumb-webp");
const PHOTO_BYTES = new TextEncoder().encode("synthetic-family-photo");
const WEBHOOK_SECRET = "whsec_gift_checkout_test_secret";

let testKeyPair: CryptoKeyPair;
let testPublicJwk: JsonWebKey & { kid: string };
const TEST_KID = "share-gift-test-kid-001";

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
    const sessionId = `cs_gift_${this.seq}`;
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
): Promise<
  Array<{ pageId: string; cleanArtifactId: string; thumbArtifactId: string }>
> {
  const pages = await env.PIPELINE_DB.prepare(
    "SELECT page_id FROM pages WHERE run_id = ? ORDER BY page_id"
  )
    .bind(runId)
    .all<{ page_id: string }>();
  const now = new Date().toISOString();
  const pngSha = await digestBytes(MINI_PNG);
  const thumbSha = await digestBytes(MINI_THUMB);
  const approved: Array<{
    pageId: string;
    cleanArtifactId: string;
    thumbArtifactId: string;
  }> = [];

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

    approved.push({
      pageId,
      cleanArtifactId: cleanArtId,
      thumbArtifactId: thumbArtId,
    });
  }
  return approved;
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
      body: JSON.stringify({
        title: "Leo's Summer Adventures",
        childName: "Leo",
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

describe("bookVersion helpers", () => {
  it("generates 192-bit URL-safe tokens without +, /, or =", () => {
    const token = generateUrlSafeToken(24);
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const other = generateUrlSafeToken(24);
    expect(other).not.toBe(token);
  });

  it("produces deterministic SHA-256 version hashes sensitive to metadata and pages", async () => {
    const base = {
      title: "My Book",
      childName: "Maya",
      coverTemplate: "classic",
      coverColorMode: "bw",
      dedicationNote: "Happy Birthday!",
      dedicationFrom: "Mom & Dad",
      queuedPhotoCount: 3,
      pages: [
        {
          ordinal: 1,
          originalPageId: "p1",
          pageId: "p1",
          candidateId: "c1",
          cleanArtifactId: "a1",
          cleanObjectKey: "k1",
          cleanByteSize: 123,
          cleanMimeType: "image/png",
          cleanSha256: "a".repeat(64),
          thumbnailArtifactId: null,
          thumbnailObjectKey: null,
        },
      ],
    };

    const h1 = await computeBookVersionHash(base);
    const h2 = await computeBookVersionHash({ ...base });
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h1).toBe(h2);

    const hTitle = await computeBookVersionHash({
      ...base,
      title: "New Title",
    });
    expect(hTitle).not.toBe(h1);

    const hQueued = await computeBookVersionHash({
      ...base,
      queuedPhotoCount: 4,
    });
    expect(hQueued).not.toBe(h1);
  });
});

describe("Shareable read-only preview & forwardable gift checkout", () => {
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
      ALPHA_ALLOWED_USER_IDS: "owner-1,other-user",
      PUBLIC_SIGNUP_ENABLED: "false",
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("manages read-only share links (create, idempotent get, rotate, revoke), serves public preview with zero PII, and scopes local artifact proxy", async () => {
    const ownerJwt = await signJwt("owner-1", { email: "owner@example.com" });
    const otherJwt = await signJwt("other-user", {
      email: "other@example.com",
    });

    const { bookId, runId, uploads } = await createBookAndStartRun(
      ownerJwt,
      runtimeEnv,
      launcher,
      5,
      "share-flow"
    );
    const approvedPages = await approveAllPagesOnRun(runId, "owner-1");

    // Initially no active share
    const initialGet = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    expect(initialGet?.status).toBe(200);
    expect(await initialGet!.json()).toEqual({ share: null });

    // Non-owner cannot create a share for someone else's book
    const forbiddenCreate = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${otherJwt}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      runtimeEnv
    );
    expect(forbiddenCreate?.status).toBe(404);

    // Owner creates share
    const createRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      runtimeEnv
    );
    expect(createRes?.status).toBe(201);
    const created = (await createRes!.json()) as {
      share: {
        shareId: string;
        shareToken: string;
        shareUrl: string;
        createdAt: string;
      };
    };
    expect(created.share.shareToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(created.share.shareUrl).toBe(
      `https://studio.pictobook.app/b/${created.share.shareToken}`
    );

    // Idempotent POST without rotate returns the same active share
    const idempotentRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      runtimeEnv
    );
    expect(idempotentRes?.status).toBe(200);
    expect(await idempotentRes!.json()).toEqual(created);

    // Unauthenticated GET /v1/shares/{token} works with no Authorization header
    const publicRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/shares/${created.share.shareToken}`, {
        headers: { Origin: "https://studio.pictobook.app" },
      }),
      runtimeEnv
    );
    expect(publicRes?.status).toBe(200);
    expect(publicRes?.headers.get("cache-control")).toBe("private, no-store");
    expect(publicRes?.headers.get("access-control-allow-origin")).toBe(
      "https://studio.pictobook.app"
    );

    const previewBody = (await publicRes!.json()) as Record<string, unknown>;
    expect(previewBody).toMatchObject({
      title: "Leo's Summer Adventures",
      childName: "Leo",
      pageCount: 5,
      queuedPhotoCount: 0,
    });
    // Zero PII / internal IDs
    expect(previewBody).not.toHaveProperty("ownerId");
    expect(previewBody).not.toHaveProperty("bookId");
    expect(previewBody).not.toHaveProperty("runId");
    expect(previewBody).not.toHaveProperty("email");
    expect(JSON.stringify(previewBody)).not.toContain("owner-1");
    expect(JSON.stringify(previewBody)).not.toContain("owner@example.com");
    expect(JSON.stringify(previewBody)).not.toContain(uploads[0]!.artifactId);

    const pages = previewBody.pages as Array<{
      ordinal: number;
      previewUrl: string;
      thumbnailUrl: string | null;
    }>;
    expect(pages).toHaveLength(5);
    expect(pages[0]!.ordinal).toBe(1);
    expect(pages[0]!.previewUrl).toBe(
      `/v1/shares/${created.share.shareToken}/artifacts/${approvedPages[0]!.cleanArtifactId}`
    );
    expect(pages[0]!.thumbnailUrl).toBe(
      `/v1/shares/${created.share.shareToken}/artifacts/${approvedPages[0]!.thumbArtifactId}`
    );

    // Local artifact proxy serves approved clean artifact
    const cleanRes = await handleApiRequest(
      new Request(`https://api.invalid${pages[0]!.previewUrl}`),
      runtimeEnv
    );
    expect(cleanRes?.status).toBe(200);
    expect(cleanRes?.headers.get("content-type")).toBe("image/png");
    expect(cleanRes?.headers.get("cache-control")).toBe("private, no-store");
    expect(cleanRes?.headers.get("x-content-type-options")).toBe("nosniff");

    // Local artifact proxy rejects source photo artifact!
    const sourcePhotoAttempt = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/shares/${created.share.shareToken}/artifacts/${uploads[0]!.artifactId}`
      ),
      runtimeEnv
    );
    expect(sourcePhotoAttempt?.status).toBe(404);

    // Rotate share token -> old token immediately returns 404
    const rotateRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ rotate: true }),
      }),
      runtimeEnv
    );
    expect(rotateRes?.status).toBe(201);
    const rotated = (await rotateRes!.json()) as {
      share: { shareId: string; shareToken: string; shareUrl: string };
    };
    expect(rotated.share.shareToken).not.toBe(created.share.shareToken);

    const oldTokenRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/shares/${created.share.shareToken}`),
      runtimeEnv
    );
    expect(oldTokenRes?.status).toBe(404);
    expect(oldTokenRes?.headers.get("cache-control")).toBe("private, no-store");

    const newTokenRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/shares/${rotated.share.shareToken}`),
      runtimeEnv
    );
    expect(newTokenRes?.status).toBe(200);

    // Revoke share -> returns 404 on public endpoint and { share: null } on GET
    const revokeRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    expect(revokeRes?.status).toBe(200);
    expect(await revokeRes!.json()).toEqual({ revoked: true });

    const afterRevokePublic = await handleApiRequest(
      new Request(`https://api.invalid/v1/shares/${rotated.share.shareToken}`),
      runtimeEnv
    );
    expect(afterRevokePublic?.status).toBe(404);

    const afterRevokeOwner = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    expect(await afterRevokeOwner!.json()).toEqual({ share: null });
  });

  it("supports full_book forwardable gift checkout with queued photos, version-change confirmation, guest Stripe session, webhook payer capture, and PII-free post-payment receipt", async () => {
    const ownerJwt = await signJwt("owner-1", { email: "owner@example.com" });

    // Upload 8 photos -> 5 preview pages + 3 queued photos
    const { bookId, runId, uploads } = await createBookAndStartRun(
      ownerJwt,
      runtimeEnv,
      launcher,
      8,
      "gift-full"
    );

    // Draft order fails before pages are human-approved
    const unapprovedDraft = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/draft-orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-draft-unapproved",
        },
        body: JSON.stringify({ mode: "full_book", currency: "eur" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(unapprovedDraft?.status).toBe(409);
    expect(await unapprovedDraft!.json()).toMatchObject({
      code: "preview_not_approved",
    });

    await approveAllPagesOnRun(runId, "owner-1");

    // Create a read-only share link before payment and confirm it works
    const shareBeforePayRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      runtimeEnv
    );
    expect(shareBeforePayRes?.status).toBe(201);
    const { share: activeShareBeforePay } =
      (await shareBeforePayRes!.json()) as {
        share: { shareToken: string };
      };
    const publicShareBeforePay = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/shares/${activeShareBeforePay.shareToken}`
      ),
      runtimeEnv
    );
    expect(publicShareBeforePay?.status).toBe(200);
    const sharePagesBeforePay = (
      (await publicShareBeforePay!.json()) as {
        pages: Array<{ previewUrl: string }>;
      }
    ).pages;
    const shareArtBeforePay = await handleApiRequest(
      new Request(`https://api.invalid${sharePagesBeforePay[0]!.previewUrl}`),
      runtimeEnv
    );
    expect(shareArtBeforePay?.status).toBe(200);

    // Create draft order for full_book (5 approved + 3 queued = 8 pages -> 499 + 3*75 = 724 cents)
    const draftRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/draft-orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-draft-001",
        },
        body: JSON.stringify({ mode: "full_book", currency: "eur" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(draftRes?.status).toBe(201);
    const draft = (await draftRes!.json()) as {
      orderId: string;
      checkoutToken: string;
      checkoutUrl: string;
      expiresAt: string;
      mode: string;
      paidPageCount: number;
      queuedPhotoCount: number;
      totalCents: number;
      currency: string;
      bookVersionHash: string;
    };
    expect(draft.mode).toBe("full_book");
    expect(draft.paidPageCount).toBe(8);
    expect(draft.queuedPhotoCount).toBe(3);
    expect(draft.totalCents).toBe(724);
    expect(draft.currency).toBe("eur");
    expect(draft.checkoutUrl).toBe(
      `https://studio.pictobook.app/g/${draft.checkoutToken}`
    );
    expect(draft.bookVersionHash).toMatch(/^[a-f0-9]{64}$/);

    // Owner sees pending gift order with active checkoutUrl in GET /v1/books/{bookId}/orders
    const ownerOrdersBefore = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/orders`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    expect(ownerOrdersBefore?.status).toBe(200);
    const ordersBefore = (await ownerOrdersBefore!.json()) as {
      orders: Array<Record<string, unknown>>;
    };
    expect(ordersBefore.orders[0]).toMatchObject({
      orderId: draft.orderId,
      isGift: true,
      checkoutToken: draft.checkoutToken,
      checkoutUrl: draft.checkoutUrl,
      bookVersionHash: draft.bookVersionHash,
      payerName: null,
      payerEmail: null,
      giftMessage: null,
    });

    // Unauthenticated GET /v1/gift-orders/{checkoutToken}
    const giftGet1 = await handleApiRequest(
      new Request(`https://api.invalid/v1/gift-orders/${draft.checkoutToken}`),
      runtimeEnv
    );
    expect(giftGet1?.status).toBe(200);
    expect(giftGet1?.headers.get("cache-control")).toBe("private, no-store");
    const giftBody1 = (await giftGet1!.json()) as {
      status: string;
      mode: string;
      readyForCheckout: boolean;
      book: {
        title: string;
        previewPageCount: number;
        queuedPhotoCount: number;
        totalPageCount: number;
        pages: Array<{ ordinal: number; previewUrl: string }>;
      };
      pricing: { paidPageCount: number; totalCents: number; currency: string };
      versionStatus: {
        hasChanged: boolean;
        originalVersionHash: string;
        currentVersionHash: string;
      };
    };
    expect(giftBody1.status).toBe("pending");
    expect(giftBody1.readyForCheckout).toBe(true);
    expect(giftBody1.book.previewPageCount).toBe(5);
    expect(giftBody1.book.queuedPhotoCount).toBe(3);
    expect(giftBody1.book.totalPageCount).toBe(8);
    expect(giftBody1.pricing).toMatchObject({
      paidPageCount: 8,
      totalCents: 724,
      currency: "eur",
    });
    expect(giftBody1.versionStatus.hasChanged).toBe(false);
    expect(giftBody1.versionStatus.currentVersionHash).toBe(
      draft.bookVersionHash
    );

    // Gift artifact proxy serves approved page and blocks source photo
    const giftArtOk = await handleApiRequest(
      new Request(`https://api.invalid${giftBody1.book.pages[0]!.previewUrl}`),
      runtimeEnv
    );
    expect(giftArtOk?.status).toBe(200);
    const giftArtSourceBlocked = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft.checkoutToken}/artifacts/${uploads[0]!.artifactId}`
      ),
      runtimeEnv
    );
    expect(giftArtSourceBlocked?.status).toBe(404);

    // Owner edits the book title after creating the gift link -> version hash changes
    const patchRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "patch-title-after-draft",
        },
        body: JSON.stringify({ title: "Leo's Grand Summer" }),
      }),
      runtimeEnv
    );
    expect(patchRes?.status).toBe(200);

    // Unauthenticated GET reflects live title and flags versionStatus.hasChanged = true
    const giftGet2 = await handleApiRequest(
      new Request(`https://api.invalid/v1/gift-orders/${draft.checkoutToken}`),
      runtimeEnv
    );
    const giftBody2 = (await giftGet2!.json()) as {
      book: { title: string };
      versionStatus: {
        hasChanged: boolean;
        originalVersionHash: string;
        currentVersionHash: string;
      };
    };
    expect(giftBody2.book.title).toBe("Leo's Grand Summer");
    expect(giftBody2.versionStatus.hasChanged).toBe(true);
    expect(giftBody2.versionStatus.originalVersionHash).toBe(
      draft.bookVersionHash
    );
    expect(giftBody2.versionStatus.currentVersionHash).not.toBe(
      draft.bookVersionHash
    );

    // Checkout with stale hash -> 409 book_version_changed
    const staleCheckout = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: draft.bookVersionHash,
            payerName: "Grandma Rose",
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(staleCheckout?.status).toBe(409);
    expect(await staleCheckout!.json()).toMatchObject({
      code: "book_version_changed",
    });

    // Checkout with updated hash but acceptUpdatedVersion omitted -> 409 book_version_changed
    const unacceptedCheckout = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: giftBody2.versionStatus.currentVersionHash,
            payerName: "Grandma Rose",
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(unacceptedCheckout?.status).toBe(409);

    // Checkout with updated hash + acceptUpdatedVersion: true succeeds
    const checkoutRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: giftBody2.versionStatus.currentVersionHash,
            acceptUpdatedVersion: true,
            payerName: "Grandma Rose",
            giftMessage: "Have fun coloring, Leo!",
            locale: "fr",
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(checkoutRes?.status).toBe(200);
    const checkoutBody = (await checkoutRes!.json()) as {
      orderId: string;
      checkoutUrl: string;
      paidPageCount: number;
      totalCents: number;
      currency: string;
    };
    expect(checkoutBody).toEqual({
      orderId: draft.orderId,
      checkoutUrl: "https://checkout.stripe.test/pay/cs_gift_1",
      paidPageCount: 8,
      totalCents: 724,
      currency: "eur",
    });

    // Stripe called as guest payer (no customerEmail) with isGift: true
    expect(stripe.calls).toHaveLength(1);
    expect(stripe.calls[0]!.customerEmail).toBeUndefined();
    expect(stripe.calls[0]!.isGift).toBe(true);
    expect(stripe.calls[0]!.successUrl).toBe(
      `https://studio.pictobook.app/g/${draft.checkoutToken}?checkout=success`
    );
    expect(stripe.calls[0]!.cancelUrl).toBe(
      `https://studio.pictobook.app/g/${draft.checkoutToken}?checkout=cancelled`
    );

    // Stripe webhook completes payment with customer_details
    const webhookPayload = JSON.stringify({
      id: "evt_gift_paid_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_gift_1",
          payment_status: "paid",
          payment_intent: "pi_gift_1",
          metadata: {
            orderId: draft.orderId,
            bookId,
            runId,
            userId: "owner-1",
            mode: "full_book",
            isGift: "true",
          },
          customer_details: {
            email: "Grandma@Example.com",
            name: "Rose Smith",
          },
        },
      },
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await computeStripeWebhookSignature(
      webhookPayload,
      timestamp,
      WEBHOOK_SECRET
    );
    const webhookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "stripe-signature": signature,
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(webhookRes?.status).toBe(200);

    // Remainder run launched for the 3 queued photos
    expect(launcher.started.length).toBe(2); // initial primary run + remainder run

    // Post-payment GET /v1/gift-orders/{checkoutToken} returns PII-free receipt ONLY
    const paidReceiptRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/gift-orders/${draft.checkoutToken}`),
      runtimeEnv
    );
    expect(paidReceiptRes?.status).toBe(200);
    const paidReceipt = (await paidReceiptRes!.json()) as Record<
      string,
      unknown
    >;
    expect(Object.keys(paidReceipt).sort()).toEqual([
      "bookTitle",
      "currency",
      "paidAt",
      "status",
      "totalCents",
    ]);
    expect(paidReceipt).toMatchObject({
      status: "paid",
      bookTitle: "Leo's Grand Summer",
      totalCents: 724,
      currency: "eur",
    });
    expect(JSON.stringify(paidReceipt)).not.toContain("grandma@example.com");
    expect(JSON.stringify(paidReceipt)).not.toContain("Grandma Rose");
    expect(JSON.stringify(paidReceipt)).not.toContain("owner@example.com");

    // Post-payment artifact proxy and checkout are blocked
    const paidArtRes = await handleApiRequest(
      new Request(`https://api.invalid${giftBody1.book.pages[0]!.previewUrl}`),
      runtimeEnv
    );
    expect(paidArtRes?.status).toBe(404);

    const paidCheckoutRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: giftBody2.versionStatus.currentVersionHash,
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(paidCheckoutRes?.status).toBe(409);
    expect(await paidCheckoutRes!.json()).toMatchObject({
      code: "already_paid",
    });

    // Owner sees full attribution in GET /v1/books/{bookId}/orders (and checkoutUrl is now null)
    const ownerOrdersAfter = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/orders`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    const ordersAfter = (await ownerOrdersAfter!.json()) as {
      orders: Array<Record<string, unknown>>;
    };
    expect(ordersAfter.orders[0]).toMatchObject({
      orderId: draft.orderId,
      status: "paid",
      isGift: true,
      checkoutUrl: null,
      payerName: "Grandma Rose",
      payerEmail: "grandma@example.com",
      giftMessage: "Have fun coloring, Leo!",
    });
    expect(ordersAfter.orders[0]!.remainderRunId).toBeTruthy();

    // Share link created before payment is automatically revoked/expired once paid
    const publicShareAfterPay = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/shares/${activeShareBeforePay.shareToken}`
      ),
      runtimeEnv
    );
    expect(publicShareAfterPay?.status).toBe(404);
    expect(await publicShareAfterPay!.json()).toMatchObject({
      code: "share_not_found",
    });

    const shareArtAfterPay = await handleApiRequest(
      new Request(`https://api.invalid${sharePagesBeforePay[0]!.previewUrl}`),
      runtimeEnv
    );
    expect(shareArtAfterPay?.status).toBe(404);
    expect(await shareArtAfterPay!.json()).toMatchObject({
      code: "share_not_found",
    });

    const ownerShareGetAfterPay = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    expect(ownerShareGetAfterPay?.status).toBe(200);
    expect(await ownerShareGetAfterPay!.json()).toEqual({ share: null });

    const ownerSharePostAfterPay = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      runtimeEnv
    );
    expect(ownerSharePostAfterPay?.status).toBe(409);
    expect(await ownerSharePostAfterPay!.json()).toMatchObject({
      code: "already_paid",
    });
  });

  it("handles preview_only draft orders and expired gift draft orders cleanly", async () => {
    const ownerJwt = await signJwt("owner-1", { email: "owner@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      ownerJwt,
      runtimeEnv,
      launcher,
      7,
      "gift-expired"
    );
    await approveAllPagesOnRun(runId, "owner-1");

    const draftRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/draft-orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-preview-only-001",
        },
        body: JSON.stringify({ mode: "preview_only", currency: "usd" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(draftRes?.status).toBe(201);
    const draft = (await draftRes!.json()) as {
      orderId: string;
      checkoutToken: string;
      paidPageCount: number;
      queuedPhotoCount: number;
      totalCents: number;
      bookVersionHash: string;
    };
    expect(draft.paidPageCount).toBe(5);
    expect(draft.queuedPhotoCount).toBe(2);
    expect(draft.totalCents).toBe(499);

    // Force-expire the draft order
    await env.PIPELINE_DB.prepare(
      `UPDATE orders SET checkout_expires_at = '2020-01-01T00:00:00.000Z' WHERE order_id = ?`
    )
      .bind(draft.orderId)
      .run();

    // GET /v1/gift-orders/{token} returns 200 { status: "expired", ... }
    const expiredGet = await handleApiRequest(
      new Request(`https://api.invalid/v1/gift-orders/${draft.checkoutToken}`),
      runtimeEnv
    );
    expect(expiredGet?.status).toBe(200);
    expect(await expiredGet!.json()).toEqual({
      status: "expired",
      expiresAt: "2020-01-01T00:00:00.000Z",
      bookTitle: "Leo's Summer Adventures",
    });

    // POST /v1/gift-orders/{token}/checkout returns 410 gift_order_expired
    const expiredCheckout = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: draft.bookVersionHash,
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(expiredCheckout?.status).toBe(410);
    expect(await expiredCheckout!.json()).toMatchObject({
      code: "gift_order_expired",
    });

    // Owner orders list hides checkoutUrl once expired
    const ownerOrdersRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/orders`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    const ordersBody = (await ownerOrdersRes!.json()) as {
      orders: Array<{ checkoutUrl: string | null }>;
    };
    expect(ordersBody.orders[0]!.checkoutUrl).toBeNull();
  });

  it("rejects off-origin redirect URLs, falls back to Stripe customer_details.name, and blocks gift checkout when another order on the book is paid", async () => {
    const ownerJwt = await signJwt("owner-1", { email: "owner@example.com" });
    const { bookId, runId } = await createBookAndStartRun(
      ownerJwt,
      runtimeEnv,
      launcher,
      5,
      "gift-security"
    );
    await approveAllPagesOnRun(runId, "owner-1");

    // Create two draft orders on the same book
    const draft1Res = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/draft-orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-sec-draft-1",
        },
        body: JSON.stringify({ mode: "preview_only", currency: "usd" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(draft1Res?.status).toBe(201);
    const draft1 = (await draft1Res!.json()) as {
      orderId: string;
      checkoutToken: string;
      bookVersionHash: string;
    };

    const draft2Res = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/draft-orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ownerJwt}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "gift-sec-draft-2",
        },
        body: JSON.stringify({ mode: "preview_only", currency: "usd" }),
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(draft2Res?.status).toBe(201);
    const draft2 = (await draft2Res!.json()) as {
      orderId: string;
      checkoutToken: string;
      bookVersionHash: string;
    };

    // External redirect URL with {ORDER_ID} is rejected and never passed to Stripe
    const evilRedirectRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft1.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: draft1.bookVersionHash,
            successUrl: "https://evil.example/?o={ORDER_ID}",
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(evilRedirectRes?.status).toBe(400);
    expect(await evilRedirectRes!.json()).toMatchObject({
      code: "invalid_checkout_url",
    });
    expect(stripe.calls).toHaveLength(0);

    // Same-origin /g/<token> URL is accepted without substituting {ORDER_ID}
    const validCheckoutRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft1.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: draft1.bookVersionHash,
            successUrl: `https://studio.pictobook.app/g/${draft1.checkoutToken}?checkout=success&ref={ORDER_ID}`,
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(validCheckoutRes?.status).toBe(200);
    expect(stripe.calls).toHaveLength(1);
    expect(stripe.calls[0]!.successUrl).not.toContain(draft1.orderId);

    // Webhook completes draft1 and populates payer_name from Stripe customer_details.name
    const webhookPayload = JSON.stringify({
      id: "evt_gift_fallback_name",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_gift_1",
          payment_status: "paid",
          payment_intent: "pi_gift_fallback",
          metadata: { orderId: draft1.orderId },
          customer_details: {
            email: "uncle@example.com",
            name: "Uncle Sam",
          },
        },
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const sig = await computeStripeWebhookSignature(
      webhookPayload,
      ts,
      WEBHOOK_SECRET
    );
    const webhookRes = await handleApiRequest(
      new Request("https://api.invalid/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "stripe-signature": sig,
        },
        body: webhookPayload,
      }),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(webhookRes?.status).toBe(200);

    // Owner sees fallback payerName = "Uncle Sam" from Stripe customer_details.name
    const ownerOrdersRes = await handleApiRequest(
      new Request(`https://api.invalid/v1/books/${bookId}/orders`, {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      runtimeEnv
    );
    const ownerOrders = (await ownerOrdersRes!.json()) as {
      orders: Array<{
        orderId: string;
        payerName: string | null;
        payerEmail: string | null;
      }>;
    };
    const paidOrder = ownerOrders.orders.find(
      o => o.orderId === draft1.orderId
    );
    expect(paidOrder).toMatchObject({
      payerName: "Uncle Sam",
      payerEmail: "uncle@example.com",
    });

    // Draft 2 on the same book now reports PII-free paid status and blocks checkout with 409 already_paid
    const draft2Get = await handleApiRequest(
      new Request(`https://api.invalid/v1/gift-orders/${draft2.checkoutToken}`),
      runtimeEnv
    );
    expect(draft2Get?.status).toBe(200);
    const draft2Body = (await draft2Get!.json()) as Record<string, unknown>;
    expect(draft2Body).toMatchObject({
      status: "paid",
      bookTitle: "Leo's Summer Adventures",
      totalCents: 499,
      currency: "usd",
    });
    expect(JSON.stringify(draft2Body)).not.toContain("uncle@example.com");
    expect(JSON.stringify(draft2Body)).not.toContain("Uncle Sam");

    const draft2Checkout = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/gift-orders/${draft2.checkoutToken}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersionHash: draft2.bookVersionHash,
          }),
        }
      ),
      runtimeEnv,
      { launcher, stripeClient: stripe }
    );
    expect(draft2Checkout?.status).toBe(409);
    expect(await draft2Checkout!.json()).toMatchObject({
      code: "already_paid",
    });
  });
});
