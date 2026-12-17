#!/usr/bin/env node
/**
 * List the public API members that disappeared between two TinyMCE releases and that the
 * upgrade data does not mention yet. Run it when a new major version ships.
 *
 *   node scripts/diff-public-api.mjs <from-version> <to-version> [--all]
 *   node scripts/diff-public-api.mjs 7.9.3 8.10.1
 *
 * Downloads `tinymce@<version>` from npm, reads the `tinymce.d.ts` it ships, and collects the
 * members of every interface and class (`Editor.getParam`, `EditorManager.create`, ...).
 * Members present in <from> and absent from <to> are printed, except those whose name already
 * appears in skills/tinymce/scripts/catalogue.json (`--all` prints them too). A member that
 * moved to another interface shows up here as well; check each one before adding an entry.
 *
 * Only public material is read: the published npm packages.
 *
 * Exit codes: 0 nothing new, 1 removed members to review, 2 bad usage or npm failure.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [from, to] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const all = process.argv.includes('--all');
if (!from || !to) {
  console.error('usage: node scripts/diff-public-api.mjs <from-version> <to-version> [--all]');
  process.exit(2);
}

const typesOf = (version) => {
  const dir = mkdtempSync(join(tmpdir(), 'tinymce-types-'));
  try {
    const tgz = execFileSync('npm', ['pack', `tinymce@${version}`, '--silent', '--pack-destination', dir], { encoding: 'utf8' }).trim().split('\n').pop();
    execFileSync('tar', ['-xzf', join(dir, tgz), '-C', dir, 'package/tinymce.d.ts']);
    return readFileSync(join(dir, 'package', 'tinymce.d.ts'), 'utf8');
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

/** `Owner.member` for every member declared directly inside an interface or class body. */
const members = (src) => {
  const out = new Set();
  const text = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const head = /\b(?:interface|class)\s+([A-Za-z_$][\w$]*)[^{;]*\{/g;
  let m;
  while ((m = head.exec(text))) {
    const owner = m[1];
    let depth = 1, i = head.lastIndex, line = '';
    for (; i < text.length && depth > 0; i++) {
      const ch = text[i];
      if (ch === '{' || ch === '(' || ch === '[') depth++;
      else if (ch === '}' || ch === ')' || ch === ']') depth--;
      if (depth === 1 && (ch === ';' || ch === '\n')) {
        const name = line.trim().match(/^(?:readonly\s+|static\s+|public\s+|protected\s+|private\s+)*([A-Za-z_$][\w$]*)\??\s*[(:<]/)?.[1];
        if (name && !line.trim().startsWith('private') && name !== 'constructor') out.add(`${owner}.${name}`);
        line = '';
      } else if (depth >= 1) {
        line += depth === 1 ? ch : (ch === '{' || ch === '(' || ch === '[' ? ch : '');
      }
    }
    head.lastIndex = i;
  }
  return out;
};

let before, after;
try {
  before = members(typesOf(from));
  after = members(typesOf(to));
} catch (e) {
  console.error(`Could not read the published types: ${String(e.message).split('\n')[0]}`);
  process.exit(2);
}

const owners = (set) => new Set([...set].map((x) => x.split('.')[0]));
const ownersAfter = owners(after);
const catalogue = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'tinymce', 'scripts', 'catalogue.json'), 'utf8');
// A member counts only when its type still exists (and is not private): a type that was
// renamed or removed as a whole is listed once, below, rather than member by member.
const removed = [...before].filter((x) => !after.has(x) && ownersAfter.has(x.split('.')[0]) && !/\._/.test(x)).sort();
const goneTypes = [...owners(before)].filter((o) => !ownersAfter.has(o)).sort();
const known = (x) => new RegExp(`\\b${x.split('.').pop().replace(/\$/g, '\\$')}\\b`).test(catalogue);
const todo = removed.filter((x) => all || !known(x));

console.log(`${before.size} members in tinymce@${from}, ${after.size} in tinymce@${to}; ${removed.length} removed, ${removed.length - removed.filter((x) => !known(x)).length} already in the upgrade data.`);
if (todo.length) {
  console.log(`\n${all ? 'Removed' : 'Removed and not in the upgrade data'}:\n`);
  for (const x of todo) console.log(`  ${x}${all && known(x) ? '   (in the catalogue)' : ''}`);
  if (goneTypes.length) console.log(`\nTypes that no longer exist (renamed or removed; check what replaced them): ${goneTypes.join(', ')}`);
  console.log('\nFor each one an application can call, add a changes.apis entry with a `detect` pattern, citing the changelog line or migration guide that announced it.');
}
process.exit(todo.length && !all ? 1 : 0);
