# Changelog

All notable changes to the `tinymce` skill (`skills/tinymce/`) are documented here.

Because these skills are documentation for agents rather than an API, versions
follow this rule of thumb:

* **patch** — typos, clarifications, link fixes, small corrections that do not
  change what the agent is told to do,
* **minor** — new guidance, a new reference file, a new skill, meaningful changes
  to existing instructions,
* **major** — a removed or renamed skill, or a change that breaks how the skill
  is installed or consumed.

## 0.9.1

### Corrections

* **Three corrections in the reference files.** The self-hosted premium example in `starter-configs.md` paired a commercial `T8LK:` key with `online_license_services_opt_in: true`, but the opt-in works for trial keys only, so a paid customer following it got service-backed plugins such as Spell Checker, Export to PDF and Word, and TinyMCE AI that failed without an error. It now says that a commercial key needs each plugin's service URL, as `licensing.md` and `tinymceai.md` do. `premium-plugins.md` no longer names a `tinymce-premium` version that CI does not update, and the Tiny Drive note no longer says "either" under a one-row table.

## 0.9.0

### New

* **First public release of the TinyMCE agent skill, published in `tinymce/tinymce-ai-skills` alongside the `tinymce-setup` skill.** It teaches AI coding agents to install, configure, upgrade, and troubleshoot TinyMCE in any JavaScript project: self-hosted installs from npm or ZIP, license keys, premium plugins and the options they require, on-premises premium services, framework integrations, upgrades from TinyMCE 5, 6, and 7, switching from another editor, deployment, and editors that fail without an error. It ships a configuration checker and a browser health check, and is verified against TinyMCE 8.12.0. Install it with `npx skills add tinymce/tinymce-ai-skills`.

### Validator

* **Context toolbars count as surfacing a premium plugin.** A button in a `*_toolbar` option, a quick toolbar or the context menu no longer raises `plugin-not-surfaced`, and neither does `editimage`, which shows its own context toolbar on a selected image.
* **Quoted option keys are checked like unquoted ones.** A config written with `"plugins": […]` or `'toolbar': '…'` (JSON-style, or a snapshot of a config built at runtime, which is how the snapshot script in `references/configuration.md` writes it) had its plugin, toolbar and menu checks skipped without a word, so a broken upgrade could look clean. Every check now reads both forms.
* **A plugin list spread from variables is read, not reported as unknown plugins.** `plugins: [...freePlugins, ...premiumPlugins]` gave two `unknown-plugin` errors for the variable names, which pushed an agent to rewrite working code. Arrays defined in the files checked are now resolved and checked; others give an `unverifiable-plugins` warning.
* **Plugins that only work in classic mode are flagged in an inline editor.** `fullscreen`, `fullpagehtml`, `tinymceai`, `suggestededits`, `revisionhistory` and `tinycomments` are not supported in inline mode, and team testing saw `tinymceai` leave an inline editor's toolbar empty. The list is `classicOnly` in the catalogue, so the check works with no access to the docs, and the skill now says what switching to inline mode loses before doing it.
* **A TypeScript type argument is no longer read as the `<Editor>` component.** `new WeakMap<Editor, …>()` in a plugin file was reported as a wrapper with no license key.
* **A plugin list spread from a call or a property is reported as not checked.** `...getExtra()` and `...cfg.more` used to pass silently, and the text arguments of a call, such as `'premium'` in `...getPlugins('premium')`, were reported as unknown plugins.
* **MoxieManager is reported as a self-hosted add-on, not an unknown plugin.** `plugins: "moxiemanager link image"`, as on its integration page, gave an `unknown-plugin` error and exit code 1, which could lead an agent to remove a paid plugin that works. It is now an INFO: the plugin is installed from its own package, so it is not checked.
* **The validator says which TinyMCE version it checked against.** On a TinyMCE 5, 6 or 7 project, a clean run now prints "Checked as TinyMCE 6, the version this project uses. Run with --upgrade to check it against TinyMCE 8.", and `--json` output has a `target` field. Before, a clean run on an older project could read as fine on TinyMCE 8.

### Health check

