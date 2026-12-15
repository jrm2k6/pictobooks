import { describe, expect, it, vi } from "vitest";
import worker, { getCanonicalHostRedirectUrl } from "./public/_worker.js";

describe("web Cloudflare Pages canonical host worker", () => {
  it("301 redirects root pictobook-app.pages.dev to studio.pictobook.app", async () => {
    const assetsFetch = vi.fn();
    const req = new Request(
      "https://pictobook-app.pages.dev/books?lang=fr&tab=drafts"
    );

    expect(getCanonicalHostRedirectUrl(req)).toBe(
      "https://studio.pictobook.app/books?lang=fr&tab=drafts"
    );

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(
      "https://studio.pictobook.app/books?lang=fr&tab=drafts"
    );
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it("does not redirect non-GET/HEAD requests on pictobook-app.pages.dev", () => {
    const req = new Request("https://pictobook-app.pages.dev/books", {
      method: "POST",
    });
    expect(getCanonicalHostRedirectUrl(req)).toBeNull();
  });

  it("adds X-Robots-Tag noindex on preview *.pictobook-app.pages.dev URLs", async () => {
    const assetsFetch = vi
      .fn()
      .mockResolvedValue(new Response("<html>Preview</html>", { status: 200 }));
    const req = new Request("https://f3feee6d.pictobook-app.pages.dev/books");

    expect(getCanonicalHostRedirectUrl(req)).toBeNull();

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(assetsFetch).toHaveBeenCalledWith(req);
  });

  it("passes studio.pictobook.app requests straight through", async () => {
    const assetResponse = new Response("<html>Studio</html>", { status: 200 });
    const assetsFetch = vi.fn().mockResolvedValue(assetResponse);
    const req = new Request("https://studio.pictobook.app/books");

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res).toBe(assetResponse);
    expect(res.headers.get("x-robots-tag")).toBeNull();
    expect(assetsFetch).toHaveBeenCalledWith(req);
  });

  it.each([
    "https://studio.pictobook.app/b/abc123token",
    "https://studio.pictobook.app/g/xyz789token",
    "https://studio.pictobook.app/g/xyz789token?checkout=success",
    "https://f3feee6d.pictobook-app.pages.dev/b/abc123token",
  ])("adds X-Robots-Tag noindex on private token path %s", async url => {
    const assetsFetch = vi
      .fn()
      .mockResolvedValue(
        new Response("<html>Token Page</html>", { status: 200 })
      );
    const req = new Request(url);

    const res = await worker.fetch(req, { ASSETS: { fetch: assetsFetch } });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(assetsFetch).toHaveBeenCalledWith(req);
  });
});
