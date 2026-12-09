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
const TEST_KID = "admin-invites-test-kid-001";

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

describe("Admin alpha invites API and D1 alpha gating", () => {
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

  it("enforces fail-closed admin auth on GET/POST/DELETE /v1/admin/alpha-invites and allows admins even if not in ALPHA_ALLOWED_EMAILS", async () => {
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
      ALPHA_ALLOWED_EMAILS: "someone-else@example.com",
    };

    // Unauthenticated -> 401 on GET, POST, DELETE
    for (const req of [
      new Request("https://api.invalid/v1/admin/alpha-invites"),
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "sarah@example.com" }),
      }),
      new Request(
        "https://api.invalid/v1/admin/alpha-invites/sarah%40example.com",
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
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      { ...baseEnv, ADMIN_ALLOWED_EMAILS: undefined }
    );
    expect(unsetAdminRes?.status).toBe(403);
    expect(await unsetAdminRes?.json()).toMatchObject({
      status: 403,
      code: "admin_access_required",
    });

    // Non-admin -> 403 admin_access_required on GET, POST, DELETE
    for (const req of [
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        headers: { Authorization: `Bearer ${customerToken}` },
      }),
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${customerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "sarah@example.com" }),
      }),
      new Request(
        "https://api.invalid/v1/admin/alpha-invites/sarah%40example.com",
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

    // Admin NOT in ALPHA_ALLOWED_EMAILS still passes /v1/admin/alpha-invites and /v1/books
    const adminListRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      configuredEnv
    );
    expect(adminListRes?.status).toBe(200);
    const listBody = (await adminListRes?.json()) as {
      invites: unknown[];
      envAllowlistConfigured: boolean;
    };
    expect(listBody).toEqual({
      invites: [],
      envAllowlistConfigured: true,
    });
    expect(JSON.stringify(listBody)).not.toContain("someone-else@example.com");

    const adminBooksRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      configuredEnv
    );
    expect(adminBooksRes?.status).toBe(200);
  });

  it("supports adding, listing newest-first, upserting, validating, and deleting invites", async () => {
    const adminToken = await signJwt("user-admin", {
      email: "Admin@Pictobook.app",
    });
    const adminEnv: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
    };

    // Validation: invalid email
    for (const badEmail of ["", "   ", "not-an-email", "a@b", 123, null]) {
      const res = await handleApiRequest(
        new Request("https://api.invalid/v1/admin/alpha-invites", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email: badEmail }),
        }),
        adminEnv
      );
      expect(res?.status).toBe(400);
      expect(await res?.json()).toMatchObject({
        status: 400,
        code: "invalid_email",
      });
    }

    // Validation: invalid note (> 120 chars or non-string)
    for (const badNote of ["x".repeat(121), 42, { text: "hi" }]) {
      const res = await handleApiRequest(
        new Request("https://api.invalid/v1/admin/alpha-invites", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email: "valid@example.com", note: badNote }),
        }),
        adminEnv
      );
      expect(res?.status).toBe(400);
      expect(await res?.json()).toMatchObject({
        status: 400,
        code: "invalid_note",
      });
    }

    // Add first invite (with spaces/casing)
    const addFirst = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": "idem-1",
        },
        body: JSON.stringify({
          email: "  Sarah+Alpha@Example.COM ",
          note: "  Sarah — Mia's mom  ",
        }),
      }),
      adminEnv
    );
    expect(addFirst?.status).toBe(201);
    const firstBody = (await addFirst?.json()) as {
      invite: {
        email: string;
        note: string | null;
        invitedBy: string;
        createdAt: string;
      };
    };
    expect(firstBody.invite).toMatchObject({
      email: "sarah+alpha@example.com",
      note: "Sarah — Mia's mom",
      invitedBy: "admin@pictobook.app",
    });

    // Add second invite (whitespace-only note becomes null)
    const addSecond = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "leo.dad@example.com",
          note: "   ",
        }),
      }),
      adminEnv
    );
    expect(addSecond?.status).toBe(201);
    const secondBody = (await addSecond?.json()) as {
      invite: { email: string; note: string | null; invitedBy: string };
    };
    expect(secondBody.invite).toMatchObject({
      email: "leo.dad@example.com",
      note: null,
      invitedBy: "admin@pictobook.app",
    });

    // List invites: newest first, envAllowlistConfigured is false
    const listRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      adminEnv
    );
    expect(listRes?.status).toBe(200);
    const listBody = (await listRes?.json()) as {
      invites: Array<{ email: string; note: string | null }>;
      envAllowlistConfigured: boolean;
    };
    expect(listBody.envAllowlistConfigured).toBe(false);
    expect(listBody.invites.map(i => i.email)).toEqual([
      "leo.dad@example.com",
      "sarah+alpha@example.com",
    ]);

    // Upsert existing invite with updated note
    const upsertRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "SARAH+ALPHA@example.com",
          note: "Updated note",
        }),
      }),
      adminEnv
    );
    expect(upsertRes?.status).toBe(201);
    expect(await upsertRes?.json()).toMatchObject({
      invite: {
        email: "sarah+alpha@example.com",
        note: "Updated note",
        invitedBy: "admin@pictobook.app",
      },
    });

    // Delete with URL-encoded email + mixed case
    const deleteRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/admin/alpha-invites/${encodeURIComponent("Sarah+Alpha@Example.com")}`,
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
      email: "sarah+alpha@example.com",
    });

    // Deleting again -> 404 invite_not_found
    const deleteMissing = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/admin/alpha-invites/${encodeURIComponent("sarah+alpha@example.com")}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      adminEnv
    );
    expect(deleteMissing?.status).toBe(404);
    expect(await deleteMissing?.json()).toMatchObject({
      status: 404,
      code: "invite_not_found",
    });
  });

  it("enforces end-to-end alpha gating across D1 invites, ALPHA_ALLOWED_EMAILS fallback, and empty-table unrestricted mode", async () => {
    const baseEnv = env as unknown as RuntimeEnv;
    const adminToken = await signJwt("user-admin", {
      email: "admin@pictobook.app",
    });
    const invitedToken = await signJwt("user-sarah", {
      email: "Sarah@Example.com",
    });
    const fallbackEmailToken = await signJwt("user-fallback", {
      email: "fallback@example.com",
    });
    const fallbackIdToken = await signJwt("user-allowed-id", {
      email: "other@example.com",
    });
    const outsiderToken = await signJwt("user-outsider", {
      email: "outsider@example.com",
    });

    // 1. With no env allowlists and empty alpha_invites, gating is disabled
    const unrestrictedRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${outsiderToken}` },
      }),
      baseEnv
    );
    expect(unrestrictedRes?.status).toBe(200);

    // 2. With ALPHA_ALLOWED_EMAILS & ALPHA_ALLOWED_USER_IDS set, outsider and sarah are blocked while fallback users pass
    const envWithFallback: RuntimeEnv = {
      ...baseEnv,
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
      ALPHA_ALLOWED_EMAILS: "fallback@example.com",
      ALPHA_ALLOWED_USER_IDS: "user-allowed-id",
    };

    const sarahBeforeInvite = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${invitedToken}` },
      }),
      envWithFallback
    );
    expect(sarahBeforeInvite?.status).toBe(403);
    expect(await sarahBeforeInvite?.json()).toMatchObject({
      status: 403,
      code: "alpha_access_required",
    });

    const fallbackEmailRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${fallbackEmailToken}` },
      }),
      envWithFallback
    );
    expect(fallbackEmailRes?.status).toBe(200);

    const fallbackIdRes = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${fallbackIdToken}` },
      }),
      envWithFallback
    );
    expect(fallbackIdRes?.status).toBe(200);

    // 3. Admin adds sarah@example.com to D1 alpha_invites -> sarah now passes /v1/books
    const addRes = await handleApiRequest(
      new Request("https://api.invalid/v1/admin/alpha-invites", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "sarah@example.com",
          note: "Alpha tester",
        }),
      }),
      envWithFallback
    );
    expect(addRes?.status).toBe(201);

    const sarahAfterInvite = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${invitedToken}` },
      }),
      envWithFallback
    );
    expect(sarahAfterInvite?.status).toBe(200);

    // 4. D1-only gating (no ALPHA_ALLOWED_EMAILS / ALPHA_ALLOWED_USER_IDS):
    //    because alpha_invites is non-empty, sarah passes and outsider gets 403
    const d1OnlyEnv: RuntimeEnv = {
      ...baseEnv,
      ADMIN_ALLOWED_EMAILS: "admin@pictobook.app",
    };

    const sarahD1Only = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${invitedToken}` },
      }),
      d1OnlyEnv
    );
    expect(sarahD1Only?.status).toBe(200);

    const outsiderD1Only = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${outsiderToken}` },
      }),
      d1OnlyEnv
    );
    expect(outsiderD1Only?.status).toBe(403);
    expect(await outsiderD1Only?.json()).toMatchObject({
      status: 403,
      code: "alpha_access_required",
    });

    // 5. Admin removes sarah@example.com -> sarah gets 403 under envWithFallback
    const removeRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/admin/alpha-invites/${encodeURIComponent("sarah@example.com")}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      envWithFallback
    );
    expect(removeRes?.status).toBe(200);

    const sarahAfterRemoval = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${invitedToken}` },
      }),
      envWithFallback
    );
    expect(sarahAfterRemoval?.status).toBe(403);
    expect(await sarahAfterRemoval?.json()).toMatchObject({
      status: 403,
      code: "alpha_access_required",
    });

    // 6. And with alpha_invites empty again and no env allowlists, gating is disabled again
    const outsiderUnrestrictedAgain = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${outsiderToken}` },
      }),
      d1OnlyEnv
    );
    expect(outsiderUnrestrictedAgain?.status).toBe(200);
  });
});
