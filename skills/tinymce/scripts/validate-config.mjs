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
 * credential placed where a framework wrapper will overwrite it, and the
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

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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
  'premium-on-gpl': 'premium-on-gpl-licence',
  'credential-in-init': 'credential-in-wrapper-init',
  'v7-license-key': 'v7-license-key',
  'mixed-credentials': 'cloud-and-self-hosted-mixed',
  'removed-plugin': 'removed-identifier',
  'renamed-button': 'removed-identifier',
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
const PRIORITY = ['missing-license-key', 'v7-license-key', 'credential-in-init', 'mixed-credentials', 'premium-on-gpl'];
const rank = (f) => {
  const i = PRIORITY.indexOf(f.rule);
  return i !== -1 ? i : PRIORITY.length + { error: 0, warn: 1, info: 2 }[f.level];
};

const removed = cat.removedPlugins ?? {};
const renamed = cat.renamedToolbarButtons ?? {};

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

/** Strip line and block comments so commented plugin lists do not yield phantom identifiers. */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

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
    .flatMap((s) => s.split(/\s+/))
    .map((s) => s.trim())
    .filter((s) => s && s !== '|');
};

export const validate = (src, file = '<input>') => {
  const findings = [];
  const add = (level, rule, message, fix) => findings.push({ level, rule, message, fix, mode: FAILURE_MODE[rule], file });

  if (!/tinymce\.init\s*\(|<Editor|init\s*=\s*\{\{|init:\s*\{/.test(src)) {
    add('info', 'no-config', 'No TinyMCE configuration found in this file.');
    return findings;
  }

  const pluginsRaw = extractValue(src, 'plugins');
  const toolbarRaw = extractValue(src, 'toolbar');

  if (pluginsRaw === null) {
    add('warn', 'unverifiable-plugins',
      'Could not read a literal `plugins` value — it may be built at runtime.',
      'Verify the plugin list by hand, or check `Object.keys(editor.plugins)` in the browser.');
    return findings;
  }

  const plugins = tokens(pluginsRaw);
  const loaded = new Set(plugins);

  // 1. unknown plugin identifiers
  for (const p of plugins) {
    // Deprecated first: a deprecated plugin can still be present in the package,
    // so a "does it exist" check would let it through silently.
    if (cat.deprecated[p]) {
      add('error', 'deprecated-plugin', `\`${p}\` is deprecated.`, cat.deprecated[p]);
    } else if (p !== '_source' && removed[p]) {
      const r = removed[p];
      add('error', 'removed-plugin',
        `\`${p}\` was removed in TinyMCE ${r.removedIn} — it is not a plugin on TinyMCE 8.`,
        r.replacement ? `${r.note} Use \`${r.replacement}\` instead.` : r.note);
    } else if (cat.notInPackage?.[p]) {
      add('error', 'plugin-not-installable',
        `\`${p}\` is not available from tinymce-premium — ${cat.notInPackage[p]}.`,
        'Route the user to that product\'s own documentation; it will not load from `plugins`.');
    } else if (!known.has(p)) {
      add('error', 'unknown-plugin', `\`${p}\` is not a plugin in tinymce or tinymce-premium.`,
        'Check the spelling against the available-plugins list; some plugins were removed across v6–v8.');
    }
  }

  // 2. premium plugins missing required options — the silent-failure class
  for (const [plugin, opts] of Object.entries(cat.requiredOptions)) {
    if (!loaded.has(plugin)) continue;
    for (const opt of opts) {
      if (new RegExp(`\\b${opt}\\s*:`).test(src)) continue;
      add('error', 'missing-required-option',
        `\`${plugin}\` is loaded but \`${opt}\` is not set — it will fail silently.`,
        `Add \`${opt}\`. See references/premium-plugins.md.`);
    }
  }

  // 3. placeholder credentials that produce a broken editor
  for (const m of src.matchAll(/(uploadcare_public_key)\s*:\s*['"`]([^'"`]*)['"`]/g)) {
    if (/^(<[^>]*>|your[-_ ]|xxx|placeholder|todo|example|no-api-key$)/i.test(m[2]) || m[2] === '') {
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
  if (toolbarRaw !== null) {
    const buttons = tokens(toolbarRaw);
    for (const b of new Set(buttons)) {
      if (coreButtons.has(b)) continue;
      if (cat.deprecated[b]) { add('error', 'deprecated-button', `Toolbar button \`${b}\` is deprecated.`, cat.deprecated[b]); continue; }
      if (b !== '_source' && renamed[b]) {
        add('error', 'renamed-button',
          `Toolbar button \`${b}\` was renamed in TinyMCE ${renamed[b].renamedIn} — it renders nothing on TinyMCE 8.`,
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

    // 6. custom toolbar hides the AI buttons
    if (loaded.has('tinymceai') && !AI_BUTTONS.some((b) => buttons.includes(b))) {
      add('error', 'ai-buttons-hidden',
        'A custom `toolbar` is set with `tinymceai` loaded, but no AI buttons are listed — the AI features are invisible.',
        `Add ${AI_BUTTONS.map((b) => `\`${b}\``).join(', ')} to the toolbar string.`);
    }
  } else if (loaded.size) {
    add('info', 'default-toolbar', 'No literal `toolbar` — the default toolbar applies (which does surface the AI buttons).');
  }

  // 7. loaded but invisible
  if (toolbarRaw !== null) {
    const buttons = new Set(tokens(toolbarRaw));
    for (const p of plugins) {
      // Only premium plugins are worth flagging: a free plugin reached from the
      // menu bar is a normal setup, but an invisible premium plugin is a paid
      // capability the user never sees.
      if (!premium.has(p)) continue;
      const owns = Object.entries(cat.toolbarButtonProviders)
        .filter(([, v]) => v.includes(p)).map(([k]) => k)
        // suggest the button named after the plugin first — it is the canonical one
        .sort((a, b) => (b.startsWith(p) ? 1 : 0) - (a.startsWith(p) ? 1 : 0));
      if (owns.length && !owns.some((b) => buttons.has(b)) && !/menubar\s*:\s*false/.test(src)) {
        add('warn', 'plugin-not-surfaced',
          `\`${p}\` is loaded but none of its toolbar buttons are used — it may only be reachable from the menu.`,
          `Add one of ${owns.slice(0, 3).map((b) => `\`${b}\``).join(', ')} to the toolbar, or confirm the menu entry is enough.`);
      }
    }
  }

  // 8. credential placement
  const isWrapper = /<Editor[\s>]|tinymce-react|tinymce-vue|tinymce-angular|tinymce-svelte/.test(src);
  const inInit = /\b(api_key|license_key)\s*:/.test(src);
  const asProp = /\b(apiKey|licenseKey)\s*=/.test(src);
  if (isWrapper && inInit && !asProp) {
    add('error', 'credential-in-init',
      'A framework wrapper is in use and the credential is inside `init` — the wrapper overwrites it, yielding a read-only editor.',
      'Move it to the `apiKey` / `licenseKey` prop. See references/frameworks.md.');
  }
  if (/\bapi_key\s*:/.test(src) && /\blicense_key\s*:/.test(src)) {
    add('error', 'mixed-credentials', 'Both `api_key` and `license_key` are set — pick one channel.',
      'Cloud uses an API key; self-hosted uses `license_key`.');
  }
  const v7 = src.match(/license_key\s*:\s*['"`](T7LK:[^'"`]*)['"`]/);
  if (v7) add('error', 'v7-license-key', `\`${v7[1]}\` looks like a TinyMCE 7 key — v7 keys do not work on v8.`,
    'Get a v8 key (`T8LK:`) from the Tiny Account, or use `license_key: "gpl"`.');
  if (!inInit && !asProp && !/cdn\.tiny\.cloud/.test(src)) {
    add('error', 'missing-license-key',
      'No licence key. A self-hosted TinyMCE 8 editor without a valid `license_key` renders and then refuses typing — it is set to read-only.',
      'Set `license_key: "gpl"` for open source or a `T8LK:` key for commercial (a framework wrapper takes the `licenseKey` prop). ' +
      'Only if this editor is loaded from Tiny Cloud with an API key set in another file (for example a script tag in index.html) is this finding a false alarm — confirm that before dismissing it.');
  }

  // 9. premium plugins on a gpl licence
  if (/license_key\s*:\s*['"`]gpl['"`]/.test(src)) {
    const p = plugins.filter((x) => premium.has(x));
    if (p.length) add('error', 'premium-on-gpl',
      `\`license_key: 'gpl'\` is set with premium plugins: ${p.map((x) => `\`${x}\``).join(', ')}. They will not load.`,
      'Use a commercial or trial key, or remove the premium plugins.');
  }

  // 10. runtime-assembled config
  if (/\.\.\.[A-Za-z_$]/.test(src) && /plugins/.test(src)) {
    add('info', 'spread-detected', 'A spread was found near the config — some values may be assembled at runtime and were not checked.');
  }

  return findings.sort((a, b) => rank(a) - rank(b));
};

// ---- CLI (only when run directly, so `validate` stays importable) ----
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (!isMain) { /* imported as a module */ } else {

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const files = args.filter((a) => !a.startsWith('--'));

if (!files.length) {
  console.error('usage: node <skill-dir>/scripts/validate-config.mjs [--json] <file> [<file>...]');
  process.exit(2);
}

const all = files.flatMap((f) => {
  try { return validate(readFileSync(f, 'utf8'), f); }
  catch (e) { return [{ level: 'error', rule: 'unreadable', message: `Could not read ${f}: ${e.message}`, file: f }]; }
});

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
