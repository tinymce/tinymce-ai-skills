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

import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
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
  ['v7-license-key', `tinymce.init({plugins:['lists'],license_key:'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2'})`],
  ['placeholder-credential', `tinymce.init({plugins:['uploadcare'],license_key:'T8LK:x',uploadcare_public_key:'your-key-here'})`],
  ['credential-in-init', `<Editor init={{plugins:['lists'],license_key:'gpl'}} />`],
  ['deprecated-plugin', `tinymce.init({plugins:['ai'],license_key:'T8LK:x'})`],
  ['plugin-not-installable', `tinymce.init({plugins:['tinydrive'],license_key:'T8LK:x'})`],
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
  ['self-hosted react wrapper', `<Editor tinymceScriptSrc="/tinymce/tinymce.min.js" licenseKey="gpl" init={{plugins:['lists'],toolbar:'bullist numlist'}} />`]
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
const CLI_ONLY = new Set(['stale-self-hosted-copy']);
for (const e of entries) {
  const missing = FIELDS.filter((f) => !e.field(f));
  if (missing.length) { bad(`${e.id}: missing ${missing.join(', ')}`); continue; }
  if (!e.wrong || !e.correct) { bad(`${e.id}: needs a Wrong and a Correct example`); continue; }
  const rules = [...e.field('Validator rule').matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]);
  if (!rules.length) { ok(`${e.id}: runtime-only, no validator rule`); continue; }
  // rules the CLI reports from the project on disk, not from a config; covered by the CLI tests
  if (rules.every((r) => CLI_ONLY.has(r))) { ok(`${e.id}: reported by the CLI (${rules.join(', ')})`); continue; }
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
  ['TinyMCE 7 key on a TinyMCE 7 project', `tinymce.init({selector:'#t',license_key:'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2'})`, null, { tinymceVersion: '7.9.1' }],
  ['TinyMCE 8 commercial key is accepted', `tinymce.init({selector:'#t',plugins:['lists','licensekeymanager'],license_key:'T8LK:eyJh.eyJi.c2ln'})`, null],
  ['GPL+T8LK key is accepted', `tinymce.init({selector:'#t',plugins:['lists'],license_key:'GPL+T8LK:eyJh.eyJi.c2ln'})`, null],
  ['GPL in capitals is accepted', `tinymce.init({selector:'#t',plugins:['lists'],license_key:'GPL'})`, null],
  ['removed plugin on a project older than its removal', `tinymce.init({selector:'#t',plugins:'template'})`, null, { tinymceVersion: '6.8.3' }],
  ['no-api-key in the Tiny Cloud URL', '<script src="https://cdn.tiny.cloud/1/no-api-key/tinymce/8/tinymce.min.js"></script>', 'placeholder-api-key'],
  ['script tag in another file', `tinymce.init({selector:'#t',plugins:['lists']})`, null, { related: CLOUD }],
  ['protocol-relative Tiny Cloud URL', `<script src="//cdn.tiny.cloud/1/abc123/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['Vue: key inside :init', `<editor :init="{license_key:'gpl',plugins:'lists'}" />`, 'credential-in-init'],
  ['Vue: self-hosted, no key', `<editor tinymce-script-src="/tinymce/tinymce.min.js" :init="{plugins:'lists'}" />`, 'missing-license-key'],
  ['Vue: licence key but no TinyMCE source loads unkeyed Tiny Cloud', `<editor license-key="gpl" :init="{plugins:'lists'}" />`, 'unkeyed-cloud'],
  ['Vue: bound key variable', `<editor tinymce-script-src="/tinymce/tinymce.min.js" :license-key="licenseKey" :init="{plugins:'lists'}" />`, null],
  ['Vue: bound placeholder literal', `<editor :license-key="'your-license-key'" :init="{plugins:'lists'}" />`, 'placeholder-license-key'],
  ['Svelte: key inside conf', `import Editor from '@tinymce/tinymce-svelte';\n<Editor conf={{license_key:'gpl',plugins:'lists'}} />`, 'credential-in-init'],
  ['Angular: self-hosted, no key, open source (input defaults to gpl)', `<editor [init]="{plugins:'lists',toolbar:'bullist'}"></editor>`, null, { related: `providers: [{ provide: TINYMCE_SCRIPT_SRC, useValue: 'tinymce/tinymce.min.js' }]` }],
  ['Angular: no apiKey and no TINYMCE_SCRIPT_SRC loads unkeyed Tiny Cloud', `<editor [init]="{plugins:'lists',toolbar:'bullist'}"></editor>`, 'unkeyed-cloud'],
  ['Angular: self-hosted, no key, premium plugin', `<editor [init]="{plugins:'powerpaste',toolbar:'powerpaste'}"></editor>`, 'premium-on-gpl', { related: `providers: [{ provide: TINYMCE_SCRIPT_SRC, useValue: 'tinymce/tinymce.min.js' }]` }],
  ['Angular: commercial key inside [init]', `<editor [init]="{license_key:'T8LK:abc',plugins:'powerpaste'}"></editor>`, 'credential-in-init'],
  ['React: key inside init, JavaScript', `<Editor tinymceScriptSrc="/tinymce/tinymce.min.js" init={{license_key:'gpl',plugins:['lists']}} />`, ['warn', 'credential-in-init']],
  ['React: licenseKey without a TinyMCE source loads unkeyed Tiny Cloud', `<Editor licenseKey="gpl" init={{plugins:['lists']}} />`, 'unkeyed-cloud'],
  ['React: licenseKey with tinymce imported', `import 'tinymce/tinymce';\nimport { Editor } from '@tinymce/tinymce-react';\n<Editor licenseKey="gpl" init={{plugins:['lists']}} />`, null],
  ['React: licenseKey with a local script tag in another file', `<Editor licenseKey="gpl" init={{plugins:['lists']}} />`, null, { related: '<script src="/tinymce/tinymce.min.js"></script>' }],
  ['Angular: TinyMCE imported by relative path', `import { EditorComponent } from '@tinymce/tinymce-angular';\nimport '../tinymce/tinymce';\n<editor licenseKey="gpl" [init]="{plugins:'lists'}"></editor>`, null],
  ['Vue: Editor from a local module that bundles TinyMCE', `import Editor from './editor.js';\n<Editor licenseKey="gpl" :init="editorConfig" />`, null],
  ['Svelte: scriptSrc and licenseKey', `import Editor from '@tinymce/tinymce-svelte';\n<Editor scriptSrc="/tinymce/tinymce.min.js" licenseKey="gpl" conf={{plugins:'lists'}} />`, null],
  ['Blazor: no ApiKey and no ScriptSrc', `@using TinyMCE.Blazor\n<Editor />`, 'unkeyed-cloud'],
  ['React: api_key inside init', `<Editor init={{api_key:'abc',plugins:['lists']}} />`, 'credential-in-init'],
  ['React: apiKey and licenseKey together', `<Editor apiKey="abc" licenseKey="gpl" init={{plugins:['lists']}} />`, 'mixed-credentials'],
  ['React: placeholder apiKey', `<Editor apiKey="YOUR_API_KEY" init={{plugins:['lists']}} />`, 'placeholder-api-key'],
  ['Blazor: Razor variable key', `<Editor LicenseKey="@licenseKey" ScriptSrc="/lib/tinymce/tinymce.min.js" Conf="@conf" />`, null],
  ['jQuery: api_key setting', `$('textarea').tinymce({api_key:'abc123',plugins:'lists'})`, null],
  ['web component: api-key', `<tinymce-editor api-key="abc123" plugins="lists" toolbar="bullist"></tinymce-editor>`, null],
  ['web component: licence-key attribute does nothing', `<tinymce-editor license-key="gpl" plugins="lists"></tinymce-editor>`, 'placeholder-api-key'],
  ['web component: self-hosted without config', `<tinymce-editor src="/tinymce/tinymce.min.js" plugins="lists"></tinymce-editor>`, 'missing-license-key'],
  ['web component: removed plugin in the attribute', `<tinymce-editor api-key="abc123" plugins="lists paste"></tinymce-editor>`, 'removed-plugin'],
  ['custom plugin registered in the same file', `tinymce.PluginManager.add('snippets', (editor) => {});\ntinymce.init({selector:'#t',license_key:'gpl',plugins:['lists','snippets'],toolbar:'bullist snippets'})`, null],
  ['custom plugin registered in another file', `tinymce.init({selector:'#t',license_key:'gpl',plugins:'lists snippets',toolbar:'bullist snippets'})`, null, { related: `tinymce.PluginManager.add("snippets", function (editor) { return {}; });` }],
  ['custom plugin loaded through external_plugins', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists','snippets'],external_plugins:{ snippets: '/js/snippets/plugin.js', 'acme-toc': 'https://example.com/toc.js' }})`, null],
  ['unregistered unknown plugin is still an error', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists','snipets']})`, 'unknown-plugin', { related: `tinymce.PluginManager.add('snippets', () => {});` }],
  ['skin.js imported with skin: false', `import 'tinymce/skins/ui/oxide/skin.js';\ntinymce.init({selector:'#t',license_key:'gpl',skin:false})`, 'skin-disabled'],
  ['CSS imports with skin: false (bundling-skins pattern)', `import contentUiSkinCss from 'tinymce/skins/ui/oxide/content.css';\nimport 'tinymce/skins/ui/oxide/skin.min.css';\ntinymce.init({selector:'#t',license_key:'gpl',skin:false,content_css:false,content_style:contentUiSkinCss.toString()})`, null],
  ['content.js imported with content_css: false', `import 'tinymce/skins/ui/oxide/skin.js';\nimport 'tinymce/skins/content/default/content.js';\ntinymce.init({selector:'#t',license_key:'gpl',content_css:false})`, ['warn', 'content-css-disabled']],
  ['Vite env variable in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/%VITE_TINYMCE_API_KEY%/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['Create React App env variable in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/%REACT_APP_TINYMCE_KEY%/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['other %…% stand-in in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/%API_KEY%/tinymce/8/tinymce.min.js"></script>`, 'placeholder-api-key'],
  ['renamed menu item', `tinymce.init({selector:'#t',license_key:'gpl',menu:{format:{title:'Format',items:'bold formats'}}})`, 'renamed-menu-item'],
  ['renamed item in contextmenu', `tinymce.init({selector:'#t',license_key:'gpl',contextmenu:'link fontsizes'})`, 'renamed-menu-item'],
  ['renamed button in a quick toolbar', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['quickbars'],quickbars_selection_toolbar:'bold styleselect'})`, 'renamed-button'],
  ['Laravel Blade key in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/{{ config('services.tinymce.key') }}/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['Django template key in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/{{ tinymce_api_key }}/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['Rails ERB licence key', `<script src="/tinymce/tinymce.min.js"></script><script>tinymce.init({selector:'#t',license_key:'<%= ENV["TINYMCE_LICENSE_KEY"] %>'})</script>`, null],
  ['PHP key in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/<?php echo $apiKey; ?>/tinymce/8/tinymce.min.js"></script><script>tinymce.init({selector:'#t'})</script>`, null],
  ['template placeholder in the Tiny Cloud URL', `<script src="https://cdn.tiny.cloud/1/{{your-api-key}}/tinymce/8/tinymce.min.js"></script>`, 'placeholder-api-key'],
  ['commented-out removed plugin', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists' /* , 'paste' */]\n  // plugins: 'paste'\n})`, null],
  ['toolbar: false with tinymceai', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinymceai'],toolbar:false,tinymceai_service_url:'https://tinymceai.api.tiny.cloud',tinymceai_token_provider:()=>{}})`, null],
  // Options, APIs and commands changed across versions. Each expectation is a changelog line or
  // the source at the final release of each major (see `changes` in catalogue.json).
  ['renamed option on TinyMCE 8', `tinymce.init({selector:'#t',license_key:'gpl',font_formats:'Arial=arial'})`, 'renamed-option'],
  ['renamed option is fine on TinyMCE 5', `tinymce.init({selector:'#t',font_formats:'Arial=arial'})`, null, { tinymceVersion: '5.10.9' }],
  ['removed option on TinyMCE 8', `tinymce.init({selector:'#t',license_key:'gpl',toolbar_drawer:'sliding'})`, 'removed-option'],
  ['deprecated-then-removed option reported once, as removed', `tinymce.init({selector:'#t',license_key:'gpl',templates:[]})`, 'removed-option'],
  ['forced_root_block: false', `tinymce.init({selector:'#t',license_key:'gpl',forced_root_block:false})`, 'removed-option'],
  ['forced_root_block: p is fine', `tinymce.init({selector:'#t',license_key:'gpl',forced_root_block:'p'})`, null],
  ['mode: textareas', `tinymce.init({mode:'textareas',license_key:'gpl'})`, 'removed-option'],
  ['tinycomments_mode is not the removed mode option', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinycomments'],tinycomments_mode:'embedded'})`, null],
  ['the mobile option is still supported', `tinymce.init({selector:'#t',license_key:'gpl',mobile:{menubar:true}})`, null],
  ['theme: mobile', `tinymce.init({selector:'#t',license_key:'gpl',mobile:{theme:'mobile'}})`, 'removed-option'],
  ['editor.settings in a setup callback', `tinymce.init({selector:'#t',license_key:'gpl',setup:(editor)=>{const p=editor.settings.plugins;}})`, 'removed-api'],
  ['this.settings in other code is not editor.settings', `class A{run(){return this.settings.x}}`, null],
  ['tinymce.editors in a separate file', `function all(){ return tinymce.editors.length; }`, 'removed-api'],
  ['tinymce.get() is fine', `function all(){ return tinymce.get().length; }`, null],
  ['editor.setMode', `tinymce.activeEditor.setMode('readonly')`, 'removed-api'],
  ['Ace session.setMode is not TinyMCE', `aceEditor.getSession().setMode('ace/mode/js')`, null],
  ['images_upload_handler with callbacks', `tinymce.init({selector:'#t',license_key:'gpl',images_upload_handler:function(blobInfo,success,failure){}})`, 'removed-api'],
  ['images_upload_handler with progress is TinyMCE 6+', `tinymce.init({selector:'#t',license_key:'gpl',images_upload_handler:(blobInfo,progress)=>Promise.resolve('/x.png')})`, null],
  ['jQuery integration file from TinyMCE 5', `<script src="/js/tinymce/jquery.tinymce.min.js"></script>`, 'removed-api'],
  ['editor.fire is deprecated', `tinymce.init({selector:'#t',license_key:'gpl',setup:(editor)=>{editor.on('init',()=>editor.fire('Ready'))}})`, ['warn', 'deprecated-api']],
  ['emitter.fire in other code is not TinyMCE', `emitter.fire('x')`, null],
  ['documentBaseUrl removed in 8', `const base = tinymce.activeEditor.documentBaseUrl;`, 'removed-api'],
  ['documentBaseUrl is fine on 7', `const base = tinymce.activeEditor.documentBaseUrl;`, null, { tinymceVersion: '7.9.3' }],
  ['removed command', `editor.execCommand('mceInsertTemplate')`, 'removed-api'],
  ['dialog primary button', `editor.windowManager.open({title:'x',body:{type:'panel',items:[]},buttons:[{type:'submit',text:'OK',primary:true}]})`, ['warn', 'deprecated-api']],
  ['renamed toolbar button template', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['advtemplate'],toolbar:'template',advtemplate_list:()=>[]})`, 'renamed-button'],
  ['deprecated export plugin', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['export']})`, 'deprecated-plugin'],
  // Corrections from a check against the 8.10.1 source: these must stay quiet or stay caught.
  ['InsertOrderedList is a core command on TinyMCE 8', `editor.execCommand('InsertOrderedList')`, null],
  ['remove_trailing_brs is still an option on TinyMCE 8', `tinymce.init({selector:'#t',license_key:'gpl',remove_trailing_brs:false})`, null],
  ['valid_elements with the old : forced value', `tinymce.init({selector:'#t',license_key:'gpl',extended_valid_elements:'a[href|target:_blank]'})`, 'removed-api'],
  ['valid_elements with ~ is TinyMCE 6+', `tinymce.init({selector:'#t',license_key:'gpl',extended_valid_elements:'a[href|target~_blank]'})`, null],
  ['images_upload_handler method shorthand on TinyMCE 6+', `tinymce.init({selector:'#t',license_key:'gpl',images_upload_handler(blobInfo, progress){ return Promise.resolve('/x.png'); }})`, null],
  ['images_upload_handler method shorthand with callbacks', `tinymce.init({selector:'#t',license_key:'gpl',images_upload_handler(blobInfo, success, failure){ success('/x.png'); }})`, 'removed-api'],
  ['the tinyMCE alias is TinyMCE too', `const n = tinyMCE.editors.length;`, 'removed-api'],
  ['mentions getUsers exists again on TinyMCE 8', `editor.plugins.mentions.getUsers('a', (u) => u)`, null],
  ['spellchecker_select_languages is removed, not renamed', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinymcespellchecker'],spellchecker_select_languages:'en,de'})`, 'removed-option'],
  ['plugins array entry with spaces', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists link','table']})`, 'removed-option'],
  ['mode: exact with elements', `tinymce.init({mode:'exact',elements:'body',license_key:'gpl'})`, 'removed-option'],
  // Members that do not exist: an invented replacement for a removed API stays caught, and
  // other things a project calls `editor` stay quiet.
  ['unknown-api: an invented hop (R2 7 to 8 run)', `const u = editor.editorManager.documentBaseURI.getURI();`, 'unknown-api'],
  ['unknown-api: a misspelt method', `tinymce.activeEditor.selection.getNdoe();`, 'unknown-api'],
  ['unknown-api: editorRef.current is the editor', `editorRef.current.getContnet();`, 'unknown-api'],
  ['unknown-api: real chains are clean', `editor.ui.registry.addButton('x',{text:'x',onAction:()=>editor.insertContent('x')});\ntinymce.activeEditor.windowManager.alert('a');\neditor.options.get('height');\neditor.on('init',()=>{});\neditor.plugins.mentions.getUsers;\neditor.mode.set('readonly');\nconst b = editor.documentBaseURI.getURI();`, null],
  ['unknown-api: a Vue ref named editor', `const editor = ref(null);\neditor.value.getContent();`, null],
  ['unknown-api: a React ref named editor', `const editor = useRef(null);\neditor.current.getContent();`, null],
  ['unknown-api: another editor named editor', `const editor = new Quill('#q');\neditor.getSemanticHTML();`, null],
  ['unknown-api: import paths and strings are not chains', `import 'tinymce/tinymce.min.js';\nconst s = "tinymce.custom";`, null],
  ['unknown-api: a property the project adds', `editor.myState = {};\nconsole.log(editor.myState.count);`, null],
  ['unknown-api: not judged on TinyMCE 7', `editor.editorManager.documentBaseURI.getURI();`, null, { tinymceVersion: '7.9.3' }],
  // A file that configures two editors: each is checked, and one editor's key is not the other's.
  ['the second editor in a file is checked', `tinymce.init({selector:'#a',license_key:'gpl',plugins:'lists'});\n$('#b').tinymce({license_key:'gpl',plugins:'paste lists'});`, 'removed-plugin'],
  ['one editor\'s key does not license another', `tinymce.init({selector:'#a',license_key:'gpl',plugins:'lists'});\ntinymce.init({selector:'#b',plugins:'lists'});`, 'missing-license-key'],
  ['two clean editors are clean', `tinymce.init({selector:'#a',license_key:'gpl',plugins:'lists'});\ntinymce.init({selector:'#b',license_key:'gpl',plugins:'link'});`, null],
  // Upgrade mode: a TinyMCE 5 config judged as TinyMCE 8.
  ['upgrade: a v5 config gets its v8 worklist', `tinymce.init({selector:'#t',plugins:'paste lists',toolbar:'formatselect',fontsize_formats:'8pt 10pt'})`, 'renamed-option', { tinymceVersion: '5.10.9', upgrade: true }],
  ['upgrade: the missing key is part of the worklist', `tinymce.init({selector:'#t',plugins:'lists'})`, 'missing-license-key', { tinymceVersion: '6.8.6', upgrade: true }],
  ['upgrade: an unknown toolbar button is worth a look', `tinymce.init({selector:'#t',license_key:'gpl',toolbar:'bold notabutton'})`, ['warn', 'unknown-button'], { upgrade: true }],
  ['upgrade: a button the project registers is not unknown', `tinymce.init({selector:'#t',license_key:'gpl',toolbar:'bold kbnote',setup:(editor)=>{editor.ui.registry.addButton('kbnote',{text:'N',onAction(){}})}})`, null, { upgrade: true }],
  // Premium plugins that provide a button with a free plugin's name (checked in tinymce-premium source).
  ['advcode provides the code button', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['advcode'],toolbar:'code'})`, null],
  ['typography button without its plugin', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['lists'],toolbar:'typography'})`, 'button-without-plugin'],
  // Templates: either option satisfies the plugin; only `advtemplate_list` data needs ids.
  ['advtemplate with a fixed advtemplate_templates list', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['advtemplate'],toolbar:'inserttemplate',advtemplate_templates:[{title:'Letters',items:[{title:'Offer',content:'<p>x</p>'}]}]})`, null],
  ['advtemplate with neither option', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['advtemplate'],toolbar:'inserttemplate'})`, 'missing-required-option'],
  ['advtemplate_list data without ids', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['advtemplate'],toolbar:'inserttemplate',advtemplate_list:async()=>[{title:'Contracts',items:[{id:'nda',title:'NDA',content:'<p>x</p>'}]}]})`, ['warn', 'template-without-id']],
  ['advtemplate_list data from a variable is not judged', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['advtemplate'],toolbar:'inserttemplate',advtemplate_list:()=>fetch('/templates').then((r)=>r.json())})`, null],
  // autoresize ignores height; CSS inside a string is not the option.
  ['autoresize with height', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['autoresize'],height:600})`, ['warn', 'autoresize-height-ignored']],
  ['autoresize with height in content_style only', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['autoresize'],content_style:'body { height: 100% }'})`, null],
  ['autoresize with height on TinyMCE 5', `tinymce.init({selector:'#t',plugins:['autoresize'],height:600})`, null, { tinymceVersion: '5.10.9' }],
  // Hybrid: self-hosted editor, premium plugins from Tiny Cloud. The license-key page lists both keys.
  ['hybrid: plugins.min.js with a license key', `<script src="/tinymce/tinymce.min.js"></script>\n<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/plugins.min.js" referrerpolicy="origin"></script>\n<script>tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['lists','powerpaste']})</script>`, null],
  ['hybrid: per-plugin URLs in external_plugins with a licenseKey prop', `<script setup lang="ts">\nimport Editor from '@tinymce/tinymce-vue';\nimport 'tinymce/tinymce';\nconst apiKey = import.meta.env.VITE_TINYMCE_API_KEY;\nconst licenseKey = import.meta.env.VITE_TINYMCE_LICENSE_KEY;\nconst cloud = (name: string) => 'https://cdn.tiny.cloud/1/' + apiKey + '/tinymce/8/plugins/' + name + '/plugin.min.js';\nconst init = { plugins: ['lists', 'advcode'], external_plugins: { advcode: cloud('advcode') }, toolbar: 'bullist code' };\n</script>\n<template><Editor :init="init" :license-key="licenseKey" /></template>`, null],
  ['hybrid: no license key', `<script src="/tinymce/tinymce.min.js"></script>\n<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/plugins.min.js"></script>\n<script>tinymce.init({selector:'#t',plugins:['lists','powerpaste']})</script>`, ['warn', 'missing-license-key']],
  ['hybrid with a wrapper that has no self-hosted source loads unkeyed Tiny Cloud', `<Editor licenseKey="T8LK:x" init={{plugins:['powerpaste']}} />`, 'unkeyed-cloud', { related: '<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/plugins.min.js"></script>' }],
  // Export to PDF/Word and Import from Word on Tiny Cloud need a JWT; a self-hosted service does not.
  ['Tiny Cloud exportpdf without a token provider', `<Editor apiKey="abc123def456" init={{plugins:['exportpdf'],toolbar:'exportpdf'}} />`, ['warn', 'missing-token-provider']],
  ['Tiny Cloud importword without a token provider', `<Editor apiKey="abc123def456" init={{plugins:['importword'],toolbar:'importword'}} />`, ['warn', 'missing-token-provider']],
  ['Tiny Cloud exportword with a token provider', `<Editor apiKey="abc123def456" init={{plugins:['exportword'],toolbar:'exportword',exportword_token_provider:()=>fetch('/jwt').then((r)=>r.json())}} />`, null],
  ['exportpdf against a self-hosted service', `<Editor apiKey="abc123def456" init={{plugins:['exportpdf'],toolbar:'exportpdf',exportpdf_service_url:'https://convert.example.com/'}} />`, null],
  ['hybrid exportpdf without a token provider', `<script src="/tinymce/tinymce.min.js"></script>\n<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/plugins.min.js"></script>\n<script>tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['exportpdf'],toolbar:'exportpdf'})</script>`, ['warn', 'missing-token-provider']],
  // TinyMCE AI: service URL, token signing and permissions, version floor, demo service, toolbar.
  ['self-hosted tinymceai, commercial key, no service URL', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinymceai'],toolbar:'tinymceai-chat',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())})`, 'ai-service-url-missing'],
  ['self-hosted tinymceai on a trial opt-in, no service URL', `tinymce.init({selector:'#t',license_key:'ONLINE+T8LK:x',online_license_services_opt_in:true,plugins:['tinymceai'],toolbar:'tinymceai-chat',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())})`, ['warn', 'ai-service-url-missing']],
  ['Tiny Cloud tinymceai needs no service URL', `<Editor apiKey="abc123def456" init={{plugins:['tinymceai'],toolbar:'tinymceai-chat',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())}} />`, null],
  ['service URL with an API path', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinymceai'],toolbar:'tinymceai-chat',tinymceai_service_url:'https://ai.example.com/v1',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())})`, ['warn', 'ai-service-url-path']],
  ['self-hosted tinymceai on TinyMCE 8.6', `tinymce.init({selector:'#t',license_key:'T8LK:x',plugins:['tinymceai'],toolbar:'tinymceai-chat',tinymceai_service_url:'https://tinymceai.api.tiny.cloud',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())})`, 'ai-version-too-old', { tinymceVersion: '8.6.0' }],
  ['ai:admin in a token endpoint', `const payload = { aud: key, sub: id, auth: { ai: { permissions: ['ai:admin'] } } };`, ['warn', 'ai-admin-permission']],
  ['HS256 token for Tiny Cloud AI', `jwt.sign(payload, secret, { algorithm: 'HS256' });`, ['warn', 'ai-jwt-hs256-cloud'], { related: `<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/tinymce.min.js"></script>\n<script>tinymce.init({selector:'#t',plugins:['tinymceai']})</script>` }],
  ['HS256 token for an on-premises AI service', `jwt.sign(payload, secret, { algorithm: 'HS256' });`, null, { related: `<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/tinymce.min.js"></script>\n<script>tinymce.init({selector:'#t',plugins:['tinymceai'],tinymceai_service_url:'https://ai.example.com'})</script>` }],
  ['demo identity service with a placeholder key', `tinymce.init({selector:'#t',plugins:['tinymceai'],toolbar:'tinymceai-chat',tinymceai_token_provider:()=>fetch('https://demo.api.tiny.cloud/1/YOUR_API_KEY/jwt/tinymceai').then((r)=>r.text()).then((token)=>({token}))})`, 'placeholder-api-key', { related: '<script src="https://cdn.tiny.cloud/1/abc123def456/tinymce/8/tinymce.min.js"></script>' }],
  ['custom toolbar without AI buttons, menu bar shown', `<Editor apiKey="abc123def456" init={{plugins:['tinymceai'],toolbar:'bold italic',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())}} />`, ['warn', 'ai-buttons-hidden']],
  ['custom toolbar without AI buttons, no menu bar', `<Editor apiKey="abc123def456" init={{plugins:['tinymceai'],menubar:false,toolbar:'bold italic',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())}} />`, 'ai-buttons-hidden'],
  ['an individual AI quick action surfaces AI', `<Editor apiKey="abc123def456" init={{plugins:['tinymceai'],menubar:false,toolbar:'bold ai-quickactions-translate',tinymceai_token_provider:()=>fetch('/t').then((r)=>r.json())}} />`, null],
  // A trial key only works on a fully self-hosted editor; some plugins need another plugin.
  ['trial key on a Tiny Cloud editor', `<Editor apiKey="abc123def456" licenseKey="ONLINE+T8LK:eyJh.eyJi.c2ln" init={{plugins:['lists']}} />`, 'online-plus-not-self-hosted'],
  ['advlist without lists', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['advlist'],toolbar:'bullist'})`, ['warn', 'plugin-requires']],
  ['mediaembed with media', `<Editor apiKey="abc123def456" init={{plugins:['media','mediaembed'],toolbar:'media'}} />`, null],
  // The comment author options gave way to the User Lookup API in TinyMCE 8.
  ['tinycomments_author is deprecated', `<Editor apiKey="abc123def456" init={{plugins:['tinycomments'],toolbar:'addcomment',tinycomments_mode:'embedded',tinycomments_author:'pat'}} />`, ['warn', 'deprecated-option']],
  ['user_id and fetch_users are fine', `<Editor apiKey="abc123def456" init={{plugins:['tinycomments'],toolbar:'addcomment',tinycomments_mode:'embedded',user_id:'pat',fetch_users:(ids)=>Promise.resolve(ids.map((id)=>({id,name:id})))}} />`, null],
  // Quoted option keys (JSON-style, or a config rendered by a script) are the same options.
  ['quoted keys: removed plugin', `tinymce.init({"selector":'#t',"license_key":'gpl',"plugins":['paste']})`, 'removed-plugin'],
  ['quoted keys: button without its plugin', `tinymce.init({'selector':'#t','license_key':'gpl','plugins':['lists'],'toolbar':'a11ycheck'})`, 'button-without-plugin'],
  ['quoted keys: renamed button on an upgrade', `tinymce.init({"selector":'#t',"license_key":'gpl',"plugins":['lists'],"toolbar":'styleselect'})`, 'renamed-button'],
  ['quoted keys: a known-good config stays clean', `tinymce.init({"selector":'#t',"license_key":'gpl',"plugins":['lists','link'],"toolbar":'bullist link'})`, null],
  // The shape configuration.md's snapshot recipe writes ("Configs assembled at runtime").
  ['runtime-config snapshot: removed plugin and renamed button', `tinymce.init({ "selector": "#notes", "license_key": "gpl", "plugins": ["paste", "lists"], "toolbar": "styleselect bullist", "setup": async () => ({}) });`, 'removed-plugin'],
  ['runtime-config snapshot: a required option given as a stub counts', `tinymce.init({ "selector": "#notes", "plugins": ["tinycomments"], "toolbar": "addcomment", "tinycomments_mode": "callback", "tinycomments_create": async () => ({}), "tinycomments_reply": async () => ({}), "tinycomments_edit_comment": async () => ({}), "tinycomments_delete": async () => ({}), "tinycomments_delete_all": async () => ({}), "tinycomments_delete_comment": async () => ({}), "tinycomments_lookup": async () => ({}) });`, null, { related: CLOUD }],
  ['a quoted string in a ternary is not a key', `const t = wide ? 'plugins' : 'x';\ntinymce.init({selector:'#t',license_key:'gpl',plugins:['lists'],toolbar:'bullist'})`, null],
  // A premium plugin shown in a context toolbar or by its own default context toolbar is surfaced.
  ['editimage surfaces through its own context toolbar', `<Editor apiKey="abc123def456" init={{plugins:['image','editimage'],toolbar:'image'}} />`, null],
  ['editimage with its context toolbar turned off', `<Editor apiKey="abc123def456" init={{plugins:['image','editimage'],toolbar:'image',editimage_toolbar:false}} />`, ['warn', 'plugin-not-surfaced']],
  ['a premium button in a quick toolbar is surfaced', `<Editor apiKey="abc123def456" init={{plugins:['quickbars','casechange'],toolbar:'bold',quickbars_selection_toolbar:'bold casechange'}} />`, null],
  // A variable or comparison named like a prop is not the prop.
  ['a variable named apiKey is not the apiKey prop', `import { Editor } from '@tinymce/tinymce-react';\nimport 'tinymce/tinymce';\nconst apiKey = 'abc';\nif (apiKey === '') throw new Error('x');\n<Editor licenseKey="gpl" init={{plugins:['lists']}} />`, null],
  // A TypeScript type argument is not a wrapper tag (team testing: `new WeakMap<Editor, …>` read as <Editor>).
  ['a TypeScript type argument is not the Editor tag', `import type { Editor } from 'tinymce';\nconst styles = new WeakMap<Editor, HTMLStyleElement>();\nconst ref = useRef<Editor | null>(null);\nexport const get = (e: Editor) => styles.get(e);`, null],
  // A plugin list spread from variables (team testing: \`...premiumPlugins\` reported as an unknown plugin).
  ['a spread plugin list defined in the file is checked', `const base = ['lists'];\nconst extra = ['notaplugin'];\ntinymce.init({selector:'#t',license_key:'gpl',plugins:[...base, ...extra],toolbar:'bullist'})`, 'unknown-plugin'],
  ['a spread plugin list of real plugins is clean', `const base = ['lists'];\nconst extra = ['link'];\n<Editor apiKey="abc123def456" init={{plugins:[...base, ...extra],toolbar:'bullist link'}} />`, null],
  ['a spread from another module is a warning', `import { extra } from './plugins';\ntinymce.init({selector:'#t',license_key:'gpl',plugins:['lists', ...extra],toolbar:'bullist'})`, ['warn', 'unverifiable-plugins']],
  ['a spread from a call or a property is a warning', `const getExtra = () => ['hr'];\nconst cfg = { more: ['toc'] };\ntinymce.init({selector:'#t',license_key:'gpl',plugins:['lists', ...getExtra(), ...cfg.more],toolbar:'bullist'})`, ['warn', 'unverifiable-plugins']],
  ['a spread of an inline array is checked', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists', ...['hr']],toolbar:'bullist'})`, 'removed-plugin'],
  // Plugins that only work in classic mode, in an inline editor (team testing: the toolbar rendered empty).
  ['inline: true with a classic-only plugin', `tinymce.init({selector:'#t',inline:true,license_key:'T8LK:x',plugins:['lists','tinycomments'],toolbar:'bullist addcomment',tinycomments_mode:'embedded'})`, 'classic-only-plugin'],
  ['React inline prop with a classic-only plugin', `<Editor apiKey="abc123def456" onInit={(evt, editor) => (ref.current = editor)} inline init={{plugins:['lists','fullscreen'],toolbar:'bullist fullscreen'}} />`, 'classic-only-plugin'],
  ['Vue :inline="true" with TinyMCE AI', `<editor api-key="abc123def456" :inline="true" :init="{plugins:'lists tinymceai',toolbar:'bullist tinymceai-chat',tinymceai_token_provider:getToken}" />`, 'classic-only-plugin'],
  ['inline={false} is classic mode', `<Editor apiKey="abc123def456" inline={false} init={{plugins:['lists','fullscreen'],toolbar:'bullist fullscreen'}} />`, null],
  ['a classic editor with fullscreen is clean', `tinymce.init({selector:'#t',license_key:'gpl',plugins:['fullscreen'],toolbar:'fullscreen'})`, null],
  ['the word inline in page text is not the prop', `<Editor apiKey="abc123def456" init={{plugins:['fullscreen'],toolbar:'fullscreen'}} />\n<p className="hint"> inline editing is coming </p>`, null],
];
// A call's arguments in a spread are never read as plugin names, nested calls included.
{
  const args = validate(`tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists', ...getPlugins('premium'), ...pick(base(), 'x', ')')],toolbar:'bullist'})`, 'edge:spread-args');
  const unknown = args.filter((f) => f.rule === 'unknown-plugin');
  const warned = args.some((f) => f.rule === 'unverifiable-plugins' && f.level === 'warn');
  unknown.length ? bad(`a spread call's argument was reported as a plugin: ${unknown.map((f) => f.message).join('; ')}`)
    : warned ? ok('a spread call\'s arguments are not read as plugins, and the call is reported as not checked')
    : bad('a spread call was not reported as not checked');
}
// A spread's variable name is never reported as a plugin.
{
  const names = validate(`import { extra } from './plugins';\ntinymce.init({selector:'#t',license_key:'gpl',plugins:[...base, ...extra]})`, 'edge:spread-names')
    .filter((f) => f.rule === 'unknown-plugin');
  names.length ? bad(`a spread's variable name was reported as a plugin: ${names.map((f) => f.message).join('; ')}`) : ok('a spread\'s variable name is never reported as an unknown plugin');
}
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
// An install shared between agents is reached through a symlink; the CLI must still run.
const viaLink = (file) => {
  const link = join(tmp, 'linked-skill');
  if (!existsSync(link)) symlinkSync(skillDir, link, 'dir');
  try { return { code: 0, out: execFileSync('node', [join(link, 'scripts', 'validate-config.mjs'), file], { encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: e.stdout ?? '' }; }
};
try {
  // Upgrade mode on the command line: --from, the grouped worklist, the licence change, and the
  // defaults that changed on the way.
  {
    const up = mkdtempSync(join(tmpdir(), 'tinymce-upgrade-'));
    writeFileSync(join(up, 'package.json'), JSON.stringify({ dependencies: { tinymce: '^6.8.6' } }));
    writeFileSync(join(up, 'editor.js'), `tinymce.init({selector:'#t',plugins:'lists',toolbar:'styleselect',textpattern_patterns:[]});`);
    const run = (...a) => { try { return { code: 0, out: execFileSync('node', [join(skillDir, 'scripts', 'validate-config.mjs'), ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { code: e.status, out: e.stdout ?? '' }; } };
    const r = run('--upgrade', join(up, 'editor.js'));
    /Upgrade from TinyMCE 6 to 8/.test(r.out) && /── Already ignored on TinyMCE 6 \(changed in 6\.0\) ──/.test(r.out) && /── License: decide this first ──/.test(r.out) && /license-terms/.test(r.out) && /changed-defaults/.test(r.out) && r.code === 1
      ? ok('CLI --upgrade: grouped worklist, licence change and defaults from package.json') : bad(`CLI --upgrade output unexpected:\n${r.out}`);
    const json = JSON.parse(run('--upgrade', '--from', '5', '--json', join(up, 'editor.js')).out);
    json.upgrade?.from === 5 && json.findings.some((f) => f.rule === 'license-terms' && /LGPL/.test(f.message))
      ? ok('CLI --upgrade --from 5 overrides the detected version') : bad('CLI --from 5 was not applied');
    run('--upgrade', '--from', '9', join(up, 'editor.js')).code === 2 ? ok('CLI --from rejects a version outside 5–7') : bad('CLI --from 9 should be a usage error');
    rmSync(up, { recursive: true, force: true });
  }

  writeFileSync(join(tmp, 'index.html'), CLOUD);
  writeFileSync(join(tmp, 'main.js'), `tinymce.init({selector:'#t',plugins:['lists']});`);
  cli(join(tmp, 'main.js')) === 1 ? ok('CLI: main.js alone reports the missing key') : bad('CLI: main.js alone should fail');
  cli(join(tmp, 'main.js'), join(tmp, 'index.html')) === 0 ? ok('CLI: main.js with index.html is clean') : bad('CLI: main.js with index.html should pass');
  // A custom plugin in its own file, after a file whose string holds an unclosed `<!--`.
  writeFileSync(join(tmp, 'app.js'), `tinymce.init({selector:'#t',license_key:'gpl',plugins:'lists wordclean snippets'});`);
  writeFileSync(join(tmp, 'wordclean.js'), `var MARKER = '<!--[if !supportLists]';\ntinymce.PluginManager.add('wordclean', function () {});`);
  writeFileSync(join(tmp, 'snippets.js'), `tinymce.PluginManager.add('snippets', function () {});\nvar END = '<![endif]-->';`);
  cli(join(tmp, 'app.js'), join(tmp, 'wordclean.js'), join(tmp, 'snippets.js')) === 0
    ? ok('CLI: custom plugins in separate files are recognised')
    : bad('CLI: custom plugins registered in separate files should pass');
  const linked = viaLink(join(tmp, 'main.js'));
  linked.code === 1 && /missing-license-key/.test(linked.out)
    ? ok('CLI: runs through a symlinked install')
    : bad(`CLI through a symlinked install exited ${linked.code} with ${linked.out.length} bytes of output`);
  // Text output names the file each finding is about.
  const text = (() => { try { return execFileSync('node', [join(skillDir, 'scripts', 'validate-config.mjs'), join(tmp, 'main.js'), join(tmp, 'app.js')], { encoding: 'utf8', cwd: tmp }); } catch (e) { return e.stdout ?? ''; } })();
  /unknown-plugin {2}app\.js:\d+\n/.test(text) && /default-toolbar {2}main\.js:\d+\n/.test(text)
    ? ok('CLI: text output names the file on each finding')
    : bad('CLI: text output does not name the file on each finding');
  // Angular component with a separate template: the class defines `init`, the template binds it.
  writeFileSync(join(tmp, 'lesson-editor.ts'), `import { EditorComponent } from '@tinymce/tinymce-angular';\n@Component({ templateUrl: './lesson-editor.html' })\nexport class LessonEditor {\n  protected readonly init: EditorComponent['init'] = {\n    plugins: ['lists', 'paste'],\n    toolbar: 'bullist'\n  };\n}`);
  writeFileSync(join(tmp, 'lesson-editor.html'), `<editor apiKey="abc123def456" [init]="init"></editor>`);
  const ng = JSON.parse((() => { try { return execFileSync('node', [join(skillDir, 'scripts', 'validate-config.mjs'), '--json', join(tmp, 'lesson-editor.ts'), join(tmp, 'lesson-editor.html')], { encoding: 'utf8' }); } catch (e) { return e.stdout; } })());
  ng.findings.some((f) => f.rule === 'removed-plugin' && f.file.endsWith('lesson-editor.ts')) && !ng.findings.some((f) => f.rule === 'unverifiable-config')
    ? ok('CLI: an Angular templateUrl component is checked through its class')
    : bad(`CLI: Angular templateUrl pair gave ${ng.findings.map((f) => f.rule).join(', ')}`);
  // A self-hosted copy older than the installed package.
  const proj = join(tmp, 'stale');
  for (const d of ['node_modules/tinymce', 'public/tinymce', 'src']) mkdirSync(join(proj, d), { recursive: true });
  writeFileSync(join(proj, 'package.json'), JSON.stringify({ dependencies: { tinymce: '^8.10.1' } }));
  writeFileSync(join(proj, 'node_modules/tinymce/package.json'), JSON.stringify({ name: 'tinymce', version: '8.10.1' }));
  writeFileSync(join(proj, 'public/tinymce/tinymce.min.js'), '/**\n * TinyMCE version 5.10.9 (2023-11-15)\n */');
  writeFileSync(join(proj, 'src/App.jsx'), `import { Editor } from '@tinymce/tinymce-react';\n<Editor tinymceScriptSrc="/tinymce/tinymce.min.js" licenseKey="gpl" init={{plugins:['lists']}} />`);
  cli(join(proj, 'src/App.jsx')) === 1 ? ok('CLI: reports a served copy older than the installed version') : bad('CLI: a stale public/tinymce should fail');
  writeFileSync(join(proj, 'public/tinymce/tinymce.min.js'), '/**\n * TinyMCE version 8.10.1 (2026-10-28)\n */');
  cli(join(proj, 'src/App.jsx')) === 0 ? ok('CLI: a served copy that matches is clean') : bad('CLI: a matching public/tinymce should pass');
  writeFileSync(join(tmp, 'package.json'), JSON.stringify({ dependencies: { tinymce: '^7.9.0' } }));
  writeFileSync(join(tmp, 'v7.js'), `tinymce.init({selector:'#t',license_key:'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2'});`);
  cli(join(tmp, 'v7.js')) === 0 ? ok('CLI: reads the TinyMCE version from package.json') : bad('CLI: a TinyMCE 7 key on a TinyMCE 7 project should pass');
} finally { rmSync(tmp, { recursive: true, force: true }); }

// The runtime health check runs in the page. Evaluate it against editors shaped like
// TinyMCE 8 (no `tinymce.editors`, no `editor.settings`) and TinyMCE 5.
console.log('\nRuntime health check');
const healthSrc = readFileSync(join(skillDir, 'scripts', 'health-check.js'), 'utf8');
const runHealth = (tinymce, expected) => runInNewContext(healthSrc, { tinymce, console: { log() {}, error() {} }, ...(expected === undefined ? {} : { TINYMCE_EXPECTED_CONTENT: expected }) });
const v8Editor = (raw, registered = {}) => ({
  id: 'e1', initialized: true, mode: { get: () => 'design' }, plugins: Object.fromEntries((raw.plugins || []).map((p) => [p, {}])),
  options: {
    get: (n) => (n in raw ? raw[n] : registered[n]),
    isSet: (n) => n in raw,
  },
  getContent: () => '<p>x</p>',
});
// A rendered editor container with `buttons` toolbar buttons and the given height.
const dom = (buttons, height) => ({ offsetHeight: height, querySelector: () => null, querySelectorAll: () => Array.from({ length: buttons }, () => ({ getAttribute: () => 'B' })) });
const v8 = (ed) => ({ majorVersion: '8', minorVersion: '10.1', get: () => [ed], activeEditor: ed });
const health = [
  ['healthy TinyMCE 8 editor passes', v8(v8Editor({ plugins: ['lists', 'link'], license_key: 'gpl' }, { toolbar: true })), true],
  ['TinyMCE 8 premium plugin without its required option fails', v8(v8Editor({ plugins: ['tinycomments'], license_key: 'T8LK:x' })), false],
  ['TinyMCE 8 configured plugin that did not load fails', v8({ ...v8Editor({ plugins: ['lists', 'powerpaste'], license_key: 'gpl' }), plugins: { lists: {} } }), false],
  ['every editor is checked, not only the active one', (() => {
    const good = v8Editor({ plugins: ['lists'], license_key: 'gpl' });
    const second = { ...v8Editor({ plugins: ['lists', 'powerpaste'], license_key: 'gpl' }), id: 'e2', plugins: { lists: {} } };
    return { majorVersion: '8', minorVersion: '10.1', get: () => [good, second], activeEditor: good };
  })(), false],
  ['an editor the configuration makes read-only passes', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', readonly: true }), mode: { get: () => 'readonly' } }), true],
  ['a read-only editor nobody asked for fails', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl' }), mode: { get: () => 'readonly' } }), false],
  ['advtemplate with advtemplate_templates passes', v8(v8Editor({ plugins: ['advtemplate'], license_key: 'T8LK:x', advtemplate_templates: [] })), true],
  ['Angular Tiny Cloud editor (api_key and the wrapper\'s gpl license_key) passes', v8(v8Editor({ plugins: ['lists'], api_key: 'abc', license_key: 'gpl' })), true],
  ['both keys on a read-only editor fail', v8({ ...v8Editor({ plugins: ['lists'], api_key: 'abc', license_key: 'T8LK:x' }), mode: { get: () => 'readonly' } }), false],
  ['a configured toolbar that rendered no buttons fails', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: 'bold bullist' }), getContainer: () => dom(0, 300) }), false],
  ['a toolbar with buttons passes', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: 'bold bullist' }), getContainer: () => dom(2, 300), getContentAreaContainer: () => ({ offsetHeight: 200 }) }), true],
  ['an inline editor not focused yet is not judged on its toolbar', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: 'bold' }), inline: true, getContainer: () => dom(0, 0) }), true],
  // An inline editor attaches its toolbar container to the page on first focus (seen on TinyMCE 8.11.1).
  ['a focused inline editor whose toolbar has no buttons fails', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: 'bold' }), inline: true, getContainer: () => ({ ...dom(0, 0), isConnected: true }) }), false],
  ['a focused inline editor with buttons passes', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: 'bold' }), inline: true, getContainer: () => ({ ...dom(2, 0), isConnected: true }) }), true],
  ['an inline editor with a classic-only plugin fails', v8({ ...v8Editor({ plugins: ['lists', 'fullscreen'], license_key: 'gpl' }), inline: true }), false],
  ['a classic editor with fullscreen passes', v8(v8Editor({ plugins: ['lists', 'fullscreen'], license_key: 'gpl' })), true],
  ['toolbar: false renders no buttons and passes', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: false }), getContainer: () => dom(0, 300), getContentAreaContainer: () => ({ offsetHeight: 200 }) }), true],
  ['an editing area with no height fails', v8({ ...v8Editor({ plugins: ['autoresize'], license_key: 'gpl' }), getContainer: () => dom(3, 100), getContentAreaContainer: () => ({ offsetHeight: 0 }) }), false],
  // licensekeymanager registers as the license key manager, never in `editor.plugins`.
  ['hybrid with gpl: licensekeymanager added by plugins.min.js passes', v8({ ...v8Editor({ plugins: ['lists', 'powerpaste', 'licensekeymanager'], license_key: 'gpl' }), plugins: { lists: {}, powerpaste: {} } }), true],
  ['commercial key with licensekeymanager in plugins and an editable editor passes', v8({ ...v8Editor({ plugins: ['lists', 'licensekeymanager'], license_key: 'T8LK:x' }), plugins: { lists: {} } }), true],
  ['commercial key whose key manager did not load (editor disabled) fails', v8({ ...v8Editor({ plugins: ['lists', 'licensekeymanager'], license_key: 'T8LK:x', disabled: true }), plugins: { lists: {} }, mode: { get: () => 'readonly' } }), false],
  // Notifications the editor shows are read and explained.
  ['a license error notification fails, with its cause', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'T8LK:x' }), notificationManager: { getNotifications: () => [{ settings: { type: 'error', text: 'The editor is disabled because the TinyMCE license key could not be validated.' } }] } }), false],
  ['an info notification is not a problem', v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl' }), notificationManager: { getNotifications: () => [{ settings: { type: 'info', text: 'Handbook loaded' } }] } }), true],
  // TinyMCE AI and trial keys at runtime.
  ['self-hosted tinymceai with no service URL fails', v8(v8Editor({ plugins: ['tinymceai'], license_key: 'T8LK:x', tinymceai_token_provider: () => {} })), false],
  ['self-hosted tinymceai with the Tiny Cloud AI URL passes', v8(v8Editor({ plugins: ['tinymceai'], license_key: 'T8LK:x', tinymceai_token_provider: () => {}, tinymceai_service_url: 'https://tinymceai.api.tiny.cloud' })), true],
  ['trial key with the opt-in needs no service URL', v8(v8Editor({ plugins: ['tinymceai'], license_key: 'ONLINE+T8LK:x', online_license_services_opt_in: true, tinymceai_token_provider: () => {} })), true],
  ['trial key with an API key fails', v8(v8Editor({ plugins: ['lists'], license_key: 'ONLINE+T8LK:x', api_key: 'abc', online_license_services_opt_in: true })), false],
  // Content check: the editor's content against the expected HTML, by text and structure.
  ...(() => {
    const quill = '<h2>Refund&nbsp;policy</h2><p>See&nbsp;<a href="https://e.com/t" target="_blank">our&nbsp;terms</a> <b>now</b>.</p><ul><li>Items<ul><li>Unopened</li></ul></li></ul><p class="ql-align-center">Excluded</p>';
    const tiny = '<h2>Refund policy</h2>\n<p>See <a href="https://e.com/t" target="_blank" rel="noopener">our terms</a> <strong>now</strong>.</p>\n<ul>\n<li>Items\n<ul>\n<li>Unopened</li>\n</ul>\n</li>\n</ul>\n<p class="ql-align-center">Excluded</p>';
    const flat = '<h2>Refund policy</h2><p>See our terms <strong>now</strong>.</p><ul><li>Items</li><li>Unopened</li></ul><p>Excluded</p>';
    const withContent = (html) => v8({ ...v8Editor({ plugins: ['lists', 'link'], license_key: 'gpl' }), getContent: () => html });
    return [
      ['content that matches the expected HTML passes, however it is serialized', withContent(tiny), true, quill],
      ['content that lost a link, the nesting and the alignment fails', withContent(flat), false, quill],
      ['expected content keyed by editor id is compared', withContent(flat), false, { e1: quill }],
      ['expected content for an editor that does not exist fails', withContent(tiny), false, { e1: quill, sidebar: '<p>x</p>' }],
      ['no expected content: nothing is compared', withContent(flat), true],
    ];
  })(),
  ['TinyMCE 5 editor still passes', (() => {
    const ed = { id: 'e1', initialized: true, mode: { get: () => 'design' }, plugins: { lists: {} }, settings: { plugins: 'lists' }, getContent: () => '' };
    return { majorVersion: '5', minorVersion: '10.9', editors: [ed], get: () => [ed], activeEditor: ed };
  })(), true],
];
for (const [name, tinymce, want, expected] of health) {
  const r = runHealth(tinymce, expected);
  r.ok === want ? ok(name) : bad(`${name}: expected ok=${want}, got ok=${r.ok} (${r.problems.join('; ')})`);
}

