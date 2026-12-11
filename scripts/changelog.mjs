#!/usr/bin/env node
/**
 * Changelog entries as one file per change, so pull requests never conflict on CHANGELOG.md.
 *
 *   node scripts/changelog.mjs add <section> "<entry>"   write .changelog/<date>-<slug>.md
 *   node scripts/changelog.mjs check                     validate every pending entry
 *   node scripts/changelog.mjs prepare <version>         merge the pending entries into CHANGELOG.md
 *   node scripts/changelog.mjs notes <version>           print that version's section (release notes)
 *
 * An entry file is a section name in front matter and one or more Markdown bullets:
 *
 *   ---
 *   section: Validator
 *   ---
 *   * **What changed, in one bold phrase.** Why it matters to someone using the skill.
 *
 * `prepare` turns the `## Unreleased` section (if any) and every entry into `## <version>`,
 * grouping entries under `### <section>`, and deletes the entry files.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SECTIONS = ['New', 'Validator', 'Health check', 'Upgrades', 'TinyMCE AI', 'Troubleshooting', 'Corrections', 'Safety', 'Maintenance', 'Other'];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, '.changelog');
const changelogFile = join(root, 'CHANGELOG.md');

const parse = (file) => {
  const text = readFileSync(join(dir, file), 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const section = m?.[1].match(/^section:\s*(.+)$/m)?.[1].trim();
  const body = m?.[2].trim() ?? '';
  const problems = [];
  if (!m) problems.push('no front matter (--- section: … ---)');
  else if (!SECTIONS.includes(section)) problems.push(`section "${section ?? ''}" is not one of: ${SECTIONS.join(', ')}`);
  if (!/^\* \S/.test(body)) problems.push('the entry must be one or more Markdown bullets starting with "* "');
  return { file, section, body, problems };
};
const entries = () => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map(parse) : []);

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'add') {
  const [section, ...words] = rest;
  const text = words.join(' ').trim();
  if (!SECTIONS.includes(section) || !text) {
    console.error(`usage: node scripts/changelog.mjs add <section> "<entry>"\nsections: ${SECTIONS.join(', ')}`);
    process.exit(2);
  }
  mkdirSync(dir, { recursive: true });
  const slug = text.replace(/[*`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const file = join(dir, `${stamp}-${slug}.md`);
  writeFileSync(file, `---\nsection: ${section}\n---\n* ${text.replace(/^\*\s+/, '')}\n`);
  console.log(`Wrote ${file.slice(root.length + 1)}. Edit it if the entry needs more than one line.`);
} else if (cmd === 'check') {
  const all = entries();
  const bad = all.filter((e) => e.problems.length);
  for (const e of bad) console.log(`✗ .changelog/${e.file}: ${e.problems.join('; ')}`);
  console.log(bad.length ? `\n${bad.length} invalid changelog entr${bad.length === 1 ? 'y' : 'ies'}.` : `✓ ${all.length} pending changelog entr${all.length === 1 ? 'y' : 'ies'}, all valid.`);
  process.exit(bad.length ? 1 : 0);
} else if (cmd === 'prepare') {
  const [version] = rest;
  if (!/^\d+\.\d+\.\d+(?:-[\w.]+)?$/.test(version ?? '')) { console.error('usage: node scripts/changelog.mjs prepare <version>'); process.exit(2); }
  const all = entries();
  const bad = all.filter((e) => e.problems.length);
  if (bad.length) { console.error('Fix the invalid entries first: node scripts/changelog.mjs check'); process.exit(1); }
  let text = readFileSync(changelogFile, 'utf8');
  if (new RegExp(`^## ${version.replace(/\./g, '\\.')}$`, 'm').test(text)) { console.error(`CHANGELOG.md already has a ## ${version} section.`); process.exit(1); }
  const firstRelease = text.search(/^## \d/m);
  const unreleased = text.match(/^## Unreleased\n([\s\S]*?)(?=^## )/m);
  let body = unreleased ? unreleased[1].trim() : '';
  if (!body && !all.length) { console.error('Nothing to release: no ## Unreleased section and no entries in .changelog/.'); process.exit(1); }
  for (const section of SECTIONS) {
    const items = all.filter((e) => e.section === section).map((e) => e.body);
    if (!items.length) continue;
    const heading = new RegExp(`^### ${section}\\n`, 'm');
    if (heading.test(body)) {
      // append under the existing heading, before the next heading
      body = body.replace(new RegExp(`(^### ${section}\\n[\\s\\S]*?)(?=\\n### |$(?![\\s\\S]))`, 'm'), (m) => `${m.trimEnd()}\n${items.join('\n')}\n`);
    } else {
      body = `${body}\n\n### ${section}\n\n${items.join('\n')}`.trim();
    }
  }
  const section = `## ${version}\n\n${body.trim()}\n\n`;
  text = unreleased ? text.replace(unreleased[0], section)
    : firstRelease < 0 ? `${text.trimEnd()}\n\n${section}`.trimEnd() + '\n' // the first release: no earlier section to go above
    : text.slice(0, firstRelease) + section + text.slice(firstRelease);
  writeFileSync(changelogFile, text);
  for (const e of all) rmSync(join(dir, e.file));
  console.log(`CHANGELOG.md: ## ${version} written from ${unreleased ? 'the Unreleased section' : 'nothing in Unreleased'} and ${all.length} entr${all.length === 1 ? 'y' : 'ies'}.`);
} else if (cmd === 'notes') {
  const [version] = rest;
  const text = readFileSync(changelogFile, 'utf8');
  const m = text.match(new RegExp(`^## ${String(version).replace(/^v/, '').replace(/\./g, '\\.')}\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
  if (!m) { console.error(`No ## ${version} section in CHANGELOG.md.`); process.exit(1); }
  process.stdout.write(m[1].trim() + '\n');
} else {
  console.error('usage: node scripts/changelog.mjs add <section> "<entry>" | check | prepare <version> | notes <version>');
  process.exit(2);
}
