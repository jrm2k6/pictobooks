import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const distDir = path.join(appRoot, "dist");
const ssrDir = path.join(appRoot, "dist-ssr");
const templatePath = path.join(distDir, "index.html");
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
    const { PRERENDER_ROUTES, applySeoToHtmlTemplate, renderRoute } =
      serverModule;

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

    console.log(
      `Prerendered ${PRERENDER_ROUTES.length} routes into ${path.relative(appRoot, distDir)}/`
    );
  } finally {
    await fs.rm(ssrDir, { recursive: true, force: true });
  }
}

await main();
