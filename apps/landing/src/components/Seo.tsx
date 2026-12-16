import { createContext, useContext, useEffect } from "react";
import {
  buildSeoHeadData,
  type SeoHeadData,
  type SeoProps,
} from "@/lib/seoHead";

export type SeoCollector = {
  siteUrl?: string;
  head: SeoHeadData | null;
};

export const SeoSsrContext = createContext<SeoCollector | null>(null);

function upsertMeta(
  attribute: "name" | "property",
  key: string,
  content: string
) {
  let tag = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`
  );
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function upsertLink(rel: string, href: string) {
  let tag = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!tag) {
    tag = document.createElement("link");
    tag.setAttribute("rel", rel);
    document.head.appendChild(tag);
  }
  tag.setAttribute("href", href);
}

function upsertAlternateLinks(
  alternates: Array<{ hreflang: string; href: string }>
) {
  document.head
    .querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')
    .forEach(node => node.remove());

  for (const { hreflang, href } of alternates) {
    const link = document.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", hreflang);
    link.setAttribute("href", href);
    document.head.appendChild(link);
  }
}

export default function Seo(props: SeoProps) {
  const ssrCollector = useContext(SeoSsrContext);

  if (ssrCollector) {
    ssrCollector.head = buildSeoHeadData(props, ssrCollector.siteUrl);
  }

  const { title, description, path, locale, image, robots, type, jsonLd } =
    props;

  useEffect(() => {
    const head = buildSeoHeadData({
      title,
      description,
      path,
      locale,
      image,
      robots,
      type,
      jsonLd,
    });

    document.documentElement.lang = head.locale;
    document.title = head.fullTitle;

    upsertMeta("name", "description", head.description);
    upsertMeta("name", "robots", head.robots);
    upsertMeta("property", "og:type", head.type);
    upsertMeta("property", "og:site_name", head.siteName);
    upsertMeta("property", "og:locale", head.ogLocale);
    upsertMeta("property", "og:locale:alternate", head.ogLocaleAlternate);
    upsertMeta("property", "og:title", head.fullTitle);
    upsertMeta("property", "og:description", head.description);
    upsertMeta("property", "og:url", head.canonicalUrl);
    upsertMeta("property", "og:image", head.imageUrl);
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", head.fullTitle);
    upsertMeta("name", "twitter:description", head.description);
    upsertMeta("name", "twitter:image", head.imageUrl);
    upsertLink("canonical", head.canonicalUrl);
    upsertAlternateLinks(head.alternates);

    const existingJsonLd = document.head.querySelector(
      'script[data-seo-json-ld="true"]'
    );
    if (existingJsonLd) {
      existingJsonLd.remove();
    }

    if (head.jsonLd) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.dataset.seoJsonLd = "true";
      script.textContent = JSON.stringify(head.jsonLd);
      document.head.appendChild(script);
    }
  }, [description, image, jsonLd, locale, path, robots, title, type]);

  return null;
}
