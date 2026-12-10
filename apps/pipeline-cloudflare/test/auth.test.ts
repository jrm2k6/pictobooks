import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  AuthenticationError,
  JwtAuthenticator,
  type JwksFetcher,
} from "../src/api/auth.js";

type TestSigningKey = {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string };
};

const encodeBase64Url = (data: unknown): string =>
  btoa(JSON.stringify(data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const generateSigningKey = async (kid: string): Promise<TestSigningKey> => {
  const keyPair = (await crypto.subtle.generateKey(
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
    keyPair.publicKey
  )) as JsonWebKey;

  return {
    kid,
    privateKey: keyPair.privateKey,
    publicJwk: { ...exported, kid },
  };
};

const signJwt = async (
  key: TestSigningKey,
  sub: string,
  overrides: { exp?: number; kid?: string } = {}
): Promise<string> => {
  const exp = overrides.exp ?? Math.floor(Date.now() / 1000) + 3600;
  const headerB64 = encodeBase64Url({
    alg: "RS256",
    kid: overrides.kid ?? key.kid,
  });
  const payloadB64 = encodeBase64Url({
    sub,
    exp,
    jti: crypto.randomUUID(),
  });
  const sigInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const rawSig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key.privateKey,
    sigInput
  );
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(rawSig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${headerB64}.${payloadB64}.${sigB64}`;
};

const requestWithBearer = (token: string): Request =>
  new Request("https://api.invalid/v1/books", {
    headers: { Authorization: `Bearer ${token}` },
  });

describe("JwtAuthenticator CryptoKey cache", () => {
  let keyA: TestSigningKey;
  let keyB: TestSigningKey;

  beforeAll(async () => {
    [keyA, keyB] = await Promise.all([
      generateSigningKey("kid-a"),
      generateSigningKey("kid-b"),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls crypto.subtle.importKey only once across multiple verifications sharing the same kid", async () => {
    const jwksUrl = `https://jwks-${crypto.randomUUID()}.invalid/jwks.json`;
    const fetcher = vi.fn<JwksFetcher>(async () => [keyA.publicJwk]);
    const importKeySpy = vi.spyOn(crypto.subtle, "importKey");

    const token1 = await signJwt(keyA, "user-1");
    const token2 = await signJwt(keyA, "user-2");
    const token3 = await signJwt(keyA, "user-3");

    const auth1 = new JwtAuthenticator(jwksUrl, fetcher);
    const auth2 = new JwtAuthenticator(jwksUrl, fetcher);

    await expect(
      auth1.authenticate(requestWithBearer(token1))
    ).resolves.toMatchObject({
      userId: "user-1",
    });
    await expect(
      auth1.authenticate(requestWithBearer(token2))
    ).resolves.toMatchObject({
      userId: "user-2",
    });
    await expect(
      auth2.authenticate(requestWithBearer(token3))
    ).resolves.toMatchObject({
      userId: "user-3",
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(importKeySpy).toHaveBeenCalledTimes(1);
  });

  it("refreshes JWKS and clears old CryptoKey entries on unknown kid rotation", async () => {
    const jwksUrl = `https://jwks-${crypto.randomUUID()}.invalid/jwks.json`;
    let activeKeys: (JsonWebKey & { kid: string })[] = [keyA.publicJwk];
    const fetcher = vi.fn<JwksFetcher>(async () => activeKeys);
    const importKeySpy = vi.spyOn(crypto.subtle, "importKey");

    const auth = new JwtAuthenticator(jwksUrl, fetcher);

    // 1. Verify with keyA -> fetches JWKS and imports keyA
    const tokenA1 = await signJwt(keyA, "user-a1");
    await expect(
      auth.authenticate(requestWithBearer(tokenA1))
    ).resolves.toMatchObject({
      userId: "user-a1",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(importKeySpy).toHaveBeenCalledTimes(1);

    // 2. Rotate JWKS to include keyB (and keep keyA) -> unknown kid triggers JWKS refetch
    activeKeys = [keyA.publicJwk, keyB.publicJwk];
    const tokenB1 = await signJwt(keyB, "user-b1");
    await expect(
      auth.authenticate(requestWithBearer(tokenB1))
    ).resolves.toMatchObject({
      userId: "user-b1",
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(importKeySpy).toHaveBeenCalledTimes(2);

    // 3. Subsequent verification with keyB reuses the cached CryptoKey
    const tokenB2 = await signJwt(keyB, "user-b2");
    await expect(
      auth.authenticate(requestWithBearer(tokenB2))
    ).resolves.toMatchObject({
      userId: "user-b2",
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(importKeySpy).toHaveBeenCalledTimes(2);

    // 4. keyA was cleared on JWKS refresh, so verifying with keyA re-imports it cleanly once
    const tokenA2 = await signJwt(keyA, "user-a2");
    await expect(
      auth.authenticate(requestWithBearer(tokenA2))
    ).resolves.toMatchObject({
      userId: "user-a2",
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(importKeySpy).toHaveBeenCalledTimes(3);

    // And subsequent keyA verification hits the new cache entry
    const tokenA3 = await signJwt(keyA, "user-a3");
    await expect(
      auth.authenticate(requestWithBearer(tokenA3))
    ).resolves.toMatchObject({
      userId: "user-a3",
    });
    expect(importKeySpy).toHaveBeenCalledTimes(3);
  });

  it("does not cache failed key imports", async () => {
    const jwksUrl = `https://jwks-${crypto.randomUUID()}.invalid/jwks.json`;
    const brokenJwk = {
      kty: "RSA",
      kid: "kid-broken",
      n: "not-valid",
      e: "AQAB",
    };
    const fetcher = vi.fn<JwksFetcher>(async () => [brokenJwk]);
    const importKeySpy = vi.spyOn(crypto.subtle, "importKey");

    const auth = new JwtAuthenticator(jwksUrl, fetcher);
    const token = await signJwt(keyA, "user-broken", { kid: "kid-broken" });

    await expect(
      auth.authenticate(requestWithBearer(token))
    ).rejects.toBeInstanceOf(AuthenticationError);
    await expect(
      auth.authenticate(requestWithBearer(token))
    ).rejects.toBeInstanceOf(AuthenticationError);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(importKeySpy).toHaveBeenCalledTimes(2);
  });
});
