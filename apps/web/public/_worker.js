const PAGES_DEV_CANONICAL_HOST = "pictobook-app.pages.dev";
const PRODUCTION_ORIGIN = "https://studio.pictobook.app";

/**
 * Returns the canonical studio URL when a request hits the root
 * `pictobook-app.pages.dev` hostname so traffic consolidates on
 * `studio.pictobook.app`. Preview URLs (`<hash>.pictobook-app.pages.dev`)
 * are left inspectable.
 */
export function getCanonicalHostRedirectUrl(request) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }
  const url = new URL(request.url);
  if (url.hostname.toLowerCase() !== PAGES_DEV_CANONICAL_HOST) {
    return null;
  }
  return `${PRODUCTION_ORIGIN}${url.pathname}${url.search}`;
}

function isPreviewPagesHost(request) {
  const hostname = new URL(request.url).hostname.toLowerCase();
  return hostname.endsWith(`.${PAGES_DEV_CANONICAL_HOST}`);
}

export function isPrivateTokenPath(request) {
  const pathname = new URL(request.url).pathname.toLowerCase();
  return (
    pathname === "/b" ||
    pathname.startsWith("/b/") ||
    pathname === "/g" ||
    pathname.startsWith("/g/")
  );
}

export default {
  async fetch(request, env) {
    const canonicalUrl = getCanonicalHostRedirectUrl(request);
    if (canonicalUrl) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: canonicalUrl,
        },
      });
    }

    const response = await env.ASSETS.fetch(request);
    if (isPreviewPagesHost(request) || isPrivateTokenPath(request)) {
      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
