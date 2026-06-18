#!/usr/bin/env node
/**
 * Mint 静态导出后处理：从 NEXT_PUBLIC_DOCS_URL / DOCS_BASE_PATH 推导子路径前缀并修补 HTML/JS。
 * 例：`https://hootrix.com/docs` → `/docs`；`https://test.doc.hootrix.com` → 空（根路径部署）
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** @param {NodeJS.ProcessEnv} [env] */
export function resolveDocsBasePath(env = process.env) {
  const docsUrl = env.NEXT_PUBLIC_DOCS_URL?.trim();
  if (docsUrl) {
    try {
      const pathname = new URL(docsUrl).pathname.replace(/\/+$/, "");
      if (pathname && pathname !== "/") return pathname;
    } catch {
      /* fall through */
    }
  }

  const raw = env.DOCS_BASE_PATH?.trim() ?? "";
  return raw.replace(/\/+$/, "");
}

const BASE_PATH_DYNAMIC_RE = /BASE_PATH:sa\(sr\.default\.env\.NEXT_PUBLIC_BASE_PATH\?\?""\)/g;
const BASE_PATH_NORMALIZE_RE =
  /BASE_PATH:\(0,[a-zA-Z_$][\w$.]*\.normalizeBasePath\)\([a-zA-Z_$][\w$.]*\.default\.env\.NEXT_PUBLIC_BASE_PATH\?\?""\)/g;
const BASE_PATH_LITERAL_RE = /BASE_PATH:"[^"]*"/g;
const ASSET_PREFIX_DYNAMIC_RE = /ASSET_PREFIX:sr\.default\.env\.NEXT_PUBLIC_ASSET_PREFIX\?\?""/g;
const ASSET_PREFIX_ENV_RE =
  /ASSET_PREFIX:[a-zA-Z_$][\w$.]*\.default\.env\.NEXT_PUBLIC_ASSET_PREFIX\?\?""/g;
const ASSET_PREFIX_LITERAL_RE = /ASSET_PREFIX:"[^"]*"/g;
const INLINE_BASE_VAR_RE = /var b="[^"]*"/;
/** mint export 静态包 SearchProvider 的 subdomain 为 $undefined 会导致搜索直接跳过 */
const CLI_SEARCH_SUBDOMAIN_RE =
  /\\"subdomain\\":\\"\$undefined\\"|"subdomain":"\$undefined"/g;

/** @param {string} basePath e.g. `/docs` */
function rootAttrRe(basePath) {
  const skip = escapeRegExp(basePath.slice(1));
  return new RegExp(
    `(\\b(href|src|content|action)=["'])\\/(?!${skip}\\/)(?![a-zA-Z][a-zA-Z0-9+.-]*:)`,
    "g",
  );
}

/** JS/HTML 字符串字面量中的 `/_next/`、`/_mintlify/`（避免重复加前缀） */
function rootStringRe(basePath) {
  const skip = escapeRegExp(basePath.slice(1));
  return new RegExp(`(["'])\\/(?!${skip}\\/)(_next|_mintlify)\\/`, "g");
}

/** @param {string} content @param {string} basePath */
export function applyDocsBasePathToContent(content, basePath) {
  let out = content.replace(CLI_SEARCH_SUBDOMAIN_RE, (match) =>
    match.includes('\\"') ? '\\"subdomain\\":\\"__local\\"' : '"subdomain":"__local"',
  );
  if (!basePath) return out;

  out = out.replace(rootAttrRe(basePath), `$1${basePath}/`);
  out = out.replace(rootStringRe(basePath), `$1${basePath}/$2/`);
  out = out.replace(BASE_PATH_DYNAMIC_RE, `BASE_PATH:"${basePath}"`);
  out = out.replace(BASE_PATH_NORMALIZE_RE, `BASE_PATH:"${basePath}"`);
  out = out.replace(BASE_PATH_LITERAL_RE, `BASE_PATH:"${basePath}"`);
  out = out.replace(ASSET_PREFIX_DYNAMIC_RE, `ASSET_PREFIX:"${basePath}"`);
  out = out.replace(ASSET_PREFIX_ENV_RE, `ASSET_PREFIX:"${basePath}"`);
  out = out.replace(ASSET_PREFIX_LITERAL_RE, `ASSET_PREFIX:"${basePath}"`);
  if (INLINE_BASE_VAR_RE.test(content)) {
    out = out.replace(INLINE_BASE_VAR_RE, `var b="${basePath}"`);
  }
  return out;
}

function walkFiles(dir, extensions, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walkFiles(path, extensions, out);
      continue;
    }
    if (extensions.some((ext) => name.endsWith(ext))) out.push(path);
  }
  return out;
}

function main() {
  const siteRoot = process.argv[2];
  if (!siteRoot) {
    console.error("usage: apply-docs-base-path.mjs <site-root>");
    process.exit(1);
  }

  const basePath = resolveDocsBasePath();
  let patched = 0;
  for (const file of walkFiles(siteRoot, [".html", ".js"])) {
    const content = readFileSync(file, "utf8");
    const next = applyDocsBasePathToContent(content, basePath);
    if (next === content) continue;
    writeFileSync(file, next);
    patched += 1;
  }

  if (!basePath) {
    console.log(`apply-docs-base-path: skip path prefix (root deployment), patched ${patched} file(s)`);
    return;
  }

  console.log(`apply-docs-base-path: basePath="${basePath}" patched ${patched} file(s)`);
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) main();
