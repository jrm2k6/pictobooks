import type { Locale } from "@pictobook/shared/i18n";
import { EN_SEO_PAGES, EN_SEO_UI_LABELS } from "./seoPages.en";
import { FR_SEO_PAGES, FR_SEO_UI_LABELS } from "./seoPages.fr";
import {
  SEO_PAGE_META,
  SEO_PAGE_SLUGS,
  type SeoPageContent,
  type SeoPageRouteMeta,
  type SeoPageSlug,
  type SeoPageUiLabels,
} from "./seoPages.types";

export {
  SEO_PAGE_META,
  SEO_PAGE_SLUGS,
  type SeoPageContent,
  type SeoPageFaqItem,
  type SeoPageHighlight,
  type SeoPageRouteMeta,
  type SeoPageSlug,
  type SeoPageStep,
  type SeoPageTip,
  type SeoPageUiLabels,
} from "./seoPages.types";

export function getSeoPageMeta(slug: SeoPageSlug): SeoPageRouteMeta {
  return SEO_PAGE_META[slug];
}

export function getSeoPageContent(
  slug: SeoPageSlug,
  locale: Locale
): SeoPageContent {
  return locale === "fr" ? FR_SEO_PAGES[slug] : EN_SEO_PAGES[slug];
}

export function getSeoPageUiLabels(locale: Locale): SeoPageUiLabels {
  return locale === "fr" ? FR_SEO_UI_LABELS : EN_SEO_UI_LABELS;
}

export function getAllSeoPageLinks(locale: Locale): Array<{
  slug: SeoPageSlug;
  path: string;
  label: string;
  summary: string;
}> {
  return SEO_PAGE_SLUGS.map(slug => {
    const meta = SEO_PAGE_META[slug];
    const content = getSeoPageContent(slug, locale);
    return {
      slug,
      path: meta.paths[locale],
      label: content.navLabel,
      summary: content.navSummary,
    };
  });
}
