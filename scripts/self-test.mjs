#!/usr/bin/env node
/**
 * Self-test for the skill's own content.
 *
 *   npm test
 *
 * Four things it will not let us ship broken:
 *   1. every JS config we publish passes our own validator,
 *   2. the validator still catches the failures it exists to catch,
 *   3. every failure mode's Wrong example is caught and its Correct example is clean,
 *   4. every `references/<file>.md` and `scripts/<file>` we point at actually ships.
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

/**
 * JS blocks, each carrying the HTML block immediately before it when that block
 * loads the editor from Tiny Cloud — the API key lives in the script URL, so the
 * pair is what an agent would validate, not the JS alone.
 */
const jsBlocks = (md) => {
  const out = [];
  let prevHtml = '';
  for (const m of md.matchAll(/```(js|html)\n([\s\S]*?)```/g)) {
    if (m[1] === 'html') { prevHtml = m[2]; continue; }
    out.push(/cdn\.tiny\.cloud/.test(prevHtml) ? `${prevHtml}\n${m[2]}` : m[2]);
    prevHtml = '';
  }
  return out;
};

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
  ['unknown-plugin', `tinymce.init({plugins:['lists','notaplugin'],license_key:'gpl'})`],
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
  ['plugin-not-installable', `tinymce.init({plugins:['rtc'],license_key:'T8LK:x'})`],
  ['missing-license-key', `tinymce.init({selector:'textarea',plugins:['lists']})`],
  ['removed-plugin', `tinymce.init({plugins:['paste'],license_key:'gpl'})`],
  ['renamed-button', `tinymce.init({plugins:['lists'],toolbar:'styleselect',license_key:'gpl'})`]
];
for (const [rule, src] of fixtures) {
  validate(src, `fixture:${rule}`).some((f) => f.rule === rule)
    ? ok(`catches ${rule}`)
    : bad(`FAILED to catch ${rule}`);
}

// the licence check must be reported first — it is the most frequent and most damaging failure
validate(`tinymce.init({plugins:['lists','paste']})`, 'fixture:order')[0]?.rule === 'missing-license-key'
  ? ok('licence finding is reported first')
  : bad('licence finding is not reported first');

// known-good configs must be silent: open source, cloud premium, and a wrapper
const goods = [
  ['open source', `tinymce.init({selector:'textarea',license_key:'gpl',plugins:['lists','link','table','nonbreaking'],toolbar:'bullist numlist link table nonbreaking'})`],
  ['cloud', `<script src="https://cdn.tiny.cloud/1/abc/tinymce/8/tinymce.min.js"></script>\ntinymce.init({selector:'textarea',plugins:['lists','powerpaste'],toolbar:'bullist'})`],
  ['react wrapper', `<Editor licenseKey="gpl" init={{plugins:['lists'],toolbar:'bullist numlist'}} />`]
];
for (const [name, src] of goods) {
  validate(src, `fixture:clean:${name}`).filter((f) => f.level === 'error').length
    ? bad(`false positive on a known-good ${name} config`)
    : ok(`no false positive on a known-good ${name} config`);
}

// ---- 3. failure modes: every Wrong example is caught, every Correct one is clean ----
console.log('\nFailure modes');
const fmDoc = readFileSync(join(refDir, 'failure-modes.md'), 'utf8');
const entries = fmDoc.split(/^## /m).slice(1).map((chunk) => {
  const id = chunk.split('\n')[0].trim();
  const field = (name) => chunk.match(new RegExp(`^\\| ${name} \\| (.+) \\|$`, 'm'))?.[1]?.trim();
  const block = (label) => chunk.split(`**${label}**`)[1]?.match(/```jsx?\n([\s\S]*?)```/)?.[1];
  return { id, field, wrong: block('Wrong'), correct: block('Correct') };
});
entries.length >= 5 ? ok(`${entries.length} failure modes documented`) : bad(`only ${entries.length} failure modes (need at least 5)`);
const FIELDS = ['Symptom', 'Root cause', 'Affected versions', 'Validator rule', 'Source'];
for (const e of entries) {
  const missing = FIELDS.filter((f) => !e.field(f));
  if (missing.length) { bad(`${e.id}: missing ${missing.join(', ')}`); continue; }
  if (!e.wrong || !e.correct) { bad(`${e.id}: needs a Wrong and a Correct example`); continue; }
  const rules = [...e.field('Validator rule').matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]);
  if (!rules.length) { ok(`${e.id}: runtime-only, no validator rule`); continue; }
  const caught = new Set(validate(e.wrong, `failure-modes#${e.id}:wrong`).map((f) => f.rule));
  const missed = rules.filter((r) => !caught.has(r));
  missed.length ? bad(`${e.id}: Wrong example not caught by ${missed.join(', ')}`) : ok(`${e.id}: Wrong example caught (${rules.join(', ')})`);
  const errs = validate(e.correct, `failure-modes#${e.id}:correct`).filter((f) => f.level === 'error');
  errs.length ? bad(`${e.id}: Correct example raises ${errs.map((f) => f.rule).join(', ')}`) : ok(`${e.id}: Correct example clean`);
}
// every failure mode the validator points at must have an entry
const documentedModes = new Set(entries.map((e) => e.id));
const validatorSrc = readFileSync(join(skillDir, 'scripts', 'validate-config.mjs'), 'utf8');
for (const [, mode] of validatorSrc.matchAll(/^\s+'[a-z0-9-]+': '([a-z0-9-]+)',$/gm)) {
  if (!documentedModes.has(mode)) bad(`validator points at failure mode "${mode}", which failure-modes.md does not document`);
}

// ---- 4. cross-references resolve ----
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
