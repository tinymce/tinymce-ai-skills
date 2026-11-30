#!/usr/bin/env node

/**
 * Keeps the repository version consistent across every file that carries it.
 *
 *   node ./scripts/sync-version.mjs --check     verify all files agree
 *   node ./scripts/sync-version.mjs 0.2.0       write 0.2.0 everywhere
 *
 * The version lives in four places. Never edit them by hand:
 *   package.json                      version
 *   .claude-plugin/plugin.json        version
 *   .claude-plugin/marketplace.json   metadata.version, plugins[].version
 *   skills/tinymce/SKILL.md           metadata.version (YAML front matter)
 *
 * Only the tinymce skill shares this version. Other skills in skills/ (tinymce-setup)
 * version themselves and are never read or written here.
 *
 * Dependency-free by design — this repository builds nothing.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const arg = process.argv[2];
const checkOnly = arg === '--check';
const target = checkOnly ? null : arg;

if (!checkOnly && !target) {
  console.error('Usage: sync-version.mjs <version> | --check');
  process.exit(1);
}

if (target && !SEMVER.test(target)) {
  console.error(`"${target}" is not a valid semver version.`);
  process.exit(1);
}

// The skills this repository's version belongs to. Not every directory in skills/:
// tinymce-setup has its own versioning.
const skillDirs = ['tinymce'];

/** Each entry reads the current version(s) and, given a target, rewrites them. */
const files = [
  {
    path: 'package.json',
    read: (text) => [JSON.parse(text).version],
    write: (text, version) => text.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`)
  },
  {
    path: '.claude-plugin/plugin.json',
    read: (text) => [JSON.parse(text).version],
    write: (text, version) => text.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`)
  },
  {
    path: '.claude-plugin/marketplace.json',
    read: (text) => {
      const json = JSON.parse(text);
      return [json.metadata?.version, ...(json.plugins ?? []).map((p) => p.version)];
    },
    write: (text, version) => text.replace(/("version":\s*")[^"]+(")/g, `$1${version}$2`)
  },
  ...skillDirs.map((name) => ({
    path: `skills/${name}/SKILL.md`,
    read: (text) => [text.match(/^\s*version:\s*(\S+)\s*$/m)?.[1]],
    write: (text, version) => text.replace(/^(\s*version:\s*)\S+\s*$/m, `$1${version}`)
  }))
];

const found = [];
let changed = 0;

for (const file of files) {
  const full = join(ROOT, file.path);

  if (!existsSync(full)) {
    console.error(`Missing: ${file.path}`);
    process.exit(1);
  }

  const text = readFileSync(full, 'utf8');
  const versions = file.read(text);

  if (versions.some((v) => v === undefined)) {
    console.error(`Could not read a version from ${file.path}`);
    process.exit(1);
  }

  versions.forEach((v) => found.push({ path: file.path, version: v }));

  if (target) {
    const next = file.write(text, target);
    if (next !== text) {
      writeFileSync(full, next);
      changed++;
    }
  }
}

if (target) {
  console.log(`Set version ${target} (${changed} file${changed === 1 ? '' : 's'} updated).`);
  process.exit(0);
}

const distinct = [...new Set(found.map((f) => f.version))];

if (distinct.length === 1) {
  console.log(`Version ${distinct[0]} is consistent across ${found.length} locations.`);
  process.exit(0);
}

console.error('Version mismatch:');
for (const { path, version } of found) {
  console.error(`  ${version}  ${path}`);
}
process.exit(1);
