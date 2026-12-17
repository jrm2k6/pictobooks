import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SEO_PAGE_META, SEO_PAGE_SLUGS } from "./content/seoPages";
import {
  applySeoToHtmlTemplate,
  PRERENDER_ROUTES,
  renderRoute,
} from "./entry-server";

const indexTemplate = fs.readFileSync(
  path.resolve(import.meta.dirname, "../index.html"),
  "utf8"
);

describe("landing static HTML prerendering", () => {
  it("prerenders English home with canonical, hreflang, JSON-LD, and body HTML", async () => {
    const rendered = await renderRoute("/", "https://pictobook.app");
    const html = applySeoToHtmlTemplate(indexTemplate, rendered);

    expect(rendered.locale).toBe("en");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain(
      '<link rel="canonical" href="https://pictobook.app/" />'
    );
    expect(html).toContain(
      '<link rel="alternate" hreflang="fr" href="https://pictobook.app/fr" />'
    );
    expect(html).toContain('<meta property="og:locale" content="en_US" />');
    expect(html).toContain('script type="application/ld+json"');
    expect(html).toContain("Pictobook");
    expect(html).not.toContain('<div id="root"></div>');
  });

  it("prerenders French home with French metadata, EUR JSON-LD, and French body", async () => {
    const rendered = await renderRoute("/fr", "https://pictobook.app");
    const html = applySeoToHtmlTemplate(indexTemplate, rendered);

    expect(rendered.locale).toBe("fr");
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain(
      '<link rel="canonical" href="https://pictobook.app/fr" />'
    );
    expect(html).toContain('<meta property="og:locale" content="fr_FR" />');
    expect(html).toContain('"inLanguage":"fr"');
    expect(html).toContain('"priceCurrency":"EUR"');
    expect(html).toContain('"offerCount":26');
    expect(html).toContain("coloriage");
  });

  it("prerenders every route in PRERENDER_ROUTES without throwing", async () => {
    expect(PRERENDER_ROUTES).toHaveLength(26);

    for (const route of PRERENDER_ROUTES) {
      const rendered = await renderRoute(route, "https://pictobook.app");
      const html = applySeoToHtmlTemplate(indexTemplate, rendered);

      expect(rendered.appHtml.length).toBeGreaterThan(200);
      expect(html).toContain(`<html lang="${rendered.locale}">`);
      expect(html).toContain(
        `<link rel="canonical" href="${rendered.head.canonicalUrl}" />`
      );
      expect(html).not.toContain('role="dialog"');
    }
  });

  it("prerenders all 12 EN/FR SEO landing pages with FAQPage JSON-LD and reciprocal localized hreflang", async () => {
    for (const slug of SEO_PAGE_SLUGS) {
      const meta = SEO_PAGE_META[slug];
      const expectedEnUrl = `https://pictobook.app${meta.paths.en}`;
      const expectedFrUrl = `https://pictobook.app${meta.paths.fr}`;

      for (const locale of ["en", "fr"] as const) {
        const route = meta.paths[locale];
        const rendered = await renderRoute(route, "https://pictobook.app");
        const html = applySeoToHtmlTemplate(indexTemplate, rendered);
        const expectedCanonical =
          locale === "fr" ? expectedFrUrl : expectedEnUrl;

        expect(rendered.locale).toBe(locale);
        expect(html).toContain(
          `<link rel="canonical" href="${expectedCanonical}" />`
        );
        expect(html).toContain(
          `<link rel="alternate" hreflang="en" href="${expectedEnUrl}" />`
        );
        expect(html).toContain(
          `<link rel="alternate" hreflang="fr" href="${expectedFrUrl}" />`
        );
        expect(html).toContain(
          `<link rel="alternate" hreflang="x-default" href="${expectedEnUrl}" />`
        );
        expect(html).toContain('"@type":"FAQPage"');
        expect(html).toContain('"@type":"Product"');
        expect(html).toContain('"@type":"BreadcrumbList"');
        expect(html).toContain(
          locale === "fr" ? '"priceCurrency":"EUR"' : '"priceCurrency":"USD"'
        );
      }
    }
  });

  it("includes internal links to all 6 localized SEO guides on Home and Gift CTA on Grandparents page", async () => {
    const enHome = await renderRoute("/", "https://pictobook.app");
    const frHome = await renderRoute("/fr", "https://pictobook.app");

    for (const slug of SEO_PAGE_SLUGS) {
      expect(enHome.appHtml).toContain(
        `href="${SEO_PAGE_META[slug].paths.en}"`
      );
      expect(frHome.appHtml).toContain(
        `href="${SEO_PAGE_META[slug].paths.fr}"`
      );
    }

    const enGiftPage = await renderRoute(
      "/personalized-gift-for-grandparents",
      "https://pictobook.app"
    );
    const frGiftPage = await renderRoute(
      "/fr/cadeau-personnalise-grands-parents",
      "https://pictobook.app"
    );

    expect(enGiftPage.appHtml).toContain("/gift");
    expect(frGiftPage.appHtml).toContain("/gift?lang=fr");
  });
});
