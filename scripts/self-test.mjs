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
 *   4. the edge cases — each wrapper, each credential shape, older versions, several files —
 *      are judged the way the wrapper source and a real browser say they should be,
 *   5. every `references/<file>.md` and `scripts/<file>` we point at actually ships.
 *
 * Does not hit the network — run `npm run catalogue:verify` for that.
 */

import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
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
    // Templates mark the credential slot with a stand-in; the agent fills it or reports it missing.
    const slots = new Set(['placeholder-api-key', 'placeholder-license-key']);
    const found = validate(block, `${file}#js[${i}]`).filter((f) => f.level === 'error');
    const errs = found.filter((f) => !slots.has(f.rule));
    const slot = found.filter((f) => slots.has(f.rule)).map((f) => f.rule);
    errs.length
      ? bad(`${file} block ${i}: ${errs.map((e) => e.rule).join(', ')}`)
      : ok(`${file} block ${i} clean${slot.length ? ` (credential slot: ${slot.join(', ')})` : ''}`);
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
  const noisy = validate(src, `fixture:clean:${name}`).filter((f) => f.level !== 'info');
  noisy.length
    ? bad(`known-good ${name} config raised ${noisy.map((f) => `${f.level}:${f.rule}`).join(', ')}`)
    : ok(`no errors or warnings on a known-good ${name} config`);
}

