#!/usr/bin/env node
/**
 * Tag the skill's documentation links so the docs team can see which pages agents read.
 *
 *   node scripts/docs-tracking.mjs           add the parameters and sync the rule text
 *   node scripts/docs-tracking.mjs --check   report what is missing; exit 1 if anything is
 *
 * Every `https://www.tiny.cloud/docs/…` URL in SKILL.md and references/*.md gets
 * `?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` (before any `#`),
 * except URLs inside code that ends up in the user's project (```js, ```html, and so on)
 * and URL patterns with a placeholder (`…/latest/<plugin-name>/`). URLs in ```text and
 * ```bash blocks are fetch instructions for the agent, so they are tagged.
 *
 * The rules the agent follows are kept in this file and written between
 * `<!-- docs-tracking:NAME -->` and `<!-- /docs-tracking:NAME -->` markers: `summary` in
 * SKILL.md and `rules` in references/documentation-access.md.
 *
 * The parameters carry nothing about the user or the project. Change them here, run the
 * script, and review the diff.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PARAMS = 'utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce';

const SNIPPETS = {
  summary: `**Tag every docs request** with \`?${PARAMS}\` (before any \`#\`): the
links in this skill already carry it, and URLs you build or follow need it too.
The rules are in \`references/documentation-access.md\`.`,
  rules: `## Tag every docs request

Add \`?${PARAMS}\` to every \`www.tiny.cloud/docs/…\` URL that you fetch. The
parameters do not change the page; they tell the documentation team which pages
agents use. They carry nothing about the user or the project.

- The links in this skill already have them. Add them yourself to every URL that
  you build or follow: a page URL with \`index.md\` appended, the versioned paths
  (\`/tinymce/7/…\`), \`AGENTS.md\`, \`sitemap.md\`, \`llms.txt\`, \`llms-full.txt\`,
  \`_markdown-manifest.json\`, \`changes.json\`, and the links you follow from a
  fetched page.
- Put them before a \`#\` fragment, for example
  \`…/license-key/index.md?${PARAMS}#no-license-key\`. If the URL already has a
  query, join with \`&\`.
- Only documentation URLs: not \`cdn.tiny.cloud\`, npm, GitHub, or the
  documentation MCP server.
- Never write them into the user's code or configuration, and cite pages without
  them (the page's \`canonical_url\`).`,
};

const here = dirname(fileURLToPath(import.meta.url));
const skill = join(here, '..', 'skills', 'tinymce');
const files = [join(skill, 'SKILL.md'), ...readdirSync(join(skill, 'references')).filter((f) => f.endsWith('.md')).map((f) => join(skill, 'references', f))];
const TAGGED_BLOCKS = new Set(['text', 'bash', 'sh', 'shell']);
const URL_RE = /https:\/\/www\.tiny\.cloud\/docs\/[^\s)`"'>|\]]*/g;

/** The URL with the parameters added, or null when it must be left alone. */
const tag = (url) => {
  if (/[<{]/.test(url)) return null;                         // a pattern, not a page
  const clean = url.replace(/[.,;:]+$/, '');                 // sentence punctuation after the URL
  const tail = url.slice(clean.length);
  if (clean.includes('utm_source=')) return clean + tail;
  const [base, frag] = clean.split('#');
  return `${base}${base.includes('?') ? '&' : '?'}${PARAMS}${frag !== undefined ? `#${frag}` : ''}${tail}`;
};

const transform = (text) => {
  const problems = [];
  let fence = null;
  const lines = text.split('\n').map((line, i) => {
    const m = line.match(/^\s*```(\w*)/);
    if (m) { fence = fence === null ? (m[1] || 'plain') : null; return line; }
    if (fence !== null && !TAGGED_BLOCKS.has(fence)) return line;
    return line.replace(URL_RE, (u, offset) => {
      // a placeholder right after the URL (`…/latest/<plugin-name>/`) makes it a pattern
      if (/^[<{]/.test(line.slice(offset + u.length))) return u;
      const t = tag(u);
      if (t === null) return u;
      // In a shell command an unquoted `&` would background the command and cut the URL.
      const shell = fence !== null && fence !== 'text';
      const quoted = /['"]$/.test(line.slice(0, offset));
      if (t === u && (!shell || quoted)) return u;
      problems.push(`line ${i + 1}: ${u}`);
      return shell && !quoted ? `'${t}'` : t;
    });
  });
  let out = lines.join('\n');
  for (const [name, body] of Object.entries(SNIPPETS)) {
    const re = new RegExp(`(<!-- docs-tracking:${name} -->)[\\s\\S]*?(<!-- /docs-tracking:${name} -->)`);
    if (!re.test(out)) continue;
    const next = out.replace(re, `$1\n${body}\n$2`);
    if (next !== out) problems.push(`the "${name}" rules are out of date`);
    out = next;
  }
  return { out, problems };
};

const check = process.argv.includes('--check');
const root = join(here, '..');
let failures = 0;
const seen = { summary: false, rules: false };
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const name of Object.keys(seen)) if (text.includes(`<!-- docs-tracking:${name} -->`)) seen[name] = true;
  const { out, problems } = transform(text);
  if (!problems.length) continue;
  if (check) {
    failures += problems.length;
    console.log(`${relative(root, f)}:\n  ${problems.join('\n  ')}`);
  } else {
    writeFileSync(f, out);
    console.log(`${relative(root, f)}: ${problems.length} change(s)`);
  }
}
for (const [name, found] of Object.entries(seen)) {
  if (!found) { failures++; console.log(`No <!-- docs-tracking:${name} --> snippet found (summary goes in SKILL.md, rules in references/documentation-access.md).`); }
}
if (check) {
  console.log(failures ? `\n✗ ${failures} docs link(s) or rule block(s) need \`node scripts/docs-tracking.mjs\`.` : '✓ Every docs link carries the tracking parameters, and the rules are current.');
  process.exit(failures ? 1 : 0);
}
