export type Principal = { userId: string; sessionId: string; email?: string };

export class AuthenticationError extends Error {
  constructor() {
    super("Authentication is required");
    this.name = "AuthenticationError";
  }
}

type JwkRecord = {
  kid?: string;
  [key: string]: unknown;
};

export type JwksFetcher = (url: string) => Promise<JwkRecord[]>;

type JwksCacheEntry = {
  keys: JwkRecord[];
  importedKeys: Map<string | undefined, CryptoKey>;
};

/** Module-level JWKS and imported CryptoKey cache shared across requests in the same isolate. */
const jwksCache = new Map<string, JwksCacheEntry>();

const defaultJwksFetcher: JwksFetcher = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new AuthenticationError();
  const data = (await response.json()) as { keys: JwkRecord[] };
  return data.keys;
};

const decodeBase64Url = (input: string): Uint8Array => {
  const base64 = input
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(input.length + ((4 - (input.length % 4)) % 4), "=");
  const binary = atob(base64);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
};

export class SessionAuthenticator {
  constructor(
    private readonly database: D1Database,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  async authenticate(request: Request): Promise<Principal> {
    const authorization = request.headers.get("authorization") ?? "";
    const match = authorization.match(/^Bearer ([A-Za-z0-9_-]{32,200})$/);
    if (!match) throw new AuthenticationError();
    const tokenHash = await sha256Hex(match[1]!);
    const session = await this.database
      .prepare(
        `SELECT session_id, user_id FROM api_sessions
         WHERE token_sha256 = ? AND revoked_at IS NULL AND expires_at > ?`
      )
      .bind(tokenHash, this.now())
      .first<{ session_id: string; user_id: string }>();
    if (!session) throw new AuthenticationError();
    return { userId: session.user_id, sessionId: session.session_id };
  }
}

export class JwtAuthenticator {
  constructor(
    private readonly jwksUrl: string,
    private readonly fetcher: JwksFetcher = defaultJwksFetcher
  ) {}

  async authenticate(request: Request): Promise<Principal> {
    const authorization = request.headers.get("authorization") ?? "";
    const match = authorization.match(/^Bearer (.+)$/);
    if (!match) throw new AuthenticationError();
    const token = match[1]!;

    const parts = token.split(".");
    if (parts.length !== 3) throw new AuthenticationError();
    const [headerB64, payloadB64, signatureB64] = parts as [
      string,
      string,
      string,
    ];

    let header: { alg?: string; kid?: string };
    let payload: { sub?: string; exp?: number; jti?: string; email?: unknown };
    try {
      header = JSON.parse(
        new TextDecoder().decode(decodeBase64Url(headerB64))
      ) as typeof header;
      payload = JSON.parse(
        new TextDecoder().decode(decodeBase64Url(payloadB64))
      ) as typeof payload;
    } catch {
      throw new AuthenticationError();
    }

    const cryptoKey = await this.findCryptoKey(header.kid);

    const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = decodeBase64Url(signatureB64);

    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      signature,
      signedData
    );
    if (!valid) throw new AuthenticationError();

    if (!payload.exp || payload.exp < Date.now() / 1000) {
      throw new AuthenticationError();
    }
    if (!payload.sub) throw new AuthenticationError();

    const email =
      typeof payload.email === "string" && payload.email.trim().length > 0
        ? payload.email.trim().toLowerCase()
        : undefined;

    return {
      userId: payload.sub,
      sessionId: payload.jti ?? crypto.randomUUID(),
      ...(email ? { email } : {}),
    };
  }

  private async findCryptoKey(kid: string | undefined): Promise<CryptoKey> {
    if (!this.jwksUrl) throw new AuthenticationError();
    let entry = jwksCache.get(this.jwksUrl);
    if (!entry) {
      const keys = await this.fetcher(this.jwksUrl);
      entry = { keys, importedKeys: new Map() };
      jwksCache.set(this.jwksUrl, entry);
    }

    let jwk = kid ? entry.keys.find(k => k.kid === kid) : entry.keys[0];

    if (!jwk && kid) {
      // Unknown kid: re-fetch the JWKS once to pick up key rotation
      const freshKeys = await this.fetcher(this.jwksUrl);
      entry = { keys: freshKeys, importedKeys: new Map() };
      jwksCache.set(this.jwksUrl, entry);
      jwk = entry.keys.find(k => k.kid === kid);
    }

    if (!jwk) throw new AuthenticationError();

    const cached = entry.importedKeys.get(jwk.kid);
    if (cached) return cached;

    let cryptoKey: CryptoKey;
    try {
      cryptoKey = await crypto.subtle.importKey(
        "jwk",
        jwk as JsonWebKey,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );
    } catch {
      throw new AuthenticationError();
    }

    entry.importedKeys.set(jwk.kid, cryptoKey);
    return cryptoKey;
  }
}

export const sha256Hex = async (
  value: string | Uint8Array
): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    typeof value === "string" ? new TextEncoder().encode(value) : value
  );
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
};
