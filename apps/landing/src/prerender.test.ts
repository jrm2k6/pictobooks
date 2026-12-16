import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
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
    expect(html).toContain("coloriage");
  });

  it("prerenders every route in PRERENDER_ROUTES without throwing", async () => {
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
});
