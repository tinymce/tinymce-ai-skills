# Editor configuration

> Look up the **exact** option names, the full toolbar item list, and current
> plugin names in the live docs. This file carries the durable concepts and the
> mistakes that do not change between versions.

## The init call

Everything is configured through a single call:

```js
tinymce.init({
  selector: 'textarea',  // change this value according to your HTML
  plugins: [ /* ... */ ],
  toolbar: '...'
});
```

**For the plugin and toolbar contents, start from `starter-configs.md`** — it has
full open source and premium configurations to adapt. A handful of plugins in a
row is a smoke test, not a configuration.

`selector` uses CSS selector syntax and is **required**. `tinymce.init()` returns
a promise resolving to the created editors; `tinymce.remove()` tears them down.

For a target element you already hold a reference to, use `target` instead of
`selector`. Do not pass both.

### Configs assembled at runtime

Apps with several editors often build the config in a function (per page, per
field, per theme), so the validator sees a reference and reports `unverifiable`.
Render every variant the app builds to a static file and validate that.
Callbacks become stubs, which still prove each required option is present;
their behaviour is the health check's job at runtime.

```js
// snapshot-editor-configs.mjs (run with the project's TypeScript runner if the builder is .ts)
import { writeFileSync } from 'node:fs';
import { buildEditorConfig } from './src/editor/config.js'; // the project's own builder

const toJs = (v) =>
  typeof v === 'function' ? 'async () => ({})'
  : Array.isArray(v) ? `[${v.map(toJs).join(', ')}]`
  : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${toJs(x)}`).join(', ')} }`
  : JSON.stringify(v);

const variants = ['notes', 'email', 'document']; // every variant the app can build
writeFileSync('editor-configs.snapshot.js', variants
  .map((name) => `tinymce.init(${toJs({ selector: `#${name}`, ...buildEditorConfig(name) })});`)
  .join('\n'));
```

Pass the credential the way the real page does, or every variant is judged
self-hosted with no key: for Tiny Cloud, an HTML file with the cloud script tag
(the key read from the environment, the file deleted afterwards — never commit
it); for self-hosted, the `license_key` the wrapper's prop supplies.

```bash
node <skill-dir>/scripts/validate-config.mjs editor-configs.snapshot.js editor-page.html
```

## Editor modes

The mode is chosen in the core workflow (`SKILL.md`) and changes the DOM shape:

- **Classic (iframe)** — the default. Content lives in an **iframe**, isolated
  from page CSS. This isolation is the source of the most common styling
  confusion — see below.
- **Inline** — `inline: true`. Content is edited in place in the host page and
  **inherits page CSS**. No iframe.
- **Distraction-free** — inline plus a floating toolbar.

### What inline mode changes

- **Classic-only plugins.** `fullscreen`, `fullpagehtml`, `tinymceai`,
  `suggestededits` and `revisionhistory` are documented as not supported in
  inline mode, and `tinycomments` needs the sidebar, which inline and
  distraction-free editors do not have. The list is `classicOnly` in
  `scripts/catalogue.json`, so it can be read when the docs cannot be reached.
  These plugins can do more than fail quietly: in team testing, `tinymceai` in
  an inline editor threw during toolbar setup and the whole toolbar rendered
  empty. `tinymceai_sidebar_type: 'floating'` does not change that. When a user
  asks to switch to inline, say which of these the config loses and ask before
  removing them; see `failure-modes.md` → classic-only-plugin-inline.
- **Target element.** Inline mode edits a block element such as a `div`. It
  does not start on a `textarea`.
- **The toolbar appears on focus.** An inline editor builds its toolbar the
  first time it is focused and hides it on blur (`toolbar_persist: true` keeps
  it shown). A check that never focuses the editor never sees the toolbar.
  `scripts/health-check.mjs` focuses each inline editor before checking it.
- **Toolbar width.** The floating toolbar is as wide as `max_width`, else
  `width`, else the page to the right of the editor (TinyMCE 8.11 theme source).
  Set `max_width` to the editor's width when the toolbar spans the page.
- **Content styles.** `content_css` and `content_style` load into the host page
  in inline mode, so they can restyle the rest of the page. Style the edited
  element with the app's own CSS instead.

Source: https://www.tiny.cloud/docs/tinymce/latest/use-tinymce-inline/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.

## Features: plugins and toolbar are two steps

**Loading a plugin is what enables a feature** — the single most common
configuration mistake. `toolbar` only controls *which buttons show*; the feature
itself is enabled by naming its **plugin** in `plugins`. Surfacing a toolbar
feature is therefore two steps:

1. Add the plugin name to `plugins`.
2. Add its button identifier to `toolbar`.

A button named in `toolbar` whose plugin is absent simply does not render — there
is no error. Conversely a plugin loaded without its toolbar entry is active but
invisible.

Both accept a space-separated string or an array. `|` inserts a separator in
`toolbar`. The docs publish exhaustive lists of **available toolbar buttons** and
**available menu items**, each stating the plugin that provides it — use those
rather than guessing identifiers.

### Menu bar

