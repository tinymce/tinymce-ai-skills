# Gotchas, "don'ts," and troubleshooting

> `SKILL.md` already lists the non-negotiable rules. What follows is the residue:
> the traps too involved to compress into a bullet, the outdated habits worth
> unlearning, and a diagnostic table.

## Gotchas that need more than a one-liner

### The editor renders but will not accept typing

On a **self-hosted** build this is almost always **licensing**, not a bug. Without
a valid `license_key`, TinyMCE 8 sets the editor to `readonly`. It looks
initialized. The console carries a message advising to supply a valid key or add
`license_key: 'gpl'`.

Check, in order: is a `license_key` set at all; is it a **v8-format** key
(`T8LK:` / `GPL+T8LK:`) rather than a v7 key; for commercial self-hosted, is the
`licensekeymanager` addon present in the plugins directory. See `licensing.md`.

### Styling that "does not apply"

Classic mode puts content in an **iframe**, so page CSS does not reach it. Three
distinct things get confused:

1. **Editor UI** (toolbar, dialogs, plugin panels) — controlled by the skin; see
   "Editor UI styling" in `configuration.md`.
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
3. Note that **TinyMCE 8 tightened sanitization** via a DOMPurify update. Markup
   that survived on v7 can be stripped on v8 — check the v7→v8 migration guide
   before assuming a regression.

### Editors inside third-party dialogs and modals

TinyMCE renders its own dialogs, menus and floating toolbars in a body-level layer
(`.tox-tinymce-aux`), **outside the host modal's DOM**. Modal libraries (Bootstrap,
MUI, Radix / shadcn/ui, Headless UI) treat everything outside their content as
"outside", in up to three separate ways — check each one, because fixing one does
not fix the others:

1. **Focus trap.** The modal pulls focus back, so inputs in TinyMCE dialogs (link,
   template search, merge tag filter) will not accept typing. The documented fix
   stops the modal seeing focus moves into TinyMCE's UI — register it at page load,
   before any modal opens, so it runs ahead of the modal's own listener:

   ```js
   const isTinyMceUi = (el) => el instanceof Element && el.closest('.tox-tinymce, .tox-tinymce-aux') !== null;
   document.addEventListener('focusin', (e) => {
     if (isTinyMceUi(e.target)) e.stopImmediatePropagation();
   });
   // Traps that also watch focusout (Radix FocusScope) need the same for relatedTarget.
   document.addEventListener('focusout', (e) => {
     if (isTinyMceUi(e.relatedTarget)) e.stopImmediatePropagation();
   });
   ```

2. **Pointer lock.** Some modals block pointer events outside their content —
   Radix (and so shadcn/ui) modal dialogs and sheets set `pointer-events: none` on
   `<body>`. TinyMCE's body-level layer inherits it, so a click inside a TinyMCE
   dialog or menu **falls through to the modal's overlay and closes the modal**. No
   focus fix helps here; re-enable pointer events for TinyMCE's layer:

   ```css
   .tox-tinymce-aux { pointer-events: auto; }
   ```

   To confirm the diagnosis, `document.elementFromPoint(x, y)` over the TinyMCE
   dialog returns the modal's overlay instead of the dialog.

3. **Dismiss handlers.** Outside-click and Escape handlers close the modal.
   Pressing Escape in a TinyMCE menu then closes the whole modal — **losing the
   user's unsaved edits**. Ignore events that come from TinyMCE's UI; in Radix,
   on the dialog and sheet content:

   ```jsx
   <DialogPrimitive.Content
     onInteractOutside={(e) => { if (isTinyMceUi(e.target)) e.preventDefault(); }}
     onEscapeKeyDown={(e) => { if (isTinyMceUi(e.target)) e.preventDefault(); }}
   />
   ```

Verify inside the modal, not on a plain page: open each TinyMCE dialog and menu
the modal hosts (templates, merge tags, link, media), click and type inside it,
and press Escape in a menu — the modal must stay open. Also check z-index and
stacking context. Source for the focus fix:
<https://www.tiny.cloud/docs/tinymce/latest/bootstrap-cloud/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce>.
When a modal library needs a different fix, report it via `skill-feedback.md`.

