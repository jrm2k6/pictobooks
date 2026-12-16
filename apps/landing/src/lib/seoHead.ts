import { getLocaleFromPath, type Locale } from "@pictobook/shared/i18n";
import { resolveLocalizedRoute } from "@/localizedRoutes";

export const DEFAULT_SITE_NAME = "Pictobook";
export const DEFAULT_SITE_URL = "https://pictobook.app";
export const DEFAULT_OG_IMAGE = "/images/hero_main.png";

export type SeoProps = {
  title: string;
  description: string;
  path?: string;
  locale?: Locale;
  image?: string;
  robots?: string;
  type?: "website" | "article";
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
};

export type SeoAlternateLink = {
  hreflang: string;
  href: string;
};

export type SeoHeadData = {
  locale: Locale;
  fullTitle: string;
  description: string;
  robots: string;
  type: "website" | "article";
  siteName: string;
  ogLocale: string;
  ogLocaleAlternate: string;
  canonicalUrl: string;
  imageUrl: string;
  alternates: SeoAlternateLink[];
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
};

export function resolveSiteUrl(override?: string): string {
  const fromOverride = override?.trim();
  if (fromOverride) {
    return fromOverride.replace(/\/$/, "");
  }

  const envSiteUrl = import.meta.env?.VITE_SITE_URL?.trim();
  if (envSiteUrl) {
    return envSiteUrl.replace(/\/$/, "");
  }

  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }

  return DEFAULT_SITE_URL;
}

export function toAbsoluteUrl(siteUrl: string, value: string): string {
  if (/^https?:\/\//.test(value)) return value;
  return new URL(
    value.startsWith("/") ? value : `/${value}`,
    siteUrl
  ).toString();
}

export function buildSeoHeadData(
  {
    title,
    description,
    path = "/",
    locale,
    image = DEFAULT_OG_IMAGE,
    robots = "index,follow",
    type = "website",
    jsonLd,
  }: SeoProps,
  siteUrlOverride?: string
): SeoHeadData {
  const activeLocale: Locale = locale ?? getLocaleFromPath(path);
  const siteUrl = resolveSiteUrl(siteUrlOverride);
  const localizedPath = resolveLocalizedRoute(path, activeLocale);
  const canonicalUrl = toAbsoluteUrl(siteUrl, localizedPath);
  const enUrl = toAbsoluteUrl(siteUrl, resolveLocalizedRoute(path, "en"));
  const frUrl = toAbsoluteUrl(siteUrl, resolveLocalizedRoute(path, "fr"));
  const imageUrl = toAbsoluteUrl(siteUrl, image);
  const fullTitle = title.includes(DEFAULT_SITE_NAME)
    ? title
    : `${title} | ${DEFAULT_SITE_NAME}`;
  const ogLocale = activeLocale === "fr" ? "fr_FR" : "en_US";
  const ogLocaleAlternate = activeLocale === "fr" ? "en_US" : "fr_FR";

  return {
    locale: activeLocale,
    fullTitle,
    description,
    robots,
    type,
    siteName: DEFAULT_SITE_NAME,
    ogLocale,
    ogLocaleAlternate,
    canonicalUrl,
    imageUrl,
    alternates: [
      { hreflang: "en", href: enUrl },
      { hreflang: "fr", href: frUrl },
      { hreflang: "x-default", href: enUrl },
    ],
    jsonLd,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function serializeJsonLd(
  jsonLd: Record<string, unknown> | Array<Record<string, unknown>>
): string {
  return JSON.stringify(jsonLd)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderSeoHeadTags(head: SeoHeadData): string {
  const lines: string[] = [
    `<meta name="description" content="${escapeHtmlAttr(head.description)}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(head.robots)}" />`,
    `<title>${escapeHtmlText(head.fullTitle)}</title>`,
    `<link rel="canonical" href="${escapeHtmlAttr(head.canonicalUrl)}" />`,
    ...head.alternates.map(
      ({ hreflang, href }) =>
        `<link rel="alternate" hreflang="${escapeHtmlAttr(hreflang)}" href="${escapeHtmlAttr(href)}" />`
    ),
    `<meta property="og:type" content="${escapeHtmlAttr(head.type)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(head.siteName)}" />`,
    `<meta property="og:locale" content="${escapeHtmlAttr(head.ogLocale)}" />`,
    `<meta property="og:locale:alternate" content="${escapeHtmlAttr(head.ogLocaleAlternate)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(head.fullTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(head.description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(head.canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(head.imageUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(head.fullTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(head.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(head.imageUrl)}" />`,
  ];

  if (head.jsonLd) {
    lines.push(
      `<script type="application/ld+json" data-seo-json-ld="true">${serializeJsonLd(head.jsonLd)}</script>`
    );
  }

  return lines.join("\n    ");
}

const SEO_HEAD_BLOCK_PATTERN =
  /<!-- seo-head:start -->[\s\S]*?<!-- seo-head:end -->/;

export function applySeoToHtmlTemplate(
  templateHtml: string,
  {
    appHtml,
    head,
    locale,
  }: {
    appHtml: string;
    head: SeoHeadData;
    locale: Locale;
  }
): string {
  if (!SEO_HEAD_BLOCK_PATTERN.test(templateHtml)) {
    throw new Error(
      "Missing <!-- seo-head:start --> ... <!-- seo-head:end --> markers in index.html"
    );
  }

  const rootMarker = '<div id="root"></div>';
  if (!templateHtml.includes(rootMarker)) {
    throw new Error('Missing <div id="root"></div> marker in index.html');
  }

  const headBlock = [
    "<!-- seo-head:start -->",
    `    ${renderSeoHeadTags(head)}`,
    "    <!-- seo-head:end -->",
  ].join("\n");

  return templateHtml
    .replace(/<html\s+lang="[^"]*">/, `<html lang="${locale}">`)
    .replace(SEO_HEAD_BLOCK_PATTERN, () => headBlock)
    .replace(rootMarker, () => `<div id="root">${appHtml}</div>`);
}
