const LOCALE_COOKIE_NAME = "pictobook_locale";
const BOT_USER_AGENT_PATTERN =
  /\b(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|sogou|exabot|facebot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|slackbot|discordbot|telegrambot|applebot|pinterest|petalbot|semrushbot|ahrefsbot|mj12bot|dotbot|rogerbot|gptbot|claudebot|oai-searchbot|perplexitybot|ccbot|ia_archiver)\b/i;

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

/**
 * Returns the target French URL to redirect to when a visitor from France
 * requests an English HTML route without an explicit English preference.
 * Returns `null` when the request should pass through untouched.
 */
export function getFranceRedirectUrl(request) {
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
  targetUrl.pathname = url.pathname === "/" ? "/fr" : `/fr${url.pathname}`;
  return targetUrl.toString();
}

export default {
  async fetch(request, env) {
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

    return env.ASSETS.fetch(request);
  },
};