// The health check runs in the page without the catalogue, so its classic-only list is a copy.
{
  const listed = (healthSrc.match(/const classicOnly = \[([^\]]*)\]/)?.[1] ?? '').match(/[\w]+/g) ?? [];
  const catalogue = Object.keys(JSON.parse(readFileSync(join(skillDir, 'scripts', 'catalogue.json'), 'utf8')).classicOnly ?? {}).filter((k) => k !== '_source');
  listed.length && listed.slice().sort().join() === catalogue.slice().sort().join()
    ? ok('health-check.js lists the same classic-only plugins as catalogue.json')
    : bad(`health-check.js classicOnly (${listed.join(', ')}) differs from catalogue.json (${catalogue.join(', ')})`);
  const unfocused = runHealth(v8({ ...v8Editor({ plugins: ['lists'], license_key: 'gpl', toolbar: 'bold' }), inline: true, getContainer: () => dom(0, 0) }));
  /Inline editor not focused yet/.test(unfocused.notes.join()) ? ok('an unfocused inline editor gets a note that its toolbar was not checked') : bad(`unfocused inline editor notes: ${unfocused.notes.join('; ')}`);
}

// A premium plugin the API key does not unlock: Tiny Cloud serves a stand-in with `isStub`, which
// registers none of the plugin's options (seen with an invalid key on TinyMCE 8.11.1). Its options
// are in the configuration, so the report must name the key, not a missing option.
{
  const stubbed = v8({ ...v8Editor({ plugins: ['lists', 'tinymceai'], license_key: 'gpl' }), plugins: { lists: {}, tinymceai: { isStub: true } } });
  const r = runHealth(stubbed);
  !r.ok && /Stand-in only.*tinymceai/.test(r.problems.join()) && !/required option/.test(r.problems.join())
    ? ok('a stand-in premium plugin is reported as the key not unlocking it, not as a missing option')
    : bad(`stand-in plugin: ${r.problems.join('; ')}`);
  const real = runHealth(v8({ ...v8Editor({ plugins: ['tinymceai'], license_key: 'T8LK:x' }), plugins: { tinymceai: {} } }));
  /required option: tinymceai/.test(real.problems.join()) && !/Stand-in/.test(real.problems.join())
    ? ok('the real plugin without its option is still reported as a missing option')
    : bad(`real plugin without option: ${real.problems.join('; ')}`);
}

