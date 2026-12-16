import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const distDir = path.join(appRoot, "dist");
const ssrDir = path.join(appRoot, "dist-ssr");
const templatePath = path.join(distDir, "index.html");
const sitemapPath = path.join(distDir, "sitemap.xml");
const workerPath = path.join(distDir, "_worker.js");
const ssrEntryPath = path.join(ssrDir, "entry-server.js");

function routeToOutputFile(route) {
  if (route === "/") {
    return path.join(distDir, "index.html");
  }
  const relative = route.replace(/^\/+|\/+$/g, "");
  return path.join(distDir, relative, "index.html");
}

async function main() {
  try {
    const templateHtml = await fs.readFile(templatePath, "utf8");
    const serverModule = await import(pathToFileURL(ssrEntryPath).href);
    const {
      LOCALIZED_ROUTE_PAIRS,
      PRERENDER_ROUTES,
      applySeoToHtmlTemplate,
      buildSitemapXml,
      injectLocalizedSlugsIntoWorker,
      renderRoute,
    } = serverModule;

    const siteUrl =
      process.env.VITE_SITE_URL?.trim().replace(/\/$/, "") ||
      "https://pictobook.app";

    for (const route of PRERENDER_ROUTES) {
      const rendered = await renderRoute(route, siteUrl);
      const html = applySeoToHtmlTemplate(templateHtml, rendered);
      const outputFile = routeToOutputFile(route);
      await fs.mkdir(path.dirname(outputFile), { recursive: true });
      await fs.writeFile(outputFile, html, "utf8");
    }

    const sitemapXml = buildSitemapXml(LOCALIZED_ROUTE_PAIRS, siteUrl);
    await fs.writeFile(sitemapPath, sitemapXml, "utf8");

    const workerSource = await fs.readFile(workerPath, "utf8");
    const updatedWorkerSource = injectLocalizedSlugsIntoWorker(
      workerSource,
      LOCALIZED_ROUTE_PAIRS
    );
    await fs.writeFile(workerPath, updatedWorkerSource, "utf8");

    console.log(
      `Prerendered ${PRERENDER_ROUTES.length} routes, generated sitemap.xml, and synced _worker.js into ${path.relative(appRoot, distDir)}/`
    );
  } finally {
    await fs.rm(ssrDir, { recursive: true, force: true });
  }
}

await main();
