#!/usr/bin/env node
/**
 * Verify skills/tinymce/scripts/catalogue.json against the real npm packages, and against the
 * human-readable catalogue in references/premium-plugins.md.
 *
 *   node scripts/verify-catalogue.mjs           # check against the latest release
 *   node scripts/verify-catalogue.mjs --version 8.8.2
 *   node scripts/verify-catalogue.mjs --update  # rewrite catalogue.json to match npm
 *   node scripts/verify-catalogue.mjs --record  # when in sync, record the verified
 *                                               # release in catalogue.json and SKILL.md
 *
 * Run in CI. A skill that bakes identifiers has to prove they are still real —
 * otherwise "ours does not go stale" is a promise rather than a property.
 * Exit codes: 0 in sync, 1 drift detected, 2 could not check.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const catPath = join(here, '..', 'skills', 'tinymce', 'scripts', 'catalogue.json');
const docPath = join(here, '..', 'skills', 'tinymce', 'references', 'premium-plugins.md');

const args = process.argv.slice(2);
const update = args.includes('--update');
const record = args.includes('--record');
const skillPath = join(here, '..', 'skills', 'tinymce', 'SKILL.md');

/**
 * Write the verified release into the catalogue and the skill front matter. Runs
 * only after a clean check, so a declaration is never written for a release the
 * catalogue does not match. Returns true when anything changed.
 */
const recordVerification = (cat, version) => {
  const today = new Date().toISOString().slice(0, 10);
  if (cat.verifiedAgainst.tinymce === version) return false;   // same release: nothing new to declare
  cat.verifiedAgainst = { tinymce: version, 'tinymce-premium': version, date: today };
  writeFileSync(catPath, JSON.stringify(cat, null, 2) + '\n');
  const skill = readFileSync(skillPath, 'utf8')
    .replace(/^(\s*last_validated:\s*).*$/m, `$1'${today}'`)
    .replace(/^(\s*verified_against:\s*).*$/m, `$1'tinymce@${version}, tinymce-premium@${version}'`);
  writeFileSync(skillPath, skill);
  return true;
};
const vArg = args.indexOf('--version');
const pin = vArg !== -1 ? args[vArg + 1] : null;

const sh = (cmd, cmdArgs, cwd) =>
  execFileSync(cmd, cmdArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Plugin directory names inside a published package tarball. */
const pluginsInPackage = (pkg, version, dir) => {
  const spec = `${pkg}@${version}`;
  let file;
  try {
    file = sh('npm', ['pack', spec, '--silent', '--pack-destination', dir]).split('\n').pop();
  } catch (e) {
    throw new Error(`could not npm pack ${spec}: ${(e.stderr || e.message).toString().slice(0, 300)}`);
  }
  const listing = sh('tar', ['-tzf', join(dir, file)]);
  const names = new Set();
  for (const line of listing.split('\n')) {
    const m = line.match(/^package\/plugins\/([A-Za-z0-9_-]+)\//);
    if (m) names.add(m[1]);
  }
  return [...names].sort();
};

let tmp;
try {
  const cat = JSON.parse(readFileSync(catPath, 'utf8'));
  const version = pin || sh('npm', ['view', 'tinymce', 'version']);
  tmp = mkdtempSync(join(tmpdir(), 'tinymce-catalogue-'));

  console.log(`Verifying catalogue against tinymce@${version} and tinymce-premium@${version}\n`);

  const free = pluginsInPackage('tinymce', version, tmp);
  const prem = pluginsInPackage('tinymce-premium', version, tmp);

  const problems = [];
  const compare = (label, actual, recorded) => {
    const missing = actual.filter((x) => !recorded.includes(x));
    const extra = recorded.filter((x) => !actual.includes(x));
    if (missing.length) problems.push(`${label}: in npm but NOT in catalogue.json → ${missing.join(', ')}`);
    if (extra.length) problems.push(`${label}: in catalogue.json but NOT in npm → ${extra.join(', ')}`);
    console.log(`  ${label.padEnd(16)} npm ${String(actual.length).padStart(3)}  catalogue ${String(recorded.length).padStart(3)}  ${missing.length || extra.length ? '✗ DRIFT' : '✓'}`);
  };

  compare('free plugins', free, cat.freePlugins);
  compare('premium plugins', prem, cat.premiumPlugins);

  // required options must name plugins that exist
  const known = new Set([...free, ...prem]);
  for (const p of Object.keys(cat.requiredOptions)) {
    if (!known.has(p)) problems.push(`requiredOptions references unknown plugin "${p}"`);
  }
  for (const c of cat.conflicts) {
    for (const p of [c.plugin, ...c.conflictsWith]) {
      if (!known.has(p)) problems.push(`conflicts references unknown plugin "${p}"`);
    }
  }
  // every toolbar button provider must be a real plugin
  for (const [btn, provs] of Object.entries(cat.toolbarButtonProviders)) {
    for (const p of provs) {
      if (!known.has(p)) problems.push(`toolbarButtonProviders["${btn}"] references unknown plugin "${p}"`);
    }
  }
  console.log(`  ${'internal refs'.padEnd(16)} ${problems.length ? '✗' : '✓'}`);

  // the prose catalogue must not document plugins that no longer exist
  const doc = readFileSync(docPath, 'utf8');
  const documented = [...doc.matchAll(/^\| [^|]+ \| `([a-z0-9]+)` \|/gm)].map((m) => m[1]);
  // Plugins the doc deliberately lists as NOT installable from tinymce-premium
  // are documented on purpose; they are not ghosts.
  const excluded = new Set(Object.keys(cat.notInPackage ?? {}));
  const ghosts = [...new Set(documented)].filter((p) => !known.has(p) && !excluded.has(p));
  if (ghosts.length) problems.push(`premium-plugins.md documents plugins not in npm → ${ghosts.join(', ')}`);
  const undocumented = prem.filter((p) => !documented.includes(p));
  console.log(`  ${'prose catalogue'.padEnd(16)} documents ${new Set(documented).size}, ${ghosts.length ? '✗ ' + ghosts.length + ' ghost(s)' : '✓'}`);
  if (undocumented.length) console.log(`     note: ${undocumented.length} premium plugin(s) not in the prose table (${undocumented.join(', ')})`);

  if (update) {
    cat.freePlugins = free;
    cat.premiumPlugins = prem;
    cat.verifiedAgainst = { tinymce: version, 'tinymce-premium': version, date: new Date().toISOString().slice(0, 10) };
    writeFileSync(catPath, JSON.stringify(cat, null, 2) + '\n');
    console.log(`\nUpdated catalogue.json to ${version}. Review the diff, then update premium-plugins.md to match.`);
    process.exit(0);
  }

  if (problems.length) {
    console.error(`\n✗ Catalogue is out of sync:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    console.error(`\nRun: node scripts/verify-catalogue.mjs --update`);
    process.exit(1);
  }

  console.log(`\n✓ Catalogue is in sync with ${version}. Recorded: ${cat.verifiedAgainst.date}`);
  if (record) {
    console.log(recordVerification(cat, version)
      ? `Recorded verification against ${version} in catalogue.json and SKILL.md.`
      : `Already recorded against ${version}; nothing to write.`);
  }
  process.exit(0);
} catch (e) {
  console.error(`Could not verify: ${e.message}`);
  process.exit(2);
} finally {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}
