import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSitemapXml,
  getCustomEnToFrSlugMap,
  injectLocalizedSlugsIntoWorker,
  LOCALIZED_ROUTE_PAIRS,
  resolveLocalizedRoute,
  type LocalizedRoutePair,
} from "./localizedRoutes";
import { PRERENDER_ROUTES } from "./prerenderRoutes";

const SAMPLE_PAIRS: LocalizedRoutePair[] = [
  { en: "/", fr: "/fr" },
  {
    en: "/photo-to-coloring-page",
    fr: "/fr/transformer-photo-en-coloriage",
  },
  {
    en: "/legal/privacy-policy",
    fr: "/fr/legal/privacy-policy",
  },
];

describe("localizedRoutes", () => {
  it("resolves custom EN <-> FR slugs while preserving query strings and hashes", () => {
    expect(
      resolveLocalizedRoute(
        "/photo-to-coloring-page?utm_source=pinterest#faq",
        "fr",
        SAMPLE_PAIRS
      )
    ).toBe("/fr/transformer-photo-en-coloriage?utm_source=pinterest#faq");

    expect(
      resolveLocalizedRoute(
        "/fr/transformer-photo-en-coloriage/?utm_source=pinterest",
        "en",
        SAMPLE_PAIRS
      )
    ).toBe("/photo-to-coloring-page?utm_source=pinterest");
  });

  it("falls back to prefix-based localization for unmapped paths", () => {
    expect(resolveLocalizedRoute("/privacy", "fr", SAMPLE_PAIRS)).toBe(
      "/fr/privacy"
    );
    expect(resolveLocalizedRoute("/fr/privacy", "en", SAMPLE_PAIRS)).toBe(
      "/privacy"
    );
  });

  it("extracts only custom EN -> FR slug pairs that differ from /fr prefixing", () => {
    expect(getCustomEnToFrSlugMap(SAMPLE_PAIRS)).toEqual({
      "/photo-to-coloring-page": "/fr/transformer-photo-en-coloriage",
    });
  });

  it("derives PRERENDER_ROUTES directly from LOCALIZED_ROUTE_PAIRS", () => {
    expect(PRERENDER_ROUTES).toHaveLength(LOCALIZED_ROUTE_PAIRS.length * 2);
    for (const pair of LOCALIZED_ROUTE_PAIRS) {
      expect(PRERENDER_ROUTES).toContain(pair.en);
      expect(PRERENDER_ROUTES).toContain(pair.fr);
    }
  });

  it("generates reciprocal hreflang entries in sitemap.xml", () => {
    const xml = buildSitemapXml(SAMPLE_PAIRS, "https://pictobook.app");
    expect(xml).toContain(
      "<loc>https://pictobook.app/photo-to-coloring-page</loc>"
    );
    expect(xml).toContain(
      "<loc>https://pictobook.app/fr/transformer-photo-en-coloriage</loc>"
    );
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="fr" href="https://pictobook.app/fr/transformer-photo-en-coloriage" />'
    );
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://pictobook.app/photo-to-coloring-page" />'
    );
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="x-default" href="https://pictobook.app/photo-to-coloring-page" />'
    );
  });

  it("matches the checked-in public/sitemap.xml for the current route pairs", () => {
    const publicSitemap = fs.readFileSync(
      path.resolve(import.meta.dirname, "../public/sitemap.xml"),
      "utf8"
    );
    expect(
      buildSitemapXml(LOCALIZED_ROUTE_PAIRS, "https://pictobook.app")
    ).toBe(publicSitemap);
  });

  it("injects custom EN -> FR slugs into public/_worker.js", () => {
    const workerSource = fs.readFileSync(
      path.resolve(import.meta.dirname, "../public/_worker.js"),
      "utf8"
    );
    const updated = injectLocalizedSlugsIntoWorker(workerSource, SAMPLE_PAIRS);
    expect(updated).toContain(
      'export const LOCALIZED_EN_TO_FR_SLUGS = {"/photo-to-coloring-page":"/fr/transformer-photo-en-coloriage"};'
    );

    const liveSlugMap = getCustomEnToFrSlugMap(LOCALIZED_ROUTE_PAIRS);
    expect(liveSlugMap).toEqual({
      "/photo-to-coloring-page": "/fr/transformer-photo-en-coloriage",
      "/personalized-coloring-book": "/fr/livre-de-coloriage-personnalise",
      "/coloring-book-for-toddlers": "/fr/coloriage-personnalise-maternelle",
      "/coloring-book-for-kids": "/fr/coloriage-personnalise-enfant",
      "/personalized-gift-for-grandparents":
        "/fr/cadeau-personnalise-grands-parents",
      "/screen-free-travel-activity-kids":
        "/fr/activite-sans-ecran-voyage-enfant",
    });

    const liveUpdated = injectLocalizedSlugsIntoWorker(
      workerSource,
      LOCALIZED_ROUTE_PAIRS
    );
    expect(liveUpdated).toContain(
      `export const LOCALIZED_EN_TO_FR_SLUGS = ${JSON.stringify(liveSlugMap)};`
    );
  });
});
