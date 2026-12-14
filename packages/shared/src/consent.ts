export const CONSENT_COOKIE_NAME = "pictobook_consent";
export const CONSENT_VERSION = 1;
/** 180 days (~6 months, aligned with CNIL guidance on consent choice retention). */
export const CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

const PRODUCTION_ROOT_DOMAIN = "pictobook.app";
const META_TRACKING_COOKIES = ["_fbp", "_fbc"] as const;
const MAX_META_COOKIE_LENGTH = 256;

export type ConsentState = {
  marketing: boolean;
  updatedAt: string;
  version: number;
};

export type ConsentStatus = "unset" | "granted" | "denied";

export type NavigatorLike = {
  globalPrivacyControl?: unknown;
};

export type DocumentLike = {
  cookie: string;
};

export type ConsentListener = (state: ConsentState) => void;

const consentListeners = new Set<ConsentListener>();

/**
 * Returns `true` when the hostname is `pictobook.app` or any subdomain of
 * `pictobook.app` (e.g. `studio.pictobook.app`), where the consent cookie
 * should be shared across subdomains.
 */
export function isProductionPictobookHostname(
  hostname?: string | null
): boolean {
  if (typeof hostname !== "string") {
    return false;
  }
  const normalized = hostname.trim().toLowerCase();
  return (
    normalized === PRODUCTION_ROOT_DOMAIN ||
    normalized.endsWith(`.${PRODUCTION_ROOT_DOMAIN}`)
  );
}

/**
 * Returns `true` when the browser advertises Global Privacy Control (GPC).
 */
export function isGlobalPrivacyControlEnabled(
  nav?: NavigatorLike | null
): boolean {
  const target =
    nav !== undefined
      ? nav
      : typeof navigator !== "undefined"
        ? (navigator as NavigatorLike)
        : null;
  return target?.globalPrivacyControl === true;
}

/**
 * Parses a raw (possibly URI-encoded) `pictobook_consent` cookie value.
 * Returns `null` if missing, malformed, or from an incompatible schema version.
 */
export function parseConsentCookieValue(
  rawValue: string | null | undefined
): ConsentState | null {
  if (typeof rawValue !== "string" || !rawValue.trim()) {
    return null;
  }
  let decoded = rawValue.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.marketing !== "boolean") {
    return null;
  }
  if (typeof record.updatedAt !== "string" || !record.updatedAt.trim()) {
    return null;
  }
  if (record.version !== CONSENT_VERSION) {
    return null;
  }
  return {
    marketing: record.marketing,
    updatedAt: record.updatedAt,
    version: record.version,
  };
}

/**
 * Serializes a `ConsentState` for storage in a first-party cookie.
 */
export function serializeConsentCookieValue(state: ConsentState): string {
  return encodeURIComponent(
    JSON.stringify({
      marketing: Boolean(state.marketing),
      updatedAt: state.updatedAt,
      version: state.version,
    })
  );
}

/**
 * Reads a named cookie value from `cookieString` (defaults to `document.cookie`).
 */
export function readCookie(name: string, cookieString?: string): string | null {
  const source =
    cookieString !== undefined
      ? cookieString
      : typeof document !== "undefined" && typeof document.cookie === "string"
        ? document.cookie
        : "";
  if (!source) {
    return null;
  }
  const pairs = source.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const key = pair.slice(0, eqIndex).trim();
    if (key !== name) {
      continue;
    }
    return pair.slice(eqIndex + 1).trim();
  }
  return null;
}

/**
 * Reads the persisted `ConsentState` from the `pictobook_consent` cookie.
 * Returns `null` when unset or invalid.
 */
export function readConsentState(cookieString?: string): ConsentState | null {
  const raw = readCookie(CONSENT_COOKIE_NAME, cookieString);
  return parseConsentCookieValue(raw);
}

/**
 * Resolves the effective consent status:
 * - Explicit stored choice (`"granted"` or `"denied"`) always takes precedence.
 * - If no choice is stored and Global Privacy Control (GPC) is enabled, returns `"denied"`.
 * - Otherwise returns `"unset"` (treated as `marketing: false` until opt-in).
 */
export function getConsentStatus(options?: {
  cookieString?: string;
  nav?: NavigatorLike | null;
}): ConsentStatus {
  const stored = readConsentState(options?.cookieString);
  if (stored) {
    return stored.marketing ? "granted" : "denied";
  }
  if (isGlobalPrivacyControlEnabled(options?.nav)) {
    return "denied";
  }
  return "unset";
}

/**
 * Returns `true` ONLY when the user has explicitly granted marketing consent.
 */
export function hasMarketingConsent(options?: {
  cookieString?: string;
  nav?: NavigatorLike | null;
}): boolean {
  return getConsentStatus(options) === "granted";
}

/**
 * Returns `true` when no explicit consent choice has been saved and GPC is not
 * automatically declining marketing cookies.
 */
export function shouldShowConsentBanner(options?: {
  cookieString?: string;
  nav?: NavigatorLike | null;
}): boolean {
  return getConsentStatus(options) === "unset";
}

