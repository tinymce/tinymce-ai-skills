# Gotchas, "don'ts," and troubleshooting

> `SKILL.md` already lists the non-negotiable rules. What follows is the residue:
> the traps too involved to compress into a bullet, the outdated habits worth
> unlearning, and a diagnostic table.

## Gotchas that need more than a one-liner

### The editor renders but will not accept typing

On a **self-hosted** build this is almost always **licensing**, not a bug. Without
a valid `license_key`, TinyMCE 8 sets the editor to `readonly`. It looks
initialised. The console carries a message advising to supply a valid key or add
`license_key: 'gpl'`.

Check, in order: is a `license_key` set at all; is it a **v8-format** key
(`T8LK:` / `GPL+T8LK:`) rather than a v7 key; for commercial self-hosted, is the
`licensekeymanager` addon present in the plugins directory. See `licensing.md`.

### Styling that "does not apply"

Classic mode puts content in an **iframe**, so page CSS does not reach it. Three
distinct things get confused:

1. **Editor UI** (toolbar, dialogs) — controlled by the skin.
2. **Content inside the editor** — `content_css` / `content_style`.
3. **Saved content rendered on your own page** — your app's CSS, which you must
   keep in sync with `content_css` yourself.

A complaint of "my CSS is ignored" is nearly always (2) being attempted from (1)'s
position. Inline mode (`inline: true`) has no iframe and inherits page CSS, which
is sometimes the real answer.

### Content is silently stripped

TinyMCE filters markup on load and paste against its schema. Content that is not
valid for the configured schema is removed **without an error**. Fix order:

1. **Load the plugin** for that content (tables, lists, media) — usually the right
   answer.
2. Widen the schema with `extended_valid_elements` (or `valid_elements` for full
   control).
3. Note that **TinyMCE 8 tightened sanitisation** via a DOMPurify update. Markup
   that survived on v7 can be stripped on v8 — check the v7→v8 migration guide
   before assuming a regression.

### Editors inside third-party dialogs and modals

Dialog systems (Bootstrap, MUI, Radix, Headless UI) **trap focus**, which fights
the editor's dialogs and floating toolbars — these render in a body-level layer
outside the modal DOM. Symptoms: dialogs unclickable, dropdowns closing instantly,
link/image dialogs that will not accept input. Fixes: exclude TinyMCE's UI from
the focus trap; check z-index and stacking context. When you find a working fix,
report it via `skill-feedback.md`.

## Don'ts — stale patterns models were trained on

These were valid in older TinyMCE versions and are now wrong. Models will suggest
them confidently — **actively steer away.**

- **Don't omit licensing.** Pre-v8 setups needed no key; v8 self-hosted does. This
  is the highest-frequency stale pattern by a wide margin.
- **Don't reuse a TinyMCE 7 licence key** on v8 — the format changed.
- **Don't use a v4- or v5-era `plugins` list.** These plugin identifiers no longer
  exist, and naming one in `plugins` is an error. Per the TinyMCE migration guides:
  - **Folded into core in 6.0** — no plugin needed: `paste`, `hr`, `print`,
    `noneditable`, `colorpicker`, `contextmenu`, `textcolor` (use the `forecolor`
    and `backcolor` buttons), `textpattern` (use the `text_patterns` option),
    `tabfocus`.
  - **Removed in 6.0, with a premium replacement:** `imagetools` → `editimage`,
    `fullpage` → `fullpagehtml`, `toc` → `tableofcontents`.
  - **Removed in 6.0, no replacement:** `bbcode`, `legacyoutput`, `spellchecker`
    (spell checking is the premium `tinymcespellchecker`).
  - **Removed in 7.0:** `template` → the premium `advtemplate`.

  **`table` and `nonbreaking` are still plugins.** Some migration material
  describes them as absorbed into core; they are not, and still belong in
  `plugins`. Verify any identifier against the plugin catalogue or the live plugin
  list before configuring it.
- **Don't use the v4/v5 mobile theme** (`theme: 'mobile'`) — it was removed in
  6.0. The `mobile` option itself still exists for mobile-specific overrides.
- **Don't hand-write TypeScript declarations** — types ship with the package.
- **Don't assume the wrapper bundles the editor.** It does not; see
  `frameworks.md`.
- **Don't mix an API key and a self-hosted `license_key`** in the same init.
- **Don't claim premium plugins are unavailable from npm.** `tinymce-premium` has
  been published publicly since TinyMCE 8.3.0 and is the recommended self-hosted
  path. The gate is the licence key, not the registry.
