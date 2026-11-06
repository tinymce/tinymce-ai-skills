#!/usr/bin/env node
/**
 * Check the upgrade data in skills/tinymce/scripts/catalogue.json (`changes`) against the
 * TinyMCE source, so a renamed or removed option cannot drift from what TinyMCE ships.
 *
 *   node scripts/verify-upgrade-catalogue.mjs --tinymce <path to a tinymce clone> [--premium <path to tinymce-premium>] [--tag 8.10.1]
 *
 * Read-only: it reads git objects with `git show` and `git grep` at the release tag, and never
 * checks anything out. For each option entry:
 *   - removed or renamed: the old name is no longer a registered option at the tag;
 *   - renamed: the new name is a registered option at the tag;
 * and for each `defaults` entry whose option is registered in core, the default at the tag
 * matches `now`. Premium plugin options are checked when --premium is given.
 *
 * Exit codes: 0 all checked entries agree, 1 a disagreement, 2 bad usage.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const tinymce = arg('--tinymce');
const premium = arg('--premium');
const tag = arg('--tag');
if (!tinymce) {
  console.error('usage: node scripts/verify-upgrade-catalogue.mjs --tinymce <tinymce clone> [--premium <tinymce-premium clone>] [--tag 8.10.1]');
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(readFileSync(join(here, '..', 'skills', 'tinymce', 'scripts', 'catalogue.json'), 'utf8'));
const ref = tag ?? cat.verifiedAgainst.tinymce;

const git = (repo, ...a) => {
  try { return execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
  catch (e) { return e.stdout ?? ''; }
};
/** Option names registered at the tag, from `registerOption('name'` and `register('name'` calls. */
const registered = (repo, paths) => {
  const out = git(repo, 'grep', '-h', '-o', '-E', String.raw`(registerOption|register)\(\s*'[a-z0-9_]+'`, ref, '--', ...paths);
  return new Set([...out.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]));
};

const core = registered(tinymce, ['modules/tinymce/src/core/main/ts', 'modules/tinymce/src/plugins', 'modules/tinymce/src/themes']);
if (!core.size) { console.error(`No options found in ${tinymce} at ${ref}. Is it a tinymce clone with that tag?`); process.exit(2); }
const prem = premium ? registered(premium, ['plugins']) : new Set();
const known = new Set([...core, ...prem]);
const premiumPrefix = /^(a11ychecker|advcode|advtable|advtemplate|casechange|checklist|comments|editimage|exportpdf|exportword|formatpainter|footnotes|importword|inlinecss|linkchecker|mediaembed|mentions|mergetags|pageembed|permanentpen|powerpaste|revisionhistory|spellchecker|suggestededits|tableofcontents|tinycomments|tinymceai|typography|uploadcare|content_langs)/;

let failures = 0, checked = 0, skipped = 0;
const bad = (m) => { failures++; console.log(`  ✗ ${m}`); };
console.log(`Checking upgrade options against tinymce@${ref}${premium ? ' and tinymce-premium' : ''}`);
for (const e of cat.changes?.options ?? []) {
  if (e.detect) { skipped++; continue; }             // value-shape entries: the option itself still exists
  const isPremium = premiumPrefix.test(e.id) || premiumPrefix.test(e.now ?? '');
  if (isPremium && !premium) { skipped++; continue; }
  checked++;
  // deprecated and changed options still exist; removed and renamed ones must not.
  const present = e.type === 'deprecated' || e.type === 'changed';
  if (!present && known.has(e.id)) bad(`${e.id} is listed as ${e.type} but is still registered at ${ref}`);
  if (present && !known.has(e.id)) bad(`${e.id} is listed as ${e.type} but is not registered at ${ref} — it was removed`);
  if (e.type === 'renamed' && !known.has(e.now)) bad(`${e.id} → ${e.now}: the new name is not registered at ${ref}`);
}

// Defaults: read the `default:` that follows each core registration.
const optionsSrc = git(tinymce, 'show', `${ref}:modules/tinymce/src/core/main/ts/api/Options.ts`);
for (const d of cat.changes?.defaults ?? []) {
  const m = optionsSrc.match(new RegExp(String.raw`registerOption\('${d.id}',\s*\{[\s\S]{0,300}?default:\s*([^,\n]+)`));
  if (!m) continue;
  checked++;
  const actual = m[1].trim().replace(/^'|'$/g, '');
  if (actual !== String(d.now).replace(/^'|'$/g, '')) bad(`default of ${d.id} at ${ref} is ${actual}, the catalogue says ${d.now}`);
}

console.log(failures ? `\n✗ ${failures} disagreement(s); ${checked} checked, ${skipped} skipped\n`
  : `\n✓ ${checked} entries agree with the source; ${skipped} skipped${premium ? '' : ' (pass --premium to check premium plugin options)'}\n`);
process.exit(failures ? 1 : 0);
