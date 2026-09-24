# TinyMCE skills

Official [Agent Skills](https://agentskills.io/home) for working with
[TinyMCE](https://www.tiny.cloud/) — teaching AI coding agents how to install,
configure, and troubleshoot the editor in any JavaScript project.

## Install

> **Private beta.** This repository is not yet public — the commands below work
> only for users with access to it. They will work for everyone once the repo is
> published.

```bash
npx skills add tinymce/skills
```

This installs into every supported agent detected in the project. The skills use
the open Agent Skills format, so they work in Claude Code, Cursor, Codex,
OpenCode, GitHub Copilot, Windsurf, Gemini, Cline, AMP, Zed, and others.

### Claude Code plugin marketplace

```text
/plugin marketplace add tinymce/skills
/plugin install tinymce@tinymce
```

### Manual installation

Copy the `skills/tinymce/` directory into the agent's skills directory, for
example `.claude/skills/tinymce/`.

## Updating an installed skill

**An install is a copy. It does not update itself** — a project keeps the version
it was installed with until someone updates it.

**Installed with `npx skills add`:**

```bash
npx skills update
```

This refreshes the skill from the ref it was installed from. An install pinned to
a tag (`npx skills add tinymce/skills#v0.3.1`) stays on that tag; to move it to
the latest version, run the install again without a tag:

```bash
npx skills add tinymce/skills
```

Re-running the install overwrites the installed copy and unpins it.

**Installed from the Claude Code plugin marketplace:**

```bash
claude plugin marketplace update tinymce
claude plugin update tinymce@tinymce
```

Marketplace installs update by version number, so they pick up a change only once
it is released with a new version.

**Manual copies** are updated by copying `skills/tinymce/` again.

## What the skill does

**Install it directly for any TinyMCE work** — self-hosted installs from npm or
ZIP, license keys, on-premises premium plugins and services, changes to an editor
that already works, moving between Tiny Cloud and self-hosted, deployment, and
troubleshooting. It is complete on its own and needs no other skill.

For a **first-time Tiny Cloud setup** in a project with no TinyMCE yet, the
[`tinymce-setup`](https://github.com/tinymce/tinymce-ai-skills) skill is the
natural starting point. When both are installed, this skill lets it lead that
first setup and takes over for everything after it.

The skill loads automatically when the agent is asked to set up, change, deploy,
or troubleshoot TinyMCE. It will:

* Ask what is being built before choosing anything, and match the editor's
  capabilities to it — including premium plugins where they fit.
* Choose an install method — Tiny Cloud CDN, npm, or ZIP — for open source or
  premium, cloud or self-hosted.
* Wire up the editor in vanilla JavaScript or an official React, Vue, Angular,
  Svelte, jQuery, web component, or Blazor wrapper.
* Produce a **properly configured editor**, not a five-plugin stub — and carry
  the required config that premium plugins need in order to work at all.
* Set the API key or license key correctly for the chosen distribution channel.
* Detect an existing editor (CKEditor, Quill, Tiptap, Froala, Lexical, …), map
  its features across, and add TinyMCE alongside rather than deleting it.
* Verify the result actually runs — including that every configured plugin
  loaded — before reporting success.
* Send version-specific questions to the live documentation instead of guessing.

It deliberately does **not** cover authoring custom plugins, upgrading between
TinyMCE major versions, or TinyMCE 4.

## Connect the documentation MCP server

The skill works on its own, but is more effective when the agent can search the
live documentation:

```bash
claude mcp add --transport http --scope project tinymce-docs https://tinymcedocs.mcp.kapa.ai
```

See the
[AI coding agents guide](https://www.tiny.cloud/docs/tinymce/latest/ai-coding-agents/)
for setup in other agents.

## Contents

```
skills/tinymce/
├── SKILL.md                          the entry point: discovery, routing, rules
└── references/
    ├── premium-plugins.md            capability catalogue + required config
    ├── starter-configs.md            full configs to adapt, OSS and premium
    ├── installation.md               cloud / npm / ZIP, tinymce-premium
    ├── frameworks.md                 wrappers, SSR, shadow DOM
    ├── configuration.md              modes, plugins, toolbar, content CSS
    ├── licensing.md                  API keys, license keys, trials
    ├── deployment.md                 domains, env vars, go-live checklist
    ├── existing-setups.md            changing a TinyMCE that already works
    ├── migration.md                  switching from another editor
    ├── failure-modes.md              failures that look like success, wrong vs correct
    ├── gotchas.md                    stale patterns, troubleshooting table
    ├── documentation-access.md       doc sources and version routing
    └── skill-feedback.md             how to report problems
└── scripts/                          installed with the skill
    ├── validate-config.mjs           static validation of a TinyMCE config
    ├── health-check.js               runtime report, run in the browser
    └── catalogue.json                machine-readable plugin catalogue

scripts/                              maintainer tooling, not installed
├── verify-catalogue.mjs              re-verify the catalogue against npm
├── self-test.mjs                     assert the skill's own content is correct
└── sync-version.mjs                  keep the version consistent everywhere
```

## Checking a configuration

The skill ships the checks it asks agents to run, inside the installed skill
directory, so they can be run by hand too. From a project where the skill is
installed:

```bash
node .claude/skills/tinymce/scripts/validate-config.mjs src/components/RichText.jsx index.html
```

It needs only Node — no install and no network. In a clone of this repository,
the same script is at `skills/tinymce/scripts/validate-config.mjs`.

Pass every file that configures the editor — the page with the `<script>` tag as
well as the component — and they are checked as one editor. The TinyMCE version
is read from the project's `package.json`.

It reports the failures that produce no runtime error — a missing, empty or
stand-in licence key or API key, a premium plugin missing its required option, a
toolbar button whose plugin is not loaded, a credential a framework wrapper will
drop, removed or renamed plugins, buttons and menu items, and plugin conflicts.

For a running editor, evaluate `scripts/health-check.js` from the same directory
in the browser console:
it reports read-only mode, which configured plugins actually loaded, and missing
required options.

## Keeping it current

```bash
npm run catalogue:verify   # check plugin identifiers against published npm packages
npm test                   # validate shipped configs, regression fixtures, cross-references
```

`catalogue:verify` fails on drift, so a plugin renamed or removed upstream breaks
the build rather than quietly becoming wrong advice.

## Feedback

Found wrong, stale, or missing guidance?
[Open an issue](https://github.com/tinymce/skills/issues/new?template=skill-feedback.yml)
using the skill feedback template. Agents are encouraged to file these when
reality contradicts the skill.

For bugs in TinyMCE itself use [`tinymce/tinymce`](https://github.com/tinymce/tinymce);
for documentation errors use [`tinymce/tinymce-docs`](https://github.com/tinymce/tinymce-docs).

## License

MIT — see [LICENSE.md](LICENSE.md).