- **Don't use the `ai` plugin or `ai_request`** — that is the deprecated AI
  Assistant. TinyMCE AI is `tinymceai` with `tinymceai_token_provider`.
- **Don't ship a five-plugin config as a finished setup.** See
  `starter-configs.md`.

## Diagnostic table

To live-debug in a real browser, drive it with the **Playwright MCP** or the
**Chrome DevTools MCP** — inspect the editor instance, iframe DOM, and console
while reproducing.

| Symptom | Likely cause | Fix |
|---|---|---|
| Editor renders, cannot type, **wrapper integration** | `license_key` placed in the config; Vue and Svelte drop it (Angular swaps in `gpl`) | Move it to the wrapper's `licenseKey` prop — see `frameworks.md`. Silent in JavaScript projects. |
| Editor renders, cannot type (self-hosted) | Missing / invalid / v7-format `license_key` | Set a v8 key or `license_key: 'gpl'`; add `licensekeymanager` for commercial self-hosted. |
| In-editor API key warning / "invalid API key" | Cloud build with a missing, wrong, or domain-restricted key | Check the key and its approved domains in the Tiny Account. |
| `window is not defined` / hydration error | Editor created during SSR | Load client-side only (Next `dynamic(ssr:false)`, Nuxt `<ClientOnly>`, Angular SSR guard, Svelte `onMount`). |
| `ssr: false is not allowed with next/dynamic in Server Components` | The `dynamic()` call sits in a Next.js App Router **Server Component** | Move the dynamic import into its own `'use client'` component and render that from the page — two-file pattern in `frameworks.md`. |
| Toolbar button missing | Plugin not named in `plugins`, or wrong button identifier | Add the plugin; check the available-toolbar-buttons list for the exact id. |
| Plugin has no visible effect | Plugin loaded but no toolbar/menu entry added | Add its button to `toolbar` or its item to a menu. |
| Premium plugin loads but does nothing | **Missing required option** — the most common premium failure, and silent | Check the required-config column in `premium-plugins.md`: `tinycomments_mode`, `revisionhistory_fetch`, `mergetags_list`, `advtemplate_list`, `tinymceai_token_provider`, `uploadcare_public_key`. |
| Premium plugin absent from `tinymce.activeEditor.plugins` | Self-hosted build without `tinymce-premium`, no commercial key, or not covered by the plan | `npm install tinymce-premium@^8` at a matching version plus a valid key, or use a cloud build. Check the plan if only some premium plugins are missing. |
| AI buttons nowhere to be seen, plugin loaded | A custom `toolbar` string was set — AI buttons are automatic **only** when `toolbar` is omitted | Add `tinymceai-chat`, `tinymceai-quickactions`, `tinymceai-review` to the toolbar string. |
| Self-hosted premium reports "service URL is not set" | Service-backed plugin without `online_license_services_opt_in` (trial) or a self-hosted service | Set `online_license_services_opt_in: true`, or configure the self-hosted service. See `licensing.md`. |
| Trial licence key rejected on a LAN address | Trial keys need a **secure context** | Serve over HTTPS or from `localhost`. |
| Duplicate image buttons / conflicting upload handlers | `uploadcare` included alongside `image` / `editimage` | Remove `image` and `editimage` when Media Optimizer is in use. |
| CSS ignored inside the editor | Classic mode iframe isolation | Use `content_css` / `content_style`, not page CSS. |
| Saved content looks wrong on the site | Editor content CSS not applied to the rendering page | Apply the same stylesheet where output is displayed. |
| Markup stripped on load or paste | Schema filtering; stricter v8 sanitisation | Load the relevant plugin; widen with `extended_valid_elements`; check the v7→v8 guide. |
| 404s for skins / icons / plugins (self-hosted) | Static assets not served, or wrong `base_url` | Copy `node_modules/tinymce` to a served path and set `base_url`. |
| Editor UI broken inside a web component | Shadow DOM setup not followed | Route to the shadow DOM guide. |
| Lightning-bolt upgrade button unwanted | Community self-hosted promotion | Set `promotion: false`. |
| Editor invisible / zero height in a flex or tab container | Container has no resolved height, or was hidden at init | Set an explicit `height`; initialise after the container is visible. |

When you solve something the docs do not explain, report it (`skill-feedback.md`).
