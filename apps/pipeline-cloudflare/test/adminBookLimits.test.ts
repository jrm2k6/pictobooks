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
const TEST_KID = "admin-book-limits-test-kid-001";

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

describe("Admin per-user book limits API and enforcement", () => {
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

  it("enforces fail-closed admin auth on GET/POST/DELETE /v1/admin/book-limits", async () => {
    const baseEnv = env as unknown as RuntimeEnv;
    const adminToken = await signJwt("user-admin", {
      email: "Admin@Pictobook.app",
    });
    const customerToken = await signJwt("user-customer", {
      email: "customer@example.com",
    });
    const configuredEnv: RuntimeEnv = {
      ...baseEnv,
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      MAX_BOOKS_PER_USER: "1",
    };

    // Unauthenticated -> 401
    for (const req of [
      new Request("https://api.invalid/v1/admin/book-limits"),
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "customer@example.com", maxBooks: 5 }),
      }),
      new Request(
        "https://api.invalid/v1/admin/book-limits/customer%40example.com",
        { method: "DELETE" }
      ),
    ]) {
      const res = await handleApiRequest(req, configuredEnv);
      expect(res?.status).toBe(401);
      expect(await res?.json()).toMatchObject({
        status: 401,
        code: "authentication_required",
      });
    }

    // ADMIN_ALLOWED_EMAILS unset -> 403 admin_access_required
    const unsetAdminRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      { ...baseEnv, ADMIN_ALLOWED_EMAILS: undefined }
    );
    expect(unsetAdminRes?.status).toBe(403);
    expect(await unsetAdminRes?.json()).toMatchObject({
      status: 403,
      code: "admin_access_required",
    });

    // Non-admin -> 403 admin_access_required
    for (const req of [
      new Request("https://api.invalid/v1/admin/book-limits", {
        headers: { Authorization: `Bearer ${customerToken}` },
      }),
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${customerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "customer@example.com", maxBooks: 5 }),
      }),
      new Request(
        "https://api.invalid/v1/admin/book-limits/customer%40example.com",
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${customerToken}` },
        }
      ),
    ]) {
      const res = await handleApiRequest(req, configuredEnv);
      expect(res?.status).toBe(403);
      expect(await res?.json()).toMatchObject({
        status: 403,
        code: "admin_access_required",
      });
    }

    // Admin succeeds and sees defaultMaxBooksPerUser
    const adminListRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      configuredEnv
    );
    expect(adminListRes?.status).toBe(200);
    expect(await adminListRes?.json()).toEqual({
      defaultMaxBooksPerUser: 1,
      limits: [],
    });
  });

  it("supports creating, updating, validating, listing, and deleting per-user book limits", async () => {
    const adminToken = await signJwt("user-admin", {
      email: "Admin@Pictobook.app",
    });
    const adminEnv: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      MAX_BOOKS_PER_USER: "1",
    };

    // Validation errors
    const invalidEmailRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "not-an-email", maxBooks: 5 }),
      }),
      adminEnv
    );
    expect(invalidEmailRes?.status).toBe(400);
    expect(await invalidEmailRes?.json()).toMatchObject({
      code: "invalid_email",
    });

    for (const badMaxBooks of [0, -2, 1.5, "5", 1001, null, undefined]) {
      const res = await handleApiRequest(
        new Request("https://api.invalid/v1/admin/book-limits", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "tester@example.com",
            maxBooks: badMaxBooks,
          }),
        }),
        adminEnv
      );
      expect(res?.status).toBe(400);
      expect(await res?.json()).toMatchObject({ code: "invalid_max_books" });
    }

    const longNoteRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "tester@example.com",
          maxBooks: 5,
          note: "x".repeat(121),
        }),
      }),
      adminEnv
    );
    expect(longNoteRes?.status).toBe(400);
    expect(await longNoteRes?.json()).toMatchObject({ code: "invalid_note" });

    // Create first override (mixed-case email normalized)
    const createRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "  Tester@Example.COM ",
          maxBooks: 5,
          note: "Alpha testing",
        }),
      }),
      adminEnv
    );
    expect(createRes?.status).toBe(201);
    const createdBody = (await createRes?.json()) as {
      limit: {
        email: string;
        maxBooks: number;
        note: string | null;
        updatedBy: string;
        createdAt: string;
        updatedAt: string;
      };
    };
    expect(createdBody.limit).toMatchObject({
      email: "tester@example.com",
      maxBooks: 5,
      note: "Alpha testing",
      updatedBy: "admin@pictobook.app",
    });

    // Upsert updates maxBooks and note while preserving createdAt
    const updateRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "tester@example.com",
          maxBooks: 12,
          note: "Heavy QA",
        }),
      }),
      adminEnv
    );
    expect(updateRes?.status).toBe(201);
    const updatedBody = (await updateRes?.json()) as {
      limit: {
        email: string;
        maxBooks: number;
        note: string | null;
        createdAt: string;
      };
    };
    expect(updatedBody.limit).toMatchObject({
      email: "tester@example.com",
      maxBooks: 12,
      note: "Heavy QA",
      createdAt: createdBody.limit.createdAt,
    });

    // List reflects single upserted row
    const listRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      adminEnv
    );
    expect(listRes?.status).toBe(200);
    const listBody = (await listRes?.json()) as {
      defaultMaxBooksPerUser: number | null;
      limits: Array<{ email: string; maxBooks: number }>;
    };
    expect(listBody.defaultMaxBooksPerUser).toBe(1);
    expect(listBody.limits).toHaveLength(1);
    expect(listBody.limits[0]).toMatchObject({
      email: "tester@example.com",
      maxBooks: 12,
    });

    // Delete succeeds, second delete returns 404
    const deleteRes = await handleApiRequest(
      new Request(
        "https://api.invalid/v1/admin/book-limits/tester%40example.com",
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      adminEnv
    );
    expect(deleteRes?.status).toBe(200);
    expect(await deleteRes?.json()).toEqual({
      deleted: true,
      email: "tester@example.com",
    });

    const missingDeleteRes = await handleApiRequest(
      new Request(
        "https://api.invalid/v1/admin/book-limits/tester%40example.com",
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      adminEnv
    );
    expect(missingDeleteRes?.status).toBe(404);
    expect(await missingDeleteRes?.json()).toMatchObject({
      code: "book_limit_not_found",
    });
  });

  it("overrides default MAX_BOOKS_PER_USER per user for both /v1/pipeline-config and POST /v1/books", async () => {
    const adminToken = await signJwt("user-admin", {
      email: "admin@pictobook.app",
    });
    const testerToken = await signJwt("user-tester", {
      email: "tester@example.com",
    });
    const regularToken = await signJwt("user-regular", {
      email: "regular@example.com",
    });
    const testEnv: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      MAX_BOOKS_PER_USER: "1",
    };

    // By default both users have maxBooksPerUser = 1
    const initialTesterConfig = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${testerToken}` },
      }),
      testEnv
    );
    expect(await initialTesterConfig?.json()).toMatchObject({
      maxBooksPerUser: 1,
    });

    // Tester creates book #1 -> 201
    const book1 = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${testerToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "tester-book-1",
        },
        body: JSON.stringify({ title: "Book 1" }),
      }),
      testEnv
    );
    expect(book1?.status).toBe(201);

    // Book #2 is blocked by the alpha default of 1
    const book2Blocked = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${testerToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "tester-book-2-blocked",
        },
        body: JSON.stringify({ title: "Book 2" }),
      }),
      testEnv
    );
    expect(book2Blocked?.status).toBe(403);
    expect(await book2Blocked?.json()).toMatchObject({
      code: "book_limit_reached",
    });

    // Admin increases tester's limit to 3
    const setRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/book-limits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "tester@example.com",
          maxBooks: 3,
          note: "Testing elementary style",
        }),
      }),
      testEnv
    );
    expect(setRes?.status).toBe(201);

    // Tester now sees maxBooksPerUser: 3; regular user still sees 1
    const updatedTesterConfig = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${testerToken}` },
      }),
      testEnv
    );
    expect(await updatedTesterConfig?.json()).toMatchObject({
      maxBooksPerUser: 3,
    });

    const regularConfig = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${regularToken}` },
      }),
      testEnv
    );
    expect(await regularConfig?.json()).toMatchObject({
      maxBooksPerUser: 1,
    });

    // Tester can now create books #2 and #3
    for (const n of [2, 3]) {
      const res = await handleApiRequest(
        new Request("https://api.invalid/v1/books", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${testerToken}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `tester-book-${n}`,
          },
          body: JSON.stringify({ title: `Book ${n}` }),
        }),
        testEnv
      );
      expect(res?.status).toBe(201);
    }

    // Book #4 is blocked at the new limit of 3
    const book4Blocked = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${testerToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "tester-book-4-blocked",
        },
        body: JSON.stringify({ title: "Book 4" }),
      }),
      testEnv
    );
    expect(book4Blocked?.status).toBe(403);
    expect(await book4Blocked?.json()).toMatchObject({
      code: "book_limit_reached",
    });

    // Admin removes tester's override -> reverts to default of 1
    const removeRes = await handleApiRequest(
      new Request(
        "https://api.invalid/v1/admin/book-limits/tester%40example.com",
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      testEnv
    );
    expect(removeRes?.status).toBe(200);

    const revertedConfig = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${testerToken}` },
      }),
      testEnv
    );
    expect(await revertedConfig?.json()).toMatchObject({
      maxBooksPerUser: 1,
    });
  });
});
