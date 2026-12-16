export const PRERENDER_ROUTES = [
  "/",
  "/fr",
  "/legal/privacy-policy",
  "/fr/legal/privacy-policy",
  "/legal/terms-of-service",
  "/fr/legal/terms-of-service",
  "/legal/cookies",
  "/fr/legal/cookies",
  "/legal/refunds",
  "/fr/legal/refunds",
  "/legal/dmca",
  "/fr/legal/dmca",
  "/legal/acceptable-use",
  "/fr/legal/acceptable-use",
] as const;

export type PrerenderRoute = (typeof PRERENDER_ROUTES)[number];
