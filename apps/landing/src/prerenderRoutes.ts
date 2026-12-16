import { LOCALIZED_ROUTE_PAIRS } from "./localizedRoutes";

export const PRERENDER_ROUTES: readonly string[] =
  LOCALIZED_ROUTE_PAIRS.flatMap(pair => [pair.en, pair.fr]);

export type PrerenderRoute = (typeof PRERENDER_ROUTES)[number];
