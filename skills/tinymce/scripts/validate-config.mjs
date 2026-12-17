#!/usr/bin/env node
/**
 * Validate a TinyMCE configuration before claiming a setup works.
 *
 *   node <skill-dir>/scripts/validate-config.mjs <file> [<file>...]
 *   node <skill-dir>/scripts/validate-config.mjs --json <file>
 *   node <skill-dir>/scripts/validate-config.mjs --upgrade [--from 5|6|7] <file> [<file>...]
 *
 * <skill-dir> is the installed skill directory, for example .claude/skills/tinymce.
 * It ships inside the skill and needs only Node — no install and no network.
 *
 * Catches the failures that produce no error at runtime: a premium plugin
 * missing its required option, a toolbar button whose plugin is not loaded, a
 * credential placed where a framework wrapper will drop it, and the
 * conflicts that silently break image handling.
 *
 * This is a heuristic source scanner, not a JavaScript evaluator. It reads the
 * literal `plugins`, `toolbar`, and option keys it can see. Configs assembled
 * at runtime (spread objects, values from variables, conditional plugin lists)
 * are reported as UNVERIFIABLE rather than passed — absence of findings on such
 * a file is not evidence of correctness.
 *
 * With --upgrade, the files are judged as TinyMCE 8 and every finding is a step of
 * the upgrade: removed and renamed plugins, options, toolbar buttons, menu items and
 * APIs between the installed version (or --from) and 8, grouped by the release that
 * changed them, plus the defaults that changed on the way.
 *
 * Exit codes: 0 clean or warnings only, 1 errors found, 2 bad usage.
 */

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(readFileSync(join(here, 'catalogue.json'), 'utf8'));

const known = new Set([...cat.freePlugins, ...cat.premiumPlugins]);
const premium = new Set(cat.premiumPlugins);
const coreButtons = new Set(cat.coreToolbarButtons);

const AI_BUTTONS = ['tinymceai-chat', 'tinymceai-quickactions', 'tinymceai-review'];

/**
 * Each rule points at the entry in references/failure-modes.md that explains the
 * symptom and the fix, so an agent given exit 1 knows what failed and why.
 */
const FAILURE_MODE = {
  'missing-license-key': 'license-key-missing',
  'placeholder-license-key': 'license-key-placeholder',
  'placeholder-api-key': 'api-key-placeholder',
  'unkeyed-cloud': 'api-key-placeholder',
  'premium-on-gpl': 'premium-on-gpl-license',
  'credential-in-init': 'credential-in-wrapper-init',
  'v7-license-key': 'v7-license-key',
  'mixed-credentials': 'cloud-and-self-hosted-mixed',
  'removed-plugin': 'removed-identifier',
  'renamed-button': 'removed-identifier',
  'renamed-menu-item': 'removed-identifier',
  'deprecated-plugin': 'removed-identifier',
  'deprecated-button': 'removed-identifier',
  'unknown-plugin': 'removed-identifier',
  'missing-required-option': 'premium-required-option-missing',
  'placeholder-credential': 'premium-required-option-missing',
  'button-without-plugin': 'toolbar-button-without-plugin',
  'ai-buttons-hidden': 'ai-buttons-hidden',
  'plugin-conflict': 'plugin-conflict',
  'skin-disabled': 'bundled-skin-disabled',
  'content-css-disabled': 'bundled-skin-disabled',
  'stale-self-hosted-copy': 'stale-self-hosted-copy',
  'template-without-id': 'template-without-id',
  'autoresize-height-ignored': 'autoresize-height-ignored',
  'missing-token-provider': 'export-without-token',
  'ai-service-url-missing': 'tinymceai-service-url-missing',
  'ai-service-url-path': 'tinymceai-service-url-missing',
  'ai-version-too-old': 'tinymceai-service-url-missing',
  'ai-admin-permission': 'tinymceai-token',
  'ai-jwt-hs256-cloud': 'tinymceai-token',
  'online-plus-not-self-hosted': 'trial-key-on-cloud',
  'plugin-requires': 'plugin-dependency-missing',
  'unknown-api': 'invented-api',
  'classic-only-plugin': 'classic-only-plugin-inline',
};

/** License problems are the most frequent and most damaging failure, so they are reported first. */
const PRIORITY = ['missing-license-key', 'placeholder-license-key', 'placeholder-api-key', 'unkeyed-cloud', 'v7-license-key',
  'credential-in-init', 'mixed-credentials', 'premium-on-gpl'];
const rank = (f) => {
  const i = PRIORITY.indexOf(f.rule);
  return i !== -1 ? i : PRIORITY.length + { error: 0, warn: 1, info: 2 }[f.level];
};

const removed = cat.removedPlugins ?? {};
const renamed = cat.renamedToolbarButtons ?? {};
const renamedMenu = cat.renamedMenuItems ?? {};
const changes = cat.changes ?? { options: [], apis: [], defaults: [] };

/** The line of the first occurrence of `text` in `src`, for pointing at an API use. */
const lineOf = (src, text) => {
  const i = src.indexOf(text);
  return i < 0 ? null : src.slice(0, i).split('\n').length;
};
/**
 * Member chains that leave TinyMCE's public API, followed from the `tinymce` global or an editor
 * through `catalogue.apiSurface`: `editor.editorManager.documentBaseURI` fails at `documentBaseURI`,
 * because `EditorManager` has no such member. A chain stops, unjudged, wherever its type is not
 * known (a primitive, a function's result, a plugin's API), at private `_` members, and at names
 * the project assigns itself. A variable named `editor` that holds something else — `new Quill()`,
 * a framework ref, a Tiptap `useEditor()` — is skipped.
 */
const apiTypes = cat.apiSurface && Object.fromEntries(Object.entries(cat.apiSurface.types)
  .map(([t, ms]) => [t, Object.fromEntries(ms.split(' ').map((m) => [m.split(':')[0], m.split(':')[1] || '']))]));
