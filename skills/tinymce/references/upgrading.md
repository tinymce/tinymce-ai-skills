# Upgrading TinyMCE 5, 6, or 7 to TinyMCE 8

The goal of an upgrade is the **same editor on a newer version**: every feature the
users had is still there, existing content still loads and saves, the browser
console is clean, and the license is right for the new version. A project that
builds and shows an editor is not proof of any of that. Renamed options, removed
plugins, and a missing license key all fail without an error.

Work through the steps in order. Steps 1 and 2 change nothing in the project.

**Already on TinyMCE 8, moving to a newer 8.x?** A minor or patch bump inside 8
needs no license decision, no migration guide and no wrapper major, so use the
short path in "Within TinyMCE 8" at the end of this file instead of the steps
below.

## Where the facts come from

Three sources, used together:

1. **The validator's upgrade mode** (step 3). It ships with this skill and lists,
   for the files you pass it, every removed or renamed plugin, option, toolbar
   button, menu item, and API between the installed version and TinyMCE 8, with
   the release each change came in. Its data is checked against the TinyMCE
   source of each major version.
2. **The migration guide for the installed major, and the release notes** up to
   the target (step 4) — read live, never from memory. URLs are in
   `documentation-access.md`.
3. **The type definitions of the target version** (`node_modules/tinymce/tinymce.d.ts`
   after installing it). They are the final word on whether an API or option
   exists and what shape it has.

Do not upgrade from memory: models mix up which version removed what. Where the
guide and the validator or the type definitions disagree, go by the type
definitions and the validator, and name the disagreement in the report.

## 1. Find the current state

Do not change anything in this step.

1. **Installed version.** Read it from what is actually installed, not from the
   range in `package.json`: `node_modules/tinymce/package.json`, or the lockfile.
   For Tiny Cloud, the major is in the script URL (`…/tinymce/5/tinymce.min.js`).
   For a self-hosted copy in a served folder, the first lines of
   `tinymce.min.js` name the version. If these disagree — a `public/tinymce` copy
   older than `node_modules` — the browser runs the copy; note it.
2. **Every editor in the project.** Search for `tinymce.init(`, the wrapper
   components (`<Editor`, `<editor`, `<tinymce-editor`), `.tinymce(` (jQuery), and
   script tags that load TinyMCE. Large projects often have more than one editor,
   with different configurations.