* **Toolbar buttons are counted once each, on every version.** A split button counted as two or three buttons and the More (…) button as one, so the same toolbar reported different counts on TinyMCE 7 and 8. On TinyMCE 5 and 6, which do not name their buttons, the buttons behind More are reported as not measured instead of none.
* **The health check runs without Playwright in the project.** `health-check.mjs --serve` serves `health-check.js` on 127.0.0.1 and prints one line for a browser tool to evaluate, instead of pasting the whole script; `--playwright <dir>` uses a Playwright installed in a scratch directory, with `--channel chrome`, so the project gains no dependency.
* **A premium plugin the key does not unlock is named as that.** Tiny Cloud serves a stand-in plugin when the API key is not valid, the domain is not approved, or the plan does not include it. The health check reported that as a missing required option (`tinymceai_token_provider`) even when the option was set; it now reports the stand-in, and catches stand-ins of plugins with no required option, such as PowerPaste.
* **An inline editor's toolbar is checked.** An inline editor builds its toolbar on first focus, so the check skipped it and passed an inline editor whose toolbar was empty. `health-check.mjs` now focuses each inline editor first, `health-check.js` checks the toolbar once it has been built (and says when it has not), and both report classic-only plugins in an inline editor.
* **Toolbar items that are not buttons are reported.** A renamed item, such as `formatselect` (now `blocks`), or a button from a plugin that did not load renders nothing, and the check still passed while other buttons rendered. It now names those items. Checked on TinyMCE 6.8, 7.9 and 8.11.

### Upgrades

* **A short path for a bump within TinyMCE 8.** `references/upgrading.md` → Within TinyMCE 8 covers moving from one 8.x release to another, where the validator has nothing to list and the release notes are the worklist; the validator's `already-on-8` note points there.
* **Features that went premium are the user's decision.** `references/upgrading.md` step 5: before an upgrade drops or replaces `imagetools`, `toc` or `template`, list the three choices (the premium plugin, dropping the feature, or keeping a ported copy in the project, with what each costs) and let the user choose, instead of porting the old plugin's source unasked.

### TinyMCE AI

* **Ask where the AI service runs before building it.** Step 0 and `references/tinymceai.md` now ask whether TinyMCE AI on a self-hosted editor uses Tiny Cloud or the on-premises service, since "self-hosted" alone does not say and the answer decides the service URL, token signing and deployment. The on-premises notes add the service's own `LICENSE_KEY` and its `License key not found!` startup error, and registry login run by the user.
* **Generated text in your own code.** `references/tinymceai.md` section 8 is a tested recipe for the REST API: one stateless custom action call and its event stream, the errors, the permissions, and where the request and event shapes are published (the OpenAPI document at `https://tinymceai.api.tiny.cloud/v1/doc.json`). Section 3 says to decode a demo token for its lifetime and permissions rather than assume them.

### Troubleshooting

* **The self-hosted copy step is chained into the `dev` and `build` scripts, and served files are checked by content type.** `references/deployment.md` no longer relies only on `predev`/`prebuild` hooks, which pnpm 8 skipped in testing, and says to restart a dev server that was running before the first copy, because it can answer newly copied files, a premium plugin included, with its HTML fallback.
* **Smaller fixes from team testing.** In Vue, the `:key` that re-creates the editor goes on a wrapper element: on `<Editor>` it fails with `insertBefore` and the editor disappears. TinyMCE's icons have no `viewBox`, so a smaller CSS box crops them. Inline mode's toolbar width follows `max_width`. tinymce-setup no longer gives two answers to a user who is not sure of their plan.

### Corrections

* **Premium plugins on the hosting path.** `references/installation.md` says to copy each premium plugin used, and `licensekeymanager` for a commercial key, from `tinymce-premium/plugins/` into the served `tinymce/plugins/`: the framework guides' copy scripts copy only `tinymce`, so a premium plugin otherwise fails to load.
* **Answering about options without running anything.** When the session cannot run commands, `SKILL.md` says to read `scripts/catalogue.json` (removed and renamed options, and every TinyMCE 8 core option) instead of answering from memory or hedging, and to say the validator was not run.

### Safety

* **Credentials stay out of the template and the conversation.** `references/deployment.md` and `references/tinymceai.md` tell the agent to create gitignored env files with empty named variables for the user to fill, leave `.env.example` values empty, never ask for a key, secret or registry token in the chat, and check a value is set without printing it.

### Other

* **Smaller guidance fixes from team testing.** Configs built at runtime (Angular `[init]`, React `init={config}`, spreads) are snapshotted with the existing script rather than copied by hand; Step 0 asks about the license even when the request says self-hosted; a review of an existing integration judges it against what the app uses, not unused options; and the Angular wrapper's default `licenseKey: 'gpl'` next to an `apiKey` is noted as harmless.