/**
 * Builds the `Set-Cookie` / `document.cookie` assignment string for the
 * `pictobook_consent` cookie.
 *
 * Scopes to `Domain=.pictobook.app; Path=/; SameSite=Lax; Secure` on
 * `pictobook.app` and its subdomains, and falls back to host-only
 * (`Path=/; SameSite=Lax`, plus `Secure` over HTTPS) on localhost/preview hosts.
 */
export function buildConsentCookieString(
  state: ConsentState,
  options?: {
    hostname?: string | null;
    protocol?: string | null;
    maxAgeSeconds?: number;
  }
): string {
  const hostname =
    options?.hostname !== undefined
      ? options.hostname
      : typeof window !== "undefined"
        ? window.location?.hostname
        : undefined;
  const protocol =
    options?.protocol !== undefined
      ? options.protocol
      : typeof window !== "undefined"
        ? window.location?.protocol
        : undefined;
  const maxAge = options?.maxAgeSeconds ?? CONSENT_MAX_AGE_SECONDS;
  const isProdDomain = isProductionPictobookHostname(hostname);

  const parts = [
    `${CONSENT_COOKIE_NAME}=${serializeConsentCookieValue(state)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "SameSite=Lax",
  ];
  if (isProdDomain) {
    parts.push(`Domain=.${PRODUCTION_ROOT_DOMAIN}`);
    parts.push("Secure");
  } else if (protocol === "https:") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/**
 * Best-effort clears Meta Pixel first-party cookies (`_fbp`, `_fbc`) on both
 * the current host and `.pictobook.app`.
 */
export function clearMetaCookies(options?: {
  doc?: DocumentLike | null;
  hostname?: string | null;
  protocol?: string | null;
}): void {
  const doc =
    options?.doc !== undefined
      ? options.doc
      : typeof document !== "undefined"
        ? document
        : null;
  if (!doc) {
    return;
  }
  const hostname =
    options?.hostname !== undefined
      ? options.hostname
      : typeof window !== "undefined"
        ? window.location?.hostname
        : undefined;
  const protocol =
    options?.protocol !== undefined
      ? options.protocol
      : typeof window !== "undefined"
        ? window.location?.protocol
        : undefined;
  const isProdDomain = isProductionPictobookHostname(hostname);
  const secureAttr = isProdDomain || protocol === "https:" ? "; Secure" : "";

  for (const name of META_TRACKING_COOKIES) {
    // Host-only expiration
    doc.cookie = `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`;
    if (isProdDomain) {
      // Root domain expiration for .pictobook.app
      doc.cookie = `${name}=; Path=/; Domain=.${PRODUCTION_ROOT_DOMAIN}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; Secure`;
    }
  }
}

/**
 * Persists the user's marketing consent choice, clears Meta cookies when
 * declined/revoked, and notifies subscribed listeners.
 */
export function writeConsentChoice(
  marketing: boolean,
  options?: {
    doc?: DocumentLike | null;
    hostname?: string | null;
    protocol?: string | null;
    now?: Date;
  }
): ConsentState {
  const state: ConsentState = {
    marketing: Boolean(marketing),
    updatedAt: (options?.now ?? new Date()).toISOString(),
    version: CONSENT_VERSION,
  };
  const doc =
    options?.doc !== undefined
      ? options.doc
      : typeof document !== "undefined"
        ? document
        : null;

  if (doc) {
    doc.cookie = buildConsentCookieString(state, {
      hostname: options?.hostname,
      protocol: options?.protocol,
    });
    if (!state.marketing) {
      clearMetaCookies({
        doc,
        hostname: options?.hostname,
        protocol: options?.protocol,
      });
    }
  }

  consentListeners.forEach(listener => {
    try {
      listener(state);
    } catch {
      // Never let a subscriber error block other subscribers.
    }
  });

  return state;
}

/**
 * Subscribes to in-tab consent updates triggered by `writeConsentChoice`.
 * Returns an unsubscribe function.
 */
export function subscribeConsentChanges(listener: ConsentListener): () => void {
  consentListeners.add(listener);
  return () => {
    consentListeners.delete(listener);
  };
}

function sanitizeMetaCookieValue(raw: string | null): string | undefined {
  if (!raw) {
    return undefined;
  }
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const trimmed = decoded.trim();
  if (!trimmed || trimmed.length > MAX_META_COOKIE_LENGTH) {
    return undefined;
  }
  if (/[\r\n]/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Reads `_fbp` and `_fbc` cookies when available, for optional CAPI matching
 * ONLY after marketing consent has been granted.
 */
export function readMetaAttributionCookies(cookieString?: string): {
  fbp?: string;
  fbc?: string;
} {
  const fbp = sanitizeMetaCookieValue(readCookie("_fbp", cookieString));
  const fbc = sanitizeMetaCookieValue(readCookie("_fbc", cookieString));
  const result: { fbp?: string; fbc?: string } = {};
  if (fbp) result.fbp = fbp;
  if (fbc) result.fbc = fbc;
  return result;
}
