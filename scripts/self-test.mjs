#!/usr/bin/env node
/**
 * Self-test for the skill's own content.
 *
 *   npm test
 *
 * Three things it will not let us ship broken:
 *   1. every JS config we publish passes our own validator,
 *   2. the validator still catches the failures it exists to catch,
 *   3. every `references/<file>.md` we point at actually exists.
 *
 * Does not hit the network — run `npm run catalogue:verify` for that.
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../skills/tinymce/scripts/validate-config.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const refDir = join(root, 'skills', 'tinymce', 'references');
const skillDir = join(root, 'skills', 'tinymce');
const skillFile = join(skillDir, 'SKILL.md');

let failures = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m) => { console.log(`  ✗ ${m}`); failures++; };

const jsBlocks = (md) => [...md.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);

// ---- 1. published configs pass the validator ----
console.log('\nPublished configurations');
for (const file of ['starter-configs.md', 'premium-plugins.md']) {
  const md = readFileSync(join(refDir, file), 'utf8');
  jsBlocks(md).forEach((block, i) => {
    // Only whole init calls are meant to validate; fragments are illustrative.
    if (!/tinymce\.init\s*\(/.test(block)) return;
    const errs = validate(block, `${file}#js[${i}]`).filter((f) => f.level === 'error');
    errs.length
      ? bad(`${file} block ${i}: ${errs.map((e) => e.rule).join(', ')}`)
      : ok(`${file} block ${i} clean`);
  });
}

// ---- 2. the validator still catches what it is for ----
console.log('\nValidator regression fixtures');
const fixtures = [
  ['unknown-plugin', `tinymce.init({plugins:['lists','textcolor'],license_key:'gpl'})`],
  ['missing-required-option', `tinymce.init({plugins:['tinycomments'],license_key:'T8LK:x'})`],
  ['plugin-conflict', `tinymce.init({plugins:['uploadcare','image'],license_key:'T8LK:x',uploadcare_public_key:'realkey123'})`],
  ['button-without-plugin', `tinymce.init({plugins:['lists'],toolbar:'a11ycheck',license_key:'gpl'})`],
  ['ai-buttons-hidden', `tinymce.init({plugins:['tinymceai'],toolbar:'bold',license_key:'T8LK:x',tinymceai_token_provider:()=>{}})`],
  ['premium-on-gpl', `tinymce.init({plugins:['powerpaste'],license_key:'gpl'})`],
  ['mixed-credentials', `tinymce.init({plugins:['lists'],api_key:'abc',license_key:'gpl'})`],
  ['v7-license-key', `tinymce.init({plugins:['lists'],license_key:'T7LK:old'})`],
  ['placeholder-credential', `tinymce.init({plugins:['uploadcare'],license_key:'T8LK:x',uploadcare_public_key:'your-key-here'})`],
  ['credential-in-init', `<Editor init={{plugins:['lists'],license_key:'gpl'}} />`],
  ['deprecated-plugin', `tinymce.init({plugins:['ai'],license_key:'T8LK:x'})`],
  ['plugin-not-installable', `tinymce.init({plugins:['rtc'],license_key:'T8LK:x'})`]
];
for (const [rule, src] of fixtures) {
  validate(src, `fixture:${rule}`).some((f) => f.rule === rule)
    ? ok(`catches ${rule}`)
    : bad(`FAILED to catch ${rule}`);
}

// a known-good config must be silent
const good = `tinymce.init({selector:'textarea',license_key:'gpl',plugins:['lists','link'],toolbar:'bullist numlist link'})`;
validate(good, 'fixture:clean').filter((f) => f.level === 'error').length
  ? bad('false positive on a known-good config')
  : ok('no false positive on a known-good config');

// ---- 3. cross-references resolve ----
console.log('\nCross-references');
const docs = [skillFile, ...readdirSync(refDir).map((f) => join(refDir, f))];
const known = new Set(readdirSync(refDir));
for (const doc of docs) {
  const src = readFileSync(doc, 'utf8');
  for (const m of src.matchAll(/`(?:references\/)?([a-z-]+\.md)`/g)) {
    if (m[1] === 'index.md') continue;              // the docs-site URL trick, not a file
    if (!known.has(m[1])) bad(`${doc.split('/').pop()} points at missing ${m[1]}`);
  }
}
// Every script the skill tells the agent to run must ship inside the skill
// directory: an install copies only skills/tinymce/, never the repository root.
const scriptRefs = new Set();
for (const doc of docs) {
  for (const m of readFileSync(doc, 'utf8').matchAll(/scripts\/([a-z-]+\.(?:mjs|js|json))/g)) scriptRefs.add(m[1]);
}
for (const s of scriptRefs) {
  existsSync(join(skillDir, 'scripts', s))
    ? ok(`scripts/${s} ships with the skill`)
    : bad(`scripts/${s} is referenced by the skill but not inside skills/tinymce/scripts/`);
}
if (!failures) ok('all reference links resolve');

console.log(failures ? `\n✗ ${failures} failure(s)\n` : '\n✓ All self-tests passed\n');
process.exit(failures ? 1 : 0);
