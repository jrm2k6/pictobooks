import { localizePath, type Locale } from "@pictobook/shared/i18n";

export type LocalizedRoutePair = {
  en: string;
  fr: string;
};

/**
 * Single source of truth for public EN/FR landing routes.
 * Adding a pair here automatically wires LanguageSwitcher, canonical/hreflang
 * tags, prerendering, sitemap.xml generation, and the France geo-redirect
 * worker — including when EN and FR use different localized slugs.
 */
export const LOCALIZED_ROUTE_PAIRS: readonly LocalizedRoutePair[] = [
  { en: "/", fr: "/fr" },
  {
    en: "/photo-to-coloring-page",
    fr: "/fr/transformer-photo-en-coloriage",
  },
  {
    en: "/personalized-coloring-book",
    fr: "/fr/livre-de-coloriage-personnalise",
  },
  {
    en: "/coloring-book-for-toddlers",
    fr: "/fr/coloriage-personnalise-maternelle",
  },
  {
    en: "/coloring-book-for-kids",
    fr: "/fr/coloriage-personnalise-enfant",
  },
  {
    en: "/personalized-gift-for-grandparents",
    fr: "/fr/cadeau-personnalise-grands-parents",
  },
  {
    en: "/screen-free-travel-activity-kids",
    fr: "/fr/activite-sans-ecran-voyage-enfant",
  },
  { en: "/legal/privacy-policy", fr: "/fr/legal/privacy-policy" },
  { en: "/legal/terms-of-service", fr: "/fr/legal/terms-of-service" },
  { en: "/legal/cookies", fr: "/fr/legal/cookies" },
  { en: "/legal/refunds", fr: "/fr/legal/refunds" },
  { en: "/legal/dmca", fr: "/fr/legal/dmca" },
  { en: "/legal/acceptable-use", fr: "/fr/legal/acceptable-use" },
] as const;

function splitPathSuffix(pathname: string): { path: string; suffix: string } {
  const match = pathname.match(/^([^?#]*)(.*)$/);
  const rawPath = match?.[1] ?? "";
  const suffix = match?.[2] ?? "";
  const normalized = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return { path: normalized, suffix };
}

function normalizeLookupPath(path: string): string {
  if (path === "/") return "/";
  return path.replace(/\/+$/, "") || "/";
}

/**
 * Resolves a pathname (preserving any query string or hash) to its equivalent
 * path in `targetLocale`, consulting `pairs` first so localized EN/FR slugs
 * map cleanly to each other, and falling back to prefix-based `localizePath`.
 */
export function resolveLocalizedRoute(
  pathname: string,
  targetLocale: Locale,
  pairs: readonly LocalizedRoutePair[] = LOCALIZED_ROUTE_PAIRS
): string {
  const { path, suffix } = splitPathSuffix(pathname);
  const lookup = normalizeLookupPath(path);

  for (const pair of pairs) {
    if (
      normalizeLookupPath(pair.en) === lookup ||
      normalizeLookupPath(pair.fr) === lookup
    ) {
      return `${pair[targetLocale]}${suffix}`;
    }
  }

  return localizePath(pathname, targetLocale);
}

/**
 * Returns only EN -> FR route mappings where the French path differs from the
 * default `/fr${en}` prefix rule.
 */
export function getCustomEnToFrSlugMap(
  pairs: readonly LocalizedRoutePair[] = LOCALIZED_ROUTE_PAIRS
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const pair of pairs) {
    const enNormalized = normalizeLookupPath(pair.en);
    const frNormalized = normalizeLookupPath(pair.fr);
    const defaultFr = normalizeLookupPath(localizePath(enNormalized, "fr"));
    if (frNormalized !== defaultFr) {
      map[enNormalized] = frNormalized;
    }
  }
  return map;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function toSiteUrl(siteUrl: string, pathname: string): string {
  const base = siteUrl.replace(/\/$/, "");
  return `${base}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

export function buildSitemapXml(
  pairs: readonly LocalizedRoutePair[] = LOCALIZED_ROUTE_PAIRS,
  siteUrl = "https://pictobook.app"
): string {
  const entries: string[] = [];

  for (const pair of pairs) {
    const enUrl = escapeXml(toSiteUrl(siteUrl, pair.en));
    const frUrl = escapeXml(toSiteUrl(siteUrl, pair.fr));

    for (const loc of [enUrl, frUrl]) {
      entries.push(
        [
          "  <url>",
          `    <loc>${loc}</loc>`,
          `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
          `    <xhtml:link rel="alternate" hreflang="fr" href="${frUrl}" />`,
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />`,
          "  </url>",
        ].join("\n")
      );
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<urlset",
    '  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '  xmlns:xhtml="http://www.w3.org/1999/xhtml"',
    ">",
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}

const WORKER_SLUG_MAP_PATTERN =
  /\/\* localized-slugs:start \*\/[\s\S]*?\/\* localized-slugs:end \*\//;

export function injectLocalizedSlugsIntoWorker(
  workerSource: string,
  pairs: readonly LocalizedRoutePair[] = LOCALIZED_ROUTE_PAIRS
): string {
  if (!WORKER_SLUG_MAP_PATTERN.test(workerSource)) {
    throw new Error(
      "Missing /* localized-slugs:start */ ... /* localized-slugs:end */ markers in _worker.js"
    );
  }

  const slugMap = getCustomEnToFrSlugMap(pairs);
  const replacement = [
    "/* localized-slugs:start */",
    `export const LOCALIZED_EN_TO_FR_SLUGS = ${JSON.stringify(slugMap)};`,
    "/* localized-slugs:end */",
  ].join("\n");

  return workerSource.replace(WORKER_SLUG_MAP_PATTERN, () => replacement);
}
