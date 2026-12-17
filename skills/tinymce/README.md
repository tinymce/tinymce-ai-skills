# The `tinymce` skill

An agent skill that can install, configure, upgrade, and troubleshoot TinyMCE in any JavaScript project — self-hosted installs from npm or ZIP, license keys (GPL and commercial), on-premises premium plugins and services, changes to an editor that already works, moving between Tiny Cloud and self-hosted, upgrades from TinyMCE 5, 6, and 7, deployment, and troubleshooting. Ships a config validator and a browser health check.

## What the skill does

**Install it directly for any TinyMCE work** — self-hosted installs from npm or ZIP, license keys, on-premises premium plugins and services, changes to an editor that already works, moving between Tiny Cloud and self-hosted, upgrades from TinyMCE 5, 6, and 7, deployment, and troubleshooting. It is complete on its own and needs no other skill.

For a **first-time Tiny Cloud setup** in a project with no TinyMCE yet, the [`tinymce-setup`](../tinymce-setup/SKILL.md) skill in this repository is the natural starting point. When both are installed, this skill lets it lead that first setup and takes over for everything after it.

The skill loads automatically when the agent is asked to set up, change, upgrade, deploy, or troubleshoot TinyMCE. It will:

* Ask what is being built before choosing anything, and match the editor's capabilities to it — including premium plugins where they fit.
* Choose an install method — Tiny Cloud CDN, npm, or ZIP — for open source or premium, cloud or self-hosted.
* Wire up the editor in vanilla JavaScript or an official React, Vue, Angular, Svelte, jQuery, web component, or Blazor wrapper.
* Produce a **properly configured editor**, not a five-plugin stub — and carry the required config that premium plugins need in order to work at all.
* Set the API key or license key correctly for the chosen distribution channel.
* Detect an existing editor (CKEditor, Quill, Tiptap, Froala, Lexical, …), map its features across, and add TinyMCE alongside rather than deleting it.
* Verify the result actually runs — including that every configured plugin loaded — before reporting success.
* Send version-specific questions to the live documentation instead of guessing.
* Upgrade a project on TinyMCE 5, 6, or 7 to TinyMCE 8 — the license change, the framework integration, removed and renamed options, APIs and plugins, and custom plugins — and confirm in the browser that nothing was lost.

It deliberately does **not** cover writing new custom plugins, downgrades, or TinyMCE 4.

## Connect the documentation MCP server

The skill works on its own, but is more effective when the agent can search the live documentation:

```bash
claude mcp add --transport http --scope project tinymce-docs https://tinymcedocs.mcp.kapa.ai
```

