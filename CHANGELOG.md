# Changelog

All notable changes to the TinyMCE skills are documented here.

Because these skills are documentation for agents rather than an API, versions
follow this rule of thumb:

* **patch** — typos, clarifications, link fixes, small corrections that do not
  change what the agent is told to do,
* **minor** — new guidance, a new reference file, a new skill, meaningful changes
  to existing instructions,
* **major** — a removed or renamed skill, or a change that breaks how the skill
  is installed or consumed.

## 0.8.0

### New: TinyMCE AI setup

* **`references/tinymceai.md`** covers TinyMCE AI on Tiny Cloud, on a self-hosted
  editor and with the on-premises service: which service URL each setup needs,
  the token provider contract, how the JWT is signed and what `aud` holds in each
  setup (RS256 and the API key on Tiny Cloud; HS256, the access key's API Secret
  and the Environment ID on-premises), a starting permission set, the trial demo
  service, the editor side of an on-premises deployment, and what each error
  message means. Details that change often (models, the service container) are
  linked, not copied.
* **A self-hosted editor with a commercial key needs `tinymceai_service_url`.**
  The trial opt-in fills it in for trial keys only, so moving from a trial to a
  paid key broke TinyMCE AI. The examples in `premium-plugins.md` and
  `failure-modes.md` that showed self-hosted AI without it are corrected.
* **Validator:** `ai-service-url-missing`, `ai-service-url-path` (a URL with an
  API path), `ai-admin-permission` (`ai:admin` in code passed to it),
  `ai-jwt-hs256-cloud`, `ai-version-too-old` (self-hosted below 8.7), and a
  placeholder key in the demo identity service URL. The token-endpoint checks
  run on every file passed, so pass the server file too. New failure modes
  `tinymceai-service-url-missing` and `tinymceai-token`.
* **`ai-buttons-hidden` is a warning while the menu bar is shown,** because the
  default Tools menu lists the AI items; an error only with `menubar: false`.
  Individual `ai-quickactions-…` and `ai-chat-…` items count as AI buttons.

### Upgrades

* **22 more upgrade entries**, each verified against the TinyMCE 8.10.1 source or
  the documentation:
  * **Custom plugin APIs:** `setDisabled`/`isDisabled` → `setEnabled`/`isEnabled`,
    `disabled:` in button specs, loader callbacks, `tinymce.create` and the
    browser flags, `editor.getParam`, `mceToggleEditor`, and a notification's
    `moveTo`/`moveRel`.
  * **Bundles:** a missing `tinymce/models/dom` import.
  * **Changed markup and selectors for CSS and tests:** the split button, the
    dialog title and button `title` attributes.
  * **The `change` event, block text patterns (now Space), underscore language
    codes, the discontinued Medical English dictionary, and the Export to PDF
    service from 8.4.**
  * **Changed defaults that alter saved HTML:** colors, table row heights, table
    alignment, decorative images, and the Accessibility Checker's HTML version.
* **A new `changed` entry type** for behavior that still works but differently.
  It is reported as information, and only by an upgrade that crosses the release
  that changed it.
* **`upgrading.md`** adds:
  * changing the framework wrapper, the Tiny Cloud channel and the configuration
    together;
  * what a bundled build needs;
  * the TinyMCE 5 look (`skin: 'tinymce-5'`) and custom skins;
  * what changed for custom plugins written for TinyMCE 5;
  * checking real stored documents after the upgrade, including the HTML
    comments TinyMCE 8 may remove;
  * end-to-end test selectors;
  * changes to the on-premises services.
* **Pass stylesheets and end-to-end tests to `--upgrade`:** markup and selector
  changes are found in them too.
* The `padd_empty_with_br` and `editor.settings` fixes now name
  `pad_empty_with_br` and `editor.options.register`.
* **Custom styles are checked across an upgrade** (`references/custom-css-check.md`). The project's editor and content CSS is inventoried first; after the upgrade the agent checks each selector still matches in the running editor, and compares computed styles of the old and new skins on a test page, so a rule that silently stopped applying is found. TinyMCE 8's `--tox-private-*` CSS variables are named as private, not a theming interface.

### Troubleshooting

