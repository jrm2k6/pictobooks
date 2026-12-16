const LOCALE_COOKIE_NAME = "pictobook_locale";
const PAGES_DEV_CANONICAL_HOST = "pictobooks.pages.dev";
const PRODUCTION_ORIGIN = "https://pictobook.app";
const BOT_USER_AGENT_PATTERN =
  /\b(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|sogou|exabot|facebot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|slackbot|discordbot|telegrambot|applebot|pinterest|petalbot|semrushbot|ahrefsbot|mj12bot|dotbot|rogerbot|gptbot|claudebot|oai-searchbot|perplexitybot|ccbot|ia_archiver)\b/i;

/* localized-slugs:start */
export const LOCALIZED_EN_TO_FR_SLUGS = {};
/* localized-slugs:end */

function normalizeLocale(input) {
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

function readLocaleCookie(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return null;
  }
  const pairs = cookieHeader.split(";");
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

function isStaticAssetPath(pathname) {
  const lastSegment = pathname.split("/").pop() || "";
  return lastSegment.includes(".");
}

function isFrenchPath(pathname) {
  return pathname === "/fr" || pathname.startsWith("/fr/");
}

function isCrawler(userAgent) {
  if (!userAgent || typeof userAgent !== "string") {
    return false;
  }
  return BOT_USER_AGENT_PATTERN.test(userAgent);
}

function normalizePathnameForSlugLookup(pathname) {
  if (pathname === "/") {
    return "/";
  }
  return pathname.replace(/\/+$/, "") || "/";
}

/**
 * Returns the target French URL to redirect to when a visitor from France
 * requests an English HTML route without an explicit English preference.
 * Returns `null` when the request should pass through untouched.
 */
export function getFranceRedirectUrl(
  request,
  slugMap = LOCALIZED_EN_TO_FR_SLUGS
) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }

  const country = request.cf?.country;
  if (typeof country !== "string" || country.toUpperCase() !== "FR") {
    return null;
  }

  const url = new URL(request.url);
  if (isFrenchPath(url.pathname) || isStaticAssetPath(url.pathname)) {
    return null;
  }

  if (isCrawler(request.headers.get("user-agent"))) {
    return null;
  }

  const queryLocale = normalizeLocale(url.searchParams.get("lang"));
  if (queryLocale === "en") {
    return null;
  }

  const cookieLocale = readLocaleCookie(request.headers.get("cookie"));
  if (cookieLocale === "en") {
    return null;
  }

  const targetUrl = new URL(url.toString());
  const lookupPath = normalizePathnameForSlugLookup(url.pathname);
  const mappedFrPath = slugMap?.[lookupPath];
  targetUrl.pathname =
    mappedFrPath || (url.pathname === "/" ? "/fr" : `/fr${url.pathname}`);
  return targetUrl.toString();
}

/**
 * Returns the canonical production URL when a request hits the root
 * `pictobooks.pages.dev` hostname so traffic consolidates on `pictobook.app`.
 * Preview URLs (`<hash>.pictobooks.pages.dev`) are left inspectable.
 */
export function getCanonicalHostRedirectUrl(request) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }
  const url = new URL(request.url);
  if (url.hostname.toLowerCase() !== PAGES_DEV_CANONICAL_HOST) {
    return null;
  }
  return `${PRODUCTION_ORIGIN}${url.pathname}${url.search}`;
}

function isPreviewPagesHost(request) {
  const hostname = new URL(request.url).hostname.toLowerCase();
  return hostname.endsWith(`.${PAGES_DEV_CANONICAL_HOST}`);
}

export default {
  async fetch(request, env) {
    const canonicalUrl = getCanonicalHostRedirectUrl(request);
    if (canonicalUrl) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: canonicalUrl,
        },
      });
    }

    const redirectUrl = getFranceRedirectUrl(request);
    if (redirectUrl) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: redirectUrl,
          "Cache-Control": "private, no-store",
          Vary: "Cookie, User-Agent",
        },
      });
    }

    const response = await env.ASSETS.fetch(request);
    if (isPreviewPagesHost(request)) {
      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
