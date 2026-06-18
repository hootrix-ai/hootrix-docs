#!/usr/bin/env node
/**
 * 从 MDX 源文件构建离线搜索索引，供 docs-api-server 在 `/_mintlify/api-public/search/*` 使用。
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP_DIRS = new Set(["main-site", "scripts", "node_modules"]);

/** @param {string} dir @param {string[]} [out] */
function walkMdx(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walkMdx(path, out);
      continue;
    }
    if (name.endsWith(".mdx")) out.push(path);
  }
  return out;
}

/** @param {string} content */
function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: content };
  /** @type {Record<string, string>} */
  const meta = {};
  for (const line of match[1].split("\n")) {
    const m = line.match(/^([\w-]+):\s*(.+)$/);
    if (!m) continue;
    meta[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return { meta, body: match[2] };
}

/** @param {string} text */
function stripMarkdown(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_\-|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** @param {string} docsRoot @param {string} file */
function pagePathFromFile(docsRoot, file) {
  const rel = relative(docsRoot, file).replace(/\\/g, "/").replace(/\.mdx$/, "");
  if (rel === "index") return "/";
  if (rel.endsWith("/index")) return `/${rel.slice(0, -"/index".length)}`;
  return `/${rel}`;
}

/** @param {string} page */
function detectLanguage(page) {
  return page === "/zh" || page.startsWith("/zh/") ? "zh" : "en";
}

function main() {
  const docsRoot = process.argv[2];
  const siteRoot = process.argv[3];
  if (!docsRoot || !siteRoot) {
    console.error("usage: build-search-index.mjs <docs-root> <site-root>");
    process.exit(1);
  }

  /** @type {Array<{page: string, title: string, description: string, content: string, language: string}>} */
  const pages = [];
  for (const file of walkMdx(docsRoot)) {
    const raw = readFileSync(file, "utf8");
    const { meta, body } = parseFrontmatter(raw);
    const page = pagePathFromFile(docsRoot, file);
    const title = meta.title ?? page.split("/").pop() ?? page;
    const description = meta.description ?? "";
    const content = stripMarkdown(body);
    pages.push({
      page,
      title,
      description,
      content: [title, description, content].filter(Boolean).join(" "),
      language: detectLanguage(page),
    });
  }

  const outDir = join(siteRoot, "_mintlify");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "search-index.json"), JSON.stringify({ pages }));
  console.log(`build-search-index: ${pages.length} page(s) -> ${outDir}/search-index.json`);
}

main();