// ---- 3. failure modes: every Wrong example is caught, every Correct one is clean ----
console.log('\nFailure modes');
const fmDoc = readFileSync(join(refDir, 'failure-modes.md'), 'utf8');
const entries = fmDoc.split(/^## /m).slice(1).map((chunk) => {
  const id = chunk.split('\n')[0].trim();
  const field = (name) => chunk.match(new RegExp(`^\\| ${name} \\| (.+) \\|$`, 'm'))?.[1]?.trim();
  const block = (label) => chunk.split(`**${label}**`)[1]?.match(/```(?:jsx?|vue)\n([\s\S]*?)```/)?.[1];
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

// ---- 4. edge cases ----
// Each expectation was checked against the wrapper source and, for the licence
// behaviour, in a real browser (TinyMCE 8.9.2 and 7.9.3, tinymce-react and tinymce-vue 6.3.0).
console.log('\nEdge cases');
const CLOUD = '<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/tinymce.min.js" referrerpolicy="origin"></script>';
const edge = [
  // [name, source, expected rule or null for "no errors or warnings", context]
  ['no key at all, TinyMCE 5-style', `tinymce.init({selector:'#t'})`, 'missing-license-key'],
  ['no key on TinyMCE 7 is only a warning', `tinymce.init({selector:'#t'})`, ['warn', 'missing-license-key'], { tinymceVersion: '^7.3.0' }],
  ['no key on TinyMCE 6 is fine', `tinymce.init({selector:'#t'})`, null, { tinymceVersion: '^6.8.0' }],
  ['empty licence key', `tinymce.init({selector:'#t',license_key:''})`, 'placeholder-license-key'],
  ['"T8LK:..." licence key', `tinymce.init({selector:'#t',license_key:'T8LK:...'})`, 'placeholder-license-key'],
  ['GPL+T8LK key', `tinymce.init({selector:'#t',license_key:'GPL+T8LK:abc',plugins:['lists']})`, null],
  ['key from an environment variable', `tinymce.init({selector:'#t',license_key:import.meta.env.VITE_TINYMCE_LICENSE_KEY})`, null],
  ['T7LK key on a TinyMCE 7 project', `tinymce.init({selector:'#t',license_key:'T7LK:abc'})`, null, { tinymceVersion: '7.9.1' }],
  ['removed plugin on a project older than its removal', `tinymce.init({selector:'#t',plugins:'template'})`, null, { tinymceVersion: '6.8.3' }],
  ['no-api-key in the Tiny Cloud URL', '<script src="https://cdn.tiny.cloud/1/no-api-key/tinymce/8/tinymce.min.js"></script>', 'placeholder-api-key'],
  ['script tag in another file', `tinymce.init({selector:'#t',plugins:['lists']})`, null, { related: CLOUD }],
  ['protocol-relative Tiny Cloud URL', `<script src="//cdn.tiny.cloud/1/abc123/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['Vue: key inside :init', `<editor :init="{license_key:'gpl',plugins:'lists'}" />`, 'credential-in-init'],
  ['Vue: no key', `<editor :init="{plugins:'lists'}" />`, 'missing-license-key'],
  ['Vue: bound key variable', `<editor :license-key="licenseKey" :init="{plugins:'lists'}" />`, null],
  ['Vue: bound placeholder literal', `<editor :license-key="'your-license-key'" :init="{plugins:'lists'}" />`, 'placeholder-license-key'],
  ['Svelte: key inside conf', `import Editor from '@tinymce/tinymce-svelte';\n<Editor conf={{license_key:'gpl',plugins:'lists'}} />`, 'credential-in-init'],
  ['Angular: no key, open source (input defaults to gpl)', `<editor [init]="{plugins:'lists',toolbar:'bullist'}"></editor>`, null],
  ['Angular: no key, premium plugin', `<editor [init]="{plugins:'powerpaste',toolbar:'powerpaste'}"></editor>`, 'premium-on-gpl'],
  ['Angular: commercial key inside [init]', `<editor [init]="{license_key:'T8LK:abc',plugins:'powerpaste'}"></editor>`, 'credential-in-init'],
  ['React: key inside init, JavaScript', `<Editor init={{license_key:'gpl',plugins:['lists']}} />`, ['warn', 'credential-in-init']],
  ['React: api_key inside init', `<Editor init={{api_key:'abc',plugins:['lists']}} />`, 'credential-in-init'],
  ['React: apiKey and licenseKey together', `<Editor apiKey="abc" licenseKey="gpl" init={{plugins:['lists']}} />`, 'mixed-credentials'],
  ['React: placeholder apiKey', `<Editor apiKey="YOUR_API_KEY" init={{plugins:['lists']}} />`, 'placeholder-api-key'],
  ['Blazor: Razor variable key', `<Editor LicenseKey="@licenseKey" ScriptSrc="/lib/tinymce/tinymce.min.js" Conf="@conf" />`, null],
  ['jQuery: api_key setting', `$('textarea').tinymce({api_key:'abc123',plugins:'lists'})`, null],
  ['web component: api-key', `<tinymce-editor api-key="abc123" plugins="lists" toolbar="bullist"></tinymce-editor>`, null],
  ['web component: licence-key attribute does nothing', `<tinymce-editor license-key="gpl" plugins="lists"></tinymce-editor>`, 'placeholder-api-key'],
  ['web component: self-hosted without config', `<tinymce-editor src="/tinymce/tinymce.min.js" plugins="lists"></tinymce-editor>`, 'missing-license-key'],
  ['web component: removed plugin in the attribute', `<tinymce-editor api-key="abc123" plugins="lists paste"></tinymce-editor>`, 'removed-plugin'],
  ['renamed menu item', `tinymce.init({selector:'#t',license_key:'gpl',menu:{format:{title:'Format',items:'bold formats'}}})`, 'renamed-menu-item'],
  ['renamed item in contextmenu', `tinymce.init({selector:'#t',license_key:'gpl',contextmenu:'link fontsizes'})`, 'renamed-menu-item'],
  ['renamed button in a quick toolbar', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['quickbars'],quickbars_selection_toolbar:'bold styleselect'})`, 'renamed-button'],
  ['commented-out removed plugin', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists' /* , 'paste' */]\n  // plugins: 'paste'\n})`, null],
  ['toolbar: false with tinymceai', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinymceai'],toolbar:false,tinymceai_token_provider:()=>{}})`, null],
];
for (const [name, src, want, ctx] of edge) {
  const got = validate(src, `edge:${name}`, ctx).filter((f) => f.level !== 'info');
  if (want === null) {
    got.length ? bad(`${name}: expected clean, got ${got.map((f) => `${f.level}:${f.rule}`).join(', ')}`) : ok(`${name}: clean`);
  } else {
    const [level, rule] = Array.isArray(want) ? want : ['error', want];
    got.some((f) => f.rule === rule && f.level === level) ? ok(`${name}: ${level} ${rule}`)
      : bad(`${name}: expected ${level} ${rule}, got ${got.map((f) => `${f.level}:${f.rule}`).join(', ') || 'nothing'}`);
  }
}

// The CLI reads files together and the project's package.json — run it for real.
const tmp = mkdtempSync(join(tmpdir(), 'tinymce-skill-'));
const cli = (...files) => {
  try { execFileSync('node', [join(skillDir, 'scripts', 'validate-config.mjs'), '--json', ...files], { encoding: 'utf8' }); return 0; }
  catch (e) { return e.status; }
};
try {
  writeFileSync(join(tmp, 'index.html'), CLOUD);
  writeFileSync(join(tmp, 'main.js'), `tinymce.init({selector:'#t',plugins:['lists']});`);
  cli(join(tmp, 'main.js')) === 1 ? ok('CLI: main.js alone reports the missing key') : bad('CLI: main.js alone should fail');
  cli(join(tmp, 'main.js'), join(tmp, 'index.html')) === 0 ? ok('CLI: main.js with index.html is clean') : bad('CLI: main.js with index.html should pass');
  writeFileSync(join(tmp, 'package.json'), JSON.stringify({ dependencies: { tinymce: '^7.9.0' } }));
  writeFileSync(join(tmp, 'v7.js'), `tinymce.init({selector:'#t',license_key:'T7LK:abc'});`);
  cli(join(tmp, 'v7.js')) === 0 ? ok('CLI: reads the TinyMCE version from package.json') : bad('CLI: a T7LK key on a TinyMCE 7 project should pass');
} finally { rmSync(tmp, { recursive: true, force: true }); }

// ---- 5. cross-references resolve ----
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
