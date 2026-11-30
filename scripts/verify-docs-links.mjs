#!/usr/bin/env node
/**
 * Check that every TinyMCE documentation page the skill links to still exists, so a renamed
 * or removed page fails here instead of sending an agent to a 404.
 *
 *   node scripts/verify-docs-links.mjs [--json]
 *
 * Collects every `https://www.tiny.cloud/docs/tinymce/<version>/<page>/` URL (with or without
 * `index.md` and an anchor) from the skill's Markdown and scripts, and the catalogue's sources,
 * and looks each one up in the documentation's page manifest,
 * https://www.tiny.cloud/docs/_markdown-manifest.json. Templates such as `<plugin-name>` are
 * skipped. Anchors are not checked.
 *
 * Exit codes: 0 every page exists, 1 a page is missing, 2 the manifest could not be read.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const MANIFEST = 'https://www.tiny.cloud/docs/_markdown-manifest.json';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skill = join(root, 'skills', 'tinymce');
const json = process.argv.includes('--json');

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(md|mjs|js|json)$/.test(name)) files.push(p);
  }
};
walk(skill);
files.push(join(root, 'README.md'));

// A page path can have more than one segment (`apis/tinymce.editor`); `index.md` is the same page.
const URL_RE = /https:\/\/www\.tiny\.cloud\/docs\/tinymce\/([a-z0-9]+)\/((?:(?!index\.md\b)[a-z0-9][a-z0-9._-]*\/?)+)/g;
const links = new Map();   // manifest key → [where]
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(URL_RE)) {
      const key = `/tinymce/${m[1]}/${m[2].replace(/\/$/, '')}/`;
      if (!links.has(key)) links.set(key, []);
      links.get(key).push(`${relative(root, f)}:${i + 1}`);
    }
  });
}

let pages;
try {
  const res = await fetch(MANIFEST);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  pages = (await res.json()).pages;
  if (!pages || typeof pages !== 'object') throw new Error('no pages in the manifest');
} catch (e) {
  console.error(`Could not read ${MANIFEST}: ${e.message}`);
  process.exit(2);
}

// `/8/` is served as `/latest/` while 8 is current.
const exists = (key) => pages[key] || pages[key.replace(/^\/tinymce\/8\//, '/tinymce/latest/')];
const missing = [...links].filter(([key]) => !exists(key));

if (json) {
  console.log(JSON.stringify({ checked: links.size, missing: missing.map(([page, where]) => ({ page, where })) }, null, 2));
} else if (!missing.length) {
  console.log(`✓ All ${links.size} documentation pages the skill links to exist.`);
} else {
  console.log(`✗ ${missing.length} of ${links.size} linked documentation pages no longer exist:\n`);
  for (const [page, where] of missing) console.log(`  https://www.tiny.cloud/docs${page}\n    linked from ${where.join(', ')}`);
  console.log('\nFind the page that replaced each one in https://www.tiny.cloud/docs/sitemap.md and update the links.');
}
process.exit(missing.length ? 1 : 0);
