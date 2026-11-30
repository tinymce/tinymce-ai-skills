#!/usr/bin/env node
/**
 * List the changelog entries of TinyMCE releases the upgrade data has not been reviewed
 * against, so a new release produces its own to-do list instead of relying on someone to
 * read the changelog.
 *
 *   node scripts/verify-upgrade-changelog.mjs [--to <version>] [--json] [--record]
 *
 * Reads `changes.reviewedThrough` in skills/tinymce/scripts/catalogue.json (the last
 * `tinymce` and `tinymce-premium` releases whose changelogs were checked against the upgrade
 * data), downloads the CHANGELOG.md that ships in each npm package at `--to` (default: the
 * latest release), and prints every Changed, Removed and Deprecated entry, and every entry
 * that mentions a default, a rename or a removal, in the releases after the reviewed one.
 *
 * Only public material is read: the published npm packages.
 *
 * After reviewing the list — adding catalogue entries for what breaks an upgrade, nothing for
 * the rest — set `changes.reviewedThrough` to the release you reviewed.
 *
 * `--record` also sets `changes.reviewedThrough` to the releases it listed the entries of. The
 * drift workflow uses it to put the review in the pull request that records a new release:
 * the list goes in the description, and merging the pull request is the sign-off.
 *
 * Exit codes: 0 nothing to review, 1 entries to review, 2 could not check (network, npm).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const json = args.includes('--json');
const record = args.includes('--record');
const here = dirname(fileURLToPath(import.meta.url));
const catFile = join(here, '..', 'skills', 'tinymce', 'scripts', 'catalogue.json');
const cat = JSON.parse(readFileSync(catFile, 'utf8'));
const reviewed = { ...cat.changes?.reviewedThrough };
if (!reviewed?.tinymce) {
  console.error('catalogue.json has no changes.reviewedThrough.tinymce');
  process.exit(2);
}

const cmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
const npm = (...a) => execFileSync('npm', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** The CHANGELOG.md shipped in `pkg@version`. */
const changelogOf = (pkg, version) => {
  const dir = mkdtempSync(join(tmpdir(), 'tinymce-changelog-'));
  try {
    const tgz = npm('pack', `${pkg}@${version}`, '--silent', '--pack-destination', dir).split('\n').pop();
    execFileSync('tar', ['-xzf', join(dir, tgz), '-C', dir, 'package/CHANGELOG.md']);
    return readFileSync(join(dir, 'package', 'CHANGELOG.md'), 'utf8');
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

// What can break an upgrade: the section a core entry sits under, or a premium entry's own
// label (`- **Changed**: …`), or wording about defaults, renames and removals.
const KIND = /^(Changed|Removed|Deprecated)$/i;
const WORDING = /\bdefault|renamed|no longer|instead of|replaced|removed|deprecat/i;

const review = (pkg, from, to) => {
  const text = changelogOf(pkg, to);
  const items = [];
  let version = null, section = null;
  text.split('\n').forEach((line, i) => {
    const v = line.match(/^## (\d+\.\d+\.\d+)/);
    if (v) { version = v[1]; section = null; return; }
    const h = line.match(/^### (.+)/);
    if (h) { section = h[1].trim(); return; }
    if (!version || cmp(version, from) <= 0 || cmp(version, to) > 0 || !/^- /.test(line)) return;
    const label = line.match(/^- \*\*(\w+)\*\*:/)?.[1];
    // A bug fix is not an upgrade change, however it is worded.
    const fixed = /^Fixed$/i.test(label ?? section ?? '');
    if (KIND.test(section ?? '') || KIND.test(label ?? '') || (WORDING.test(line) && !fixed)) {
      items.push({ package: pkg, version, section, line: i + 1, text: line.slice(2).trim() });
    }
  });
  return items;
};

let out = [];
const newer = {};   // package → the newer release whose changelog was read
try {
  for (const pkg of ['tinymce', 'tinymce-premium']) {
    const from = reviewed[pkg] ?? reviewed.tinymce;
    const to = arg('--to') ?? npm('view', pkg, 'version');
    if (cmp(to, from) <= 0) continue;
    out = out.concat(review(pkg, from, to).map((x) => ({ ...x, to })));
    newer[pkg] = to;
  }
} catch (e) {
  console.error(`Could not read the published changelogs: ${String(e.message).split('\n')[0]}`);
  process.exit(2);
}

// Written only after every changelog was read, so a failed download records nothing.
if (record && Object.keys(newer).length) {
  Object.assign(cat.changes.reviewedThrough, newer);
  writeFileSync(catFile, JSON.stringify(cat, null, 2) + '\n');
}

if (json) {
  console.log(JSON.stringify({ reviewedThrough: reviewed, toReview: out, ...(record ? { recorded: newer } : {}) }, null, 2));
} else if (!out.length) {
  console.log(`✓ Upgrade data reviewed through tinymce ${reviewed.tinymce} and tinymce-premium ${reviewed['tinymce-premium'] ?? reviewed.tinymce}; no newer release to review.`);
} else {
  console.log(`Changelog entries to review against the upgrade data (reviewed through tinymce ${reviewed.tinymce}):\n`);
  for (const x of out) {
    console.log(`  ${x.package}@${x.version}${x.section ? ` · ${x.section}` : ''} · CHANGELOG.md@${x.to}:${x.line}\n    ${x.text}`);
  }
  console.log(`\nFor each one that breaks an upgrade, add an entry to changes.options, changes.apis or changes.defaults in catalogue.json, citing "${'tinymce'} CHANGELOG.md@<version>:<line>". Then set changes.reviewedThrough to the release reviewed.`);
}
if (record && !json) {
  console.log(Object.keys(newer).length
    ? `\nRecorded changes.reviewedThrough: ${Object.entries(newer).map(([p, v]) => `${p} ${v}`).join(', ')}.`
    : '\nNo newer release; nothing to record.');
}
process.exit(out.length ? 1 : 0);
