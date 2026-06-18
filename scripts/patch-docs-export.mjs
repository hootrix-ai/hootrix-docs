#!/usr/bin/env node
/** @deprecated 使用 apply-docs-base-path.mjs；保留此入口以兼容旧脚本。 */
import { resolveDocsBasePath, applyDocsBasePathToContent } from "./apply-docs-base-path.mjs";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const siteRoot = process.argv[2];
if (!siteRoot) {
  console.error("usage: patch-docs-export.mjs <site-root>");
  process.exit(1);
}

const basePath = resolveDocsBasePath();
if (!basePath) {
  console.log("patch-docs-export: skip (no base path)");
  process.exit(0);
}

function walkDir(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkDir(p, out);
    else if (name.endsWith(".html") || name.endsWith(".js")) out.push(p);
  }
  return out;
}

let patched = 0;
for (const file of walkDir(siteRoot)) {
  const content = readFileSync(file, "utf8");
  const next = applyDocsBasePathToContent(content, basePath);
  if (next === content) continue;
  writeFileSync(file, next);
  patched += 1;
}

console.log(`patch-docs-export: basePath="${basePath}" patched ${patched} file(s)`);