const API_ROOTS = /(?<![\w$.\/@-])(window\.tinymce|tinymce|tinyMCE|editorRef\.current|activeEditor|editor|ed)((?:\??\.[A-Za-z_$][\w$]*)+)/g;
const distance = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
};
const unknownApis = (code, all, surface) => {
  const out = [];
  const seen = new Set();
  const assigned = new Set([...all.matchAll(/\.([A-Za-z_$][\w$]*)\s*(?:=(?![=>])|\?\?=|\|\|=)/g)].map((m) => m[1]));
  const otherThing = (name) => new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*(?::[^=;]+)?=\\s*(?:await\\s+)?(?:new\\s|ref\\(|shallowRef\\(|useRef\\(|reactive\\(|document\\.|\\$\\(|[\\w$.]*[cC]reate\\w*\\(|useEditor\\()`).test(all);
  for (const line of code.split('\n')) {
    for (const m of line.matchAll(API_ROOTS)) {
      // Inside a string on this line: an import path, a file name, an HTML attribute.
      const before = line.slice(0, m.index);
      if ([`'`, '"', '`'].some((q) => (before.split(q).length - 1) % 2 === 1)) continue;
      const root = m[1];
      const global = /tinymce$/i.test(root);
      if (!global && root !== 'editorRef.current' && otherThing(root)) continue;
      let type = global ? 'TinyMCE' : 'Editor';
      const segs = m[2].split(/\??\./).filter(Boolean);
      const path = [root];
      for (const seg of segs) {
        const members = surface[type];
        if (!members || seg.startsWith('_')) break;
        if (!(seg in members)) {
          if (assigned.has(seg)) break;
          const text = `${path.join('.')}.${seg}`;
          if (seen.has(text)) break;
          seen.add(text);
          const near = Object.keys(members).find((k) => k.toLowerCase() === seg.toLowerCase())
            ?? Object.keys(members).filter((k) => k.length > 3 && distance(k, seg) <= 2).sort((a, b) => distance(a, seg) - distance(b, seg))[0];
          // The member exists one step back up the chain: an extra hop, as in `editor.editorManager.documentBaseURI`.
          const shorter = path.length > 1 && surface[global ? 'TinyMCE' : 'Editor']?.[seg] !== undefined ? `${root}.${seg}` : null;
          out.push({ text, owner: type, member: seg, near, shorter });
          break;
        }
        type = members[seg];
        path.push(seg);
        if (!type) break;
      }
    }
  }
  return out;
};

/** Toolbar buttons and menu items the project registers itself. */
const customUi = (text) => new Set(
  [...text.matchAll(/\.(?:ui\.registry\.)?add(?:Button|ToggleButton|MenuButton|SplitButton|GroupToolbarButton|MenuItem|ToggleMenuItem|NestedMenuItem|ContextToolbar|ContextForm)\s*\(\s*(['"`])([\w-]+)\1/g)]
    .map((m) => m[2]));

/** Pull a `key: [...]` or `key: '...'` literal out of source, tolerating string concatenation. */
const extractValue = (src, key) => {
  const at = src.search(new RegExp(`\\b${key}\\s*:`));
  if (at === -1) return null;
  const rest = src.slice(at + src.slice(at).indexOf(':') + 1);
  const open = rest.match(/^\s*(\[|'|"|`)/);
  if (!open) return null;
  if (open[1] === '[') {
    const end = rest.indexOf(']');
    return end === -1 ? null : rest.slice(0, end);
  }
  // string, possibly + concatenated across lines
  const chunks = [...rest.slice(0, 4000).matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)];
  if (!chunks.length) return null;
  let out = chunks[0][2];
  let cursor = rest.indexOf(chunks[0][0]) + chunks[0][0].length;
  for (let i = 1; i < chunks.length; i++) {
    const between = rest.slice(cursor, rest.indexOf(chunks[i][0], cursor));
    if (!/^\s*\+\s*$/.test(between)) break;
    out += ' ' + chunks[i][2];
    cursor = rest.indexOf(chunks[i][0], cursor) + chunks[i][0].length;
  }
  return out;
};

/** An HTML attribute value, for the web component's `plugins="…"` / `toolbar="…"`. */
const extractAttr = (src, name) => src.match(new RegExp(`\\s${name}\\s*=\\s*(['"])([^'"]*)\\1`))?.[2] ?? null;

/** Strip line and block comments so commented plugin lists do not yield phantom identifiers. */
const blank = (m) => m.replace(/[^\n]/g, ' ');   // keep line numbers: blank a comment, keep its line breaks
/**
 * `"plugins": […]` and `'toolbar': '…'` are the same options as their unquoted forms (JSON-style
 * configs, and configs built by a script that quotes every key). Every check below looks for
 * `name:`, so unquote option keys first, keeping the length so line numbers stay right. Only a key
 * after `{` or `,` counts, so a quoted string in a ternary (`a ? 'x' : 'y'`) is left alone.
 */
const unquoteKeys = (s) => s.replace(/(^|[{,]\s*)(['"])([A-Za-z_$][\w$]*)\2(?=\s*:)/g, (m, pre, q, k) => `${pre} ${k} `);
const stripComments = (s) => unquoteKeys(s.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:'"`=\w])\/\/[^\n]*/g, '$1 ').replace(/<!--[\s\S]*?-->/g, blank));

/**
 * extractValue returns array *source* (still quoted) for `plugins: [...]`, but
 * already-unquoted content for `toolbar: '...'`. Handle both.
 */
const tokens = (raw) => {
  if (!raw) return [];
  const clean = stripComments(raw);
  const quoted = [...clean.matchAll(/['"`]([^'"`]+)['"`]/g)].map((m) => m[1]);
  // an array with no quoted entries (`[...a, ...b]`) still starts with its bracket
  const source = quoted.length ? quoted : [clean.replace(/^\s*\[/, '')];
  return source
    .flatMap((s) => s.split(/[\s,]+/))
    .map((s) => s.trim())
    .filter((s) => s && s !== '|' && !s.startsWith('...'));
};

/**
 * The index of the bracket that closes the one at `at`, or -1. Brackets of every kind are matched in
 * pairs, and quoted strings are skipped, so `fn(a(b), ')')` closes at its last `)`.
 */
const matchBracket = (s, at) => {
  const close = { '(': ')', '[': ']', '{': '}' };
  const stack = [];
  for (let i = at; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++;
    } else if (close[c]) {
      stack.push(close[c]);
    } else if (c === ')' || c === ']' || c === '}') {
      if (stack.pop() !== c) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
};

/**
 * The spreads of names in an array's source: `...name`, `...cfg.more`, `...getPlugins('premium')`,
 * `...lists[0]` and chains of these, each with where it starts and ends. A call's arguments are part
 * of its spread, so their strings are never read as plugin names. A spread of an inline array
 * (`...['hr']`) is not returned: its entries are read as plugins like any other.
 */
const spreadExprs = (raw) => {
  const s = raw ?? '';
  const out = [];
  const head = /\.\.\.\s*[A-Za-z_$][\w$]*/g;
  let m;
  while ((m = head.exec(s))) {
    let end = m.index + m[0].length;
    for (;;) {
      const rest = s.slice(end);
      const prop = rest.match(/^\s*\.\s*[A-Za-z_$][\w$]*/);
      if (prop) { end += prop[0].length; continue; }
      const open = rest.match(/^\s*[([]/);
      const close = open ? matchBracket(s, end + open[0].length - 1) : -1;
      if (close < 0) break;
      end = close + 1;
    }
    out.push({ start: m.index, end, expr: s.slice(m.index + 3, end).replace(/\s+/g, ' ').trim() });
    head.lastIndex = end;
  }
  return out;
};

/** The array's source with each spread of a name blanked out, keeping its length. */
const withoutSpreads = (raw) => {
  let s = raw ?? '';
  for (const { start, end } of spreadExprs(s)) s = s.slice(0, start) + ' '.repeat(end - start) + s.slice(end);
  return s;
};

/**
 * `plugins: [...freePlugins, ...premiumPlugins]`: each spread names a variable. Where that variable
 * is an array literal in the files passed (`const freePlugins = ['lists', …]`), its entries are the
 * plugins; otherwise its name is returned as unresolved, so the list is reported as partly unread
 * rather than its variable names as unknown plugins.
 */
const spreadPlugins = (raw, text) => {
  const found = [];
  const unresolved = [];
  for (const { expr } of spreadExprs(raw)) {
    const name = /^[A-Za-z_$][\w$]*$/.test(expr) ? expr : null;
    const def = name && text.match(new RegExp(`\\b(?:const|let|var)\\s+${name.replace(/\$/g, '\\$')}\\b[^=\\n]*=\\s*\\[([^\\]]*)\\]`));
    if (def) found.push(...tokens(def[1]));
    else unresolved.push(expr);
  }
  return { found, unresolved };
};

/**
 * The editor is inline: `inline: true` in the options, or the wrapper's `inline` prop or attribute
 * (`<Editor inline …>`, `inline={true}`, `:inline="true"`, `[inline]="true"`). `inline={false}` is not.
 * Each wrapper tag is read up to its closing `>`, skipping `>` inside `{…}` and quotes.
 */
const isInline = (code) => {
  if (/\binline\s*:\s*true\b/.test(code)) return true;
  for (const m of code.matchAll(/(?<![\w$.])<(?:Editor|editor|tinymce-editor)(?=[\s/>])/g)) {
    let depth = 0, quote = null, end = m.index + 1;
    for (; end < code.length && end - m.index < 4000; end++) {
      const c = code[end];
      if (quote) { if (c === quote) quote = null; continue; }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth <= 0) break;
    }
    const tag = code.slice(m.index, end + 1);
    if (/(?:^|\s)(?::|\[)?inline\]?(?:\s*=\s*(?:\{\s*true\s*\}|"\s*true\s*"|'true'|"inline"))?(?=[\s/>])/.test(tag)) return true;
  }
  return false;
};

/**
 * A credential value that is a stand-in rather than a key. TinyMCE treats any
 * such string as an invalid key, so the editor goes read-only exactly as if the
 * key were missing — but it looks configured, which is worse.
 */
const PLACEHOLDER = new RegExp('^(?:' + [
  '', '\\s+', '<[^>]*>', '\\{\\{?[^}]*\\}\\}?', '\\[[^\\]]*\\]', '%[^%]+%', 'x{3,}', '\\*+', '\\.{3}', '…',
  '.*(?:\\.\\.\\.|…)$',
  'your\\b.*', 'your[-_ ].*', 'my[-_ ]?(?:api|licen[cs]e|tiny)?[-_ ]?key',
  '(?:tiny(?:mce)?[-_ ]?)?(?:api|licen[cs]e)[-_ ]?key(?:[-_ ]?here)?',
  '(?:insert|enter|add|put|replace|paste|set)[-_ ].*', 'placeholder.*', 'todo.*', 'tbd', 'fixme.*',
  'change[-_ ]?me', 'example.*', 'sample.*', 'dummy.*', 'fake.*', 'test[-_ ]?key', 'secret',
  'no[-_ ]?(?:api[-_ ]?)?key', 'none', 'null', 'undefined', 'key',
].join('|') + ')$', 'i');
/**
 * A value a server template or the runtime fills in — Blade/Django/Jinja `{{ … }}`,
 * ERB `<%= … %>`, PHP `<?= … ?>`, Razor `@…`, JavaScript `${…}` — is a real key at
 * runtime, unless what is inside the braces is itself a stand-in (`{{your-api-key}}`).
 */
const templated = (v) => {
  const t = v.trim();
  const inner = t.match(/^\{\{-?\s*([\s\S]*?)\s*-?\}\}$/)?.[1];
  // inside template braces a name such as `tinymce_api_key` is a real variable; only an obvious stand-in is not
  if (inner !== undefined) return inner !== '' && !/^(?:your|my|insert|enter|replace|put|add|paste)\b|^your[-_]|^</i.test(inner) && !/\.\.\.|…/.test(inner);
  // Vite (`%VITE_*%`) and Create React App (`%REACT_APP_*%`) replace these in index.html at build time
  return /^<%[\s\S]*%>$|^<\?(?:php\b|=)[\s\S]*\?>$|^\{%[\s\S]*%\}$|^@[\w(]|\$\{|^%(?:VITE|REACT_APP)_[A-Za-z0-9_]+%$/.test(t);
};
const isPlaceholder = (v) => !templated(v) && PLACEHOLDER.test(v.trim());

/** Every literal value given for a credential, from options, JSX/Vue/Blazor props and HTML attributes. */
const credentialLiterals = (src, kind) => {
  const names = kind === 'license'
    ? { option: 'license_key', props: ['licenseKey', 'license-key', 'LicenseKey'] }
    : { option: 'api_key', props: ['apiKey', 'api-key', 'ApiKey'] };
  const out = [];
  const lit = `(['"\`])((?:(?!\\1)[^\\\\]|\\\\.)*)\\1`;
  for (const m of src.matchAll(new RegExp(`\\b${names.option}\\s*:\\s*${lit}`, 'g'))) out.push({ value: m[2], quote: m[1], from: 'option' });
  for (const p of names.props) {
    // bound: :license-key="'x'", [licenseKey]="'x'" — only a quoted literal inside counts
    for (const m of src.matchAll(new RegExp(`(?:\\s:|\\[)${p}\\]?\\s*=\\s*"\\s*(['\`])((?:(?!\\1).)*)\\1\\s*"`, 'g'))) out.push({ value: m[2], quote: m[1], from: 'prop' });
    // unbound: licenseKey="x", licenseKey={'x'}, LicenseKey="x"
    for (const m of src.matchAll(new RegExp(`(?:^|\\s)${p}\\s*=\\s*(?:\\{\\s*)?${lit}`, 'gm'))) out.push({ value: m[2], quote: m[1], from: 'prop' });
  }
  // runtime values: template literals with ${}, and Razor expressions
  return out.filter((c) => !(c.quote === '`' && c.value.includes('${')) && !c.value.startsWith('@'));
};

/**
 * Plugin identifiers the project defines itself: every `PluginManager.add('id', …)`
 * in the files passed, and every key of `external_plugins`. They are not in the
 * catalogue, and are not errors.
 */
const customPlugins = (text) => {
  const ids = new Set();
  for (const m of text.matchAll(/PluginManager\.add\s*\(\s*(['"`])([\w-]+)\1/g)) ids.add(m[2]);
  for (const m of text.matchAll(/\bexternal_plugins\s*:\s*\{([^}]*)\}/g)) {
    // A catalogue plugin loaded from another URL (a premium plugin from Tiny Cloud on a
    // self-hosted editor, for example) is still that plugin, and is checked as one.
    for (const k of m[1].matchAll(/(?:^|[,\s])(['"]?)([\w-]+)\1\s*:/g)) if (!known.has(k[2])) ids.add(k[2]);
  }
  return ids;
};

/**
 * Names a template or call binds the configuration to: `[init]="init"`, `:init="config"`,
 * `init={config}`, `conf={config}`, `Conf="@conf"`, `tinymce.init(config)`.
 */
const configReferences = (text) => new Set([
  ...text.matchAll(/(?:\[init\]|\s:init|\b(?:init|conf|Conf))\s*=\s*["{]\s*@?(?:this\.)?([A-Za-z_$][\w$]*)\s*["}]/g),
  ...text.matchAll(/tinymce\.init\s*\(\s*(?:this\.)?([A-Za-z_$][\w$]*)\s*\)/g),
].map((m) => m[1]));
/** Whether `text` defines `name` as an object literal: `name = {`, `name: Type = {`, `const name = {`, `name: {`. */
const definesObject = (text, name) =>
  new RegExp(`(?:^|[^\\w$.])${name.replace(/\$/g, '\\$')}\\s*(?::[^=;\\n{]*)?(?:=|:)\\s*\\{`).test(text);

/** A Tiny Cloud URL for premium plugins only, and one for the editor itself. */
const CLOUD_PLUGINS_URL = /cdn\.tiny\.cloud\/1\/[^\n]{0,200}?\/tinymce\/\d+\/(?:(?:cloud-)?plugins\.min\.js|plugins\/)/;
const CLOUD_CORE_URL = /cdn\.tiny\.cloud\/1\/[^\n]{0,200}?\/tinymce\/\d+\/tinymce(?:\.min)?\.js/;

/** Tiny Cloud script URLs and the API key in each. */
const cloudScripts = (text) =>
  // the key runs to the next /tinymce/, so a template expression with spaces or quotes stays whole
  [...text.matchAll(/cdn\.tiny\.cloud\/1\/([^\n]{0,200}?)\/tinymce\/(\d+)?/g)].map((m) => {
    let key = m[1];
    try { key = decodeURIComponent(key); } catch { /* not URI-encoded */ }
    return { key, major: m[2] ? +m[2] : null };
  });

/**
 * The TinyMCE major version this config targets, when the source says: a script
 * URL, a cloud channel, or the project's package.json. null means unknown, which
 * is treated as 8 — the version this skill is for.
 */
export const detectMajor = (text, pkgVersion) => {
  const m = text.match(/cdn\.tiny\.cloud\/1\/[^/]*\/tinymce\/(\d+)/)
    ?? text.match(/\btinymce@\^?~?(\d+)/)
    ?? text.match(/\/tinymce\/(\d+)(?:\.\d+)*\/tinymce(?:\.min)?\.js/)
    ?? text.match(/(?:cloudChannel|cloud-channel|CloudChannel)\s*=\s*\{?\s*["'`]?(\d+)/)
    ?? text.match(/<tinymce-editor\b[^>]*\schannel\s*=\s*["'](\d+)/);
  if (m) return +m[1];
  const p = pkgVersion?.match(/(\d+)/);
  return p ? +p[1] : null;
};

/** Which integration the source uses. Each handles the credential differently. */
const wrapperKind = (src) => {
  if (/<tinymce-editor\b|tinymce-webcomponent/.test(src)) return 'webcomponent';
  if (/@tinymce\/tinymce-angular|\[init\]\s*=|EditorModule\b/.test(src)) return 'angular';
  if (/@tinymce\/tinymce-vue|\s:init\s*=/.test(src)) return 'vue';
  if (/@tinymce\/tinymce-svelte|(?<![\w$.])<Editor\b[^>]*\bconf\s*=/.test(src)) return 'svelte';
  if (/TinyMCE\.Blazor|(?<![\w$.])<Editor\b[^>]*\b(?:Conf|ApiKey|LicenseKey|ScriptSrc)\s*=/.test(src)) return 'blazor';
  if (/@tinymce\/tinymce-react|(?<![\w$.])<Editor\b/.test(src)) return 'react';
  if (/\.tinymce\s*\(\s*\{|tinymce-jquery/.test(src)) return 'jquery';
  return 'vanilla';
};
const WRAPPERS = new Set(['react', 'vue', 'angular', 'svelte', 'blazor']);

const majorOf = (v) => parseInt(String(v), 10);

/**
 * A wrapper prop or attribute being given a value: `apiKey="…"`, `:license-key="…"`,
 * `[licenseKey]="…"`, `LicenseKey="@…"`. A variable or class field with the same name
 * (`const apiKey = …`, `protected licenseKey = …`) is not a prop, and neither is a comparison.
 */
const propSet = (names) => new RegExp(
  `(?:^|[\\s:[])(?<!\\b(?:const|let|var|public|private|protected|readonly|static)\\s+)(?:${names})\\]?\\s*=(?![=>])`, 'm');

/**
 * @param {string} src      the file to check
 * @param {string} file     its name, for reporting
 * @param {object} context  what other files say about this editor:
 *   related — the other files passed alongside (for example the HTML page with the script tag),
 *             as one string or an array with one string per file
 *   tinymceVersion — the `tinymce` version from the project's package.json
 */
/**
 * A file can configure several editors — a page with a jQuery-initialized summary field and a
 * body editor, for example. Each `tinymce.init(` or `$(…).tinymce({` call is checked as its own
 * editor: the code before the first one is shared, and one editor's key or plugins never count
 * for another. APIs in custom code are checked once for the whole file.
 */
const CONFIG_CALL = /\btiny(?:mce|MCE)\.init\s*\(|\.tinymce\s*\(\s*\{/g;
export const validate = (src, file = '<input>', context = {}) => {
  if (context.segment) return validateOne(src, file, context);
  const code = stripComments(src);
  const starts = [...code.matchAll(CONFIG_CALL)].map((m) => m.index);
  if (starts.length < 2) return validateOne(src, file, context);
  const preamble = code.slice(0, starts[0]);
  const seen = new Set();
  const out = validateOne(src, file, { ...context, apisOnly: true });
  starts.forEach((start, i) => {
    const segment = code.slice(start, starts[i + 1] ?? code.length);
    const offset = code.slice(0, start).split('\n').length - 1;
    for (const f of validateOne(segment, file, {
      ...context, segment: true, lineOffset: offset, wholeFile: code,
      related: [...[].concat(context.related ?? []), preamble],
    })) {
      const key = `${f.rule}|${f.message}|${f.line}`;
      if (!seen.has(key)) { seen.add(key); out.push(f); }
    }
  });
  return out.sort((a, b) => rank(a) - rank(b));
};

const validateOne = (src, file, context) => {
  const findings = [];
  const add = (level, rule, message, fix, extra) => findings.push({ level, rule, message, fix, mode: FAILURE_MODE[rule], file, ...extra });
  // Strip each related file on its own: an unclosed `<!--` or `/*` inside a string in one
  // file would otherwise swallow the files after it.
  const related = [].concat(context.related ?? []).map(stripComments).join('\n');
  const code = stripComments(src);
  const kind = wrapperKind(code);
  const detected = detectMajor(`${code}\n${related}`, context.tinymceVersion) ?? 8;
  // Upgrade mode judges the files as TinyMCE 8: what would break there is the worklist.
  const upgrade = context.upgrade ? { from: context.from ?? detected, to: 8 } : null;
  const major = upgrade ? upgrade.to : detected;
  const licensed = major >= 8 ? 'error' : 'warn';   // v7 only logs a console warning; v5/v6 need no key
  const since = (v) => major >= majorOf(v);   // an identifier removed in v is only wrong from v onwards
  const changed = (v) => ({ since: String(v) });
  // Does this upgrade cross release v? A later major always does; a release in the starting
  // major does when the installed minor is older (or unknown).
  const installedMinor = (() => { const m = String(context.tinymceVersion ?? '').match(/(\d+)\.(\d+)/); return m ? { major: Number(m[1]), minor: Number(m[2]) } : null; })();
  const crosses = (v) => {
    if (!upgrade) return false;
    const [maj, min] = String(v).split('.').map(Number);
    const from = Number(upgrade.from);
    if (maj !== from) return maj > from;
    if (!min) return false;   // an x.0 change is already in every x.y project
    return !installedMinor || installedMinor.major !== from || installedMinor.minor < (min || 0);
  };

  // APIs removed or deprecated across versions — checked in every file passed, because custom
  // plugins and `setup` callbacks often live outside the file with the configuration.
  for (const c of context.segment ? [] : changes.apis ?? []) {
    if (!since(c.version)) continue;
    const m = code.match(new RegExp(c.detect));
    if (!m) continue;
    // a removed API whose replacement is already used alongside it is reported once, not twice
    if (findings.some((f) => f.rule.endsWith('-api') && f.message.startsWith(`\`${m[0].trim()}\``))) continue;
    const line = lineOf(src, m[0]);
    // A match that spans lines (a dialog's `buttons` array, a command and its argument) is named
    // by its last line, which holds the part that changed.
    const shown = m[0].includes('\n') ? m[0].trim().split('\n').pop().trim() : m[0].trim();
    // A behavior that changed (still works, works differently) matters only to an upgrade that
    // crosses the release that changed it, so it is reported only then, as information.
    if (c.type === 'changed') {
      if (crosses(c.version)) {
        add('info', 'changed-api', `\`${shown}\`: ${c.what}`, c.fix, { ...changed(c.version), line: line ? line + m[0].trim().split('\n').length - 1 : undefined });
      }
      continue;
    }
    add(c.type === 'deprecated' ? 'warn' : 'error', c.type === 'deprecated' ? 'deprecated-api' : 'removed-api',
      `\`${shown}\`: ${c.what}`, c.fix, { ...changed(c.version), line: line ? line + m[0].trim().split('\n').length - 1 : undefined });
  }

  // Members that do not exist in TinyMCE 8 at all — usually an invented replacement for a removed
  // API. Checked in every file, like the removed APIs above.
  const surface = apiTypes;
  if (surface && major >= 8 && !context.segment) {
    for (const u of unknownApis(code, `${code}\n${related}`, surface)) {
      const line = lineOf(src, u.text);
      if (findings.some((f) => f.rule.endsWith('-api') && f.line === line)) continue;   // already reported as removed
      add('error', 'unknown-api',
        `\`${u.text}\` does not exist in TinyMCE ${cat.apiSurface.version}: \`${u.owner}\` has no member \`${u.member}\`.`
          + (u.shorter ? ` \`${u.shorter}\` does.` : u.near ? ` Did you mean \`${u.near}\`?` : ''),
        'Use a member that exists: look the replacement up in the API reference rather than guessing one. If the project adds this property itself (a custom plugin), this is a false alarm; say so rather than changing working code.',
        { line });
    }
  }

  // Tiny Cloud script URLs in this file: a placeholder key is broken wherever it appears,
  // including an HTML page that holds only the script tag.
  const ownCloud = cloudScripts(code);
  const apiLits = credentialLiterals(code, 'api');
  const reportedKeys = new Set();
  for (const k of [...ownCloud.map((c) => c.key), ...apiLits.map((a) => a.value)]) {
    if (!isPlaceholder(k) || reportedKeys.has(k)) continue;
    reportedKeys.add(k);
    add('error', 'placeholder-api-key',
      `The Tiny Cloud API key is a placeholder (\`${k || '(empty)'}\`). The editor loads, then is disabled: "the API key could not be validated".`,
      'Use the API key from the Tiny Cloud account, or read it from configuration; if the user has none yet, say that this is the one thing missing.');
  }

  // TinyMCE AI checks that apply to any file, such as the server code that signs the token.
  const admin = code.match(/(['"`])ai:admin\1/);
  if (admin) {
    add('warn', 'ai-admin-permission', '`ai:admin` is granted in this file. It is for back-end administration calls only; a token with it that reaches the editor gives every user full access to the AI service.',
      'Keep `ai:admin` out of the tokens your `tinymceai_token_provider` endpoint returns. See references/tinymceai.md.', { line: lineOf(src, admin[0]) });
  }
  const aiAnywhere = /\btinymceai\b/.test(`${code}\n${related}`);
  // Tiny Cloud anywhere in the files passed: a script URL, a wrapper `apiKey`, or `api_key`.
  const cloudAnywhere = cloudScripts(`${code}\n${related}`).length > 0
    || /\b(?:apiKey|api-key|ApiKey)\s*=|\bapi_key\s*:/.test(`${code}\n${related}`);
  const onPremUrl = /\btinymceai_service_url\s*:\s*['"`](?!https:\/\/tinymceai\.api\.tiny\.cloud)/.test(`${code}\n${related}`);
  const hs256 = code.match(/['"`]HS256['"`]/);
  if (hs256 && aiAnywhere && cloudAnywhere && !onPremUrl) {
    add('warn', 'ai-jwt-hs256-cloud', 'The token is signed with HS256, which Tiny Cloud AI rejects. It needs an asymmetric algorithm such as RS256, with the public key added under JWT Keys in the Tiny Account. (HS256 is right only for an on-premises AI service.)',
      'Sign with RS256 and the private key that pairs with the public key in the Tiny Account. See references/tinymceai.md.', { line: lineOf(src, hs256[0]) });
  }
  // The demo identity service takes the Tiny Cloud API key in its URL.
  for (const m of code.matchAll(/demo\.api\.tiny\.cloud\/1\/([^/'"`\s]+)\//g)) {
    if (/^\{\w+\}$/.test(m[1]) || isPlaceholder(m[1])) {
      add('error', 'placeholder-api-key', `The demo identity service URL has \`${m[1]}\` where the Tiny Cloud API key goes, so no token is issued.`,
        'Use the Tiny Cloud API key (not the license key), read from configuration. See references/tinymceai.md → Trial.', { line: lineOf(src, m[0]) });
    }
  }


  if (context.apisOnly) return findings;

  // A file that defines the object another file binds as the config — an Angular component
  // class whose `templateUrl` template has `[init]="init"`, for example — is a config too.
  const definesReferenced = [...configReferences(related)].some((n) => definesObject(code, n));
  const isConfig = definesReferenced
    || /tinymce\.init\s*\(|(?<![\w$.])<Editor\b|(?<![\w$.])<editor\b|<tinymce-editor\b|init\s*=\s*\{\{|\s:init\s*=|\[init\]\s*=|\.tinymce\s*\(\s*\{|init:\s*\{/.test(code);
  if (!isConfig) {
    if (!findings.length) add('info', 'no-config', 'No TinyMCE configuration found in this file.');
    return findings.sort((a, b) => rank(a) - rank(b));
  }

  const pluginsRaw = extractValue(code, 'plugins') ?? (kind === 'webcomponent' ? extractAttr(code, 'plugins') : null);
  const toolbarRaw = extractValue(code, 'toolbar') ?? (kind === 'webcomponent' ? extractAttr(code, 'toolbar') : null);
  const pluginsDynamic = pluginsRaw === null && /\bplugins\b\s*[:=]/.test(code);

  const byReference = pluginsRaw === null
    && /tinymce\.init\s*\(\s*[A-Za-z_$]|\b(?:init|conf|Conf)\s*=\s*(?:\{\s*[A-Za-z_$][\w.$]*\s*\}|"@?[A-Za-z_$][\w.$]*")|\[init\]\s*=\s*"[A-Za-z_$]|\sconfig\s*=\s*"/.test(code);
  const definedElsewhere = [...configReferences(code)].some((n) => definesObject(related, n));
  if (byReference && definedElsewhere) {
    add('info', 'config-in-other-file', 'The configuration is passed by reference; its plugins and options are checked in the file that defines it.');
  } else if (byReference) {
    add('info', 'unverifiable-config', 'The configuration is passed by reference, so its plugins and options are not in this file.',
      'Pass the file that defines it as well.');
  }
  if (pluginsDynamic) {
    add('warn', 'unverifiable-plugins',
      'Could not read a literal `plugins` value — it may be built at runtime.',
      'Verify the plugin list by hand, or check `Object.keys(editor.plugins)` in the browser.');
  }

  const spread = spreadPlugins(pluginsRaw, `${code}\n${related}\n${context.wholeFile ?? ''}`);
  const plugins = [...tokens(withoutSpreads(pluginsRaw)), ...spread.found];
  const loaded = new Set(plugins);
  if (spread.unresolved.length) {
    add('warn', 'unverifiable-plugins',
      `Part of \`plugins\` is spread from ${spread.unresolved.map((n) => `\`${n}\``).join(', ')}, which is not an array literal in the files checked, so those plugins were not checked.`,
      'Pass the file that defines it as well, or check `Object.keys(editor.plugins)` in the browser. Do not rewrite working code to satisfy this check.');
  }
  const custom = customPlugins(`${code}\n${related}\n${context.wholeFile ?? ''}`);

  // 1. unknown plugin identifiers
  for (const p of plugins) {
    // The project's own plugin, registered in a file passed to this run or loaded through
    // `external_plugins`. It is not in the catalogue, and that is not an error.
    if (custom.has(p)) {
      add('info', 'custom-plugin', `\`${p}\` is a custom plugin defined in this project, so it is not checked against the catalogue.`);
      continue;
    }
    // Deprecated first: a deprecated plugin can still be present in the package,
    // so a "does it exist" check would let it through silently.
    if (cat.deprecated[p]) {
      add('error', 'deprecated-plugin', `\`${p}\` is deprecated.`, cat.deprecated[p]);
    } else if (p !== '_source' && removed[p]) {
      const r = removed[p];
      if (!since(r.removedIn)) continue;
      add('error', 'removed-plugin',
        `\`${p}\` was removed in TinyMCE ${r.removedIn} — it is not a plugin on TinyMCE ${major}.`,
        r.replacement ? `${r.note} Use \`${r.replacement}\` instead.` : r.note, changed(r.removedIn));
    } else if (cat.selfHostedAddons?.[p]) {
      add('info', 'self-hosted-addon', `\`${p}\` is ${cat.selfHostedAddons[p]}. It is not in tinymce or tinymce-premium, so it was not checked.`);
    } else if (cat.notInPackage?.[p]) {
      add('error', 'plugin-not-installable',
        `\`${p}\` is not available from tinymce-premium — ${cat.notInPackage[p]}.`,
        'Route the user to that product\'s own documentation; it will not load from `plugins`.');
    } else if (!known.has(p) && major >= 8) {
      add('error', 'unknown-plugin', `\`${p}\` is not a plugin in tinymce or tinymce-premium.`,
        'Check the spelling against the available-plugins list; some plugins were removed across v6–v8. '
        + `If \`${p}\` is the project's own plugin, run the check again with the file that calls \`tinymce.PluginManager.add('${p}', …)\` — do not change working code to silence this.`);
    } else if (!known.has(p)) {
      add('warn', 'unknown-plugin', `\`${p}\` is not a TinyMCE 8 plugin; this project targets TinyMCE ${major}, which the catalogue does not cover.`,
        'Check it against the plugin list for that version.');
    }
  }

  // 2. premium plugins missing required options — the silent-failure class.
  // `a|b` in the catalogue means either option satisfies the requirement.
  for (const [plugin, opts] of Object.entries(cat.requiredOptions)) {
    if (!loaded.has(plugin)) continue;
    for (const req of opts) {
      const either = req.split('|');
      if (either.some((opt) => new RegExp(`\\b${opt}\\s*:`).test(code))) continue;
      const named = either.map((o) => `\`${o}\``).join(' or ');
      add('error', 'missing-required-option',
        `\`${plugin}\` is loaded but ${either.length > 1 ? `neither ${either.map((o) => `\`${o}\``).join(' nor ')} is set` : `${named} is not set`} — it will fail silently.`,
        `Add ${named}. See references/premium-plugins.md.`);
    }
  }

  // 2b. Templates data: every category and template `advtemplate_list` returns needs a unique `id`.
  // Without one the plugin rejects the list ("advtemplate_list response contains invalid data")
  // and the dialog never opens. `advtemplate_templates` is exempt: the plugin assigns ids to a
  // fixed list itself. Checked where the data is a literal, whether or not the plugin list is.
  if (loaded.has('advtemplate') || /\badvtemplate_list\s*:/.test(code)) {
    for (const opt of ['advtemplate_list']) {
      const at = code.search(new RegExp(`\\b${opt}\\s*:`));
      if (at < 0) continue;
      const open = code.indexOf('[', at);
      // the literal must start within the option itself, not in code further down
      if (open < 0 || /[;}]\s*$/.test(code.slice(at, open)) || open - at > 120) continue;
      let depth = 0, end = open;
      for (; end < code.length; end++) {
        if (code[end] === '[') depth++;
        else if (code[end] === ']' && --depth === 0) break;
      }
      const data = code.slice(open, end);
      const titles = (data.match(/\btitle\s*:/g) ?? []).length;
      const ids = (data.match(/\bid\s*:/g) ?? []).length;
      if (titles > ids) add('warn', 'template-without-id',
        `\`${opt}\` has ${titles} categor${titles === 1 ? 'y or template' : 'ies and templates'} but ${ids} \`id\` value${ids === 1 ? '' : 's'}. Every category and template needs a unique \`id\`; without one the Templates button opens nothing and the console reports invalid data.`,
        'Give every category and every template a unique, non-empty `id` string.');
    }
  }

  // 2c. `autoresize` sizes the editor to its content, starting from `min_height` (100 px by default
  // since 6.0), and ignores `height`: the editor is never the height the configuration asks for.
  // CSS inside strings (`content_style: 'body { height: 100% }'`) is not the option.
  const outsideStrings = code.replace(/`(?:\\.|[^\\`])*`/g, '``').replace(/(['"])(?:\\.|(?!\1)[^\\\n])*\1/g, "''");
  if (major >= 6 && loaded.has('autoresize') && /(?:^|[\s,{])['"]?height['"]?\s*:/.test(outsideStrings) && !/\bmin_height\s*:/.test(outsideStrings)) {
    add('warn', 'autoresize-height-ignored',
      '`autoresize` is loaded with `height` but no `min_height`: the plugin ignores `height`, so the editor opens at its content height (at least `min_height`, 100 px by default) — an empty editor is only a few lines tall.',
      'Replace `height` with `min_height` (and `max_height` to cap the growth), or remove `autoresize`.');
  }

  // 3. placeholder credentials that produce a broken editor
  for (const m of code.matchAll(/(uploadcare_public_key)\s*:\s*['"`]([^'"`]*)['"`]/g)) {
    if (isPlaceholder(m[2])) {
      add('error', 'placeholder-credential',
        `\`${m[1]}\` is a placeholder (\`${m[2]}\`) — Media Optimizer will not work.`,
        'Ask the user for a real Uploadcare public key, or remove the `uploadcare` plugin.');
    }
  }

  // 4. conflicts
  for (const c of cat.conflicts) {
    if (!loaded.has(c.plugin)) continue;
    const hit = c.conflictsWith.filter((x) => loaded.has(x));
    if (hit.length) add('error', 'plugin-conflict',
      `\`${c.plugin}\` conflicts with ${hit.map((h) => `\`${h}\``).join(', ')} — ${c.reason}.`,
      `Remove ${hit.map((h) => `\`${h}\``).join(', ')}.`);
  }

  // 4b. plugins that only work in classic (iframe) mode, in an inline editor. The docs say each is
  // not supported inline; TinyMCE AI's toolbar setup throws there and can leave the toolbar empty.
  if (isInline(code)) {
    const classic = plugins.filter((p) => p !== '_source' && cat.classicOnly?.[p]);
    for (const p of classic) {
      add('error', 'classic-only-plugin',
        `\`${p}\` is loaded in an inline editor, but it only works in classic mode. ${cat.classicOnly[p]}`,
        `Remove \`${p}\` and its toolbar and menu entries, or keep the editor in classic mode — ask the user which, naming what inline mode loses.`);
    }
  }

  // 5. toolbar buttons whose providing plugin is not loaded
  const toolbarOff = /\btoolbar\s*:\s*false\b|\stoolbar\s*=\s*["']false["']/.test(code);
  const buttons = tokens(toolbarRaw);
  const quickbars = ['quickbars_selection_toolbar', 'quickbars_insert_toolbar']
    .flatMap((k) => tokens(extractValue(code, k)));
  for (const b of new Set([...buttons, ...quickbars])) {
    if (coreButtons.has(b)) continue;
    if (cat.deprecated[b]) { add('error', 'deprecated-button', `Toolbar button \`${b}\` is deprecated.`, cat.deprecated[b]); continue; }
    if (b !== '_source' && renamed[b]) {
      if (since(renamed[b].renamedIn)) add('error', 'renamed-button',
        `Toolbar button \`${b}\` was renamed in TinyMCE ${renamed[b].renamedIn} — it renders nothing on TinyMCE ${major}.`,
        `Use \`${renamed[b].now}\`.${renamed[b].note ? ` ${renamed[b].note}` : ''}`, changed(renamed[b].renamedIn));
      continue;
    }
    const providers = cat.toolbarButtonProviders[b];
    if (!providers) {
      // Outside an upgrade an unknown button stays quiet, to avoid false positives. During an
      // upgrade it is worth a look: a button from a removed plugin renders nothing.
      if (upgrade && b !== '|' && !customUi(`${code}\n${related}\n${context.wholeFile ?? ''}`).has(b)) {
        add('warn', 'unknown-button', `Toolbar button \`${b}\` is not a TinyMCE 8 toolbar button, and no file passed registers it.`,
          'Check it against the available toolbar buttons for TinyMCE 8. If the project registers it, pass that file too.');
      }
      continue;
    }
    if (providers.some((p) => loaded.has(p))) continue;
    add('error', 'button-without-plugin',
      `Toolbar button \`${b}\` renders nothing — no plugin providing it is loaded.`,
      `Add ${providers.map((p) => `\`${p}\``).join(' or ')} to \`plugins\`.`);
  }

  // 5b. menu items renamed across versions: `menu: { x: { items: '…' } }` and `contextmenu: '…'`
  const menuItems = [
    ...[...code.matchAll(/\bitems\s*:\s*(['"`])([^'"`]*)\1/g)].map((m) => m[2]),
    extractValue(code, 'contextmenu') ?? '',
  ].flatMap((s) => tokens(s));
  for (const i of new Set(menuItems)) {
    if (i === '_source' || !renamedMenu[i] || !since(renamedMenu[i].renamedIn)) continue;
    add('error', 'renamed-menu-item',
      `Menu item \`${i}\` was renamed in TinyMCE ${renamedMenu[i].renamedIn} — it is silently left out of the menu on TinyMCE ${major}.`,
      `Use \`${renamedMenu[i].now}\`.${renamedMenu[i].note ? ` ${renamedMenu[i].note}` : ''}`, changed(renamedMenu[i].renamedIn));
  }

  // 5c. options removed, renamed or deprecated across versions. A removed or renamed option is
  // ignored: core logs a console warning for some of them and nothing for the rest.
  // Newest change first, so an option deprecated in one release and removed in a later one is
  // reported once, as removed.
  const seenOptions = new Set();
  for (const c of [...(changes.options ?? [])].sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))) {
    if (!since(c.version) || seenOptions.has(c.id)) continue;
    const re = c.detect ? new RegExp(c.detect) : new RegExp(`(?:^|[\\s,{(])(['"]?)${c.id}\\1\\s*:`);
    if (!re.test(code)) continue;
    seenOptions.add(c.id);
    if (c.type === 'changed') {
      if (crosses(c.version)) {
        add('info', 'changed-option', c.what ?? `Option \`${c.id}\` behaves differently since TinyMCE ${c.version}.`, c.fix, changed(c.version));
      }
    } else if (c.type === 'deprecated') {
      add('warn', 'deprecated-option', c.what ?? `Option \`${c.id}\` is deprecated since TinyMCE ${c.version}.`, c.fix, changed(c.version));
    } else {
      add('error', c.type === 'renamed' ? 'renamed-option' : 'removed-option',
        c.what ? `${c.what} It has no effect on TinyMCE ${major}.` : c.type === 'renamed'
          ? `Option \`${c.id}\` was renamed to \`${c.now}\` in TinyMCE ${c.version} — under its old name it is ignored on TinyMCE ${major}.`
          : `Option \`${c.id}\` was removed in TinyMCE ${c.version} — it is ignored on TinyMCE ${major}.`,
        c.fix, changed(c.version));
    }
  }

  // 6. custom toolbar hides the AI buttons
  if (toolbarRaw !== null && !toolbarOff) {
    // Any `tinymceai-*` button or an individual `ai-quickactions-*` / `ai-chat-*` item surfaces AI.
    if (loaded.has('tinymceai') && !buttons.some((b) => AI_BUTTONS.includes(b) || /^ai-(?:quickactions|chat)-[\w-]+$/.test(b))) {
      // The default Tools menu lists the AI items, so with a menu bar they are reachable, only hidden.
      const noMenu = /\bmenubar\s*:\s*false\b/.test(code);
      add(noMenu ? 'error' : 'warn', 'ai-buttons-hidden',
        noMenu
          ? 'A custom `toolbar` is set with `tinymceai` loaded and `menubar: false`, but no AI buttons are listed — the AI features cannot be reached.'
          : 'A custom `toolbar` is set with `tinymceai` loaded, but no AI buttons are listed — the AI features are only in the Tools menu.',
        `Add ${AI_BUTTONS.map((b) => `\`${b}\``).join(', ')} to the toolbar string.`);
    }
  } else if (loaded.size && !toolbarOff) {
    add('info', 'default-toolbar', 'No literal `toolbar` — the default toolbar applies (which does surface the AI buttons).');
  }

  // 7. loaded but invisible
  if (toolbarRaw !== null) {
    // A button also shows where a context toolbar (`editimage_toolbar`, `table_toolbar`, …), a quick
    // toolbar or the context menu lists it: there the user meets it on the content it acts on.
    const contextual = [...code.matchAll(/\b([a-z]+(?:_[a-z]+)*_toolbar)\s*:/g)]
      .filter((m) => m[1] !== 'toolbar')
      .flatMap((m) => tokens(extractValue(code, m[1])));
    const shown = new Set([...buttons, ...contextual, ...tokens(extractValue(code, 'contextmenu'))]);
    // `editimage` brings its own context toolbar on a selected image (default
    // `editimage_toolbar: 'rotateleft rotateright | flipv fliph | editimage imageoptions'`).
    if (!/\beditimage_toolbar\s*:\s*(?:false\b|''|""|``)/.test(code)) for (const b of ['editimage', 'imageoptions']) shown.add(b);
    for (const p of plugins) {
      // Only premium plugins are worth flagging: a free plugin reached from the
      // menu bar is a normal setup, but an invisible premium plugin is a paid
      // capability the user never sees.
      if (!premium.has(p)) continue;
      const owns = Object.entries(cat.toolbarButtonProviders)
        .filter(([, v]) => v.includes(p)).map(([k]) => k)
        // suggest the button named after the plugin first — it is the canonical one
        .sort((a, b) => (b.startsWith(p) ? 1 : 0) - (a.startsWith(p) ? 1 : 0));
      if (owns.length && !owns.some((b) => shown.has(b)) && !/menubar\s*:\s*false/.test(code)) {
        add('warn', 'plugin-not-surfaced',
          `\`${p}\` is loaded but none of its toolbar buttons are used — it may only be reachable from the menu.`,
          `Add one of ${owns.slice(0, 3).map((b) => `\`${b}\``).join(', ')} to the toolbar, or confirm the menu entry is enough.`);
      }
    }
  }

  // 8. credentials — what the editor will actually receive, per integration
  const inInit = /\blicense_key\s*:/.test(code);
  const apiInInit = /\bapi_key\s*:/.test(code);
  // the web component has no license-key attribute, so one written there does nothing
  const licenseProp = kind !== 'webcomponent' && propSet('licenseKey|license-key|LicenseKey').test(code);
  const apiProp = propSet('apiKey|api-key|ApiKey').test(code);
  const licenseLits = credentialLiterals(code, 'license');
  // Cloud: a script URL here or in a related file, an API key prop or option, or jQuery's api_key setting.
  const cloud = ownCloud.length > 0 || cloudScripts(related).length > 0 || apiProp || apiInInit
    || /\bapi_key\s*:/.test(related) || propSet('apiKey|ApiKey').test(related)
    || (kind === 'webcomponent' && /\sapi-key\s*=/.test(code));
  // Hybrid: a self-hosted editor that loads premium plugins from Tiny Cloud (`plugins.min.js`,
  // `cloud-plugins.min.js`, or one plugin's URL). The editor itself does not come from Tiny Cloud,
  // so it needs `license_key` like any self-hosted editor, and the API key in the plugins URL is
  // not a second channel. A wrapper given an `apiKey`, or jQuery's `api_key`, loads the editor
  // from Tiny Cloud, so that is not hybrid.
  const scripts = `${code}\n${related}`;
  const hybrid = CLOUD_PLUGINS_URL.test(scripts) && !CLOUD_CORE_URL.test(scripts) && !apiProp
    && !(kind === 'jquery' && apiInInit) && !(kind === 'webcomponent' && /\sapi-key\s*=/.test(code));
  if (hybrid) {
    add('info', 'hybrid-deployment',
      'Self-hosted TinyMCE with premium plugins from Tiny Cloud (a hybrid deployment): the API key belongs in the Tiny Cloud plugins URL, and the editor needs `license_key` as a self-hosted editor does.',
      'See references/deployment.md → Hybrid: self-hosted editor, premium plugins from Tiny Cloud.');
  }

  // Export to PDF, Export to Word and Import from Word use the Tiny Cloud conversion service
  // unless `<plugin>_service_url` points at a self-hosted one, and that service requires a JWT.
  // Without `<plugin>_token_provider` a trial works with a watermark (and a page limit for
  // Import from Word), so the gap only shows when the trial ends. A warning, not an error:
  // the editor itself works.
  if (cloud || hybrid) {
    const names = { exportpdf: 'Export to PDF', exportword: 'Export to Word', importword: 'Import from Word' };
    for (const [plugin, name] of Object.entries(names)) {
      if (!loaded.has(plugin)) continue;
      if (new RegExp(`\\b${plugin}_(?:token_provider|service_url)\\s*:`).test(code)) continue;
      add('warn', 'missing-token-provider',
        `\`${plugin}\` uses the Tiny Cloud service, which requires a JWT, but \`${plugin}_token_provider\` is not set. During a trial ${name} works with a watermark${plugin === 'importword' ? ' and a page limit' : ''}; after the trial it needs the ${name} add-on and a JWT.`,
        `Add \`${plugin}_token_provider\`, a function that fetches a JWT from the project's server. If that endpoint does not exist yet, say so instead of pointing at a URL that will fail. See references/premium-plugins.md.`);
    }
  }

  // TinyMCE AI on a self-hosted editor: the service URL and the version floor. The token's
  // signing and permissions are checked earlier, in every file. See references/tinymceai.md.
  const aiHere = loaded.has('tinymceai');
  const serviceUrlSet = /\btinymceai_service_url\s*:/.test(`${code}\n${related}`);
  // Self-hosted, on the evidence of a license key: a snippet with neither credential is judged elsewhere.
  const selfHosted = !cloud && !hybrid && (inInit || licenseProp);
  if (aiHere && selfHosted && !serviceUrlSet) {
    const optIn = /\bonline_license_services_opt_in\s*:\s*true\b/.test(code);
    add(optIn ? 'warn' : 'error', 'ai-service-url-missing',
      optIn
        ? 'Self-hosted `tinymceai` has no `tinymceai_service_url`. The trial opt-in fills it in for a trial (`ONLINE+`) key only; with a commercial key every AI request fails with "No service URL provided".'
        : 'Self-hosted `tinymceai` has no `tinymceai_service_url`, so every AI request fails with "No service URL provided in "tinymceai_service_url" option".',
      "Set `tinymceai_service_url: 'https://tinymceai.api.tiny.cloud'` for Tiny Cloud AI, or the base URL of an on-premises AI service. See references/tinymceai.md.");
  }
  for (const m of code.matchAll(/\btinymceai_service_url\s*:\s*(['"`])([^'"`]*)\1/g)) {
    if (/\/v\d+(?:\/|$)/.test(m[2])) {
      add('warn', 'ai-service-url-path', `\`tinymceai_service_url\` is \`${m[2]}\`: it takes the service's base URL, and the editor adds the API paths itself.`,
        'Remove the path, leaving only the scheme and host (and port).', { line: lineOf(src, m[0]) });
    }
  }
  const installed = String(context.tinymceVersion ?? '').match(/(\d+)\.(\d+)/);
  if (aiHere && selfHosted && installed && (Number(installed[1]) < 8 || (Number(installed[1]) === 8 && Number(installed[2]) < 7))) {
    add('error', 'ai-version-too-old', `Self-hosted \`tinymceai\` needs TinyMCE and \`tinymce-premium\` 8.7.0 or later; this project has ${installed[0]}.`,
      'Update `tinymce` and `tinymce-premium` together to the same 8.x release.');
  }
  // A trial (ONLINE+) license key only works on a fully self-hosted editor.
  if (cloud || hybrid) {
    const online = credentialLiterals(code, 'license').find((l) => /^ONLINE\+/i.test(l.value));
    if (online) {
      add('error', 'online-plus-not-self-hosted', 'A trial (`ONLINE+`) license key is set on an editor that loads from Tiny Cloud. Trial keys work only on a fully self-hosted editor; TinyMCE disables the editor ("an ONLINE+ license key can only be configured for a self-hosted deployment").',
        'On Tiny Cloud use the API key alone; self-hosted, drop the Tiny Cloud script and keep the trial key. See references/licensing.md.');
    }
  }

  // Plugins that only work with another plugin loaded.
  for (const [plugin, needs] of Object.entries({ advlist: 'lists', mediaembed: 'media' })) {
    if (loaded.has(plugin) && plugins.length && !loaded.has(needs)) {
      add('warn', 'plugin-requires', `\`${plugin}\` needs the \`${needs}\` plugin, which is not loaded.`, `Add \`${needs}\` to \`plugins\`.`);
    }
  }

  if (major >= 7) {
    for (const l of licenseLits) {
      if (!isPlaceholder(l.value)) continue;
      add(licensed, 'placeholder-license-key',
        `The license key is a placeholder (\`${l.value || '(empty)'}\`). TinyMCE treats it as an invalid key${major >= 8 ? ' and disables the editor: "the license key could not be validated"' : ' and logs a license warning'}.`,
        'Use `gpl` for open source or the real key, or read it from configuration; if the user has no key yet, say that this is the one thing missing.');
    }
  }

  if (WRAPPERS.has(kind) && (inInit || apiInInit) && kind !== 'blazor') {
    if (kind === 'vue' || kind === 'svelte') {
      if (!(inInit && licenseProp) || apiInInit) add('error', 'credential-in-init',
        `The ${kind === 'vue' ? 'Vue' : 'Svelte'} wrapper replaces \`license_key\` with its \`licenseKey\` prop, so the key inside the config is dropped — the editor is read-only.`,
        'Move it to the `licenseKey` prop (and an API key to `apiKey`). See references/frameworks.md.');
    } else if (kind === 'angular') {
      const key = licenseLits.find((l) => l.from === 'option')?.value;
      if (inInit && !licenseProp) add(key && key.toLowerCase() === 'gpl' ? 'warn' : 'error', 'credential-in-init',
        'The Angular wrapper replaces `license_key` with its `licenseKey` input, which defaults to `gpl` — the key inside `[init]` is ignored, so premium plugins will not load.',
        'Move it to the `licenseKey` input. See references/frameworks.md.');
      if (apiInInit && !apiProp) add('error', 'credential-in-init',
        'The Angular wrapper loads Tiny Cloud with its `apiKey` input; an `api_key` inside `[init]` does not reach the script URL.',
        'Move it to the `apiKey` input.');
    } else if (kind === 'react') {
      const ts = /\.tsx?$/.test(file);
      if (inInit && !licenseProp) add(ts ? 'error' : 'warn', 'credential-in-init',
        ts ? 'The React wrapper\'s types reject `license_key` in `init`, so this file will not type-check. Use the `licenseKey` prop.'
          : 'The React wrapper keeps `license_key` in `init`, but its types reject it and a later `licenseKey` prop replaces it; the supported place is the prop.',
        'Move it to the `licenseKey` prop. See references/frameworks.md.');
      if (apiInInit && !apiProp) add('error', 'credential-in-init',
        'The React wrapper loads Tiny Cloud with its `apiKey` prop; an `api_key` inside `init` does not reach the script URL, so the editor loads unkeyed.',
        'Move it to the `apiKey` prop.');
    }
  }

  if (!hybrid && (apiInInit || apiProp) && (kind === 'angular' ? licenseProp : inInit || licenseProp)) {
    add('error', 'mixed-credentials', 'Both an API key and a license key are set — pick one channel.',
      'Cloud uses an API key; self-hosted uses `license_key`.');
  }

  // TinyMCE 8 accepts 'gpl' or a key of the form `T8LK:<token>`, optionally prefixed `GPL+` or
  // `ONLINE+`. TinyMCE 7 keys have no prefix (any 64–255 characters), so a literal key in any
  // other form is almost always a key carried over from 7 — and v8 disables the editor with it.
  if (major >= 8) {
    const V8_KEY = /^(?:(?:GPL|ONLINE)\+)?T8LK:\S+$/;
    const old = licenseLits.find((l) => !templated(l.value) && !isPlaceholder(l.value)
      && l.value.trim().toLowerCase() !== 'gpl' && !V8_KEY.test(l.value.trim()));
    if (old) add('error', 'v7-license-key', `\`${old.value.length > 24 ? old.value.slice(0, 24) + '…' : old.value}\` is not a TinyMCE 8 license key — TinyMCE 8 keys start \`T8LK:\` (or \`GPL+T8LK:\`). A TinyMCE 7 key does not work on 8, and the editor is disabled.`,
      'Get a TinyMCE 8 key from the Tiny account, or use `license_key: "gpl"` for use under the GPL.');
  }

  // A key set in a file passed alongside counts: the files describe one editor. Angular's input defaults to 'gpl'.
  // A wrapper loads TinyMCE from Tiny Cloud — with `no-api-key` when no API key is given —
  // unless TinyMCE is already on the page or it is told where a self-hosted copy is.
  // A license key does not change where TinyMCE loads from.
  const selfHostedTinymce = new RegExp([
    '\\b(?:tinymceScriptSrc|tinymce-script-src|ScriptSrc|scriptSrc)\\s*=',   // wrapper props
    '\\bTINYMCE_SCRIPT_SRC\\b',                                                // Angular provider
    // import 'tinymce', 'tinymce/tinymce', '../tinymce/tinymce', require('tinymce') — not '@tinymce/tinymce-react'
    `(?:import|require\\s*\\()\\s*\\(?\\s*['"\`](?:[^'"\`]*/)?tinymce(?:/tinymce)?(?:\\.min)?(?:\\.js)?['"\`]`, `from\\s+['"\`](?:[^'"\`]*/)?tinymce(?:/tinymce)?['"\`]`,
    '<script\\b[^>]*\\bsrc\\s*=\\s*["\']?(?![^"\'>]*cdn\\.tiny\\.cloud)[^"\'>]*tinymce(?:\\.min)?\\.js',  // a local script tag
  ].join('|'));
  // `import Editor from './editor.js'` — a project's own component, which usually bundles TinyMCE itself
  const localEditor = /import\s+\{?\s*Editor\s*\}?\s+from\s+['"`]\.{1,2}\//.test(code)
    && !/from\s+['"`]@tinymce\/tinymce-/.test(code);
  if (localEditor && WRAPPERS.has(kind) && !apiProp && (!cloud || hybrid) && !selfHostedTinymce.test(`${code}\n${related}`)) {
    add('info', 'unverifiable-source', '`Editor` comes from a local module, so where TinyMCE loads from is decided there.', 'Pass that module as well.');
  }
  const unkeyedCloud = WRAPPERS.has(kind) && !localEditor && !apiProp && (!cloud || hybrid) && !selfHostedTinymce.test(`${code}\n${related}`);
  if (unkeyedCloud) {
    add('error', 'unkeyed-cloud',
      'No `apiKey` and no self-hosted TinyMCE, so the wrapper loads Tiny Cloud with `no-api-key` — the editor loads, then is disabled. A license key does not change where TinyMCE is loaded from.',
      'For Tiny Cloud, set the `apiKey` prop. To self-host, point the wrapper at the build (`tinymceScriptSrc`, or `TINYMCE_SCRIPT_SRC` in Angular) or import `tinymce`, and set `licenseKey`. If TinyMCE is loaded in another file, pass that file too.');
  }

  const hasLicense = unkeyedCloud || inInit || licenseProp || kind === 'angular'
    || /\blicense_key\s*:/.test(related) || propSet('licenseKey|license-key|LicenseKey').test(related);
  if (hybrid && major >= 8 && !hasLicense) {
    // The license-key documentation lists hybrid deployments as needing both keys.
    add('warn', 'missing-license-key',
      'No license key. In a hybrid deployment the self-hosted editor needs `license_key` as well as the API key in the Tiny Cloud plugins URL.',
      'Ask the user for their TinyMCE 8 license key (`T8LK:`), or whether they use the editor under the GPL (`gpl`). See references/deployment.md → Hybrid: self-hosted editor, premium plugins from Tiny Cloud.');
  } else if (major >= 7 && !cloud && !hasLicense) {
    const how = kind === 'webcomponent'
      ? 'The web component has no license-key attribute: put `license_key` in a global config object and name it with the `config` attribute — or load from Tiny Cloud with the `api-key` attribute.'
      : WRAPPERS.has(kind)
        ? 'Set the wrapper\'s `licenseKey` prop (`gpl` for open source), or its `apiKey` prop for Tiny Cloud. With neither, the wrapper loads an unkeyed Tiny Cloud build.'
        : 'Set `license_key: "gpl"` for open source or a `T8LK:` key for commercial.';
    // During an upgrade the license is the user's decision: the open source license changed on the way.
    const decide = 'Ask the user whether they use TinyMCE under the GPL (`license_key: "gpl"`) or a commercial license (a `T8LK:` key) — see references/upgrading.md → Licensing across the upgrade.';
    const webConfig = kind === 'webcomponent' && /\sconfig\s*=/.test(code);
    if (webConfig) {
      add('info', 'unverifiable-license', 'The web component takes its license key from the global object named in `config`; check it sets `license_key`.');
    } else if (kind === 'webcomponent' && !/\ssrc\s*=/.test(code)) {
      add('error', 'placeholder-api-key',
        'The web component has neither `api-key` nor `src`, so it loads Tiny Cloud with `no-api-key` — the editor loads, then is disabled.',
        'Add the `api-key` attribute for Tiny Cloud, or `src` pointing at a self-hosted build plus a `config` object with `license_key`.');
    } else {
      add(licensed, 'missing-license-key',
        major >= 8
          ? 'No license key. A self-hosted TinyMCE 8 editor without a valid `license_key` is disabled (read-only): it renders and refuses typing.'
          : 'No license key. TinyMCE 7 logs a license warning without one; TinyMCE 8 sets the editor to read-only.',
        `${upgrade ? decide : how} If this editor loads from Tiny Cloud through a script tag in another file, pass that file too so the check can see it.`);
    }
  }

  // 9. premium plugins on a gpl license (Angular's default counts)
  const effective = licenseLits[0]?.value ?? (kind === 'angular' && !licenseProp ? 'gpl' : null);
  if (!cloud && effective?.toLowerCase() === 'gpl') {
    const p = plugins.filter((x) => premium.has(x));
    if (p.length) add('error', 'premium-on-gpl',
      `The license key is \`gpl\`${kind === 'angular' && !licenseProp ? ' (the Angular wrapper\'s default)' : ''} with premium plugins: ${p.map((x) => `\`${x}\``).join(', ')}. They will not load.`,
      'Use a commercial or trial key, or remove the premium plugins.');
  }

  // 10. bundled skin resources with the skin turned off. `skin.js` and `content.js` only
  // register CSS for TinyMCE to use when it loads that skin; `skin: false` and
  // `content_css: false` stop it loading, so the registered CSS is never applied.
  const imports = `${code}\n${related}`;
  const skinJs = imports.match(/skins\/ui\/[\w-]+\/skin(?:\.min)?\.js/);
  const skinCss = /skins\/ui\/[\w-]+\/skin(?:\.min)?\.css/.test(imports);
  if (skinJs && !skinCss && /\bskin\s*:\s*false\b/.test(code)) {
    add('error', 'skin-disabled',
      `\`${skinJs[0]}\` is imported but \`skin: false\` turns the skin off, so it is never applied: the editor renders without its interface styles — a collapsed toolbar and an unstyled editing area.`,
      'Remove `skin: false` and keep the `skin.js` import. `skin: false` belongs only with the CSS-import pattern (`skin.min.css` imported and passed through `content_style`). Use one pattern, not a mix.');
  }
  const contentJs = imports.match(/skins\/content\/[\w-]+\/content(?:\.min)?\.js/);
  if (contentJs && /\bcontent_css\s*:\s*false\b/.test(code) && !/\bcontent_style\s*:/.test(code)) {
    add('warn', 'content-css-disabled',
      `\`${contentJs[0]}\` is imported but \`content_css: false\` turns content CSS off, so the editor content is unstyled.`,
      'Remove `content_css: false` and keep the `content.js` import, or pass the CSS through `content_style`.');
  }

  // 11. runtime-assembled config
  if (/\.\.\.[A-Za-z_$]/.test(code) && /plugins/.test(code)) {
    add('info', 'spread-detected', 'A spread was found near the config — some values may be assembled at runtime and were not checked.');
  }

  // Point each finding at a line: the identifier it names, or the start of the configuration.
  const offset = context.lineOffset ?? 0;
  for (const f of findings) {
    if (f.line) continue;
    const token = f.message.match(/`([^`]+)`/)?.[1];
    const at = token ? code.search(new RegExp(`(?<![\\w-])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`)) : -1;
    const start = at >= 0 ? at : code.search(CONFIG_CALL_ONE);
    f.line = (start >= 0 ? code.slice(0, start).split('\n').length : 1) + offset;
  }
  return findings.sort((a, b) => rank(a) - rank(b));
};
const CONFIG_CALL_ONE = /\btiny(?:mce|MCE)\.init\s*\(|\.tinymce\s*\(\s*\{|(?<![\w$.])<Editor\b|(?<![\w$.])<editor\b|<tinymce-editor\b/;

// ---- CLI (only when run directly, so `validate` stays importable) ----
// Compare real paths: an install shared between agents reaches this file through a
// symlink (for example .claude/skills/tinymce -> .agents/skills/tinymce), and a plain
// comparison would then skip the CLI and exit 0 with no output — a silent pass.
const realpath = (p) => { try { return realpathSync(p); } catch { return p; } };
const isMain = process.argv[1] && realpath(fileURLToPath(import.meta.url)) === realpath(process.argv[1]);
if (!isMain) { /* imported as a module */ } else {

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const upgradeMode = args.includes('--upgrade');
// --from 6 or --from=6: the version to upgrade from, for a repair after the version was bumped
const fromIdx = args.findIndex((a) => a === '--from' || a.startsWith('--from='));
const fromArg = fromIdx < 0 ? null : (args[fromIdx].includes('=') ? args[fromIdx].split('=')[1] : args[fromIdx + 1]);
const files = args.filter((a, i) => !a.startsWith('--') && !(fromIdx >= 0 && i === fromIdx + 1 && !args[fromIdx].includes('=')));
const usage = 'usage: node <skill-dir>/scripts/validate-config.mjs [--json] [--upgrade [--from 5|6|7]] <file> [<file>...]';

if (!files.length || (fromArg !== null && !/^[5-7]$/.test(String(fromArg)))) {
  console.error(fromArg !== null && !/^[5-7]$/.test(String(fromArg)) ? `--from takes 5, 6 or 7.\n${usage}` : usage);
  process.exit(2);
}

/** The nearest package.json that declares `tinymce`, and the version range it declares — local, no network. */
const findProject = (file) => {
  let dir = dirname(resolve(file));
  for (;;) {
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      try {
        const j = JSON.parse(readFileSync(pkg, 'utf8'));
        const v = j.dependencies?.tinymce ?? j.devDependencies?.tinymce ?? j.peerDependencies?.tinymce;
        if (v) return { root: dir, range: v };
      } catch { /* unreadable package.json: keep looking */ }
    }
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
};

/** The TinyMCE version in a directory: its package.json, or the banner at the top of tinymce(.min).js. */
const versionIn = (dir) => {
  try {
    const j = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    if (j.name === 'tinymce' && j.version) return j.version;
  } catch { /* no package.json: read the banner */ }
  for (const f of ['tinymce.min.js', 'tinymce.js']) {
    try {
      const head = readFileSync(join(dir, f), 'utf8').slice(0, 1000);
      const m = head.match(/(?:TinyMCE version|Version:)\s*(\d+\.\d+\.\d+)/);
      if (m) return m[1];
    } catch { /* not here */ }
  }
  return null;
};

/**
 * A self-hosted copy that a script copies out of node_modules (into public/, static/, …)
 * keeps the old version when `npm install tinymce@<new>` is run, because that command does
 * not run the project's own `postinstall`. The build and type check still pass.
 */
const staleCopies = (project, texts) => {
  if (!project) return [];
  const installed = versionIn(join(project.root, 'node_modules', 'tinymce'));
  const wanted = installed ?? project.range;
  const dirs = new Set(['public/tinymce', 'static/tinymce', 'src/assets/tinymce', 'assets/tinymce',
    'public/js/tinymce', 'public/vendor/tinymce', 'public/lib/tinymce', 'wwwroot/lib/tinymce']);
  // directories named by the files themselves: script src, tinymceScriptSrc, base_url, TINYMCE_SCRIPT_SRC
  const pathRe = /(?:src|scriptSrc|ScriptSrc|tinymceScriptSrc|tinymce-script-src|base_url|useValue)\s*[:=]\s*\{?\s*["'`]([^"'`]*?)(?:\/tinymce(?:\.min)?\.js)?["'`]/g;
  for (const t of texts) {
    for (const m of t.matchAll(pathRe)) {
      const p = m[1].replace(/^\.?\//, '');
      if (!p || /^(?:https?:)?\/\//.test(m[1]) || !/tinymce/.test(p)) continue;
      for (const base of ['', 'public', 'static', 'src']) dirs.add(join(base, p));
    }
  }
  const out = [];
  for (const d of dirs) {
    const v = versionIn(join(project.root, d));
    if (!v) continue;
    const same = installed ? v === installed : majorOf(v) === majorOf(String(wanted).replace(/^\D*/, ''));
    if (!same) out.push({ dir: d, served: v, wanted });
  }
  return out;
};

const texts = files.map((f) => { try { return readFileSync(f, 'utf8'); } catch (e) { return e; } });
const project = findProject(files[0]);
// What is installed is what runs; the range in package.json is only what is allowed.
const installedVersion = project ? versionIn(join(project.root, 'node_modules', 'tinymce')) : null;
const tinymceVersion = installedVersion ?? project?.range ?? null;
const from = fromArg !== null ? Number(fromArg) : null;
// Files passed together describe one editor: each is checked with the others as context,
// so a script tag in index.html and the init call in main.js are read as a pair.
const all = files.flatMap((f, i) => {
  if (texts[i] instanceof Error) return [{ level: 'error', rule: 'unreadable', message: `Could not read ${f}: ${texts[i].message}`, file: f }];
  const related = texts.filter((t, j) => j !== i && typeof t === 'string');
  return validate(texts[i], f, { related, tinymceVersion, upgrade: upgradeMode, from });
});

// The starting version of an upgrade: --from, or what the files and the project say.
const startMajor = from ?? detectMajor(texts.filter((t) => typeof t === 'string').map(stripComments).join('\n'), tinymceVersion);
// The exact starting version where it is known, so a 7.3 project hears about 7.9's changes.
const startVersion = from !== null ? `${from}.0.0` : installedVersion ?? null;
const startLabel = from !== null ? `${from} (--from)` : installedVersion ? `${installedVersion} (node_modules/tinymce)`
  : startMajor !== null ? String(startMajor) : '(unknown version — pass --from)';
const newer = (v, than) => String(v).localeCompare(String(than), undefined, { numeric: true }) > 0;
if (upgradeMode && startMajor !== null && startMajor >= 8) {
  all.push({ level: 'info', rule: 'already-on-8', file: files[0],
    message: 'The project is already on TinyMCE 8, so this is checked as TinyMCE 8.',
    fix: 'For a bump within TinyMCE 8, the release notes are the worklist: see references/upgrading.md → Within TinyMCE 8. '
      + 'For errors that started after a bump from 5, 6, or 7, pass the last version that worked: --from 5, 6, or 7.' });
}
// Defaults that changed between the starting version and 8 alter behavior or saved HTML with
// no change to the code — one summary per release, for the upgrade report.
if (upgradeMode && startMajor !== null && startMajor < 8) {
  // The open source license changed on the way: a decision for the user, not the agent.
  const license = { 5: 'LGPL 2.1', 6: 'MIT' }[startMajor];
  if (license) {
    all.push({ level: 'info', rule: 'license-terms', file: project?.root ?? files[0], since: '7.0',
      message: `TinyMCE ${startMajor} is licensed under the ${license}; TinyMCE 7 and 8 are licensed under the GPL 2.0 or later, or a commercial license. Self-hosting TinyMCE 8 needs \`license_key: 'gpl'\` (using it under the GPL) or a commercial \`T8LK:\` key.`,
      fix: 'Ask the user which license applies before setting `license_key`; do not choose `gpl` for them. Tiny Cloud needs only the API key. See references/upgrading.md → Licensing across the upgrade.' });
  }
  const byRelease = new Map();
  const allText = texts.filter((t) => typeof t === 'string').map(stripComments).join('\n');
  for (const d of changes.defaults ?? []) {
    if (startVersion ? !newer(d.version, startVersion) : majorOf(d.version) <= startMajor) continue;
    // a default the configuration sets explicitly did not change for this project
    if (!d.id.includes('.') && new RegExp(`(?<![\\w$.])['"]?${d.id}['"]?\\s*:`).test(allText)) continue;
    if (!byRelease.has(d.version)) byRelease.set(d.version, []);
    byRelease.get(d.version).push(d);
  }
  for (const [version, list] of byRelease) {
    all.push({ level: 'info', rule: 'changed-defaults', file: project?.root ?? files[0], since: version,
      message: `Defaults changed in TinyMCE ${version}: ${list.map((d) => `\`${d.id}\` ${d.was} → ${d.now} (${d.effect})`).join('; ')}.`,
      fix: 'For each one, check whether the project relied on the old behavior; set the option explicitly to keep it, and name the change in the upgrade report.' });
  }
}
for (const s of staleCopies(project, texts.filter((t) => typeof t === 'string'))) {
  const majorGap = majorOf(s.served) !== majorOf(String(s.wanted).replace(/^\D*/, ''));
  all.push({
    level: majorGap ? 'error' : 'warn',
    rule: 'stale-self-hosted-copy',
    message: `\`${s.dir}\` serves TinyMCE ${s.served}, but the project has tinymce ${s.wanted}. The browser runs ${s.served}, whatever the config says.`,
    fix: 'Run the step that copies TinyMCE out of node_modules (or a bare `npm install`, which runs `postinstall`), rebuild, and check `tinymce.majorVersion` in the browser.',
    mode: FAILURE_MODE['stale-self-hosted-copy'],
    file: join(project.root, s.dir),
  });
}
all.sort((a, b) => rank(a) - rank(b));   // license findings first across all files, not only within each

if (asJson) {
  console.log(JSON.stringify({ findings: all, upgrade: upgradeMode ? { from: startMajor, to: 8 } : undefined,
    target: upgradeMode ? 8 : startMajor ?? 8, verifiedAgainst: cat.verifiedAgainst }, null, 2));
} else {
  const icon = { error: '✗', warn: '!', info: 'i' };
  // A path relative to the working directory, unless that climbs out of it: then the full path.
  const shortPath = (p) => {
    const rel = relative(realpath(process.cwd()), realpath(resolve(p)));
    return !rel ? p : rel.startsWith('..') ? realpath(resolve(p)) : rel;
  };
  const print = (f) => {
    const see = f.mode ? `\n   See references/failure-modes.md → ${f.mode}` : '';
    // name the file on every finding: several files are usually checked together
    console.log(`${icon[f.level]} ${f.level.toUpperCase().padEnd(5)} ${f.rule}  ${shortPath(f.file)}${f.line ? `:${f.line}` : ''}\n   ${f.message}${f.fix ? `\n   → ${f.fix}` : ''}${see}\n`);
  };
  if (upgradeMode) {
    // The worklist, by the release that made each change, oldest first; then everything else.
    console.log(`Upgrade from TinyMCE ${startLabel} to 8\n`);
    // The license first: it is the one decision that belongs to the user, and it can change the
    // cost of the upgrade.
    const isLicense = (f) => PRIORITY.slice(0, 5).includes(f.rule) || f.rule === 'license-terms';
    const license = all.filter(isLicense);
    if (license.length) { console.log('── License: decide this first ──\n'); license.forEach(print); }
    const rest = all.filter((f) => !isLicense(f));
    const releases = [...new Set(rest.filter((f) => f.since).map((f) => f.since))]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (const r of releases) {
      // A change older than the starting version is not new work: the project already runs
      // without it, so the setting has been ignored all along.
      console.log(startMajor !== null && majorOf(r) <= startMajor
        ? `── Already ignored on TinyMCE ${startMajor} (changed in ${r}) ──\n`
        : `── Changed in TinyMCE ${r} ──\n`);
      rest.filter((f) => f.since === r).forEach(print);
    }
    const other = rest.filter((f) => !f.since);
    if (other.length) console.log('── Other findings ──\n');
    other.forEach(print);
  } else {
    all.forEach(print);
  }
  const e = all.filter((f) => f.level === 'error').length;
  const w = all.filter((f) => f.level === 'warn').length;
  console.log(all.length ? `${e} error(s), ${w} warning(s) across ${files.length} file(s).`
    : `No findings across ${files.length} file(s).`);
  if (!upgradeMode && startMajor !== null && startMajor < 8) console.log(`Checked as TinyMCE ${startMajor}, the version this project uses. Run with --upgrade to check it against TinyMCE 8.`);
  console.log(`Catalogue verified against tinymce@${cat.verifiedAgainst.tinymce} (${cat.verifiedAgainst.date}).`);
}

process.exit(all.some((f) => f.level === 'error') ? 1 : 0);

}
