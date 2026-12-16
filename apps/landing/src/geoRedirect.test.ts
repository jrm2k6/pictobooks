import { describe, expect, it, vi } from "vitest";
import worker, {
  getCanonicalHostRedirectUrl,
  getFranceRedirectUrl,
  type CloudflareRequest,
  type PagesEnv,
} from "../public/_worker.js";

function makeRequest(
  url: string,
  options: {
    method?: string;
    country?: string;
    cookie?: string;
    userAgent?: string;
  } = {}
): CloudflareRequest {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }
  if (options.userAgent) {
    headers.set("user-agent", options.userAgent);
  }
  const request = new Request(url, {
    method: options.method ?? "GET",
    headers,
  }) as CloudflareRequest;
  if (options.country !== undefined) {
    Object.defineProperty(request, "cf", {
      value: { country: options.country },
      configurable: true,
    });
  }
  return request;
}

describe("landing Cloudflare Pages France geo-redirect worker", () => {
  it("redirects root requests from France to /fr", () => {
    const req = makeRequest("https://pictobook.app/", { country: "FR" });
    expect(getFranceRedirectUrl(req)).toBe("https://pictobook.app/fr");
  });

  it("preserves subpaths and query parameters when redirecting from France", () => {
    const req = makeRequest(
      "https://pictobook.app/legal/privacy-policy?utm_source=ig&ref=bio",
      { country: "FR" }
    );
    expect(getFranceRedirectUrl(req)).toBe(
      "https://pictobook.app/fr/legal/privacy-policy?utm_source=ig&ref=bio"
    );
  });

  it("redirects mapped English slugs to their localized French slug while preserving query params", () => {
    const req = makeRequest(
      "https://pictobook.app/photo-to-coloring-page/?utm_source=pinterest",
      { country: "FR" }
    );
    expect(
      getFranceRedirectUrl(req, {
        "/photo-to-coloring-page": "/fr/transformer-photo-en-coloriage",
      })
    ).toBe(
      "https://pictobook.app/fr/transformer-photo-en-coloriage?utm_source=pinterest"
    );
  });

  it("handles lowercase country code and HEAD requests", () => {
    const req = makeRequest("https://pictobook.app/", {
      method: "HEAD",
      country: "fr",
    });
    expect(getFranceRedirectUrl(req)).toBe("https://pictobook.app/fr");
  });

  it("does not redirect non-France visitors (US, CA, BE, missing cf)", () => {
    for (const country of ["US", "CA", "BE", "CH", "GB", undefined]) {
      const req = makeRequest("https://pictobook.app/", { country });
      expect(getFranceRedirectUrl(req)).toBeNull();
    }
  });

  it("does not redirect requests already on /fr or /fr/...", () => {
    expect(
      getFranceRedirectUrl(
        makeRequest("https://pictobook.app/fr", { country: "FR" })
      )
    ).toBeNull();
    expect(
      getFranceRedirectUrl(
        makeRequest("https://pictobook.app/fr/legal/terms-of-service", {
          country: "FR",
        })
      )
    ).toBeNull();
  });

  it("does not redirect when pictobook_locale=en cookie is set", () => {
    const req = makeRequest("https://pictobook.app/", {
      country: "FR",
      cookie: "other=1; pictobook_locale=en; theme=light",
    });
    expect(getFranceRedirectUrl(req)).toBeNull();
  });

  it("still redirects from France when pictobook_locale=fr cookie is set", () => {
    const req = makeRequest("https://pictobook.app/", {
      country: "FR",
      cookie: "pictobook_locale=fr",
    });
    expect(getFranceRedirectUrl(req)).toBe("https://pictobook.app/fr");
  });

  it("does not redirect when ?lang=en query parameter is present", () => {
    const req = makeRequest("https://pictobook.app/?lang=en", {
      country: "FR",
    });
    expect(getFranceRedirectUrl(req)).toBeNull();
  });

  it("does not redirect static assets or non-GET/HEAD requests", () => {
    expect(
      getFranceRedirectUrl(
        makeRequest("https://pictobook.app/robots.txt", { country: "FR" })
      )
    ).toBeNull();
    expect(
      getFranceRedirectUrl(
        makeRequest("https://pictobook.app/assets/index-abc123.js", {
          country: "FR",
        })
      )
    ).toBeNull();
    expect(
      getFranceRedirectUrl(
        makeRequest("https://pictobook.app/", {
          method: "POST",
          country: "FR",
        })
      )
    ).toBeNull();
  });

  it("does not redirect search engine or social preview crawlers", () => {
    const crawlers = [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "Twitterbot/1.0",
    ];
    for (const userAgent of crawlers) {
      const req = makeRequest("https://pictobook.app/", {
        country: "FR",
        userAgent,
      });
      expect(getFranceRedirectUrl(req)).toBeNull();
    }
  });

  it("returns 302 with no-store cache headers and bypasses ASSETS on redirect", async () => {
    const assetsFetch = vi.fn<PagesEnv["ASSETS"]["fetch"]>();
    const req = makeRequest("https://pictobook.app/", {
      country: "FR",
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    });

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://pictobook.app/fr");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("vary")).toBe("Cookie, User-Agent");
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it("passes non-redirected requests through to env.ASSETS.fetch", async () => {
    const assetResponse = new Response("<html>EN</html>", { status: 200 });
    const assetsFetch = vi
      .fn<PagesEnv["ASSETS"]["fetch"]>()
      .mockResolvedValue(assetResponse);
    const req = makeRequest("https://pictobook.app/", { country: "CA" });

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res).toBe(assetResponse);
    expect(assetsFetch).toHaveBeenCalledWith(req);
  });

  it("301 redirects root pictobooks.pages.dev to pictobook.app before geo-redirect", async () => {
    const assetsFetch = vi.fn<PagesEnv["ASSETS"]["fetch"]>();
    const req = makeRequest("https://pictobooks.pages.dev/fr?utm_source=test", {
      country: "FR",
    });

    expect(getCanonicalHostRedirectUrl(req)).toBe(
      "https://pictobook.app/fr?utm_source=test"
    );

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(
      "https://pictobook.app/fr?utm_source=test"
    );
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it("adds X-Robots-Tag noindex on preview *.pictobooks.pages.dev URLs without redirecting", async () => {
    const assetsFetch = vi
      .fn<PagesEnv["ASSETS"]["fetch"]>()
      .mockResolvedValue(new Response("<html>Preview</html>", { status: 200 }));
    const req = makeRequest("https://453c5604.pictobooks.pages.dev/", {
      country: "US",
    });

    expect(getCanonicalHostRedirectUrl(req)).toBeNull();

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(assetsFetch).toHaveBeenCalledWith(req);
  });
});
