#!/usr/bin/env node
/**
 * Prepare a release locally, or verify a release tag in CI.
 *
 *   node scripts/release.mjs <version>             check, then set the version and write the changelog
 *   node scripts/release.mjs <version> --dry-run   only the checks: is the project ready to release?
 *   node scripts/release.mjs --pr                  commit what preparing changed and open the release pull request
 *   node scripts/release.mjs --tag                 after that pull request merges: tag the release commit and push the tag
 *   node scripts/release.mjs --verify-tag <tag>    the release workflow's check of a pushed tag
 *
 * Each step is its own command, so a person decides when the release leaves the machine:
 * preparing changes files only, --pr opens a pull request (main is protected), and --tag pushes
 * the tag. The tag starts .github/workflows/release.yml, which creates the GitHub release with the
 * changelog section and the skill as a .tar.gz.
 *
 * Exit codes: 0 done (or ready), 1 not ready, 2 bad usage.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const run = (cmd, a, opts = {}) => {
  try { return { code: 0, out: execFileSync(cmd, a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }) }; }
  catch (e) { return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` }; }
};
const node = (script, ...a) => run('node', [join(root, 'scripts', script), ...a]);
const current = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const pending = () => (existsSync(join(root, '.changelog')) ? readdirSync(join(root, '.changelog')).filter((f) => f.endsWith('.md')) : []);
const SEMVER = /^\d+\.\d+\.\d+$/;
const newer = (a, b) => a.localeCompare(b, undefined, { numeric: true }) > 0;

let failed = 0;
const pass = (m) => console.log(`  ✓ ${m}`);
const fail = (m) => { failed++; console.log(`  ✗ ${m}`); };
const warn = (m) => console.log(`  ! ${m}`);

// What preparing changes, and so all the release commit may contain.
const RELEASE_FILES = /^(package\.json|\.claude-plugin\/(plugin|marketplace)\.json|skills\/tinymce\/SKILL\.md|CHANGELOG\.md|\.changelog\/[^/]+\.md)$/;
const versionAt = () => JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const step = (cmd, a) => {
  const r = run(cmd, a);
  if (r.code) { console.error(`\n✗ ${cmd} ${a.join(' ')} failed:\n${r.out.trim()}`); process.exit(1); }
  return r.out.trim();
};
const stop = (m) => { console.error(`✗ ${m}`); process.exit(1); };

if (args[0] === '--pr') {
  const v = versionAt(); // release:prepare has already set the new version
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']).out.trim();
  if (branch !== 'main') stop(`on ${branch}: run npm run release:prepare -- X.Y.Z on main first, then this.`);
  const changed = run('git', ['status', '--porcelain']).out.trimEnd().split('\n').filter(Boolean).map((l) => l.slice(3));
  if (!changed.length) stop('nothing to release: run npm run release:prepare -- X.Y.Z first.');
  const stray = changed.filter((f) => !RELEASE_FILES.test(f));
  if (stray.length) stop(`these changes are not part of a release; commit or discard them first:\n  ${stray.join('\n  ')}`);
  if (!new RegExp(`^## ${v.replace(/\./g, '\\.')}$`, 'm').test(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'))) stop(`CHANGELOG.md has no ## ${v} section: run npm run release:prepare -- ${v}.`);
  console.log(`Opening the release pull request for v${v}`);
  step('git', ['switch', '-c', `release/v${v}`]); pass(`branch release/v${v}`);
  step('git', ['add', '--', ...changed]);
  step('git', ['commit', '-q', '-m', `Release: v${v}`]); pass(`commit "Release: v${v}" (${changed.length} files)`);
  step('git', ['push', '-q', '-u', 'origin', `release/v${v}`]); pass('pushed');
  const notes = node('changelog.mjs', 'notes', v).out.trim();
  const url = step('gh', ['api', 'repos/{owner}/{repo}/pulls', '-f', `title=Release: v${v}`, '-f', `head=release/v${v}`, '-f', 'base=main',
    '-f', `body=Release v${v}. The notes below are the \`## ${v}\` section of CHANGELOG.md; merging this and then running \`npm run release:tag\` publishes them.\n\n${notes}`, '--jq', '.html_url']);
  pass(`pull request: ${url}`);
  console.log(`\nOnce it is merged, and before anything else is merged into main, run: npm run release:tag`);
  process.exit(0);
}

if (args[0] === '--tag') {
  if (run('git', ['status', '--porcelain']).out.trim()) stop('the working tree has uncommitted changes.');
  step('git', ['switch', '-q', 'main']);
  step('git', ['pull', '-q', '--ff-only', 'origin', 'main']);
  const v = versionAt();
  const sha = run('git', ['log', '-1', '--format=%H', '-E', `--grep=^Release: v${v.replace(/\./g, '\\.')}( \\(#[0-9]+\\))?$`]).out.trim();
  if (!sha) stop(`main is at ${v} and has no "Release: v${v}" commit: merge the release pull request, then run this again.`);
  if (run('git', ['rev-parse', '-q', '--verify', `refs/tags/v${v}`]).code === 0 || run('git', ['ls-remote', '--tags', 'origin', `v${v}`]).out.trim()) stop(`v${v} is already tagged.`);
  console.log(`Tagging v${v}`);
  pass(`release commit ${sha.slice(0, 7)}`);
  step('git', ['tag', '-a', `v${v}`, '-m', `v${v}`, sha]);
  step('git', ['push', '-q', 'origin', `v${v}`]); pass(`pushed v${v}`);
  console.log(`\nThe Release workflow is now creating the release. Follow it with: gh run watch\nThen confirm with: gh release view v${v}`);
  process.exit(0);
}

if (args[0] === '--verify-tag') {
  const tag = args[1] ?? '';
  const version = tag.replace(/^v/, '');
  console.log(`Verifying release tag ${tag}`);
  SEMVER.test(version) && tag.startsWith('v') ? pass('the tag has the form vX.Y.Z') : fail(`"${tag}" is not of the form vX.Y.Z`);
  version === current ? pass(`package.json is at ${current}`) : fail(`package.json is at ${current}, not ${version}`);
  node('sync-version.mjs', '--check').code === 0 ? pass('the version is the same everywhere') : fail('the version differs between files: npm run version:check');
  new RegExp(`^## ${version.replace(/\./g, '\\.')}$`, 'm').test(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'))
    ? pass(`CHANGELOG.md has a ## ${version} section`) : fail(`CHANGELOG.md has no ## ${version} section`);
  pending().length ? fail(`${pending().length} changelog entr${pending().length === 1 ? 'y is' : 'ies are'} still in .changelog/`) : pass('no pending changelog entries');
  process.exit(failed ? 1 : 0);
}

const version = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
if (!version || !SEMVER.test(version)) {
  console.error('usage: node scripts/release.mjs <version> [--dry-run] | --pr | --tag | --verify-tag <tag>');
  process.exit(2);
}

console.log(`Checking that ${version} can be released`);
newer(version, current) ? pass(`${version} is newer than ${current}`) : fail(`${version} is not newer than the current ${current}`);
const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']).out.trim();
branch === 'main' ? pass('on main') : fail(`on ${branch}, not main`);
const dirty = run('git', ['status', '--porcelain']).out.trim();
dirty ? fail('the working tree has uncommitted changes') : pass('the working tree is clean');
if (run('git', ['fetch', '--quiet', 'origin', 'main']).code === 0) {
  const behind = run('git', ['rev-list', '--count', 'HEAD..origin/main']).out.trim();
  behind === '0' ? pass('up to date with origin/main') : fail(`${behind} commit(s) behind origin/main`);
} else warn('could not reach origin to check for newer commits');
const unreleased = /^## Unreleased$/m.test(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'));
unreleased || pending().length ? pass(`changes to release (${unreleased ? 'an Unreleased section' : ''}${unreleased && pending().length ? ' and ' : ''}${pending().length ? `${pending().length} entries` : ''})`) : fail('nothing to release: no Unreleased section and no .changelog entries');
node('changelog.mjs', 'check').code === 0 ? pass('the changelog entries are valid') : fail('invalid changelog entries: node scripts/changelog.mjs check');
node('sync-version.mjs', '--check').code === 0 ? pass('the version is the same everywhere') : fail('the version differs between files: npm run version:check');
node('self-test.mjs').code === 0 ? pass('the self-test passes') : fail('the self-test fails: npm test');
const cat = node('verify-catalogue.mjs');
cat.code === 0 ? pass('the catalogue matches the latest TinyMCE') : cat.code === 2 ? fail('npm could not be reached to verify the catalogue; try again') : fail('the catalogue has drifted: node scripts/verify-catalogue.mjs --update');
const up = node('verify-upgrade-changelog.mjs');
up.code === 0 ? pass('every TinyMCE release has been reviewed for the upgrade data') : up.code === 2 ? warn('could not check for unreviewed TinyMCE releases') : fail('newer TinyMCE releases are not reviewed yet: merge the drift pull request that records them, or see npm run catalogue:review-changelog');
const links = node('verify-docs-links.mjs');
links.code === 0 ? pass('every linked docs page exists') : links.code === 2 ? warn('could not read the docs manifest') : fail('linked docs pages are missing: npm run docs:verify-links');

if (failed) { console.log(`\n✗ Not ready to release: ${failed} check(s) failed.`); process.exit(1); }
if (dryRun) { console.log(`\n✓ Ready to release ${version}.`); process.exit(0); }

const set = node('sync-version.mjs', version);
if (set.code) { console.log(set.out); process.exit(1); }
const prep = node('changelog.mjs', 'prepare', version);
console.log(`\n${set.out.trim()}\n${prep.out.trim()}`);
if (prep.code) process.exit(1);
console.log(`
Review the diff (git diff); the ## ${version} section of CHANGELOG.md becomes the release notes. Then:

  npm run release:pr    commit, push and open the release pull request
  npm run release:tag   once it is merged: tag the release commit and push the tag`);