## Don'ts — stale patterns models were trained on

These were valid in older TinyMCE versions and are now wrong. Models will suggest
them confidently — **actively steer away.**

- **Don't omit licensing.** Pre-v8 setups needed no key; v8 self-hosted does. This
  is the highest-frequency stale pattern by a wide margin.
- **Don't reuse a TinyMCE 7 license key** on v8 — the format changed.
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
  (The Angular wrapper's default `licenseKey: 'gpl'` next to an `apiKey` is not a
  mix: it is harmless on Tiny Cloud.)
- **Don't claim premium plugins are unavailable from npm.** `tinymce-premium` has
  been published publicly since TinyMCE 8.3.0 and is the recommended self-hosted
  path. The gate is the license key, not the registry.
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
| *The editor is disabled because the TinyMCE license key could not be validated* (console names the **License Key Manager**) | Self-hosted, a non-`gpl` key (or `licensekeymanager` listed), and the key manager did not load: not copied, or not imported in a bundle | Serve or import `licensekeymanager` from `tinymce-premium` at the same version. |
| *…Commercial License Key Manager plugin was unable to load additional required resources* | The key manager's `js/commerciallicensekeymanager.js` is missing: the folder was copied incompletely, or a bundle imported `plugin.js` | Copy the whole `licensekeymanager` folder; in a bundle import `licensekeymanager/index.js`. |
| *…the license key provided is invalid* `[key-format-invalid]` or another type | A TinyMCE 7 key, a placeholder, or a key pasted incompletely | Paste the exact TinyMCE 8 key from the Tiny account. |
| *…the license key is not valid with this version of TinyMCE* | The key is locked to another TinyMCE version | Install the version the key covers, or get a key for this one. |
| *…the license key has expired* / *will be disabled in the near future* | Time-based key expired or in its grace period | Replace the key before the grace period ends. |
| *The editor is disabled because the TinyMCE API key could not be validated* | `api_key` set on a self-hosted editor, or the key manager could not load on Tiny Cloud | Self-hosted: remove `api_key`. |
| *…an ONLINE+ license key can only be configured for a self-hosted deployment* / *…requires a secure context* | A trial key with a Tiny Cloud script or `apiKey`, or served over plain HTTP | Trial keys only on a self-hosted editor, over HTTPS or `localhost`. |
| *The "<plugin>" plugin requires a valid TinyMCE license key* / *One or more premium plugins are disabled due to license key restrictions* | A premium plugin with `license_key: 'gpl'`, or a plan that does not include it | A commercial key, or check the plan. |
| *The "<plugin>" plugin requires at least version X of TinyMCE* | `tinymce-premium` is newer than `tinymce` (often lockfile drift) | Install the same version of both. |
| *Failed to load plugin: <name> from url <url>* (or icons, language, model, license key manager) | The file is not served at that URL: assets not copied, wrong `base_url`, or the premium package missing | Open the URL; fix the copy step or `base_url`. |
| *Invalid value passed for the <option> option* | The option has the wrong type; TinyMCE ignores it and uses the default | Fix the value's type (a function where a function is expected, and so on). |
| *The token provider needs to return a promise* (Export, Import) | `*_token_provider` returns a value, not a Promise of `{ token }` | Return the `fetch(...)` chain, resolving to `{ token: '<jwt>' }`. |
| In-editor API key warning / "invalid API key" | Cloud build with a missing, wrong, or domain-restricted key | Check the key and its approved domains in the Tiny Account. |
| `window is not defined` / hydration error | Editor created during SSR | Load client-side only (Next `dynamic(ssr:false)`, Nuxt `<ClientOnly>`, Angular SSR guard, Svelte `onMount`). |
| `ssr: false is not allowed with next/dynamic in Server Components` | The `dynamic()` call sits in a Next.js App Router **Server Component** | Move the dynamic import into its own `'use client'` component and render that from the page — two-file pattern in `frameworks.md`. |
| Toolbar button missing | Plugin not named in `plugins`, or wrong button identifier | Add the plugin; check the available-toolbar-buttons list for the exact id. |
| Plugin has no visible effect | Plugin loaded but no toolbar/menu entry added | Add its button to `toolbar` or its item to a menu. |
| Premium plugin loads but does nothing | **Missing required option** — the most common premium failure; most say so only in the console | Check the required-config column in `premium-plugins.md`: `tinycomments_mode`, `revisionhistory_fetch`, `mergetags_list`, `advtemplate_list`, `tinymceai_token_provider`, `uploadcare_public_key`. |
| Premium plugin absent from `tinymce.activeEditor.plugins` | Self-hosted build without `tinymce-premium`, no commercial key, or not covered by the plan | `npm install tinymce-premium@^8` at a matching version plus a valid key, or use a cloud build. Check the plan if only some premium plugins are missing. |
| AI buttons not on the toolbar, plugin loaded | A custom `toolbar` string replaces the default one, which has the AI buttons (they stay in the Tools menu) | Add `tinymceai-chat`, `tinymceai-quickactions`, `tinymceai-review` to the toolbar string. |
| Console: *You need to specify the linkchecker_service_url setting*, *…requires the exportpdf_service_url to be configured*, *No service URL provided in "tinymceai_service_url" option* | Self-hosted service-backed plugin with no service: no `online_license_services_opt_in` on a trial key, or a commercial key with no service URL | Trial: `online_license_services_opt_in: true`. Commercial: set each `*_service_url` (TinyMCE AI: `https://tinymceai.api.tiny.cloud`). See `licensing.md`, `tinymceai.md`. |
| Notification or console `TinyMCE AI Error: …` (token, JWT, `aud`, permissions) | The token provider or the token it returns | Section 6 of `tinymceai.md` maps each message to its fix. |
| Trial license key rejected on a LAN address | Trial keys need a **secure context** | Serve over HTTPS or from `localhost`. |
| *Unable to initialize uploadcare due to the presence of incompatible plugins* | `uploadcare` alongside `image` or `editimage` | Remove the plugins the console names when Media Optimizer is in use. |
| Clicking inside a TinyMCE dialog or menu closes the surrounding modal | The modal sets `pointer-events: none` on `<body>` (Radix / shadcn/ui); TinyMCE's body-level layer inherits it and the click lands on the modal's overlay | `.tox-tinymce-aux { pointer-events: auto; }` — see "Editors inside third-party dialogs and modals" above. |
| Escape in a TinyMCE menu closes the whole modal | The modal's Escape handler sees the key event from TinyMCE's UI | Ignore Escape from `.tox-tinymce, .tox-tinymce-aux` in the modal (Radix: `onEscapeKeyDown`). |
| CSS ignored inside the editor | Classic mode iframe isolation | Use `content_css` / `content_style`, not page CSS. |
| Saved content looks wrong on the site | Editor content CSS not applied to the rendering page | Apply the same stylesheet where output is displayed. |
| Markup stripped on load or paste | Schema filtering; stricter v8 sanitization | Load the relevant plugin; widen with `extended_valid_elements`; check the v7→v8 guide. |
| 404s for skins / icons / plugins (self-hosted) | Static assets not served, or wrong `base_url` | Copy `node_modules/tinymce` to a served path and set `base_url`. |
| Editor UI broken inside a web component | Shadow DOM setup not followed | Route to the shadow DOM guide. |
| Lightning-bolt upgrade button unwanted | Community self-hosted promotion | Set `promotion: false`. |
| Editor invisible / zero height in a flex or tab container | Container has no resolved height, or was hidden at init | Set an explicit `height`; initialize after the container is visible. |

Every license and API key message, with its cause, is listed under **License Key
Error Messages** on
https://www.tiny.cloud/docs/tinymce/latest/license-key/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce; Tiny Cloud's
domain, referrer and entitlement notifications are on
https://www.tiny.cloud/docs/tinymce/latest/cloud-troubleshooting/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.
`scripts/health-check.js` reads the editor's notifications and adds the likely
cause to each.

When you solve something the docs do not explain, report it (`skill-feedback.md`).
