#!/usr/bin/env node
/**
 * 根据 site-paths.json + DOCS_BASE_PATH 生成 Mint 静态资源路径（logo / favicon）。
 * - 本地 dev：basePath 为空 → /hootrix-log.png
 * - 生产 Docker：DOCS_BASE_PATH=/docs → /docs/hootrix-log.png
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const docsRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const sitePaths = JSON.parse(readFileSync(join(docsRoot, "site-paths.json"), "utf8"));

const rawBase =
  process.env.DOCS_BASE_PATH !== undefined && process.env.DOCS_BASE_PATH !== ""
    ? process.env.DOCS_BASE_PATH
    : sitePaths.basePath;
const basePath = String(rawBase).replace(/\/+$/, "");

function assetPath(relative) {
  const path = relative.startsWith("/") ? relative : `/${relative}`;
  return basePath ? `${basePath}${path}` : path;
}

const logoPath = assetPath(sitePaths.assets.logo);
const faviconPath = assetPath(sitePaths.assets.favicon);

const brandingLogo = {
  light: logoPath,
  dark: logoPath,
  href: sitePaths.siteUrl,
};

writeFileSync(join(docsRoot, "branding.logo.json"), `${JSON.stringify(brandingLogo, null, 2)}\n`);

const docsPath = join(docsRoot, "docs.json");
const docs = JSON.parse(readFileSync(docsPath, "utf8"));
docs.favicon = faviconPath;
writeFileSync(docsPath, `${JSON.stringify(docs, null, 2)}\n`);

console.log(
  `render-docs-config: basePath=${basePath || "(root)"} logo=${logoPath} favicon=${faviconPath}`,
);
