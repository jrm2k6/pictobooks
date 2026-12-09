/**
 * Resolve a Clerk navigation target against the current browser origin.
 * Returns a router-relative href (`pathname + search + hash`) for same-origin
 * targets so TanStack Router can perform an in-place SPA navigation, or `null`
 * for cross-origin URLs (e.g. OAuth providers) that require a full browser
 * navigation.
 *
 * @param {string} to
 * @param {string} origin
 * @returns {string | null}
 */
export function toSameOriginHref(to, origin) {
  if (typeof to !== "string" || !to.trim()) {
    return null;
  }
  try {
    const parsed = new URL(to, origin);
    if (parsed.origin !== origin) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/**
 * Create `routerPush` and `routerReplace` callbacks for `<ClerkProvider>` backed
 * by a TanStack Router instance so Clerk multi-step flows (e.g. `/sign-in` ->
 * `/sign-in/factor-one`) transition client-side without full page reloads.
 *
 * @param {{ navigate: (opts: { href: string, replace?: boolean }) => Promise<unknown> | void }} router
 * @param {{ origin: string, assign: (url: string) => void, replace: (url: string) => void }} [loc]
 */
export function createClerkRouterNavigators(router, loc = window.location) {
  return {
    routerPush(to) {
      const href = toSameOriginHref(to, loc.origin);
      if (href === null) {
        loc.assign(to);
        return;
      }
      return router.navigate({ href });
    },
    routerReplace(to) {
      const href = toSameOriginHref(to, loc.origin);
      if (href === null) {
        loc.replace(to);
        return;
      }
      return router.navigate({ href, replace: true });
    },
  };
}