See the [AI coding agents guide](https://www.tiny.cloud/docs/tinymce/latest/ai-coding-agents/) for setup in other agents. Without the server, the skill reads the documentation site directly, starting from [`AGENTS.md`](https://www.tiny.cloud/docs/AGENTS.md).

## Contents

```
skills/tinymce/
├── SKILL.md                          the entry point: discovery, routing, rules
├── references/
    ├── premium-plugins.md            capability catalogue + required config
    ├── starter-configs.md            full configs to adapt, OSS and premium
    ├── installation.md               cloud / npm / ZIP, tinymce-premium
    ├── frameworks.md                 wrappers, SSR, shadow DOM
    ├── configuration.md              modes, plugins, toolbar, content CSS
    ├── licensing.md                  API keys, license keys, trials
    ├── deployment.md                 domains, env vars, go-live checklist
    ├── existing-setups.md            changing a TinyMCE that already works
    ├── upgrading.md                  TinyMCE 5, 6 or 7 to 8, checked in the browser
    ├── guide-reader-prompt.md        sub-agent prompt for migration guides
    ├── migration.md                  switching from another editor
    ├── tinymceai.md                  TinyMCE AI: service URL, tokens, errors
    ├── custom-css-check.md           upgrades: do the project's editor styles still apply?
    ├── failure-modes.md              failures that look like success, wrong vs correct
    ├── gotchas.md                    stale patterns, troubleshooting table
    ├── documentation-access.md       doc sources and version routing
    └── skill-feedback.md             how to report problems
└── scripts/                          installed with the skill
    ├── validate-config.mjs           static validation of a TinyMCE config
    ├── health-check.js               runtime report, run in the browser
    ├── health-check.mjs              the same report in a headless browser
    └── catalogue.json                machine-readable plugin catalogue

scripts/                              maintainer tooling, not installed
├── verify-catalogue.mjs              re-verify the catalogue (plugins, buttons, API surface) against npm
├── api-surface.mjs                   read the public API surface from tinymce.d.ts
├── verify-upgrade-catalogue.mjs      re-verify the upgrade data against the TinyMCE source
├── verify-upgrade-changelog.mjs      list new releases' changelog entries to review (weekly in CI)
├── diff-public-api.mjs               list public API members removed between two releases
├── verify-docs-links.mjs             check every linked docs page still exists (weekly in CI)
├── docs-tracking.mjs                 tag the skill's docs links and keep the tagging rules in sync
├── changelog.mjs                     changelog entries as one file per change
├── release.mjs                       prepare a release, open its pull request, tag it; verify a release tag
├── self-test.mjs                     assert the skill's own content is correct
└── sync-version.mjs                  keep the version consistent everywhere
```

## Checking a configuration

The skill ships the checks it asks agents to run, inside the installed skill directory, so they can be run by hand too. From a project where the skill is installed:

```bash
node .claude/skills/tinymce/scripts/validate-config.mjs src/components/RichText.jsx index.html
```

It needs only Node — no install and no network. In a clone of this repository, the same script is at `skills/tinymce/scripts/validate-config.mjs`.

Pass every file that configures the editor — the page with the `<script>` tag as well as the component — and they are checked as one editor. The TinyMCE version is read from the project's `package.json`.

It reports the failures that produce no runtime error — a missing, empty or stand-in license key or API key, a premium plugin missing its required option, a toolbar button whose plugin is not loaded, a credential a framework wrapper will drop, removed or renamed plugins, options, buttons, menu items and APIs, API members that do not exist at all (checked against the type definitions in the `tinymce` package), and plugin conflicts.

Before an upgrade, `--upgrade` lists everything between the installed version and TinyMCE 8 that the files are affected by, grouped by the release that changed it:

```bash
node .claude/skills/tinymce/scripts/validate-config.mjs --upgrade src/editor.js src/plugins/*.js
```

For a running editor, evaluate `scripts/health-check.js` from the same directory in the browser console: it reports the running version, read-only mode, which configured plugins actually loaded, and missing required options. Without a browser at hand, run the same report headless against the running app:

```bash
node .claude/skills/tinymce/scripts/health-check.mjs http://localhost:5173/
```

It uses the project's own Playwright (`playwright`, `playwright-core` or `@playwright/test`) and exits with code 2 if there is none; it never installs it. It adds the errors the page threw, console errors and failed requests to the report, and `--screenshot <file.png>` saves a picture of the page.

To check that content survived a migration or an upgrade, pass the expected HTML: the old editor's own rendering of a record, or `getContent()` saved before the upgrade. Text and structure are compared (headings, lists and nesting, links, images, tables, formatting, alignment), and each difference is reported:

```bash
node .claude/skills/tinymce/scripts/health-check.mjs http://localhost:5173/edit/42 --expect-content record-42.html
```

The skill is installed inside the project (for example in `.claude/skills/` or `.agents/skills/`), so a linter that checks the whole project also checks these scripts. Add the skill directory to the linter's ignore list; the scripts are not part of the application.

## For organizations

* **Pin a version** for reproducible behavior across teams: `npx skills add tinymce/tinymce-ai-skills#v<version> --skill tinymce`. Releases and their notes are on the repository's releases page and in `CHANGELOG.md`.
* **Updating is deliberate.** An installed copy never changes on its own; run `npx skills update`, or install a newer tag, when you choose to. The skill tells the agent to mention it once when it notices it is older than the TinyMCE in the project.
* **What runs on your machines.** The skill is Markdown plus four files in `skills/tinymce/scripts/`:
  * `validate-config.mjs` reads only the files passed to it, the nearest `package.json`, and the TinyMCE version files under `node_modules/tinymce` and the project's served folders. It writes nothing and makes no network requests.
  * `health-check.js` runs in the browser page, reads the editors' state, and changes nothing.
  * `health-check.mjs` opens the URL it is given in a headless browser from the project's own Playwright and evaluates `health-check.js` there. It installs nothing, types nothing, and writes only a screenshot when asked for one; the page loads whatever it normally loads.
  * `catalogue.json` is data.
* **Network use is by the agent, not the scripts:** it reads pages of the public documentation at `www.tiny.cloud/docs`, and the documentation MCP server if you connect it. Documentation requests carry `utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`, so the documentation team can see which pages agents use; the parameters say nothing about the user or the project.
