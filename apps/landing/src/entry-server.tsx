import { renderToString } from "react-dom/server";
import { getLocaleFromPath, type Locale } from "@pictobook/shared/i18n";
import App from "./App";
import { SeoSsrContext, type SeoCollector } from "./components/Seo";
import i18n from "./i18n";
import {
  applySeoToHtmlTemplate,
  DEFAULT_SITE_URL,
  type SeoHeadData,
} from "./lib/seoHead";
import {
  buildSitemapXml,
  injectLocalizedSlugsIntoWorker,
  LOCALIZED_ROUTE_PAIRS,
} from "./localizedRoutes";
import { PRERENDER_ROUTES } from "./prerenderRoutes";

export {
  applySeoToHtmlTemplate,
  buildSitemapXml,
  injectLocalizedSlugsIntoWorker,
  LOCALIZED_ROUTE_PAIRS,
  PRERENDER_ROUTES,
};

export type RenderedRoute = {
  appHtml: string;
  head: SeoHeadData;
  locale: Locale;
};

export async function renderRoute(
  path: string,
  siteUrl: string = DEFAULT_SITE_URL
): Promise<RenderedRoute> {
  const locale = getLocaleFromPath(path);
  await i18n.changeLanguage(locale);

  const collector: SeoCollector = {
    siteUrl,
    head: null,
  };

  const appHtml = renderToString(
    <SeoSsrContext.Provider value={collector}>
      <App ssrPath={path} />
    </SeoSsrContext.Provider>
  );

  if (!collector.head) {
    throw new Error(`Route "${path}" rendered without a <Seo /> component.`);
  }

  return {
    appHtml,
    head: collector.head,
    locale,
  };
}