// Toolbar buttons pushed behind the "More" (…) button are named in a note, not a problem.
// `shown` are the buttons in the main toolbar; `drawer` sit inside a sliding drawer.
{
  const btn = (name, inDrawer) => ({ getAttribute: (a) => (a === 'data-mce-name' ? name : name), closest: (s) => (inDrawer && s === '.tox-toolbar__overflow' ? {} : null) });
  const toolbarDom = (shown, drawer = [], more = true) => ({
    offsetHeight: 300, offsetWidth: 420,
    querySelector: (s) => (more && s === '[data-mce-name="overflow-button"]' ? btn('overflow-button') : null),
    querySelectorAll: () => [...shown.map((n) => btn(n)), ...(more ? [btn('overflow-button')] : []), ...drawer.map((n) => btn(n, true))],
  });
  const registry = (names) => ({ registry: { getAll: () => ({ buttons: Object.fromEntries(names.map((n) => [n, {}])) }) } });
  const toolbarEditor = (toolbar, dom, plugins = ['lists', 'link']) => v8({
    ...v8Editor({ plugins, license_key: 'gpl', toolbar }),
    getContainer: () => dom, getContentAreaContainer: () => ({ offsetHeight: 200 }),
    ui: registry(['bold', 'italic', 'bullist', 'link', 'tinymceai-review', 'tinymceai-quickactions']),
  });
  const cases = [
    ['buttons behind More are named, and the editor still passes', toolbarEditor('bold italic | bullist | link', toolbarDom(['bold', 'italic'])),
      (r) => r.ok && r.editors[0].toolbarHidden.join() === 'bullist,link' && /only behind the More/.test(r.notes.join())],
    ['a sliding drawer counts as hidden', toolbarEditor('bold italic | link', toolbarDom(['bold', 'italic'], ['link'])),
      (r) => r.editors[0].toolbarHidden.join() === 'link'],
    ['identifiers that are not registered buttons are not reported as hidden', toolbarEditor('bold | notabutton', toolbarDom(['bold'])),
      (r) => r.editors[0].toolbarHidden.length === 0 && !/More/.test(r.notes.join())],
    ['every AI button behind More is called out', toolbarEditor('bold | tinymceai-review tinymceai-quickactions', toolbarDom(['bold'])),
      (r) => /every AI button/.test(r.notes.join())],
    ['no More button: nothing is hidden', toolbarEditor('bold italic | link', toolbarDom(['bold', 'italic', 'link'], [], false)),
      (r) => r.editors[0].toolbarHidden.length === 0],
    ['toolbar groups given as objects are read', toolbarEditor([{ name: 'a', items: ['bold'] }, { name: 'b', items: ['link'] }], toolbarDom(['bold'])),
      (r) => r.editors[0].toolbarHidden.join() === 'link'],
  ];
  for (const [name, tinymce, check] of cases) {
    const r = runHealth(tinymce);
    check(r) ? ok(name) : bad(`${name}: got hidden=${JSON.stringify(r.editors[0]?.toolbarHidden)}, notes=${r.notes.join(' | ')}`);
  }

  // Markup as TinyMCE renders it (checked on 5.10.9, 6.8.6, 7.9.3 and 8.11.1): a split button is
  // a wrapper around two parts on 5–7 and a main button plus a chevron on 8; 5 and 6 name no buttons.
  const el = ({ name = null, label = '', cls = [], split = false, drawer = false } = {}) => ({
    getAttribute: (a) => (a === 'data-mce-name' ? name : a === 'aria-label' ? label : null),
    classList: { contains: (c) => cls.includes(c) },
    closest: (s) => ((s === '.tox-split-button' && split) || (s === '.tox-toolbar__overflow' && drawer) ? {} : null),
  });
  const realDom = (els) => ({ offsetHeight: 300, offsetWidth: 420,
    querySelector: (s) => els.find((b) => s === '[data-mce-name="overflow-button"]' && b.getAttribute('data-mce-name') === 'overflow-button') ?? null,
    querySelectorAll: () => els });
  const v5Split = (label, drawer) => [el({ label, cls: ['tox-split-button'], split: true, drawer }), el({ cls: ['tox-tbtn'], split: true, drawer }), el({ cls: ['tox-tbtn', 'tox-split-button__chevron'], split: true, drawer })];
  const v5Dom = [el({ label: 'Bold', cls: ['tox-tbtn'] }), ...v5Split('Text color'), el({ label: 'More...', cls: ['tox-tbtn'] }), el({ label: 'Link', cls: ['tox-tbtn'], drawer: true })];
  const v8Dom = [el({ name: 'bold', label: 'Bold', cls: ['tox-tbtn'] }), el({ name: 'forecolor', label: 'Text color', cls: ['tox-tbtn', 'tox-split-button__main'] }),
    el({ name: 'forecolor-chevron', label: 'Text color menu', cls: ['tox-tbtn', 'tox-split-button__chevron'] }), el({ name: 'overflow-button', label: 'Reveal or hide additional toolbar items', cls: ['tox-tbtn'] }),
    el({ name: 'link', label: 'Link', cls: ['tox-tbtn'], drawer: true })];
  const real = [
    ['TinyMCE 5: a split button counts once and More is not a button', toolbarEditor('bold forecolor | link', realDom(v5Dom)),
      (r) => r.editors[0].toolbarButtons.length === 3],
    ['TinyMCE 5: buttons behind More are reported as not measured, not as none', toolbarEditor('bold forecolor | link', realDom(v5Dom)),
      (r) => r.editors[0].toolbarHidden === null && /not measured/.test(r.notes.join())],
    ['TinyMCE 5: no More button, no note', toolbarEditor('bold forecolor', realDom([el({ label: 'Bold', cls: ['tox-tbtn'] }), ...v5Split('Text color')])),
      (r) => r.editors[0].toolbarHidden.length === 0 && !/More/.test(r.notes.join())],
    ['TinyMCE 8: the chevron is part of its split button', toolbarEditor('bold forecolor | link', realDom(v8Dom)),
      (r) => r.editors[0].toolbarButtons.length === 3 && r.editors[0].toolbarHidden.join() === 'link'],
  ];
  for (const [name, tinymce, check] of real) {
    const r = runHealth(tinymce);
    check(r) ? ok(name) : bad(`${name}: got buttons=${r.editors[0]?.toolbarButtons.length} hidden=${JSON.stringify(r.editors[0]?.toolbarHidden)}, notes=${r.notes.join(' | ')}`);
  }
}