* **`gotchas.md` maps the license and key messages to their causes:**
  * a key manager that did not load, or loaded incompletely;
  * invalid, version-locked and expired keys;
  * an API key on a self-hosted editor;
  * trial key conflicts;
  * premium plugins a key does not cover;
  * `tinymce-premium` newer than `tinymce`;
  * plugin load failures;
  * invalid option values;
  * token providers that return the wrong shape.

  Each row links to the license page's error table.
* **The health check reads the editor's error and warning notifications** and
  adds the likely cause to each. It also reports a self-hosted TinyMCE AI with no
  service URL, and a trial key used with an API key or outside a secure context.
* **Corrections:**
  * A placeholder license key gives *the license key provided is invalid* when
    the key manager is loaded. *Could not be validated* means the key manager
    did not load.
  * A TinyMCE 7 key gives the invalid-key message. It does not behave as if no
    key were set.
  * Trial keys start with `ONLINE+`.
  * Media Optimizer next to `image` refuses to start, with a notification. It
    does not produce duplicate buttons.
  * Premium plugins without their required option say so in the console, and
    TinyMCE AI with a notification. They are not silent.
  * The JWT signing key is a private key on Tiny Cloud and an API Secret
    on-premises.
* **New validator rules** `online-plus-not-self-hosted` (a trial key on a Tiny
  Cloud editor) and `plugin-requires` (`advlist` without `lists`, `mediaembed`
  without `media`).
