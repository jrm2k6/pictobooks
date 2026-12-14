export const SUPPORTED_LOCALES = ["en", "fr"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export const SUPPORTED_CURRENCIES = ["USD", "EUR"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export const LOCALE_COOKIE_NAME = "pictobook_locale";
export const LOCALE_STORAGE_KEY = "pictobook_locale";

const COOKIE_MAX_AGE_SECONDS = 31536000; // 1 year
const PRODUCTION_ROOT_DOMAIN = "pictobook.app";

const INTL_LOCALE_MAP: Record<Locale, string> = {
  en: "en-US",
  fr: "fr-FR",
};

/**
 * Normalizes a BCP-47 locale or language string (e.g. "fr", "fr-FR", "fr-CA",
 * "en-US") into a supported `Locale`, or returns `null` if unsupported/empty.
 */
export function normalizeLocale(
  input: string | null | undefined
): Locale | null {
  if (!input || typeof input !== "string") {
    return null;
  }
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }
  const primary = trimmed.split(/[-_]/)[0];
  if (primary === "en" || primary === "fr") {
    return primary;
  }
  return null;
}

/**
 * Maps a supported locale to its default display/billing currency.
 */
export function currencyForLocale(locale: Locale): Currency {
  return locale === "fr" ? "EUR" : "USD";
}

/**
 * Formats an integer amount in cents for the given currency and locale.
 * Normalizes non-breaking / narrow non-breaking spaces to regular spaces for
 * consistent rendering and testing across runtimes.
 */
export function formatPrice(
  cents: number,
  currency: Currency,
  locale?: Locale
): string {
  const effectiveLocale: Locale =
    locale ?? (currency === "EUR" ? "fr" : DEFAULT_LOCALE);
  const formatted = new Intl.NumberFormat(INTL_LOCALE_MAP[effectiveLocale], {
    style: "currency",
    currency,
  }).format(cents / 100);

  return formatted.replace(/[\u00a0\u202f]/g, " ");
}

function splitPathSuffix(pathname: string): { path: string; suffix: string } {
  const match = pathname.match(/^([^?#]*)(.*)$/);
  const rawPath = match?.[1] ?? "";
  const suffix = match?.[2] ?? "";
  const normalizedPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return { path: normalizedPath, suffix };
}

/**
 * Determines the locale represented by a URL pathname.
 * `"/fr"` or `"/fr/..."` resolves to `"fr"`; all other paths resolve to `"en"`.
 */
export function getLocaleFromPath(pathname: string): Locale {
  const { path } = splitPathSuffix(pathname);
  if (path === "/fr" || path.startsWith("/fr/")) {
    return "fr";
  }
  return "en";
}

/**
 * Removes the `/fr` locale prefix from a pathname, returning the canonical
 * unprefixed path (preserving any query string or hash).
 */
export function stripLocalePrefix(pathname: string): string {
  const { path, suffix } = splitPathSuffix(pathname);
  if (path === "/fr" || path === "/fr/") {
    return `/${suffix}`;
  }
  if (path.startsWith("/fr/")) {
    return `${path.slice(3)}${suffix}`;
  }
  return `${path}${suffix}`;
}

/**
 * Converts any EN or FR pathname into the canonical pathname for `locale`.
 */
export function localizePath(pathname: string, locale: Locale): string {
  const stripped = stripLocalePrefix(pathname);
  if (locale === "en") {
    return stripped;
  }
  const { path, suffix } = splitPathSuffix(stripped);
  if (path === "/") {
    return `/fr${suffix}`;
  }
  return `/fr${path}${suffix}`;
}

function readLocaleFromUrl(): Locale | null {
  if (typeof window === "undefined" || !window.location?.search) {
    return null;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    return normalizeLocale(params.get("lang"));
  } catch {
    return null;
  }
}

function readLocaleFromCookie(): Locale | null {
  if (typeof document === "undefined" || typeof document.cookie !== "string") {
    return null;
  }
  const pairs = document.cookie.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const key = pair.slice(0, eqIndex).trim();
    if (key !== LOCALE_COOKIE_NAME) {
      continue;
    }
    const rawValue = pair.slice(eqIndex + 1).trim();
    try {
      return normalizeLocale(decodeURIComponent(rawValue));
    } catch {
      return normalizeLocale(rawValue);
    }
  }
  return null;
}

function readLocaleFromStorage(): Locale | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return normalizeLocale(window.localStorage?.getItem(LOCALE_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * Reads an explicitly chosen/persisted locale in priority order:
 * 1. URL `?lang=` query parameter
 * 2. `pictobook_locale` cookie
 * 3. `pictobook_locale` localStorage entry
 *
 * Returns `null` when no preference is present or during SSR.
 */
export function readPersistedLocale(): Locale | null {
  return (
    readLocaleFromUrl() ?? readLocaleFromCookie() ?? readLocaleFromStorage()
  );
}

function shouldUseSharedCookieDomain(): boolean {
  if (typeof window === "undefined" || !window.location?.hostname) {
    return false;
  }
  const hostname = window.location.hostname.toLowerCase();
  return (
    hostname === PRODUCTION_ROOT_DOMAIN ||
    hostname.endsWith(`.${PRODUCTION_ROOT_DOMAIN}`)
  );
}

/**
 * Persists the user's locale choice to `localStorage` and the shared
 * `pictobook_locale` cookie. Scopes the cookie to `.pictobook.app` only on
 * `pictobook.app` and its subdomains.
 */
export function persistLocale(locale: Locale): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors (private mode, restricted iframe, quota, etc.)
    }
  }

  if (typeof document !== "undefined") {
    const domainAttr = shouldUseSharedCookieDomain()
      ? `; domain=.${PRODUCTION_ROOT_DOMAIN}`
      : "";
    document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${domainAttr}`;
  }
}

/**
 * Detects the best matching supported locale from the browser's `navigator`
 * language preferences. Defaults to `"en"` during SSR or when unsupported.
 */
export function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") {
    return DEFAULT_LOCALE;
  }

  if (Array.isArray(navigator.languages)) {
    for (const candidate of navigator.languages) {
      const normalized = normalizeLocale(candidate);
      if (normalized) {
        return normalized;
      }
    }
  }

  return normalizeLocale(navigator.language) ?? DEFAULT_LOCALE;
}

/**
 * Resolves the active application locale in priority order:
 * URL `?lang=` -> cookie -> localStorage -> browser locale -> `"en"`.
 */
export function resolveAppLocale(): Locale {
  return readPersistedLocale() ?? detectBrowserLocale();
}

/**
 * Adds or updates the `lang` query parameter on a URL while preserving
 * existing query parameters and hash fragments.
 */
export function appendLocaleParam(url: string, locale: Locale): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("lang", locale);
    return parsed.toString();
  } catch {
    const parsed = new URL(url, "https://pictobook.local");
    parsed.searchParams.set("lang", locale);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }
}
