#!/usr/bin/env node
/**
 * Validate a TinyMCE configuration before claiming a setup works.
 *
 *   node <skill-dir>/scripts/validate-config.mjs <file> [<file>...]
 *   node <skill-dir>/scripts/validate-config.mjs --json <file>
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
 * Exit codes: 0 clean or warnings only, 1 errors found, 2 bad usage.
 */

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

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
  'premium-on-gpl': 'premium-on-gpl-licence',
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
};

/** Licence problems are the most frequent and most damaging failure, so they are reported first. */
const PRIORITY = ['missing-license-key', 'placeholder-license-key', 'placeholder-api-key', 'unkeyed-cloud', 'v7-license-key',
  'credential-in-init', 'mixed-credentials', 'premium-on-gpl'];
const rank = (f) => {
  const i = PRIORITY.indexOf(f.rule);
  return i !== -1 ? i : PRIORITY.length + { error: 0, warn: 1, info: 2 }[f.level];
};

const removed = cat.removedPlugins ?? {};
const renamed = cat.renamedToolbarButtons ?? {};
const renamedMenu = cat.renamedMenuItems ?? {};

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
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`=\w])\/\/[^\n]*/g, '$1 ').replace(/<!--[\s\S]*?-->/g, ' ');

/**
 * extractValue returns array *source* (still quoted) for `plugins: [...]`, but
 * already-unquoted content for `toolbar: '...'`. Handle both.
 */
const tokens = (raw) => {
  if (!raw) return [];
  const clean = stripComments(raw);
  const quoted = [...clean.matchAll(/['"`]([^'"`]+)['"`]/g)].map((m) => m[1]);
  const source = quoted.length ? quoted : [clean];
  return source
    .flatMap((s) => s.split(/[\s,]+/))
    .map((s) => s.trim())
    .filter((s) => s && s !== '|');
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
  return /^<%[\s\S]*%>$|^<\?(?:php\b|=)[\s\S]*\?>$|^\{%[\s\S]*%\}$|^@[\w(]|\$\{/.test(t);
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
  if (/@tinymce\/tinymce-svelte|<Editor\b[^>]*\bconf\s*=/.test(src)) return 'svelte';
  if (/TinyMCE\.Blazor|<Editor\b[^>]*\b(?:Conf|ApiKey|LicenseKey|ScriptSrc)\s*=/.test(src)) return 'blazor';
  if (/@tinymce\/tinymce-react|<Editor\b/.test(src)) return 'react';
  if (/\.tinymce\s*\(\s*\{|tinymce-jquery/.test(src)) return 'jquery';
  return 'vanilla';
};
const WRAPPERS = new Set(['react', 'vue', 'angular', 'svelte', 'blazor']);

const majorOf = (v) => parseInt(String(v), 10);

/**
 * @param {string} src      the file to check
 * @param {string} file     its name, for reporting
 * @param {object} context  what other files say about this editor:
 *   related — the other files passed alongside (for example the HTML page with the script tag)
 *   tinymceVersion — the `tinymce` version from the project's package.json
 */
export const validate = (src, file = '<input>', context = {}) => {
  const findings = [];
  const add = (level, rule, message, fix) => findings.push({ level, rule, message, fix, mode: FAILURE_MODE[rule], file });
  const related = stripComments(context.related ?? '');
  const code = stripComments(src);
  const kind = wrapperKind(code);
  const major = detectMajor(`${code}\n${related}`, context.tinymceVersion) ?? 8;
  const licensed = major >= 8 ? 'error' : 'warn';   // v7 only logs a console warning; v5/v6 need no key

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

  const isConfig = /tinymce\.init\s*\(|<Editor\b|<editor\b|<tinymce-editor\b|init\s*=\s*\{\{|\s:init\s*=|\[init\]\s*=|\.tinymce\s*\(\s*\{|init:\s*\{/.test(code);
  if (!isConfig) {
    if (!findings.length) add('info', 'no-config', 'No TinyMCE configuration found in this file.');
    return findings.sort((a, b) => rank(a) - rank(b));
  }

  const pluginsRaw = extractValue(code, 'plugins') ?? (kind === 'webcomponent' ? extractAttr(code, 'plugins') : null);
  const toolbarRaw = extractValue(code, 'toolbar') ?? (kind === 'webcomponent' ? extractAttr(code, 'toolbar') : null);
  const pluginsDynamic = pluginsRaw === null && /\bplugins\b\s*[:=]/.test(code);

  const byReference = pluginsRaw === null
    && /tinymce\.init\s*\(\s*[A-Za-z_$]|\b(?:init|conf|Conf)\s*=\s*(?:\{\s*[A-Za-z_$][\w.$]*\s*\}|"@?[A-Za-z_$][\w.$]*")|\[init\]\s*=\s*"[A-Za-z_$]|\sconfig\s*=\s*"/.test(code);
  if (byReference) {
    add('info', 'unverifiable-config', 'The configuration is passed by reference, so its plugins and options are not in this file.',
      'Pass the file that defines it as well.');
  }
  if (pluginsDynamic) {
    add('warn', 'unverifiable-plugins',
      'Could not read a literal `plugins` value — it may be built at runtime.',
      'Verify the plugin list by hand, or check `Object.keys(editor.plugins)` in the browser.');
  }

  const plugins = tokens(pluginsRaw);
  const loaded = new Set(plugins);
  const since = (v) => major >= majorOf(v);   // an identifier removed in v is only wrong from v onwards

  // 1. unknown plugin identifiers
  for (const p of plugins) {
    // Deprecated first: a deprecated plugin can still be present in the package,
    // so a "does it exist" check would let it through silently.
    if (cat.deprecated[p]) {
      add('error', 'deprecated-plugin', `\`${p}\` is deprecated.`, cat.deprecated[p]);
    } else if (p !== '_source' && removed[p]) {
      const r = removed[p];
      if (!since(r.removedIn)) continue;
      add('error', 'removed-plugin',
        `\`${p}\` was removed in TinyMCE ${r.removedIn} — it is not a plugin on TinyMCE ${major}.`,
        r.replacement ? `${r.note} Use \`${r.replacement}\` instead.` : r.note);
    } else if (cat.notInPackage?.[p]) {
      add('error', 'plugin-not-installable',
        `\`${p}\` is not available from tinymce-premium — ${cat.notInPackage[p]}.`,
        'Route the user to that product\'s own documentation; it will not load from `plugins`.');
    } else if (!known.has(p)) {
      major >= 8
        ? add('error', 'unknown-plugin', `\`${p}\` is not a plugin in tinymce or tinymce-premium.`,
          'Check the spelling against the available-plugins list; some plugins were removed across v6–v8.')
        : add('warn', 'unknown-plugin', `\`${p}\` is not a TinyMCE 8 plugin; this project targets TinyMCE ${major}, which the catalogue does not cover.`,
          'Check it against the plugin list for that version.');
    }
  }

  // 2. premium plugins missing required options — the silent-failure class
  for (const [plugin, opts] of Object.entries(cat.requiredOptions)) {
    if (!loaded.has(plugin)) continue;
    for (const opt of opts) {
      if (new RegExp(`\\b${opt}\\s*:`).test(code)) continue;
      add('error', 'missing-required-option',
        `\`${plugin}\` is loaded but \`${opt}\` is not set — it will fail silently.`,
        `Add \`${opt}\`. See references/premium-plugins.md.`);
    }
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
        `Use \`${renamed[b].now}\`.`);
      continue;
    }
    const providers = cat.toolbarButtonProviders[b];
    if (!providers) continue;                       // unknown button: stay quiet, avoid false positives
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
      `Use \`${renamedMenu[i].now}\`.`);
  }

  // 6. custom toolbar hides the AI buttons
  if (toolbarRaw !== null && !toolbarOff) {
    if (loaded.has('tinymceai') && !AI_BUTTONS.some((b) => buttons.includes(b))) {
      add('error', 'ai-buttons-hidden',
        'A custom `toolbar` is set with `tinymceai` loaded, but no AI buttons are listed — the AI features are invisible.',
        `Add ${AI_BUTTONS.map((b) => `\`${b}\``).join(', ')} to the toolbar string.`);
    }
  } else if (loaded.size && !toolbarOff) {
    add('info', 'default-toolbar', 'No literal `toolbar` — the default toolbar applies (which does surface the AI buttons).');
  }

  // 7. loaded but invisible
  if (toolbarRaw !== null) {
    const shown = new Set(buttons);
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
  // the web component has no licence-key attribute, so one written there does nothing
  const licenseProp = kind !== 'webcomponent' && /(?:^|[\s:[])(?:licenseKey|license-key|LicenseKey)\]?\s*=/m.test(code);
  const apiProp = /(?:^|[\s:[])(?:apiKey|api-key|ApiKey)\]?\s*=/m.test(code);
  const selfHostedWrapper = /\b(?:tinymceScriptSrc|tinymce-script-src|ScriptSrc)\s*=/.test(code);
  const licenseLits = credentialLiterals(code, 'license');
  // Cloud: a script URL here or in a related file, an API key prop or option, or jQuery's api_key setting.
  const cloud = ownCloud.length > 0 || cloudScripts(related).length > 0 || apiProp || apiInInit
    || /\bapi_key\s*:|(?:^|[\s:[])(?:apiKey|ApiKey)\]?\s*=/m.test(related)
    || (kind === 'webcomponent' && /\sapi-key\s*=/.test(code));

  if (major >= 7) {
    for (const l of licenseLits) {
      if (!isPlaceholder(l.value)) continue;
      add(licensed, 'placeholder-license-key',
        `The licence key is a placeholder (\`${l.value || '(empty)'}\`). TinyMCE treats it as an invalid key${major >= 8 ? ' and disables the editor: "the license key could not be validated"' : ' and logs a licence warning'}.`,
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

  if ((apiInInit || apiProp) && (kind === 'angular' ? licenseProp : inInit || licenseProp)) {
    add('error', 'mixed-credentials', 'Both an API key and a licence key are set — pick one channel.',
      'Cloud uses an API key; self-hosted uses `license_key`.');
  }

  if (major >= 8) {
    const v7 = licenseLits.find((l) => /^T7LK:/.test(l.value));
    if (v7) add('error', 'v7-license-key', `\`${v7.value}\` looks like a TinyMCE 7 key — v7 keys do not work on v8.`,
      'Get a v8 key (`T8LK:`) from the Tiny Account, or use `license_key: "gpl"`.');
  }

  // A key set in a file passed alongside counts: the files describe one editor. Angular's input defaults to 'gpl'.
  // A wrapper loads TinyMCE from Tiny Cloud — with `no-api-key` when no API key is given —
  // unless TinyMCE is already on the page or it is told where a self-hosted copy is.
  // A licence key does not change where TinyMCE loads from.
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
  if (localEditor && WRAPPERS.has(kind) && !apiProp && !cloud && !selfHostedTinymce.test(`${code}\n${related}`)) {
    add('info', 'unverifiable-source', '`Editor` comes from a local module, so where TinyMCE loads from is decided there.', 'Pass that module as well.');
  }
  const unkeyedCloud = WRAPPERS.has(kind) && !localEditor && !apiProp && !cloud && !selfHostedTinymce.test(`${code}\n${related}`);
  if (unkeyedCloud) {
    add('error', 'unkeyed-cloud',
      'No `apiKey` and no self-hosted TinyMCE, so the wrapper loads Tiny Cloud with `no-api-key` — the editor loads, then is disabled. A licence key does not change where TinyMCE is loaded from.',
      'For Tiny Cloud, set the `apiKey` prop. To self-host, point the wrapper at the build (`tinymceScriptSrc`, or `TINYMCE_SCRIPT_SRC` in Angular) or import `tinymce`, and set `licenseKey`. If TinyMCE is loaded in another file, pass that file too.');
  }

  const hasLicense = unkeyedCloud || inInit || licenseProp || kind === 'angular'
    || /\blicense_key\s*:|(?:^|[\s:[])(?:licenseKey|license-key|LicenseKey)\]?\s*=/m.test(related);
  if (major >= 7 && !cloud && !hasLicense) {
    const how = kind === 'webcomponent'
      ? 'The web component has no licence-key attribute: put `license_key` in a global config object and name it with the `config` attribute — or load from Tiny Cloud with the `api-key` attribute.'
      : WRAPPERS.has(kind)
        ? 'Set the wrapper\'s `licenseKey` prop (`gpl` for open source), or its `apiKey` prop for Tiny Cloud. With neither, the wrapper loads an unkeyed Tiny Cloud build.'
        : 'Set `license_key: "gpl"` for open source or a `T8LK:` key for commercial.';
    const webConfig = kind === 'webcomponent' && /\sconfig\s*=/.test(code);
    if (webConfig) {
      add('info', 'unverifiable-license', 'The web component takes its licence key from the global object named in `config`; check it sets `license_key`.');
    } else if (kind === 'webcomponent' && !/\ssrc\s*=/.test(code)) {
      add('error', 'placeholder-api-key',
        'The web component has neither `api-key` nor `src`, so it loads Tiny Cloud with `no-api-key` — the editor loads, then is disabled.',
        'Add the `api-key` attribute for Tiny Cloud, or `src` pointing at a self-hosted build plus a `config` object with `license_key`.');
    } else {
      add(licensed, 'missing-license-key',
        major >= 8
          ? 'No licence key. A self-hosted TinyMCE 8 editor without a valid `license_key` renders and then refuses typing — it is set to read-only.'
          : 'No licence key. TinyMCE 7 logs a licence warning without one; TinyMCE 8 sets the editor to read-only.',
        `${how} If this editor loads from Tiny Cloud through a script tag in another file, pass that file too so the check can see it.`);
    }
  }

  // 9. premium plugins on a gpl licence (Angular's default counts)
  const effective = licenseLits[0]?.value ?? (kind === 'angular' && !licenseProp ? 'gpl' : null);
  if (!cloud && effective?.toLowerCase() === 'gpl') {
    const p = plugins.filter((x) => premium.has(x));
    if (p.length) add('error', 'premium-on-gpl',
      `The licence key is \`gpl\`${kind === 'angular' && !licenseProp ? ' (the Angular wrapper\'s default)' : ''} with premium plugins: ${p.map((x) => `\`${x}\``).join(', ')}. They will not load.`,
      'Use a commercial or trial key, or remove the premium plugins.');
  }

  // 10. runtime-assembled config
  if (/\.\.\.[A-Za-z_$]/.test(code) && /plugins/.test(code)) {
    add('info', 'spread-detected', 'A spread was found near the config — some values may be assembled at runtime and were not checked.');
  }

  return findings.sort((a, b) => rank(a) - rank(b));
};

// ---- CLI (only when run directly, so `validate` stays importable) ----
// Compare real paths: an install shared between agents reaches this file through a
// symlink (for example .claude/skills/tinymce -> .agents/skills/tinymce), and a plain
// comparison would then skip the CLI and exit 0 with no output — a silent pass.
const realpath = (p) => { try { return realpathSync(p); } catch { return p; } };
const isMain = process.argv[1] && realpath(fileURLToPath(import.meta.url)) === realpath(process.argv[1]);
if (!isMain) { /* imported as a module */ } else {

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const files = args.filter((a) => !a.startsWith('--'));

if (!files.length) {
  console.error('usage: node <skill-dir>/scripts/validate-config.mjs [--json] <file> [<file>...]');
  process.exit(2);
}

/** The `tinymce` version in the nearest package.json that declares one — local, no network. */
const projectVersion = (file) => {
  let dir = dirname(resolve(file));
  for (;;) {
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      try {
        const j = JSON.parse(readFileSync(pkg, 'utf8'));
        const v = j.dependencies?.tinymce ?? j.devDependencies?.tinymce ?? j.peerDependencies?.tinymce;
        if (v) return v;
      } catch { /* unreadable package.json: keep looking */ }
    }
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
};

const texts = files.map((f) => { try { return readFileSync(f, 'utf8'); } catch (e) { return e; } });
const tinymceVersion = projectVersion(files[0]);
// Files passed together describe one editor: each is checked with the others as context,
// so a script tag in index.html and the init call in main.js are read as a pair.
const all = files.flatMap((f, i) => {
  if (texts[i] instanceof Error) return [{ level: 'error', rule: 'unreadable', message: `Could not read ${f}: ${texts[i].message}`, file: f }];
  const related = texts.filter((t, j) => j !== i && typeof t === 'string').join('\n');
  return validate(texts[i], f, { related, tinymceVersion });
}).sort((a, b) => rank(a) - rank(b));   // licence findings first across all files, not only within each

if (asJson) {
  console.log(JSON.stringify({ findings: all, verifiedAgainst: cat.verifiedAgainst }, null, 2));
} else {
  const icon = { error: '✗', warn: '!', info: 'i' };
  for (const f of all) {
    const see = f.mode ? `\n   See references/failure-modes.md → ${f.mode}` : '';
    console.log(`${icon[f.level]} ${f.level.toUpperCase().padEnd(5)} ${f.rule}\n   ${f.message}${f.fix ? `\n   → ${f.fix}` : ''}${see}\n`);
  }
  const e = all.filter((f) => f.level === 'error').length;
  const w = all.filter((f) => f.level === 'warn').length;
  console.log(all.length ? `${e} error(s), ${w} warning(s) across ${files.length} file(s).`
    : `No findings across ${files.length} file(s).`);
  console.log(`Catalogue verified against tinymce@${cat.verifiedAgainst.tinymce} (${cat.verifiedAgainst.date}).`);
}

process.exit(all.some((f) => f.level === 'error') ? 1 : 0);

}