3. **Channel and credential:** Tiny Cloud (API key in the script URL or the
   wrapper's `apiKey`), or self-hosted from npm or ZIP (`license_key`, if any).
4. **Framework wrapper** and its version: `@tinymce/tinymce-react`,
   `@tinymce/tinymce-vue`, `@tinymce/tinymce-angular`, `@tinymce/tinymce-svelte`,
   `@tinymce/tinymce-webcomponent`, `@tinymce/tinymce-jquery`, or
   `TinyMCE.Blazor`. Wrappers have their own version numbers.
5. **Premium plugins**, and how they are loaded: Tiny Cloud, the
   `tinymce-premium` package (8.3 and later), or a premium ZIP.
6. **Custom code**: the `setup` callback, `init_instance_callback`, custom plugins
   (`tinymce.PluginManager.add`, `external_plugins`), uses of the editor API
   anywhere in the application (`editor.`, `tinymce.`, `tinyMCE.`), custom skins
   and icon packs (`skin_url`, `icons_url`), and CSS that targets `.tox-*` classes
   — write that down as the style inventory in `custom-css-check.md`.
   A custom plugin written for TinyMCE 5 usually needs changes beyond renamed
   identifiers: since 6.0 plugins are no longer constructed with `new` (so code
   that relies on `this` breaks), there is no `execCommand` handler in the plugin
   interface, buttons use `enabled` and `setEnabled()` instead of `disabled` and
   `setDisabled()`, loaders return promises instead of taking callbacks, and a
   custom option must be registered with `editor.options.register` before
   `editor.options.get` returns it.
7. **Everything else that ships with the editor**:
   - **Language packs** — `language` and `language_url`. Packs are made for one
     major version; take TinyMCE 8 packs from the premium bundle, Tiny Cloud, or
     the community downloads (see the UI localization page).
   - **On-premises services** — spell checking, hyperlinking, image proxy,
     export and import. Their containers and service license keys have their own
     versions; check each one supports TinyMCE 8 (the pages are listed in
     `licensing.md`). TinyMCE 8.0 ships them as containers only (no Java WAR
     files), and from 8.4 Export to PDF needs version 2.0.0 or later of a
     self-hosted converter. Self-hosted TinyMCE AI is new in 8.7: see
     `tinymceai.md`.
   - **How premium plugins arrive** — a premium ZIP needs the TinyMCE 8 premium
     ZIP from the Tiny account; from 8.3 the `tinymce-premium` npm package is an
     alternative.
   - **Tests that drive the editor** — end-to-end tests that select `.tox-*` or
     `.mce-*` elements, or call removed APIs, change with the editor.
8. **The feature baseline.** If a browser MCP (Playwright, Chrome DevTools) is
   available, you must record it in the browser: open every page with an editor,
   evaluate `<skill-dir>/scripts/health-check.js`, and keep the report. With no
   browser MCP, `node <skill-dir>/scripts/health-check.mjs <url> --json` gives
   the same report if the project has Playwright. Its
   `editors` list gives each editor's configured and loaded plugins, its
   configured toolbar and the buttons it renders, and its mode. **Also save each
   editor's content** to a file outside the project, for the comparison in
   step 7:

   ```js
   JSON.stringify(tinymce.get().map((e) => ({ id: e.id, html: e.getContent() })));
   ```

   Use the project's own development server; if the page needs a login or a back
   end, ask the user to start it. Only if no browser is available, build the
   baseline from the configuration and say so in the report.
9. **Work on a branch**, so the upgrade can be reviewed and rolled back as one
   change.

## 2. Choose the target

- **The user names a version, or asks for the latest:** use it. The latest is
  `npm view tinymce version`.
- **Errors started after a version bump (a repair):** the project already declares
  the new version, so the starting point for the steps below is the **last
  version that worked**. Find it with `git log -p -- package.json <lockfile>`, or
  ask.
- **The intent is not clear** — "update TinyMCE": ask one question, giving the
  installed version and the latest TinyMCE 8 release, and wait.

**Never downgrade.** If the target is older than what is installed, stop and ask.
**TinyMCE 4** is out of scope: point to the 4→8 migration guide and stop.

**Before step 3, raise the license decision** — see `## Licensing across the
upgrade` below. It is the one decision the user, not the agent, must make, and it
can change the cost of the upgrade. The validator lists it first.

## 3. Get the upgrade worklist

Pass every file that configures an editor, every custom plugin file, every file
that calls the editor API, and the stylesheets and end-to-end tests that target
the editor (`.css`, `.less`, `*.spec.*`): the checks for changed markup and
selectors run on every file passed.

```bash
node <skill-dir>/scripts/validate-config.mjs --upgrade src/editor.js src/plugins/*.js index.html
```

`--upgrade` reads the installed version as in step 1 (or take it from `--from 5`,
`--from 6`, or `--from 7`, which you need for a repair), and reports **every change
between that version and TinyMCE 8 that it can detect in the files**, for every
editor they configure, grouped by the release it came in. Changes older than the
installed version are listed as already ignored: the project has been running
without them.

- removed and renamed **plugins**, **options**, **toolbar buttons**, and **menu
  items**, with the replacement where there is one,
- removed and changed **APIs** in custom code — for example `editor.settings`,
  `tinymce.editors`, `editor.setMode`, and an `images_upload_handler` that uses
  callbacks instead of returning a promise,
- changed **defaults** that alter behavior or saved HTML without any code change,
  as information to check with the user,
- the **license** requirement for TinyMCE 8.

Each finding names its file and line. Keep this list: it is the backbone of the
checklist in step 5. The validator reads source text, not running code: a
configuration assembled at runtime is reported as unverifiable, and a clean run
is not proof — the guide, the release notes, and the browser check still apply.

## 4. Read the guide and the release notes

The validator covers what can be detected in code. The guide also explains
behavior, styling, and data-format changes, so it must be read too.

1. **The migration guide for the installed major**: `migration-from-5x-to-8x`,
   `migration-from-6x-to-8x`, or `migration-from-7x`. It covers every release up
   to 8.0.
2. **The release notes of the installed major after the installed version** — for
   7.3, the 7.4 to 7.9 notes; for 6.4, 6.5 to 6.8. The guide describes the jump
   from the major as a whole, and changes made inside it are easy to miss. The
   changelog page of each major (`documentation-access.md`) links its notes.
3. **The release notes for every 8.x release after 8.0, up to the target.** Take
   the list from `https://www.tiny.cloud/docs/tinymce/latest/changelog/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`
   and read the *Changes*, *Removed*, *Deprecated*, and *Known issues* sections.
   For a repair that starts within 8.x, read only the releases after the last
   working version.
4. **The changelog of each wrapper** you will move to a new major.

Give each page to a sub-agent with the prompt in `guide-reader-prompt.md`, so the
answers come back in one shape. The sub-agents only read; you make every change.

## 5. Make the checklist

Merge the validator's findings and every change the pages describe into one list.
Mark each entry:

- **apply** — it affects this project. Name the file you will change.
- **not applicable** — it does not. Give the reason, for example "no custom
  plugins".

Decide from what the entry says, not from its heading. **Before marking an entry
not applicable, search the project for every name it mentions** — options,
plugins, toolbar and menu identifiers, commands, events, APIs, CSS classes. A
change that names nothing (a changed default, a styling change) needs a reason
tied to this project, not "probably fine".

**A feature whose open source plugin became premium** (`imagetools` → `editimage`,
`toc` → `tableofcontents`, `template` → `advtemplate`, and the others the
validator reports as removed with a premium replacement) is **the user's
decision, not an entry to apply.** Before changing anything, list each one with
three choices and what each costs:

- **The premium plugin**: the same feature, maintained, and it needs a
  commercial license or Tiny Cloud.
- **Drop the feature**: say what users lose, and whether existing content that
  uses it still displays (a `mce-toc` block is still HTML).
- **Keep a copy in the project**: port the old plugin's source as a custom
  plugin. It works, but the project now maintains it, and the old source's
  license (LGPL 2.1 for TinyMCE 5) comes with it.

Do not port old plugin source on your own initiative, even when the user asked
to stay on open source: that rules out the first choice, not the other two.

## 6. Apply the upgrade

1. **Packages.** Move `tinymce` and `tinymce-premium` to the **same** target
   version. Move each wrapper to a version that supports TinyMCE 8 and the
   project's framework version — see `## Framework wrappers` below. Remove
   `@types/tinymce` if present: it is an empty, deprecated package, and TinyMCE
   ships its own types. Install with the project's own package manager and let it
   update the lockfile; never edit the lockfile by hand.
2. **Tiny Cloud URL.** Change the major in the script URL
   (`/tinymce/5/` → `/tinymce/8/`), or the wrapper's `cloudChannel` if it is set.
   The API key stays the same; check its approved domains still match. **Change
   the wrapper, the channel and the configuration together:** the wrapper
   versions below default to Tiny Cloud's TinyMCE 8 channel, so moving the wrapper
   on its own runs TinyMCE 8 with the old configuration. To move editor by
   editor, set `cloudChannel` explicitly on each one. A self-hosted wrapper
   (`tinymceScriptSrc` and the like) must point at the new copy.
3. **Bundled builds.** A bundle that imports TinyMCE's files needs
   `import 'tinymce/models/dom'` from 6.0 (without it the editor never
   initializes), and its skin and content CSS imports checked again: `skin.js`
   imports go with the default `skin`, CSS imports with `skin: false` (see
   `failure-modes.md` → `bundled-skin-disabled`). Every premium plugin in the
   bundle comes from `tinymce-premium` at the same version as `tinymce`, and the
   License Key Manager is imported from its `index.js`, which brings the files it
   loads later.
4. **Look and feel.** 6.0 changed the default skin; `skin: 'tinymce-5'` (or
   `'tinymce-5-dark'`) keeps the TinyMCE 5 look if the user wants it. Custom
   skins, icon packs and CSS that target `.tox-*` must be rebuilt or checked
   against TinyMCE 8: 7.0 added custom tooltips, 7.1 made the dialog title an
   `h1`, and 8.0 split each split button into two. Follow `custom-css-check.md`
   when the style inventory from step 1 is not empty.
5. **Credential.** Apply the license decision from step 2.
6. **Language packs**, where the project has them: replace them with TinyMCE 8
   packs (named with hyphens, such as `en-GB`, since 8.0).
7. **Every `apply` entry** from the checklist: options, plugins, toolbar and menu
   identifiers, custom code. Change only what the entry requires — an upgrade is
   not the moment to redesign the toolbar.
8. **Deprecated APIs too.** A deprecated API that still works is an unfinished
   upgrade: it breaks in the next major. The validator lists the ones it finds,
   and TinyMCE logs a console warning for deprecated options, plugins, and some
   APIs (for example `editor.fire`). `tinymce.d.ts` does not mark deprecations, so
   do not rely on the types for this.
9. **Old version strings.** Search the project for the old version number and
   major (`/tinymce/5/`, `5.10`, `tinymce@5`), excluding `node_modules`, build
   output, `.git`, and lockfiles. Version numbers in code — CDN URLs, constants,
   Docker files, CI caches — are in no guide.
10. **Self-hosted files.** Run the step that copies TinyMCE into the served folder
   again — `npm install tinymce@8` does not run the project's `postinstall` — and
   rebuild custom skins and icon packs against TinyMCE 8 if the project has them.
   See `deployment.md`.

## 7. Verify

**Do not report the upgrade as done before this step.** Do not simulate typing.

1. **Build and type-check** with no errors; run the project's tests.
2. **Validate again, without `--upgrade`**:
   `node <skill-dir>/scripts/validate-config.mjs <the same files>`. It must report
   no errors for TinyMCE 8.
3. **In the browser** (required when a browser MCP is available): stop the
   development server, clear the bundler cache (for example `vite --force`, or
   delete `.next/`, `.angular/cache`, `node_modules/.vite`), start it again, and
   open every page that has an editor. Then:
   - `tinymce.majorVersion` is `8` and the health check's `version` is the
     target. An older version means a stale copy or cache is being served.
   - The health check passes for **every editor**.
   - **Compare with the baseline, plugin by plugin and button by button**, not by
     count. Every plugin from the baseline is loaded, unless the checklist removed
     or renamed it and the replacement is loaded. Compare the configured toolbar
     identifiers first — every one is still there, under its new name where it
     was renamed — then the rendered buttons. Buttons in a collapsed toolbar
     overflow are not rendered until it is opened, so a rendered list can differ
     when nothing was lost.
   - The **console** shows no errors, and none of TinyMCE's warnings about removed
     or deprecated options and plugins.
   - **Content**: load the same content and check it against the baseline copy,
     saved as one `.html` file per editor:
     `node <skill-dir>/scripts/health-check.mjs <url> --expect-content before.html [--editor <id>]`,
     or set `window.TINYMCE_EXPECTED_CONTENT` to that HTML before evaluating
     `health-check.js`. It reports lost text, headings, lists and their nesting,
     links, images, tables and formatting, and ignores serialization. Then diff
     `editor.getContent()` against the saved HTML for what it does not judge:
     changed defaults can alter the saved HTML (for example `<s>` instead of a
     styled `<span>` for strikethrough). These are expected when a guide or the
     validator announced them; name each one, because they matter to anything
     downstream that reads the HTML. The check also ignores HTML comments, so look
     for those in the diff.
   - **Real saved documents**, not only the sample: ask for a handful of stored
     documents that use the most features, load each into the upgraded editor,
     and diff `getContent()` against what was stored. Look for colors rewritten
     as hex, table heights and alignment, `<strike>`, decorative images, and
     **HTML comments**: from 8.0, comments that contain markup and conditional
     comments may be removed when content is loaded, and are then lost at the
     next save (`allow_html_in_comments` keeps them, at a security cost). The user
     decides whether to migrate stored content in bulk or accept the change on
     the next edit, and tells whoever consumes the HTML (email, PDF, search).
   - **The project's custom styles**: run the selector check and the computed
     style comparison in `custom-css-check.md`, sections 2 and 3, when the style
     inventory is not empty.
   - **End-to-end tests**: selectors that use button `title` attributes, a
     `div.tox-dialog__title`, or the old split-button markup, and the More
     button's `aria-pressed` (now `aria-expanded`), need updating.
4. **Without a browser**, give the user these checks and the baseline, and say
   in the report that they were not run.

## 8. Report

- The old and new versions of TinyMCE and of each wrapper.
- Each change, with its file and the finding or guide section that required it.
- The entries marked not applicable, with their reasons.
- Whether the baseline still holds; any feature removed with the user's
  agreement, or that could not be kept, and why.
- What is left for the user: the license or key, approving domains, changed saved
  HTML that downstream code or tests depend on, and anything you could not verify.
- Any place where the guide disagreed with the source or was missing a change.

## Licensing across the upgrade

The open source license and the key requirement both changed between 5 and 8:

| Version | License | License key |
|---|---|---|
| 5.x | LGPL 2.1 | None |
| 6.x | MIT | None |
| 7.x | GPL 2.0 or later, or a commercial license | Optional: `'gpl'` or a commercial key. Without one, a console warning only. |
| 8.x | GPL 2.0 or later, or a commercial license | **Required when self-hosted.** `'gpl'`, or a commercial key starting `T8LK:` (`GPL+T8LK:` for GPL use with premium plugins). Without a valid one, the editor is disabled (read-only). TinyMCE 7 keys do not work. |

What to do depends on the channel:

- **Tiny Cloud.** The API key keeps working; the subscription covers the license.
  Change the major in the script URL or the wrapper's `cloudChannel`, and set no
  `license_key`.
- **Self-hosted, with a commercial agreement.** The customer needs a TinyMCE 8
  key from their Tiny account, and the `licensekeymanager` addon from
  `tinymce-premium` (see `licensing.md`). If they do not have the key yet, make
  every other change, mark the one place it goes, and say it is missing — do not
  invent one.
- **Self-hosted, open source.** `license_key: 'gpl'` means using TinyMCE under
  the GPL. For a project coming from 5 (LGPL) or 6 (MIT), that is a change of
  license terms for the application that ships the editor. **This is the
  customer's decision, not the agent's**: say plainly that the license changed,
  and ask whether they will use TinyMCE under the GPL or a commercial license.
  Do not set `'gpl'` silently for a commercial product. If the decision will
  take time, finish every other change and leave `license_key` as the one
  marked, missing item.

## Framework wrappers

The wrappers have their own version numbers. Each needs a version that supports
TinyMCE 8 **and** the project's framework version. The minimums below support
TinyMCE 8 and default to its Tiny Cloud channel; take the latest release that
fits the framework, and read the wrapper's changelog between the installed and
target versions.

| Wrapper | Minimum for TinyMCE 8 | Framework | What changes on the way |
|---|---|---|---|
| `@tinymce/tinymce-react` | 6.3.0 | React 16.7 to 19 | `tinymce` became an optional peer dependency: a self-hosted project installs `tinymce@8` itself. The `outputFormat` prop was removed in 4.0. Use the `licenseKey` prop. |
| `@tinymce/tinymce-vue` | 6.3.0 | Vue 3 only | Vue 2 cannot run TinyMCE 8: the last Vue 2 wrapper is 3.x, so the application must move to Vue 3 first. Put the key in the `licenseKey` prop — a `license_key` in `:init` is replaced. |
| `@tinymce/tinymce-angular` | 9.1.0 | Angular 16 or later, rxjs 7.4 or later | Angular 15 or older must be upgraded first. Set the `licenseKey` input: from 9.1.1 it defaults to `'gpl'`, so a commercial key left in `[init]` is replaced by `'gpl'`. |
| `@tinymce/tinymce-svelte` | 3.2.0 (Svelte 4), 4.0.0 (Svelte 5) | Svelte 4 or 5 | Its props are `channel`, `scriptSrc`, `conf`, and `licenseKey`. A key in `conf` is replaced by the `licenseKey` prop. |
| `@tinymce/tinymce-webcomponent` | 2.3.0 | Any | There is no license-key attribute: set `license_key` in the object named by the `config` attribute. |
| `@tinymce/tinymce-jquery` | 2.2.0 | jQuery (4 from 2.3.0) | TinyMCE 5 shipped the jQuery integration inside the `tinymce` package (`jquery.tinymce.js`); from 6.0 it is this separate package. `$(el).tinymce({…})` returns a promise. Keep `license_key` in the settings. |
| `TinyMCE.Blazor` (NuGet) | 2.2.0 | .NET 8 | Use the `LicenseKey` parameter. |

Two changes that are easy to miss:

- **`disabled` no longer means read-only.** React 6.2, Vue 6.2, Svelte 3.1,
  Blazor 2.1, and Angular 9 added a separate `readonly` prop; with TinyMCE 7.6 or
  later, `disabled` maps to the editor's own `disabled` option. Code that used
  `disabled` to make the editor read-only should use `readonly`.
- **TypeScript may reject `cloudChannel: '8'`** on older wrapper versions (React
  before 6.3, Angular before 9.1, Svelte before 3.2). Upgrade the wrapper rather
  than casting the type away.

## Within TinyMCE 8

A bump from one 8.x release to another (8.10.2 to 8.11.1, say) keeps the
license key, the wrapper major and the plugin identifiers. The validator has
nothing to list (`--upgrade` reports `already-on-8`), so the release notes are
the worklist:

1. **Current and target.** The installed version from
   `node_modules/tinymce/package.json` (and `tinymce-premium`, which moves with
   it), the target from `npm view tinymce version` unless the user named one.
2. **Baseline.** Run the validator without `--upgrade` and keep its findings:
   they were there before you. With a browser available, take the health check
   and save each editor's `getContent()`, as in step 1.
3. **Read the release notes of every 8.x release after the installed one, up to
   the target** — the list is on the changelog page (step 4, item 3), each page
   through the sub-agent prompt in `guide-reader-prompt.md`. Check each
   *Changes*, *Removed*, *Deprecated* and *Known issues* item against the
   project, and note what does not apply and why: that note is the report.
4. **Bump `tinymce`, and `tinymce-premium` to the same version**, with the
   project's package manager. Check the wrapper's `peerDependencies` still accept
   it. Clear the bundler's cache (Vite: `node_modules/.vite`), and for a
   self-hosted copy, re-run the step that copies the files.
5. **Verify** as in step 7: build, validator, and the health check, whose
   `version` must be the target. Compare the content with the baseline.