`menubar` controls the top menu. It is a **space-separated list of menus**
(`file edit view insert format tools table help`), not a boolean list of items —
though `menubar: false` disables it entirely. Plugins contribute their own items
into the relevant menus automatically.

## Content styling (the iframe trap)

In classic mode the content is inside an iframe, so **page CSS does not reach it**.
Two options bridge this, and confusing them is a durable mistake:

- **`content_css`** — load a stylesheet **into the editor's content area** by URL.
- **`content_style`** — inject a CSS **string** into the content area. Useful for
  a few rules without a separate file.

Neither affects the editor **UI** (toolbar, menus, dialogs) — that is the skin.

Separately: **content authored in the editor is rendered elsewhere by your app.**
Whatever CSS you apply via `content_css` in the editor must also be applied to the
page that displays the saved output, or published content will not match what was
authored. TinyMCE does not scope this for you.

## Editor UI styling (the skin)

The toolbar, menus, dialogs and plugin panels (TinyMCE AI's sidebar among
them) are styled by the **skin**, not by `content_css`. In order of preference:

1. **A shipped skin.** `skin: 'oxide'` (the default) or `'oxide-dark'`, paired
   with `content_css: 'default'` or `'dark'`. The docs show choosing between
   them with `prefers-color-scheme`. The Enhanced Skins & Icon Packs page lists
   the other skins available.
2. **A custom skin**, built from the Oxide Less source by changing its
   variables, then loaded with `skin_url`. This is the documented way to match
   a site's colours, fonts and radii, and it applies to the plugin panels too.
3. **Page CSS that overrides `.tox` rules or sets `--tox-private-*`
   variables.** Not a supported interface: the docs recommend against
   modifying or overriding the skin's CSS rules directly, and the
   `--tox-private-*` names are private and can change in any release. If the
   user still wants it, keep every such rule in one file, say that it may
   break on any upgrade, and expect `references/custom-css-check.md` to apply
   at the next one.

The default icon pack's SVGs are `width="24" height="24"` with no `viewBox`,
so they do not scale. Code that places one outside TinyMCE's own UI (from
`editor.ui.registry.getAll().icons`, in a plugin's overlay, for example) must
give it a 24 × 24 px box, or add a `viewBox="0 0 24 24"`: a smaller CSS box
crops the drawing instead of shrinking it.

A skin changes appearance only. Where a panel opens is the editor's own
behaviour: change it with the options that control it (for TinyMCE AI,
`tinymceai_sidebar_type`), not with CSS or script that repositions it.

Sources: https://www.tiny.cloud/docs/tinymce/latest/editor-skin/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce,
https://www.tiny.cloud/docs/tinymce/latest/customize-ui/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce,
https://www.tiny.cloud/docs/tinymce/latest/creating-a-skin/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce,
https://www.tiny.cloud/docs/tinymce/latest/enhanced-skins-and-icon-packs/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.

## Size

`height` and `width` accept numbers or CSS strings. There are also
`min_height` / `max_height` and autoresize behavior via the `autoresize` plugin.
Setting height via external CSS on the original textarea does **not** work — the
editor replaces it.

## Data, lifecycle, and persistence

- **In vanilla JS** call `editor.getContent()` / `editor.setContent(html)`, and
  manage lifecycle with `tinymce.init()` / `tinymce.remove()`.
- **In the official wrappers you usually do not call `init()`** — the component
  does, and exposes its own binding (React's `value` + `onEditorChange`, Vue's
  `v-model`, Angular's `[(ngModel)]`). Use the binding rather than reaching for
  `getContent()`.
- **Form integration is automatic in the common case.** When the editor replaces a
  `<textarea>` inside a form, TinyMCE writes content back on submit. A great deal
  of hand-rolled save wiring is unnecessary.
  A wrapper renders that element itself, so a plain form submit carries the
  content only if the element has a name: in React, set the `textareaName`
  prop (classic editor only) rather than mirroring the content into a hidden
  input. A form that submits from component state needs neither.
- **Persistence is the integrator's call, and optional for a valid setup.** An
  initialized, rendering, typeable editor is "done."
- Default to storing **HTML** — `getContent()`'s default output.

## Content filtering

TinyMCE filters content on input, paste, and load. If markup disappears, it was
filtered, not lost — see `gotchas.md`. The relevant durable options are
`valid_elements`, `extended_valid_elements`, and `invalid_elements`. **TinyMCE 8
tightened sanitization** (a DOMPurify update); markup that survived on v7 may not
on v8.

## Localisation

UI language is set with `language`, and non-English translations require the
language pack to be available. Cloud builds resolve packs automatically;
self-hosted builds need the `langs` directory present. Content direction is
separate (`directionality`).

## TypeScript

Types **ship with the `tinymce` package** — no setup beyond installing. **Never
hand-write `.d.ts` shims.** The wrappers ship their own types.

## Content Security Policy

CSP-restricted apps need a policy that permits the editor's inline styles and,
for cloud builds, the CDN and license check origins. Be aware it is required;
look up the exact directives in the CSP guide rather than guessing.