// The headless runner needs a URL, and never installs Playwright: from a directory with none
// it must say so and exit 2 without opening anything.
{
  const runner = join(skillDir, 'scripts', 'health-check.mjs');
  const run = (cwd, ...a) => {
    try { return { code: 0, out: execFileSync('node', [runner, ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
    catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; }
  };
  const empty = mkdtempSync(join(tmpdir(), 'tinymce-skill-nopw-'));
  try {
    const noUrl = run(empty);
    noUrl.code === 2 && /usage:/.test(noUrl.out) ? ok('headless health check: no URL prints usage, exit 2') : bad(`headless health check without a URL: exit ${noUrl.code}`);
    const noPw = run(empty, 'http://localhost:9/');
    noPw.code === 2 && /Playwright is not installed/.test(noPw.out) ? ok('headless health check: no Playwright in the project, exit 2') : bad(`headless health check without Playwright: exit ${noPw.code} (${noPw.out.trim().split('\n')[0]})`);
    /--serve/.test(noPw.out) && /--playwright <dir>/.test(noPw.out) ? ok('headless health check: without Playwright it names --serve and --playwright') : bad('headless health check without Playwright does not offer --serve and --playwright');
    const elsewhere = run(empty, 'http://localhost:9/', '--playwright', empty);
    elsewhere.code === 2 && elsewhere.out.includes(`Playwright was not found in ${empty}`) ? ok('headless health check: --playwright resolves from the directory it names') : bad(`headless health check --playwright: exit ${elsewhere.code} (${elsewhere.out.trim().split('\n')[0]})`);
  } finally { rmSync(empty, { recursive: true, force: true }); }

  // --serve hands health-check.js to a browser tool: it serves that one file, nothing else.
  const { spawn } = await import('node:child_process');
  const { get } = await import('node:http');
  const fetchText = (u) => new Promise((res, rej) => get(u, (r) => { let b = ''; r.on('data', (d) => { b += d; }); r.on('end', () => res({ status: r.statusCode, body: b, cors: r.headers['access-control-allow-origin'] })); }).on('error', rej));
  const server = spawn('node', [runner, '--serve', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const at = await new Promise((res, rej) => {
      let out = '';
      server.stdout.on('data', (d) => { out += d; const m = out.match(/fetch\('([^']+)'\)/); if (m) res(m[1]); });
      server.on('exit', () => rej(new Error(out)));
      setTimeout(() => rej(new Error('no URL printed')), 5000);
    });
    const file = await fetchText(at);
    file.status === 200 && file.body === healthSrc && file.cors === '*' ? ok('headless health check --serve: serves health-check.js, readable from any page') : bad(`--serve returned ${file.status}`);
    const other = await fetchText(at.replace('/health-check.js', '/health-check.mjs'));
    other.status === 404 ? ok('headless health check --serve: serves no other file') : bad(`--serve served another path (${other.status})`);
  } catch (e) { bad(`headless health check --serve: ${e.message.split('\n')[0]}`); }
  finally { server.kill(); }
}

// Behavior that changed is reported only by an upgrade that crosses the release, and stylesheets
// and tests passed to --upgrade are checked for changed markup too.
{
  const dir = mkdtempSync(join(tmpdir(), 'tinymce-skill-changed-'));
  try {
    writeFileSync(join(dir, 'editor.css'), '.tox .tox-split-button { border: 0; }\n');
    writeFileSync(join(dir, 'editor.js'), "tinymce.init({selector:'#t',license_key:'gpl',plugins:['lists'],text_patterns:[{start:'#',format:'h1'}]});\n");
    const run = (...a) => { try { return execFileSync('node', [join(skillDir, 'scripts', 'validate-config.mjs'), '--json', ...a], { cwd: dir, encoding: 'utf8' }); } catch (e) { return e.stdout; } };
    const rules = (out) => JSON.parse(out).findings.map((f) => `${f.rule}@${f.file.split('/').pop()}`);
    const up = rules(run('--upgrade', '--from', '7', 'editor.css', 'editor.js'));
    const plain = rules(run('editor.css', 'editor.js'));
    up.includes('changed-api@editor.css') ? ok('--upgrade --from 7 reports the split-button markup change in a stylesheet') : bad(`changed-api not reported for editor.css: ${up.join(', ')}`);
    !up.includes('changed-option@editor.js') ? ok('a 7.0 change is not reported to an upgrade from 7') : bad('text_patterns (7.0) reported to an upgrade from 7');
    rules(run('--upgrade', '--from', '6', 'editor.js')).includes('changed-option@editor.js') ? ok('--upgrade --from 6 reports the text pattern trigger change') : bad('text_patterns change not reported from 6');
    !plain.some((r) => r.startsWith('changed-')) ? ok('changed behavior is quiet outside an upgrade') : bad(`changed-* reported outside an upgrade: ${plain.join(', ')}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ---- 4a. the upgrade catalogue is well-formed ----
// Every change the validator reports during an upgrade must say when it happened, what to do,
// and where the fact comes from, and every detection pattern must compile.
console.log('\nUpgrade catalogue');
{
  const cat = JSON.parse(readFileSync(join(skillDir, 'scripts', 'catalogue.json'), 'utf8'));
  const ch = cat.changes ?? {};
  let n = 0;
  for (const [list, need] of [['options', ['id', 'version', 'type', 'fix', 'source']], ['apis', ['id', 'version', 'type', 'detect', 'what', 'fix', 'source']], ['defaults', ['id', 'version', 'was', 'now', 'effect', 'source']]]) {
    for (const e of ch[list] ?? []) {
      n++;
      const missing = need.filter((k) => !e[k]);
      if (missing.length) bad(`changes.${list} ${e.id}: missing ${missing.join(', ')}`);
      if (!/^[5-8]\.\d+$/.test(e.version ?? '')) bad(`changes.${list} ${e.id}: version "${e.version}" is not major.minor`);
      if (e.type === 'renamed' && list !== 'apis' && !e.now) bad(`changes.${list} ${e.id}: renamed without \`now\``);
      if (e.detect) { try { new RegExp(e.detect); } catch (err) { bad(`changes.${list} ${e.id}: detect does not compile — ${err.message}`); } }
    }
  }
  // Every citation must be public: the tinymce repository, the tinymce-premium npm package's
  // CHANGELOG, or the documentation. No private repository paths or commit hashes.
  const internal = /tinymce-premium:|tinymce-docs modules|@[0-9a-f]{7,}\^?(?::|$)/;
  const sources = [];
  const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if ((k === 'source' || k === '_source') && typeof v === 'string') sources.push([o.id ?? k, v]); walk(v); } };
  walk(cat);
  const leaked = sources.filter(([, v]) => internal.test(v));
  leaked.length ? leaked.forEach(([id, v]) => bad(`catalogue source for ${id} cites a private path: ${v}`)) : ok(`${sources.length} catalogue sources cite public material`);
  n >= 100 ? ok(`${n} upgrade entries well-formed`) : bad(`only ${n} upgrade entries — the catalogue's changes section is missing or truncated`);
}

// ---- 4b. every JavaScript example in the skill parses ----
// An example that does not parse is copied into a project and breaks it. Each ```js block is
// written to a module and checked with `node --check`.
console.log('\nCode examples');
{
  const tmpJs = mkdtempSync(join(tmpdir(), 'tinymce-skill-js-'));
  let blocks = 0;
  try {
    for (const doc of [join(skillDir, 'SKILL.md'), ...readdirSync(join(skillDir, 'references')).map((f) => join(skillDir, 'references', f))]) {
      const md = readFileSync(doc, 'utf8');
      for (const [i, m] of [...md.matchAll(/```(?:js|javascript|mjs)\n([\s\S]*?)```/g)].entries()) {
        blocks++;
        const f = join(tmpJs, `${doc.split('/').pop()}-${i}.mjs`);
        writeFileSync(f, m[1]);
        try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
        catch (e) { bad(`${doc.split('/').pop()}: js example ${i + 1} does not parse — ${String(e.stderr).split('\n').find((l) => /Error/.test(l)) ?? ''}`); }
      }
    }
  } finally { rmSync(tmpJs, { recursive: true, force: true }); }
  ok(`${blocks} js examples checked`);
}

// ---- 4c. upgrades are in scope everywhere ----
// The skill covers upgrades from TinyMCE 5, 6 and 7. A leftover "out of scope" line in any
// file makes an agent refuse the job the skill exists to do.
for (const doc of [join(skillDir, 'SKILL.md'), join(root, 'README.md'), ...readdirSync(join(skillDir, 'references')).map((f) => join(skillDir, 'references', f))]) {
  const text = readFileSync(doc, 'utf8').replace(/\s+/g, ' ');
  if (/(?:upgrad\w*|cross-major)[^.]{0,80}out of scope|NOT for[^.]{0,80}upgrad/i.test(text)) {
    bad(`${doc.split('/').pop()} still says upgrades are out of scope`);
  }
}

// ---- 5. cross-references resolve ----
console.log('\nCross-references');
const docs = [skillFile, ...readdirSync(refDir).map((f) => join(refDir, f))];
const known = new Set(readdirSync(refDir));
for (const doc of docs) {
  const src = readFileSync(doc, 'utf8');
  for (const m of src.matchAll(/`(?:references\/)?([a-z-]+\.md)`/g)) {
    if (m[1] === 'index.md' || m[1] === 'sitemap.md') continue;   // docs-site files, not skill files
    if (!known.has(m[1])) bad(`${doc.split('/').pop()} points at missing ${m[1]}`);
  }
}
// The skill's text must not point into private source either.
for (const doc of docs) {
  const hit = readFileSync(doc, 'utf8').match(/tinymce-premium\/editor\/|plugins\/[a-z]+\/src\/|src\/main\/ts\/|tinymce-premium:[a-z]/);
  if (hit) bad(`${doc.split('/').pop()} points into private source: ${hit[0]}`);
}
// Every docs link carries the tracking parameters, and the rules agents follow are current.
{
  let r;
  try { r = { code: 0, out: execFileSync('node', [join(dirname(fileURLToPath(import.meta.url)), 'docs-tracking.mjs'), '--check'], { encoding: 'utf8' }) }; }
  catch (e) { r = { code: e.status, out: `${e.stdout}` }; }
  r.code === 0 ? ok('every docs link is tagged and the tracking rules are current') : bad(`docs tracking: ${r.out.trim().split('\n').slice(-1)[0]} (run node scripts/docs-tracking.mjs)`);
}
// Every script the skill tells the agent to run must ship inside the skill
// directory: an install copies only skills/tinymce/, never the repository root.
const scriptRefs = new Set();
for (const doc of docs) {
  for (const m of readFileSync(doc, 'utf8').matchAll(/scripts\/([a-z-]+\.(?:mjs|json|js))\b/g)) scriptRefs.add(m[1]);
}
for (const s of scriptRefs) {
  existsSync(join(skillDir, 'scripts', s))
    ? ok(`scripts/${s} ships with the skill`)
    : bad(`scripts/${s} is referenced by the skill but not inside skills/tinymce/scripts/`);
}
if (!failures) ok('all reference links resolve');

// Every skill's front matter must parse, or `npx skills add` skips the skill with a YAML error.
// An unquoted value cannot contain ": " or " #"; long text goes in a `>-` block.
console.log('\nSkill front matter');
for (const name of readdirSync(join(root, 'skills'))) {
  const file = join(root, 'skills', name, 'SKILL.md');
  if (!existsSync(file)) continue;
  const fm = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1];
  if (!fm) { bad(`skills/${name}/SKILL.md has no front matter`); continue; }
  const broken = fm.split('\n').filter((l) => {
    const m = /^\s*[\w-]+:\s+(.+)$/.exec(l);
    return m && !/^["'>|[{]/.test(m[1]) && /: |\s#/.test(m[1]);
  });
  const named = new RegExp(`^name: ${name}$`, 'm').test(fm) && /^description:/m.test(fm);
  broken.length ? bad(`skills/${name}/SKILL.md: unquoted front matter value with ": " or " #" (use a >- block): ${broken[0].slice(0, 60)}`)
    : named ? ok(`skills/${name}/SKILL.md front matter parses, with name and description`)
    : bad(`skills/${name}/SKILL.md front matter needs name: ${name} and a description`);
}

console.log(failures ? `\n✗ ${failures} failure(s)\n` : '\n✓ All self-tests passed\n');
process.exit(failures ? 1 : 0);