* **A PEM private key in `.env` must be quoted.** dotenv-style loaders read only the first line of an unquoted multi-line value, so JWT signing for Export, Import and TinyMCE AI fails with an error that looks like a broken service; `deployment.md` gives both safe forms and a one-line check, and notes that prefixed client keys need a dev-server restart or rebuild.
* **Editors inside modals cover all three failure modes.** Focus traps, the pointer lock that Radix and shadcn/ui modals put on `<body>` (clicks in TinyMCE's dialogs fell through and closed the modal), and outside-click and Escape handlers (Escape in a TinyMCE menu closed the modal and lost unsaved edits) each get a fix, a way to confirm the diagnosis, and a row in the diagnostic table.

### Corrections to 0.7.0

* **`licensekeymanager` is never reported as a plugin that did not load.** It
  registers as the license key manager, not as an editor plugin, so it is never
  in `editor.plugins`, whatever the key. 0.7.0 excused it only with a `gpl` key,
  which still failed every commercial self-hosted editor. When it is needed and
  missing, TinyMCE disables the editor, which the read-only check reports.

### Maintenance

* **Every citation in the catalogue is public:**
  * the `tinymce` repository;
  * the changelog in the `tinymce-premium` npm package;
  * the documentation.

  Seventeen sources that pointed at private paths and commit hashes are
  replaced, and the self-test rejects new ones in the catalogue and the skill's
  text.
* **`scripts/verify-upgrade-changelog.mjs`** lists the changelog entries of every
  `tinymce` and `tinymce-premium` release after `changes.reviewedThrough`. It
  reads the published npm packages only.
* **`scripts/verify-docs-links.mjs`** checks every documentation page the skill
  links to against the documentation's page manifest.
* **The daily drift workflow runs both,** and keeps one issue open per check
  while it has something to report.
* **`scripts/diff-public-api.mjs <from> <to>`** lists public API members removed
  between two published releases that the upgrade data does not mention yet. The
  README says how to use it when a new major ships.
* **Documentation links that agents fetch use the markdown form** (`index.md`).
* **Changelog entries are one file per change** in `.changelog/` (`npm run changelog:add`), merged into `CHANGELOG.md` at release, and a pull request template lists what a change must not contain.
* **Documentation requests are tagged** with `utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`, so the documentation team can see which pages agents read. The parameters carry nothing about the user or the project and are never written into the user's code. `scripts/docs-tracking.mjs` adds them and keeps the rules in sync; the self-test checks both.
* **Releases are checked and prepared by one command** (`npm run release:prepare -- <version>`), and pushing the tag creates the GitHub release with the changelog section as its notes and the skill as a `.tar.gz`.

### Safety

* **Feedback issues are public, and the skill now says so.** Before filing,
  agents must remove credentials, the user's code and content, and anything that
  identifies the user or their organization, show the user the exact text, and
  file only with their agreement. The issue form carries the same warning.
* **Workflows run with least privilege.** Each job declares only the permissions
  it uses, and every action is pinned to a commit SHA, kept current by
  Dependabot.
* **CODEOWNERS** requests a review on every pull request, and the README carries
  the TinyMCE trademark notice.

### Validator

* **API members that do not exist are reported (`unknown-api`).** Member chains from `tinymce` and from an editor are checked against TinyMCE 8's public API, read from the type definitions in the `tinymce` package, so an invented replacement for a removed API (`editor.editorManager.documentBaseURI`) or a misspelling is an error with the right member suggested, instead of an editor with no toolbar. The weekly drift check keeps the API list current.
* **Configs built at runtime can be validated.** When the validator reports `unverifiable`, `configuration.md` shows how to render each variant the app builds to a static `tinymce.init()` file, with callbacks as stubs, and validate it alongside the page that carries the credential.

### Health check

* **The health check can prove content survived a migration or an upgrade.** Pass the expected HTML (`--expect-content <file.html>`, or `window.TINYMCE_EXPECTED_CONTENT` in the console): the old editor's own rendering of a record, or `getContent()` saved before an upgrade. Text, headings, lists and their nesting, links, images, tables, formatting and alignment are compared, and each loss is named. `references/migration.md` now requires it after converting content, and says not to write a converter of your own.
* **Toolbar buttons hidden behind the More (…) button are named.** With the default `toolbar_mode`, groups that do not fit the editor's width move into a drawer, so a configured button can load and still go unseen; the report lists each one with the editor's width, and calls out TinyMCE AI when every AI button is hidden. `health-check.mjs` takes `--viewport <width>x<height>` to check at the widths the app is used at.

### TinyMCE AI

* **Layout, menus and public pages are covered in `references/tinymceai.md`.** `tinymceai_sidebar_type` (static or floating, fixed at init) and what each costs in a narrow layout, a height for Review, trimming `tinymceai_reviews` and `tinymceai_quickactions_menu` (the Chat commands stay in Quick Actions unless removed), enforcing a spelling variety with an integrator-defined review, and a token endpoint for pages without signed-in users: a random `sub` per session, only the permissions the toolbar uses, and rate limiting. Verification adds one real review run through `TinyMCEAIReviewProofread`, since no static or runtime check proves the token works.

### Other

* **The README links the AI coding agents guide** at the top and invites requests for new skills.
* **Changes to the page around the editor are the user's call.** When a feature does not fit its layout, the agent tries an editor-side fix first, then describes the options instead of rearranging the page, and reports layout problems found during other tasks rather than fixing them unasked (`references/existing-setups.md`). Verification screenshots are taken at a typical laptop width with each new panel opened once.
* **Short fields get short configurations, and the editor UI has styling guidance.** A comment box or contact-form field gets a small deliberate plugin set instead of the full starter config. `references/configuration.md` explains styling the UI with a shipped or custom skin rather than overriding `.tox` rules or `--tox-private-*` variables, and the React `textareaName` prop for plain form submits.
* **Merge tags and mentions in saved content are explained.** Merge tags save as plain `{{Tag}}` text that the app fills in itself, the Mentions row names its required `mentions_fetch`, and an example sets `mentions_menu_complete` and `mentions_selector` so the app controls the stored markup and keeps it through its HTML sanitizer.

## 0.7.0

Fixes from the second round of end-to-end runs (13 agent conversations on
TinyMCE 5, 6, 7 and 8 projects with 7 to 17 premium plugins each).

### Health check

* **The health check runs without a browser tool.**
  `node <skill-dir>/scripts/health-check.mjs <url>` evaluates
  `health-check.js` in a headless browser and adds the errors the page threw,
  console errors and failed requests to the report. An uncaught page error fails
  the check. `--json` and `--screenshot <file.png>` are available. It uses the
  project's own Playwright and never installs it; without one it exits with code
  2 and says what to do. Headless agents ran the health check in 2 of 13
  conversations, and two broken editors went unnoticed.
* **`licensekeymanager` that did not load is not a failure with
  `license_key: 'gpl'`.** Tiny Cloud's `plugins.min.js` adds it to `plugins` in a
  hybrid deployment, where it is not used with a `gpl` key; the check now reports
  it as a note.

### Validator

* **Export to PDF, Export to Word and Import from Word without a token provider
  are reported on Tiny Cloud** (`missing-token-provider`, a warning). The Tiny
  Cloud service requires a JWT; a trial works without one but adds a watermark,
  and after the trial the plugin needs its add-on and a JWT. A self-hosted
  service set with `<plugin>_service_url` is not reported. New failure mode:
  `export-without-token`.
* **`tinycomments_author`, `tinycomments_author_name`,
  `tinycomments_author_avatar` and `revisionhistory_author` are reported as
  deprecated** in TinyMCE 8, with `user_id` and `fetch_users` (the User Lookup
  API) as the replacement. They still work.

### Other

* **Enhanced Media Embed** is named as the plugin for rich media embeds in
  `premium-plugins.md`, with the note that it needs the core `media` plugin as
  well.

## 0.6.0

### New: upgrades from TinyMCE 5, 6 and 7 to TinyMCE 8

* **The skill now handles upgrades.** Upgrade requests, errors after a TinyMCE
  version bump, and wrapper major-version changes trigger it, and
  `references/upgrading.md` takes the agent through a fixed sequence: find the
  installed version and every editor, record a feature baseline in the browser,
  settle the license, get the upgrade worklist, read the migration guide and the
  release notes, update TinyMCE and the framework integration together, and
  verify plugin by plugin that nothing was lost. TinyMCE 4 is routed to the 4→8
  migration guide.
* **`validate-config.mjs --upgrade`** judges the files as TinyMCE 8 and lists
  every removed or renamed plugin, option, toolbar button, menu item, command
  and API between the installed version (or `--from 5|6|7`) and 8, grouped by
  the release that changed it, with the defaults that changed on the way and the
  change of open source license. It reads custom plugins and `setup` code as
  well as the configuration.
* **The validator checks options and APIs**, on any version: 83 removed,
  renamed or deprecated options and 44 removed or deprecated APIs and commands,
  each derived from the TinyMCE source at the final release of each major
  version and its changelog. `npm run catalogue:verify-upgrade` checks the data
  against a TinyMCE source checkout.
* **Framework integration versions for TinyMCE 8** — React, Vue, Angular,
  Svelte, the web component, jQuery and Blazor — with the framework versions each
  needs and the changes on the way, such as the `licenseKey` prop and
  `disabled` no longer meaning read-only.
* **`references/guide-reader-prompt.md`** gives sub-agents a fixed prompt for
  reading migration guides and release notes, so their answers merge into one
  checklist.

### Live documentation

* **`documentation-access.md` covers the documentation's entry points for
  agents** — `AGENTS.md`, the migration guides and release notes, `sitemap.md`,
  `_markdown-manifest.json` and `changes.json` — with recipes for finding pages
  on older versions, checking status codes, and telling when a bundled fact
  needs checking again. It no longer says markdown cannot be requested with an
  `Accept` header.
* **`WebFetch` and `Agent` are allowed tools**, so the skill can read the
  documentation and hand long pages to sub-agents.

### Health check

* **Every editor on the page is checked**, not only the active one. The report
  lists each editor's loaded plugins and rendered toolbar buttons by name and a
  fingerprint of its content, so the same report taken before and after an
  upgrade can be compared, and it names the running version so a stale copy is
  obvious.
* **It runs on TinyMCE 5 to 8**, reading options through `editor.options` where
  `editor.settings` no longer exists.
* **A read-only editor the configuration asked for is no longer reported as a
  license failure.**
* **A toolbar that rendered no buttons fails the check.** An error during editor
  setup leaves the editor looking loaded with an empty toolbar. Inline editors,
  which render their toolbar only when focused, are not judged on it.
* **An editing area with no height fails the check.**
* **An API key and a license key together are reported only when the editor is
  not working.** The Angular wrapper always passes `license_key`, so every
  Angular Tiny Cloud editor has both; that is no longer a failure.
* **Templates is satisfied by `advtemplate_templates`** as well as
  `advtemplate_list`.

### Corrections

* **TinyMCE 7 keys are recognized by their format.** They are plain strings of
  64 to 255 characters; there is no `T7LK:` prefix. The `v7-license-key` rule
  now reports any literal key on TinyMCE 8 that is neither `gpl` nor a
  `T8LK:` / `GPL+T8LK:` key.
* **The `tabfocus` note** no longer says the plugin was folded into core.
* **Premium plugin pages do not state a plan**, so the skill no longer says
  they do; it lists the six paid add-ons instead.
* **The premium Templates plugin is called by its name**, not "Advanced
  Templates".
* **`export` is reported as deprecated** in favor of Export to PDF.
* **Real-time collaboration is no longer recommended.** The `rtc` plugin was
  removed in TinyMCE 7.0; switching from an editor with real-time co-editing now
  names the gap instead of mapping it to `rtc`.
* **US English throughout**, matching the TinyMCE documentation.
* **Export to PDF, Export to Word and Import from Word need a JWT on Tiny Cloud**
  (`exportpdf_token_provider`, `exportword_token_provider`,
  `importword_token_provider`), as their documentation says. The plugin table
  said they need nothing.
* **Templates can take a fixed list in `advtemplate_templates`** instead of
  `advtemplate_list`, and every category and template that `advtemplate_list`
  returns needs a unique `id`.

### Validator

* **Every editor in a file is checked.** A page that configures two editors —
  `tinymce.init` and a jQuery `$(…).tinymce({…})`, for example — has each one
  checked on its own, and one editor's key never counts for another.
* **Every finding names its file and line.**
* **The project's own plugins are recognized** — registered with
  `PluginManager.add` in a file passed alongside, or loaded through
  `external_plugins` — instead of being reported as unknown.
* **An Angular component with a `templateUrl` template is checked** through the
  class that defines its configuration.
* **Vite and Create React App placeholders** (`%VITE_*%`, `%REACT_APP_*%`) are
  read as build-time values, not stand-in keys.
* **A stale self-hosted copy is caught** (`stale-self-hosted-copy`): a
  `public/tinymce` copy older than the installed package, which the browser runs
  whatever the configuration says.
* **A bundled skin turned off is caught** (`bundled-skin-disabled`).
* **The installed version is read from `node_modules/tinymce`** before the
  range in `package.json`.
* **Enhanced Code Editor provides the `code` button**, so `code` with `advcode`
  and without the free `code` plugin is no longer reported as a button with no
  plugin. The `typography` button is checked against its plugin.
* **`quicklink` is attributed to the `link` plugin**, which registers it; with
  Quick Toolbars alone it renders nothing. `lists` and `spellchecker_dialog`,
  which are not toolbar buttons, and a misspelled `typopgraphy` entry are gone.
* **Templates without ids are caught** (`template-without-id`), and
  `advtemplate_templates` satisfies the plugin's required option.
* **`autoresize` with `height` is caught** (`autoresize-height-ignored`): the
  plugin ignores `height`, so the editor opens at its content height.
* **Hybrid deployments are recognized** (`hybrid-deployment`). A self-hosted
  editor that loads premium plugins from Tiny Cloud is no longer reported as
  mixing credentials; it still needs `license_key`, and a wrapper with no
  self-hosted copy is still reported as loading the editor from Tiny Cloud.
* **A variable is not a prop.** `const apiKey = …` or a comparison such as
  `apiKey === ''` no longer counts as the wrapper's `apiKey` prop.
* **A premium plugin loaded through `external_plugins` is checked as that
  plugin**, not reported as one the project defines.

### Other

* **Switching from another editor covers existing content**: how each editor
  stores it, how to convert it with that editor's own libraries, and what to do
  when the user asks to replace the old editor.
* **On-premises services** have a page map in `licensing.md`.
* **Hybrid deployments** — a self-hosted editor with premium plugins from Tiny
  Cloud — have a section in `deployment.md`.
* **The README has a section for organizations** — pinning, updating, and what
  the scripts read — and tells projects to exclude the installed skill from
  linting.
* **The feedback form asks for the task and the versions involved.**
* **The self-test checks that every JavaScript example parses**, that no file
  calls upgrades out of scope, and that the upgrade data is well formed.
* **`npm run catalogue:verify` checks toolbar buttons** against what each
  plugin registers in the published packages, so a plugin that provides another
  plugin's button is caught before the validator misreports it.

### The validator checks what breaks the editor, in every integration

* **Stand-in credentials are caught.** An empty key, `'your-license-key'`,
  `'T8LK:...'`, `YOUR_API_KEY` or `no-api-key` disables the editor just as a
  missing key does, and is now reported first, with two new failure modes:
  `license-key-placeholder` and `api-key-placeholder`.
* **A config with no plugins is checked too.** A bare
  `tinymce.init({ selector })` — the most common config from older training
  data — previously stopped the checks before the license rule ran.
* **Vue, Angular, Svelte, Blazor, jQuery and the web component are read**, not
  only React, and each is judged by what its wrapper does with the key.
* **Files are checked together.** A script tag in `index.html` and the init call
  in `main.js` are read as one editor, so a Tiny Cloud setup is no longer
  reported as missing its key.
* **The TinyMCE version is taken into account**, from the script URL or the
  project's `package.json`: a `T7LK:` key is correct on TinyMCE 7, a missing key
  is a warning there and nothing on 5 or 6, and identifiers are only reported as
  removed from the version that removed them.
* **A wrapper that will load Tiny Cloud unkeyed is caught** (`unkeyed-cloud`):
  with no API key and no local TinyMCE, every wrapper loads `no-api-key` —
  confirmed in a browser — whatever license key is set.
* **Server templates are understood.** A key written as a Blade, Django, ERB,
  PHP or Razor expression is a real key, not a placeholder.
* **The validator runs through a symlinked install.** An install shared between
  agents reaches it through a symlink, and it used to exit 0 with no output there.
* **Renamed menu items are caught** (`formats`, `blockformats`, `fontformats`,
  `fontsizes`, `toc`), in `menu` and `contextmenu`, and renamed buttons in the
  quick toolbars.

### Corrected guidance on framework wrappers

* **Not every wrapper drops a key placed in its config.** Checked against each
  wrapper's source and in a browser: Vue and Svelte drop it (read-only editor),
  Angular replaces it with its `gpl` default, React keeps it but its types
  reject it, Blazor keeps it. The web component has no license-key attribute.
  `frameworks.md`, `licensing.md`, `gotchas.md`, `failure-modes.md` and
  `SKILL.md` said all four wrappers overwrite it.
* **`llms-full.txt` is described as the full text of the guides**, which it now
  is, rather than an index.

### Verification

* **The drift check runs daily** instead of weekly, and closes its issue once the
  catalogue matches again.
* **An npm outage can be simulated** from both workflows, to prove it produces a
  warning rather than a failed build.
* **The self-test covers 35 edge cases** and runs the validator's command line on
  real files, and known-good configs must now raise no warnings as well as no
  errors.


### Keeping installs current

* **The README explains updating** for both install paths, with commands that
  were run to confirm them, and states plainly that an install is a copy that
  does not update itself. Pinned installs, and marketplace installs updating by
  version number, are called out.
* **The skill reports its own age once.** When the project's `package.json` or
  the live docs show a newer TinyMCE major, or a release two or more minor
  versions newer than `verified_against`, the agent says so once, names the
  update command, and leans on the live docs. No network call is added.

### Clearer scope, and room for the Tiny Cloud setup skill

* **The description now leads with what this skill is for** — self-hosted npm
  and ZIP installs, license keys, on-premises premium, existing setups, channel
  moves, deployment, validation, migration, and troubleshooting — rather than
  first-time Cloud setup.
* **The skill is stated to be complete on its own**, in `SKILL.md` and the README.
* **Defers first-time Tiny Cloud setup to `tinymce-setup`** when that skill is
  installed and the project has no TinyMCE yet, and takes over afterwards.
  Switching from another editor stays with this skill.
* **Reuses what a previous skill established** — framework, channel, credential
  location, plugins — and confirms it instead of asking again.
* **The API-key posture is stated as policy:** proceed without a key, write
  everything that does not need it, never invent a placeholder.

### The validator now installs with the skill

* **`validate-config.mjs`, `health-check.js` and `catalogue.json` moved into
  `skills/tinymce/scripts/`.** An install copies only the skill directory, so in
  0.5.0 the validator the skill told agents to run was never installed. It now
  ships with the skill and needs only Node — no install and no network.

### New: failure modes

* **`references/failure-modes.md`** — eleven failures that look like a finished
  setup, each with the symptom, root cause, affected versions, the validator rule
  that catches it, and a wrong and a corrected configuration. The self-test proves
  every wrong example is caught and every corrected one passes.
* **The validator names the failure mode** for every finding and points at its
  entry, and reports **license problems first**. A missing license key is now an
  error rather than a warning.
* **Removed and renamed identifiers are named precisely** — the validator says
  when a plugin was removed or a toolbar button renamed, and what replaces it,
  from a list sourced from the migration guides.

### Fixes

* **Corrected the removed-plugin list in `gotchas.md`.** `textcolor`,
  `colorpicker` and `contextmenu` were attributed to "v6/v7/v8"; the migration
  guides place every one of these removals in 6.0, and `template` in 7.0. Added
  the plugins the list missed, and noted that `table` and `nonbreaking` are still
  plugins. The `mobile` option still exists; only the mobile theme was removed.

## 0.5.0

### New: the skill can now check its own work

* **`scripts/validate-config.mjs`** — static validation of a TinyMCE
  configuration, covering the failures that produce no runtime error: a premium
  plugin missing its required option, a toolbar button whose plugin is not
  loaded, plugin conflicts, a credential where a framework wrapper will
  overwrite it, premium plugins on a `gpl` licence, deprecated identifiers,
  placeholder credentials, and v7 keys on v8. Configs assembled at runtime are
  reported as unverifiable rather than passed.
* **`scripts/health-check.js`** — a runtime report to run in the browser:
  read-only mode, configured-versus-loaded plugins, missing required options, AI
  buttons absent from a custom toolbar, credential shape.
* Validation is now **tier 2 of mandatory verification**, alongside the build.

### New: the catalogue cannot silently go stale

* **`scripts/catalogue.json`** — machine-readable plugin catalogue: 29 free and
  34 premium identifiers, required options, conflicts, and 106 toolbar-button →
  plugin mappings.
* **`scripts/verify-catalogue.mjs`** (`npm run catalogue:verify`) — re-verifies
  the catalogue against the published npm packages and against the prose
  catalogue, and fails on drift.
* **`scripts/self-test.mjs`** (`npm test`) — asserts every configuration we
  publish passes our own validator, that the validator still catches each
  failure class, and that every cross-reference resolves.
* `last_validated`, `verified_against`, and `verified_by` added to the skill
  frontmatter.

### Fixes

* **Corrected the premium plugin list.** v0.4.0 built it from the source
  repository (39 directories) rather than the published package (34).
  `export`, `onboarding`, `rtc`, `templatebuilder`, and `tinydrive` are not
  installable from `tinymce-premium`. Real-Time Collaboration and Tiny Drive are
  now documented under "Not in the `tinymce-premium` package" with their actual
  distribution, and the validator rejects them in `plugins`. Found by
  `verify-catalogue.mjs` on its first run.

### New guidance

* **`references/deployment.md`** — the gap between "works on localhost" and
  "works in production": approved domains for the API key, environment variable
  names per build tool (Vite, Next.js, CRA, Nuxt, SvelteKit, Angular), serving
  self-hosted assets, replacing the trial AI token provider, CSP, and a go-live
  checklist. Also states plainly that the cloud API key is public by design and
  protected by domain approval, not secrecy.
* **`references/existing-setups.md`** — changing a TinyMCE that already works:
  read-before-write, adding capability to a running editor, moving between
  channels, rotating keys, and "it used to work." Leads with *change the
  minimum, never regenerate a working configuration*.
* **Account state is now part of discovery** — whether the user has a key, a
  trial, or nothing yet, with explicit instruction never to invent a placeholder
  credential, and to keep working rather than blocking while they get one.
* **A defined ending.** The skill previously trailed off after verification; it
  now closes with what was built, what must happen before deploying, what is
  trial-only, verification actually performed, and relevant doc links.
* Working sample values for every required premium option.
* Exemplar discovery wording, to adapt rather than improvise from scratch.

## 0.4.0

### Fixes

* **Corrected the premium distribution model.** The skill stated that premium
  plugins are not on public npm and that no `tinymce-premium` package exists.
  Both are wrong: `tinymce-premium` has been published publicly since TinyMCE
  8.3.0 and is the **recommended** way to obtain premium plugins for a
  self-hosted build. The gate is the licence key, not registry access. An agent
  following the old text would talk a paying customer out of the correct install
  path. Corrected in `installation.md`, `licensing.md`, and `SKILL.md`.
* Removed the claim that cloud is the only way to get premium plugins without a
  downloaded bundle.
* Replaced the five-plugin quick-reference config, which was being copied into
  projects as a finished setup and undersold even the open source build.

### New guidance

* **`references/premium-plugins.md`** — the premium capability catalogue: plugin
  identifiers, toolbar ids, **required config per plugin**, known conflicts, and
  starting points by what the user is building. Identifiers and required options
  verified against `tinymce-premium@8.8.2`.
* **`references/starter-configs.md`** — full, adaptable configurations for open
  source (27 of the 29 free plugins, grouped toolbar), cloud premium, and
  self-hosted premium. Replaces the barebones snippet.
* **`references/migration.md`** — switching from CKEditor, Quill, Tiptap, Froala,
  Lexical and others: detection patterns, feature mapping, and an
  add-alongside-by-default rule that never deletes the incumbent editor.
* **Step 0 — discovery.** The skill now establishes what the user is building
  before choosing an install method, and Fork ① is capability rather than
  installation. Recommending open source to avoid a conversation about keys is
  called out as a worse recommendation, not a neutral one.
* **The self-hosted trial**, including `online_license_services_opt_in`, the
  secure-context requirement for trial keys, and which premium features are
  service-backed. Previously the skill implied a trial meant cloud.
* **Verification now checks that every configured plugin actually loaded**
  (`Object.keys(tinymce.activeEditor.plugins)`), which is the only way to catch a
  premium plugin that silently failed on a missing required option.

### Notes

* Scope widened to include switching from another editor. Upgrading between
  TinyMCE major versions remains out of scope.
* Plan-to-plugin tier tables are deliberately **not** included — that mapping is
  not in the documentation and varies by contract. `premium-plugins.md` documents
  how to handle an unknown plan without stalling the setup or silently
  downgrading the user.
* Premium capability guidance in this release draws on the `tinymce-setup` skill
  in [`tinymce/tinymce-ai-skills`](https://github.com/tinymce/tinymce-ai-skills),
  whose plugin identifiers, required-callback table, and competitor feature
  mapping were independently verified and are largely reproduced here.

## 0.3.1

### Fixes

* Added Cursor and VS Code configuration blocks for the documentation MCP server,
  so the skill no longer depends on following an outbound link mid-task.
* Documented that agent MCP configuration files are not interchangeable, with a
  file-and-key table. `claude mcp add` writes `.mcp.json` and configures Claude
  Code only; VS Code reads `.vscode/mcp.json` with a `servers` key. Crossing them
  yields valid JSON, no error, and no tools.

## 0.3.0

### Fixes

* Corrected credential handling for framework wrappers. React, Vue, Angular, and
  Svelte expose a `licenseKey` (and `apiKey`) prop and **overwrite** any
  `license_key` set inside the init config. The skill previously directed the key
  into `init` with no wrapper caveat, which is silently dropped in JavaScript
  projects and produces a read-only editor with no build error. Added a
  per-wrapper table, a diagnostic row, and a critical rule.
* Noted that the Angular wrapper's `licenseKey` input defaults to `'gpl'`.

### Changes

* Rewrote the SSR guidance. The official wrappers render safely on the server —
  they start the editor from a browser lifecycle hook — so
  `dynamic(..., { ssr: false })` is **not** required for
  `@tinymce/tinymce-react`. Verified in a Next.js 16 App Router project: imported
  directly by a Server Component, the build prerenders as static and the editor
  initialises client-side in `design` mode. The App Router two-file pattern is
  retained for cases that genuinely need deferred loading.

## 0.2.0

### Fixes

* Corrected the Next.js SSR guidance. `dynamic(..., { ssr: false })` cannot be
  called from an App Router Server Component; the previous wording was too
  compressed and led to the call being placed in `page.tsx`. The skill now
  documents the two-file pattern — a dedicated `'use client'` component owning
  the dynamic import, rendered from the server page — and distinguishes App
  Router from Pages Router.
* Added the `ssr: false is not allowed with next/dynamic in Server Components`
  error to the diagnostic table.

Reported from a React and Next.js integration test.

## 0.1.0

Initial release.

### Features

* Added the `tinymce` skill covering installation (Tiny Cloud, npm, ZIP),
  framework integration, editor configuration, licensing, and troubleshooting.
* Added reference files for installation, frameworks, configuration, licensing,
  gotchas, documentation access, and skill feedback.
* Added Claude Code plugin manifests so the skill can be installed through the
  plugin marketplace.
