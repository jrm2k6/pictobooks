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
import { handleApiRequest, type RuntimeEnv } from "../src/api/router.js";

let testKeyPair: CryptoKeyPair;
let testPublicJwk: JsonWebKey & { kid: string };
const TEST_KID = "admin-test-kid-001";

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

describe("Admin book costs API", () => {
  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
    vi.stubGlobal(
      "fetch",
      async (_input: RequestInfo | URL): Promise<Response> =>
        new Response(JSON.stringify({ keys: [testPublicJwk] }), {
          headers: { "Content-Type": "application/json" },
        })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("requires authentication and fails closed unless ADMIN_ALLOWED_EMAILS matches principal.email", async () => {
    const baseEnv = env as unknown as RuntimeEnv;
    const adminToken = await signJwt("user-admin", {
      email: "Admin@Pictobook.app",
    });
    const nonAdminToken = await signJwt("user-customer", {
      email: "customer@example.com",
    });
    const noEmailToken = await signJwt("user-no-email");

    // 1. Unauthenticated -> 401
    const unauth = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs"),
      { ...baseEnv, ADMIN_ALLOWED_EMAILS: "admin@pictobook.app" }
    );
    expect(unauth?.status).toBe(401);
    expect(await unauth?.json()).toMatchObject({
      status: 401,
      code: "authentication_required",
    });

    // 2. ADMIN_ALLOWED_EMAILS unset -> 403 admin_access_required
    const unsetEnvRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      { ...baseEnv, ADMIN_ALLOWED_EMAILS: undefined }
    );
    expect(unsetEnvRes?.status).toBe(403);
    expect(await unsetEnvRes?.json()).toMatchObject({
      status: 403,
      code: "admin_access_required",
    });

    // 3. ADMIN_ALLOWED_EMAILS empty/whitespace -> 403 admin_access_required
    const emptyEnvRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      { ...baseEnv, ADMIN_ALLOWED_EMAILS: " ,  , " }
    );
    expect(emptyEnvRes?.status).toBe(403);
    expect(await emptyEnvRes?.json()).toMatchObject({
      status: 403,
      code: "admin_access_required",
    });

    const configuredEnv: RuntimeEnv = {
      ...baseEnv,
      ADMIN_ALLOWED_EMAILS: " ops@pictobook.app , ADMIN@pictobook.app ",
    };

    // 4. Missing email claim -> 403 admin_access_required
    const missingEmailRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${noEmailToken}` },
      }),
      configuredEnv
    );
    expect(missingEmailRes?.status).toBe(403);
    expect(await missingEmailRes?.json()).toMatchObject({
      status: 403,
      code: "admin_access_required",
    });

    // 5. Non-allowlisted email -> 403 admin_access_required
    const wrongEmailRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${nonAdminToken}` },
      }),
      configuredEnv
    );
    expect(wrongEmailRes?.status).toBe(403);
    expect(await wrongEmailRes?.json()).toMatchObject({
      status: 403,
      code: "admin_access_required",
    });

    // 6. Unknown /v1/admin/* route also fails closed for non-admin
    const unknownAdminNonAdmin = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/unknown", {
        headers: { Authorization: `Bearer ${nonAdminToken}` },
      }),
      configuredEnv
    );
    expect(unknownAdminNonAdmin?.status).toBe(403);

    // 7. Allowlisted email (case-insensitive) -> 200 on costs, 404 on unknown
    const allowedRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      configuredEnv
    );
    expect(allowedRes?.status).toBe(200);
    expect(await allowedRes?.json()).toEqual({
      costBasis: "configured_estimates",
      summary: {
        totalBooks: 0,
        totalRuns: 0,
        totalCostMicros: 0,
        totalUsageCostMicros: null,
        totalAttempts: 0,
        usageRecordedAttempts: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalThinkingTokens: 0,
        byModel: [],
      },
      books: [],
    });

    const unknownAdminAllowed = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/unknown", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      configuredEnv
    );
    expect(unknownAdminAllowed?.status).toBe(404);
  });

  it("aggregates multi-book, multi-run, and per-model costs accurately newest-first", async () => {
    const db = env.PIPELINE_DB;

    // Seed two books owned by different users, plus a newer draft book with 0 runs.
    await db.batch([
      db.prepare(
        `INSERT INTO books (book_id, owner_id, status, title, child_name, child_age, created_at, updated_at)
         VALUES ('book-older', 'owner-1', 'completed', 'Summer Trip', 'Maya', 6, '2026-11-01T10:00:00.000Z', '2026-11-01T12:00:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO books (book_id, owner_id, status, title, child_name, child_age, created_at, updated_at)
         VALUES ('book-middle', 'owner-2', 'review', NULL, 'Leo', 4, '2026-11-05T10:00:00.000Z', '2026-11-05T11:00:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO books (book_id, owner_id, status, title, child_name, child_age, created_at, updated_at)
         VALUES ('book-newest-draft', 'owner-1', 'draft', 'Draft Book', NULL, NULL, '2026-11-10T10:00:00.000Z', '2026-11-10T10:00:00.000Z')`
      ),
      // Runs for book-older: primary + candidate_regeneration + photo_replacement
      db.prepare(
        `INSERT INTO book_runs (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-older-primary', 'book-older', 'completed', 'style-v1', 500000, 0, '2026-11-01T10:05:00.000Z', '2026-11-01T10:15:00.000Z', '2026-11-01T10:15:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO book_runs (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-older-regen', 'book-older', 'completed', 'style-v1', 200000, 0, '2026-11-01T11:00:00.000Z', '2026-11-01T11:05:00.000Z', '2026-11-01T11:05:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO book_runs (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-older-replace', 'book-older', 'failed', 'style-v1', 200000, 0, '2026-11-01T11:30:00.000Z', '2026-11-01T11:32:00.000Z', NULL)`
      ),
      // Run for book-middle: primary only
      db.prepare(
        `INSERT INTO book_runs (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-middle-primary', 'book-middle', 'partially_completed', 'style-v1', 300000, 0, '2026-11-05T10:05:00.000Z', '2026-11-05T10:20:00.000Z', '2026-11-05T10:20:00.000Z')`
      ),
      // Photos and pages
      db.prepare(
        `INSERT INTO photos (photo_id, run_id, ordinal, intake_status, created_at)
         VALUES ('photo-1', 'run-older-primary', 1, 'accepted', '2026-11-01T10:05:00.000Z'),
                ('photo-2', 'run-older-primary', 2, 'accepted', '2026-11-01T10:05:00.000Z'),
                ('photo-3', 'run-older-regen', 1, 'accepted', '2026-11-01T11:00:00.000Z'),
                ('photo-4', 'run-older-replace', 1, 'accepted', '2026-11-01T11:30:00.000Z'),
                ('photo-5', 'run-middle-primary', 1, 'accepted', '2026-11-05T10:05:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO pages (page_id, run_id, photo_id, state, created_at, updated_at)
         VALUES ('page-1', 'run-older-primary', 'photo-1', 'created', '2026-11-01T10:05:00.000Z', '2026-11-01T10:05:00.000Z'),
                ('page-2', 'run-older-primary', 'photo-2', 'created', '2026-11-01T10:05:00.000Z', '2026-11-01T10:05:00.000Z'),
                ('page-3', 'run-older-regen', 'photo-3', 'created', '2026-11-01T11:00:00.000Z', '2026-11-01T11:00:00.000Z'),
                ('page-4', 'run-older-replace', 'photo-4', 'created', '2026-11-01T11:30:00.000Z', '2026-11-01T11:30:00.000Z'),
                ('page-5', 'run-middle-primary', 'photo-5', 'created', '2026-11-05T10:05:00.000Z', '2026-11-05T10:05:00.000Z')`
      ),
      // Regeneration lineage
      db.prepare(
        `INSERT INTO book_run_regenerations (new_run_id, source_run_id, source_page_id, requested_by, created_at, kind)
         VALUES ('run-older-regen', 'run-older-primary', 'page-1', 'owner-1', '2026-11-01T11:00:00.000Z', 'candidate_regeneration'),
                ('run-older-replace', 'run-older-primary', 'page-2', 'owner-1', '2026-11-01T11:30:00.000Z', 'photo_replacement')`
      ),
      // Operations
      db.prepare(
        `INSERT INTO operations (operation_id, run_id, page_id, operation_kind, status, semantic_attempt, created_at, updated_at)
         VALUES ('op-1', 'run-older-primary', 'page-1', 'generate_initial', 'completed', 0, '2026-11-01T10:06:00.000Z', '2026-11-01T10:07:00.000Z'),
                ('op-2', 'run-older-primary', 'page-1', 'style_qa', 'completed', 0, '2026-11-01T10:07:00.000Z', '2026-11-01T10:08:00.000Z'),
                ('op-3', 'run-older-primary', 'page-2', 'generate_initial', 'completed', 0, '2026-11-01T10:08:00.000Z', '2026-11-01T10:09:00.000Z'),
                ('op-4', 'run-older-regen', 'page-3', 'generate_initial', 'completed', 0, '2026-11-01T11:01:00.000Z', '2026-11-01T11:02:00.000Z'),
                ('op-5', 'run-older-replace', 'page-4', 'generate_initial', 'failed', 0, '2026-11-01T11:31:00.000Z', '2026-11-01T11:32:00.000Z'),
                ('op-6', 'run-middle-primary', 'page-5', 'generate_initial', 'completed', 0, '2026-11-05T10:06:00.000Z', '2026-11-05T10:07:00.000Z')`
      ),
      // Provider attempts (inserted with NULL actual_cost_micros, then charged via UPDATE so trigger updates book_runs.cost_spent_micros)
      db.prepare(
        `INSERT INTO provider_attempts
         (provider_attempt_id, operation_id, run_id, provider, model, provider_request_id, infrastructure_attempt, semantic_attempt, status, estimated_cost_micros, actual_cost_micros, started_at, completed_at)
         VALUES
           ('pa-1', 'op-1', 'run-older-primary', 'gemini', 'gemini-nano-banana-2.1', 'req-1', 1, 0, 'submitted', 80000, NULL, '2026-11-01T10:06:00.000Z', NULL),
           ('pa-2', 'op-2', 'run-older-primary', 'gemini', 'gemini-3.8-flash', 'req-2', 1, 0, 'submitted', 5000, NULL, '2026-11-01T10:07:00.000Z', NULL),
           ('pa-3', 'op-3', 'run-older-primary', 'gemini', 'gemini-nano-banana-2.1', 'req-3', 1, 0, 'submitted', 80000, NULL, '2026-11-01T10:08:00.000Z', NULL),
           ('pa-4', 'op-4', 'run-older-regen', 'gemini', 'gemini-nano-banana-2.1', 'req-4', 1, 0, 'submitted', 80000, NULL, '2026-11-01T11:01:00.000Z', NULL),
           ('pa-5', 'op-5', 'run-older-replace', 'gemini', 'gemini-nano-banana-2.1', 'req-5', 1, 0, 'permanent_failure', 80000, NULL, '2026-11-01T11:31:00.000Z', '2026-11-01T11:32:00.000Z'),
           ('pa-6', 'op-6', 'run-middle-primary', 'gemini', 'gemini-nano-banana-2.1', 'req-6', 1, 0, 'submitted', 40000, NULL, '2026-11-05T10:06:00.000Z', NULL)`
      ),
      db.prepare(
        `UPDATE provider_attempts SET status = 'succeeded', actual_cost_micros = 80000, completed_at = '2026-11-01T10:07:00.000Z' WHERE provider_attempt_id IN ('pa-1', 'pa-3', 'pa-4')`
      ),
      db.prepare(
        `UPDATE provider_attempts SET status = 'succeeded', actual_cost_micros = 5000, completed_at = '2026-11-01T10:08:00.000Z' WHERE provider_attempt_id = 'pa-2'`
      ),
      db.prepare(
        `UPDATE provider_attempts SET status = 'succeeded', actual_cost_micros = 40000, completed_at = '2026-11-05T10:07:00.000Z' WHERE provider_attempt_id = 'pa-6'`
      ),
    ]);

    const adminToken = await signJwt("user-admin", {
      email: "admin@pictobook.app",
    });
    const res = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      {
        ...(env as unknown as RuntimeEnv),
        ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      }
    );

    expect(res?.status).toBe(200);
    const body = await res?.json();

    expect(body).toEqual({
      costBasis: "configured_estimates",
      summary: {
        totalBooks: 3,
        totalRuns: 4,
        totalCostMicros: 285000,
        totalUsageCostMicros: null,
        totalAttempts: 6,
        usageRecordedAttempts: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalThinkingTokens: 0,
        byModel: [
          {
            model: "gemini-nano-banana-2.1",
            attempts: 5,
            costMicros: 280000,
            usageCostMicros: null,
            inputTokens: 0,
            outputTokens: 0,
            thinkingTokens: 0,
            avgLatencyMs: null,
          },
          {
            model: "gemini-3.8-flash",
            attempts: 1,
            costMicros: 5000,
            usageCostMicros: null,
            inputTokens: 0,
            outputTokens: 0,
            thinkingTokens: 0,
            avgLatencyMs: null,
          },
        ],
      },
      books: [
        {
          bookId: "book-newest-draft",
          title: "Draft Book",
          childName: null,
          ownerId: "owner-1",
          createdAt: "2026-11-10T10:00:00.000Z",
          runCount: 0,
          pageCount: 0,
          totalCostMicros: 0,
          totalUsageCostMicros: null,
          runs: [],
        },
        {
          bookId: "book-middle",
          title: null,
          childName: "Leo",
          ownerId: "owner-2",
          createdAt: "2026-11-05T10:00:00.000Z",
          runCount: 1,
          pageCount: 1,
          totalCostMicros: 40000,
          totalUsageCostMicros: null,
          runs: [
            {
              runId: "run-middle-primary",
              status: "partially_completed",
              regenerationKind: "primary",
              costSpentMicros: 40000,
              costCeilingMicros: 300000,
              usageCostMicros: null,
              createdAt: "2026-11-05T10:05:00.000Z",
              completedAt: "2026-11-05T10:20:00.000Z",
              attemptsByModel: [
                {
                  model: "gemini-nano-banana-2.1",
                  attempts: 1,
                  costMicros: 40000,
                  usageCostMicros: null,
                  inputTokens: 0,
                  outputTokens: 0,
                  thinkingTokens: 0,
                },
              ],
            },
          ],
        },
        {
          bookId: "book-older",
          title: "Summer Trip",
          childName: "Maya",
          ownerId: "owner-1",
          createdAt: "2026-11-01T10:00:00.000Z",
          runCount: 3,
          pageCount: 4,
          totalCostMicros: 245000,
          totalUsageCostMicros: null,
          runs: [
            {
              runId: "run-older-replace",
              status: "failed",
              regenerationKind: "photo_replacement",
              costSpentMicros: 0,
              costCeilingMicros: 200000,
              usageCostMicros: null,
              createdAt: "2026-11-01T11:30:00.000Z",
              completedAt: null,
              attemptsByModel: [
                {
                  model: "gemini-nano-banana-2.1",
                  attempts: 1,
                  costMicros: 0,
                  usageCostMicros: null,
                  inputTokens: 0,
                  outputTokens: 0,
                  thinkingTokens: 0,
                },
              ],
            },
            {
              runId: "run-older-regen",
              status: "completed",
              regenerationKind: "candidate_regeneration",
              costSpentMicros: 80000,
              costCeilingMicros: 200000,
              usageCostMicros: null,
              createdAt: "2026-11-01T11:00:00.000Z",
              completedAt: "2026-11-01T11:05:00.000Z",
              attemptsByModel: [
                {
                  model: "gemini-nano-banana-2.1",
                  attempts: 1,
                  costMicros: 80000,
                  usageCostMicros: null,
                  inputTokens: 0,
                  outputTokens: 0,
                  thinkingTokens: 0,
                },
              ],
            },
            {
              runId: "run-older-primary",
              status: "completed",
              regenerationKind: "primary",
              costSpentMicros: 165000,
              costCeilingMicros: 500000,
              usageCostMicros: null,
              createdAt: "2026-11-01T10:05:00.000Z",
              completedAt: "2026-11-01T10:15:00.000Z",
              attemptsByModel: [
                {
                  model: "gemini-nano-banana-2.1",
                  attempts: 2,
                  costMicros: 160000,
                  usageCostMicros: null,
                  inputTokens: 0,
                  outputTokens: 0,
                  thinkingTokens: 0,
                },
                {
                  model: "gemini-3.8-flash",
                  attempts: 1,
                  costMicros: 5000,
                  usageCostMicros: null,
                  inputTokens: 0,
                  outputTokens: 0,
                  thinkingTokens: 0,
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("aggregates usage-derived costs, tokens, and latency alongside legacy runs", async () => {
    const db = env.PIPELINE_DB;

    await db.batch([
      db.prepare(
        `INSERT INTO books (book_id, owner_id, status, title, child_name, child_age, created_at, updated_at)
         VALUES ('book-legacy', 'owner-1', 'completed', 'Legacy Book', 'Sam', 5, '2026-11-01T10:00:00.000Z', '2026-11-01T12:00:00.000Z'),
                ('book-metered', 'owner-2', 'completed', 'Metered Book', 'Mia', 4, '2026-11-25T10:00:00.000Z', '2026-11-25T12:00:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO book_runs (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-legacy', 'book-legacy', 'completed', 'style-v1', 300000, 0, '2026-11-01T10:05:00.000Z', '2026-11-01T10:15:00.000Z', '2026-11-01T10:15:00.000Z'),
                ('run-metered', 'book-metered', 'completed', 'style-v1', 500000, 0, '2026-11-25T10:05:00.000Z', '2026-11-25T10:15:00.000Z', '2026-11-25T10:15:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO photos (photo_id, run_id, ordinal, intake_status, created_at)
         VALUES ('photo-l', 'run-legacy', 1, 'accepted', '2026-11-01T10:05:00.000Z'),
                ('photo-m', 'run-metered', 1, 'accepted', '2026-11-25T10:05:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO pages (page_id, run_id, photo_id, state, created_at, updated_at)
         VALUES ('page-l', 'run-legacy', 'photo-l', 'created', '2026-11-01T10:05:00.000Z', '2026-11-01T10:05:00.000Z'),
                ('page-m', 'run-metered', 'photo-m', 'created', '2026-11-25T10:05:00.000Z', '2026-11-25T10:05:00.000Z')`
      ),
      db.prepare(
        `INSERT INTO operations (operation_id, run_id, page_id, operation_kind, status, semantic_attempt, created_at, updated_at)
         VALUES ('op-l-gen', 'run-legacy', 'page-l', 'generate_initial', 'completed', 0, '2026-11-01T10:06:00.000Z', '2026-11-01T10:07:00.000Z'),
                ('op-m-intake', 'run-metered', 'page-m', 'analyze_photo', 'completed', 0, '2026-11-25T10:05:30.000Z', '2026-11-25T10:05:32.000Z'),
                ('op-m-gen', 'run-metered', 'page-m', 'generate_initial', 'completed', 0, '2026-11-25T10:06:00.000Z', '2026-11-25T10:06:10.000Z'),
                ('op-m-style', 'run-metered', 'page-m', 'style_qa', 'completed', 0, '2026-11-25T10:06:12.000Z', '2026-11-25T10:06:14.000Z')`
      ),
      db.prepare(
        `INSERT INTO provider_attempts
         (provider_attempt_id, operation_id, run_id, provider, model, provider_request_id, infrastructure_attempt, semantic_attempt, status,
          estimated_cost_micros, actual_cost_micros, operation_kind, returned_model, resolution, input_tokens, output_tokens, thinking_tokens, usage_cost_micros, latency_ms, started_at, completed_at)
         VALUES
           ('pa-l-gen', 'op-l-gen', 'run-legacy', 'gemini', 'gemini-nano-banana-2.1', 'req-l-1', 1, 0, 'submitted', 80000, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-11-01T10:06:00.000Z', NULL),
           ('pa-m-intake', 'op-m-intake', 'run-metered', 'gemini', 'gemini-3.8-flash', 'req-m-1', 1, 0, 'succeeded', 0, 0, 'intake', 'gemini-3.8-flash-001', NULL, 2000, 120, 400, 1900, 600, '2026-11-25T10:05:30.000Z', '2026-11-25T10:05:31.000Z'),
           ('pa-m-gen', 'op-m-gen', 'run-metered', 'gemini', 'gemini-nano-banana-2.1', 'req-m-2', 1, 0, 'submitted', 140000, NULL, 'generate', 'gemini-nano-banana-2.1', '2K', 6000, 300, 1000, 104250, 4200, '2026-11-25T10:06:00.000Z', NULL),
           ('pa-m-style', 'op-m-style', 'run-metered', 'gemini', 'gemini-3.8-flash', 'req-m-3', 1, 0, 'submitted', 5000, NULL, 'style_qa', 'gemini-3.8-flash-001', NULL, 3000, 200, 600, 2900, 1000, '2026-11-25T10:06:12.000Z', NULL)`
      ),
      db.prepare(
        `UPDATE provider_attempts SET status = 'succeeded', actual_cost_micros = 80000, completed_at = '2026-11-01T10:07:00.000Z' WHERE provider_attempt_id = 'pa-l-gen'`
      ),
      db.prepare(
        `UPDATE provider_attempts SET status = 'succeeded', actual_cost_micros = 140000, completed_at = '2026-11-25T10:06:10.000Z' WHERE provider_attempt_id = 'pa-m-gen'`
      ),
      db.prepare(
        `UPDATE provider_attempts SET status = 'succeeded', actual_cost_micros = 5000, completed_at = '2026-11-25T10:06:14.000Z' WHERE provider_attempt_id = 'pa-m-style'`
      ),
    ]);

    const adminToken = await signJwt("user-admin", {
      email: "admin@pictobook.app",
    });
    const res = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/books/costs", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      {
        ...(env as unknown as RuntimeEnv),
        ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      }
    );

    expect(res?.status).toBe(200);
    const body = (await res?.json()) as Record<string, unknown>;

    expect(body).toEqual({
      costBasis: "usage_and_estimates",
      summary: {
        totalBooks: 2,
        totalRuns: 2,
        totalCostMicros: 225000,
        totalUsageCostMicros: 109050,
        totalAttempts: 4,
        usageRecordedAttempts: 3,
        totalInputTokens: 11000,
        totalOutputTokens: 620,
        totalThinkingTokens: 2000,
        byModel: [
          {
            model: "gemini-nano-banana-2.1",
            attempts: 2,
            costMicros: 220000,
            usageCostMicros: 104250,
            inputTokens: 6000,
            outputTokens: 300,
            thinkingTokens: 1000,
            avgLatencyMs: 4200,
          },
          {
            model: "gemini-3.8-flash",
            attempts: 2,
            costMicros: 5000,
            usageCostMicros: 4800,
            inputTokens: 5000,
            outputTokens: 320,
            thinkingTokens: 1000,
            avgLatencyMs: 800,
          },
        ],
      },
      books: [
        {
          bookId: "book-metered",
          title: "Metered Book",
          childName: "Mia",
          ownerId: "owner-2",
          createdAt: "2026-11-25T10:00:00.000Z",
          runCount: 1,
          pageCount: 1,
          totalCostMicros: 145000,
          totalUsageCostMicros: 109050,
          runs: [
            {
              runId: "run-metered",
              status: "completed",
              regenerationKind: "primary",
              costSpentMicros: 145000,
              costCeilingMicros: 500000,
              usageCostMicros: 109050,
              createdAt: "2026-11-25T10:05:00.000Z",
              completedAt: "2026-11-25T10:15:00.000Z",
              attemptsByModel: [
                {
                  model: "gemini-nano-banana-2.1",
                  attempts: 1,
                  costMicros: 140000,
                  usageCostMicros: 104250,
                  inputTokens: 6000,
                  outputTokens: 300,
                  thinkingTokens: 1000,
                },
                {
                  model: "gemini-3.8-flash",
                  attempts: 2,
                  costMicros: 5000,
                  usageCostMicros: 4800,
                  inputTokens: 5000,
                  outputTokens: 320,
                  thinkingTokens: 1000,
                },
              ],
            },
          ],
        },
        {
          bookId: "book-legacy",
          title: "Legacy Book",
          childName: "Sam",
          ownerId: "owner-1",
          createdAt: "2026-11-01T10:00:00.000Z",
          runCount: 1,
          pageCount: 1,
          totalCostMicros: 80000,
          totalUsageCostMicros: null,
          runs: [
            {
              runId: "run-legacy",
              status: "completed",
              regenerationKind: "primary",
              costSpentMicros: 80000,
              costCeilingMicros: 300000,
              usageCostMicros: null,
              createdAt: "2026-11-01T10:05:00.000Z",
              completedAt: "2026-11-01T10:15:00.000Z",
              attemptsByModel: [
                {
                  model: "gemini-nano-banana-2.1",
                  attempts: 1,
                  costMicros: 80000,
                  usageCostMicros: null,
                  inputTokens: 0,
                  outputTokens: 0,
                  thinkingTokens: 0,
                },
              ],
            },
          ],
        },
      ],
    });
  });
});
