# TinyMCE AI skills

A collection of **[Agent Skills](https://agentskills.io/)** for TinyMCE products, portable across AI coding agents (Claude Code, Codex, Cursor, GitHub Copilot, Google Antigravity, Windsurf, OpenCode, Gemini, Cline, AMP, Zed, and any tool that supports the open skill format).

These skills give your coding agent deep, task-specific knowledge about TinyMCE so it can guide you through real work — no re-explaining your setup in every session.

> **New to TinyMCE skills?** Start with
> [Using the TinyMCE agent skill](https://www.tiny.cloud/docs/tinymce/latest/tinymce-agent-skill/).
> It explains what the skill does, which agents are supported, and how to
> install and update it. To connect the agent to the live documentation, see
> [Connect AI agents to the documentation](https://www.tiny.cloud/docs/tinymce/latest/ai-coding-agents/).

> **Want a skill for something else?** This repository is meant to grow beyond
> setup and upgrades. If you'd like a skill for a specific feature, workflow or
> integration, [open an issue](https://github.com/tinymce/tinymce-ai-skills/issues) and tell
> us what you need: requests help decide what to build next.

## Skills

| Skill | Description |
| ----- | ----------- |
| [`tinymce`](skills/tinymce/SKILL.md) | Install, configure, upgrade, and troubleshoot TinyMCE in any JavaScript project — self-hosted installs from npm or ZIP, license keys (GPL and commercial), on-premises premium plugins and services, changes to an editor that already works, moving between Tiny Cloud and self-hosted, upgrades from TinyMCE 5, 6, and 7, deployment, and troubleshooting. Ships a config validator and a browser health check. See [The `tinymce` skill](#the-tinymce-skill). |
| [`tinymce-setup`](skills/tinymce-setup/SKILL.md) | Takes you from "I want a rich-text editor" to a working, correctly configured TinyMCE — environment detection, industry-based plugin recommendations, API key validation, and framework-specific integration code (React, Vue, Angular, Next.js, vanilla JS, and more). Also handles adding TinyMCE alongside an existing editor (CKEditor, Quill, Tiptap, Froala, and others). |

## Install

Install any skill in this repo with a single command using the [open skills CLI](https://github.com/vercel-labs/skills):

```bash
npx skills add tinymce/tinymce-ai-skills
```

The CLI downloads the repo, detects which agent(s) you have installed, and copies the skill into the right place automatically. Once installed, the skill loads on its own whenever you ask your agent to install, set up, configure, or troubleshoot TinyMCE.

The CLI lists the skills in this repo and asks which to install: choose **Select All**, or press Ctrl+A, then press Enter to install both. When an AI coding agent runs the command, it installs every skill without asking.

To install a specific skill from the repo:

```bash
npx skills add tinymce/tinymce-ai-skills --skill tinymce
npx skills add tinymce/tinymce-ai-skills --skill tinymce-setup
```

<details>
<summary><b>Manual installation (per agent)</b></summary>

<br>

If you'd rather not use the CLI, copy the skill folder into your agent's skills directory:

**Claude Code**
1. Copy the skill folder into `~/.claude/skills/` (global) or `.claude/skills/` in your project root (project-scoped).
2. Claude Code discovers the skill automatically and applies it when relevant.

**Codex**
1. Copy the skill folder into your project.
2. Register it as a Codex Skill via `AGENTS.md` so the agent can discover and apply it automatically.

**Cursor**
1. Copy the skill folder into your project.
2. Reference `SKILL.md` from your `.cursor/rules` file.

**GitHub Copilot**
1. Copy the skill folder into `.claude/skills/` in your project root.
2. Copilot discovers and loads it automatically when relevant — no extra configuration needed.

**Google Antigravity**
1. Copy the skill folder into your project.
2. Reference `SKILL.md` from your `GEMINI.md` file, or from `AGENTS.md` for a cross-tool setup.

**Windsurf**
1. Copy the skill folder into your project.
2. Reference `SKILL.md` from your `.windsurfrules` file at the project root.

</details>

### Claude Code plugin marketplace

```text
/plugin marketplace add tinymce/tinymce-ai-skills
/plugin install tinymce@tinymce
```

The plugin includes every skill in this repository.

## Updating an installed skill

**An install is a copy. It does not update itself** — a project keeps the version
it was installed with until someone updates it.

**Installed with `npx skills add`:**

```bash
npx skills update
```

This refreshes the skill from the ref it was installed from. An install pinned to
a tag (`npx skills add tinymce/tinymce-ai-skills#v0.9.0 --skill tinymce`) stays on that tag; to move it to
the latest version, run the install again without a tag:

```bash
npx skills add tinymce/tinymce-ai-skills --skill tinymce
```

Re-running the install overwrites the installed copy and unpins it.

**Installed from the Claude Code plugin marketplace:**

```bash
claude plugin marketplace update tinymce
claude plugin update tinymce@tinymce
```

Marketplace installs update by version number, so they pick up a change only once
it is released with a new version.

**Manual copies** are updated by copying the skill folder (for example `skills/tinymce/`) again.

## Going further after setup

Once the skill has your editor up and running, connect the **[Context7](https://context7.com/) MCP server** to help your agent take the configuration deeper. Instead of leaning on training data, the agent can pull TinyMCE's live documentation and tailor the editor to what you actually need — wiring up additional plugins, adjusting toolbars and menus, setting up callbacks, and refining behavior against the current API surface.

Point Context7 at the TinyMCE docs library (`tinymce/docs`) to give the agent semantic search over the latest plugin pages, config options, and code examples: <https://context7.com/tinymce/tinymce-docs>.

You can also fetch AI-optimized docs directly at:
* <https://www.tiny.cloud/docs/llms.txt>
* <https://www.tiny.cloud/docs/llms-full.txt>

## The `tinymce` skill

### What the skill does

**Install it directly for any TinyMCE work** — self-hosted installs from npm or
ZIP, license keys, on-premises premium plugins and services, changes to an editor
that already works, moving between Tiny Cloud and self-hosted, upgrades from
TinyMCE 5, 6, and 7, deployment, and troubleshooting. It is complete on its own
and needs no other skill.

For a **first-time Tiny Cloud setup** in a project with no TinyMCE yet, the
[`tinymce-setup`](skills/tinymce-setup/SKILL.md) skill in this repository is the
natural starting point. When both are installed, this skill lets it lead that
first setup and takes over for everything after it.

The skill loads automatically when the agent is asked to set up, change,
upgrade, deploy, or troubleshoot TinyMCE. It will:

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
* Upgrade a project on TinyMCE 5, 6, or 7 to TinyMCE 8 — the license change,
  the framework integration, removed and renamed options, APIs and plugins, and
  custom plugins — and confirm in the browser that nothing was lost.

It deliberately does **not** cover writing new custom plugins, downgrades, or
TinyMCE 4.

### Connect the documentation MCP server

The skill works on its own, but is more effective when the agent can search the
live documentation:

```bash
claude mcp add --transport http --scope project tinymce-docs https://tinymcedocs.mcp.kapa.ai
```

See the
[AI coding agents guide](https://www.tiny.cloud/docs/tinymce/latest/ai-coding-agents/)
for setup in other agents. Without the server, the skill reads the documentation
site directly, starting from
[`AGENTS.md`](https://www.tiny.cloud/docs/AGENTS.md).

### Contents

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

### Checking a configuration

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
stand-in license key or API key, a premium plugin missing its required option, a
toolbar button whose plugin is not loaded, a credential a framework wrapper will
drop, removed or renamed plugins, options, buttons, menu items and APIs, API
members that do not exist at all (checked against the type definitions in the
`tinymce` package), and plugin conflicts.

Before an upgrade, `--upgrade` lists everything between the installed version
and TinyMCE 8 that the files are affected by, grouped by the release that changed
it:

```bash
node .claude/skills/tinymce/scripts/validate-config.mjs --upgrade src/editor.js src/plugins/*.js
```

For a running editor, evaluate `scripts/health-check.js` from the same directory
in the browser console:
it reports the running version, read-only mode, which configured plugins actually
loaded, and missing required options. Without a browser at hand, run the same
report headless against the running app:

```bash
node .claude/skills/tinymce/scripts/health-check.mjs http://localhost:5173/
```

It uses the project's own Playwright (`playwright`, `playwright-core` or
`@playwright/test`) and exits with code 2 if there is none; it never installs it.
It adds the errors the page threw, console errors and failed requests to the
report, and `--screenshot <file.png>` saves a picture of the page.

To check that content survived a migration or an upgrade, pass the expected HTML:
the old editor's own rendering of a record, or `getContent()` saved before the
upgrade. Text and structure are compared (headings, lists and nesting, links,
images, tables, formatting, alignment), and each difference is reported:

```bash
node .claude/skills/tinymce/scripts/health-check.mjs http://localhost:5173/edit/42 --expect-content record-42.html
```

The skill is installed inside the project (for example in `.claude/skills/` or
`.agents/skills/`), so a linter that checks the whole project also checks these
scripts. Add the skill directory to the linter's ignore list; the scripts are not
part of the application.

### For organizations

* **Pin a version** for reproducible behavior across teams:
  `npx skills add tinymce/tinymce-ai-skills#v<version> --skill tinymce`. Releases and their notes are on the
  repository's releases page and in `CHANGELOG.md`.
* **Updating is deliberate.** An installed copy never changes on its own; run
  `npx skills update`, or install a newer tag, when you choose to. The skill
  tells the agent to mention it once when it notices it is older than the
  TinyMCE in the project.
* **What runs on your machines.** The skill is Markdown plus four files in
  `skills/tinymce/scripts/`:
  * `validate-config.mjs` reads only the files passed to it, the nearest
    `package.json`, and the TinyMCE version files under `node_modules/tinymce`
    and the project's served folders. It writes nothing and makes no network
    requests.
  * `health-check.js` runs in the browser page, reads the editors' state, and
    changes nothing.
  * `health-check.mjs` opens the URL it is given in a headless browser from the
    project's own Playwright and evaluates `health-check.js` there. It installs
    nothing, types nothing, and writes only a screenshot when asked for one; the
    page loads whatever it normally loads.
  * `catalogue.json` is data.
* **Network use is by the agent, not the scripts:** it reads pages of the
  public documentation at `www.tiny.cloud/docs`, and the documentation MCP
  server if you connect it. Documentation requests carry
  `utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`, so the
  documentation team can see which pages agents use; the parameters say nothing
  about the user or the project.

### Keeping it current

```bash
npm run catalogue:verify   # check plugin identifiers against published npm packages
npm test                   # validate shipped configs, regression fixtures, cross-references
npm run catalogue:verify-upgrade -- --tinymce ../tinymce [--premium ../tinymce-premium]
                           # check the upgrade data against the TinyMCE source at the release tag
                           # (--premium needs the tinymce-premium source)
npm run catalogue:review-changelog
                           # list changelog entries of releases the upgrade data has not been reviewed against
npm run catalogue:diff-api -- 7.9.3 8.10.1
                           # list public API members removed between two releases
npm run docs:verify-links  # check every documentation page the skill links to still exists
```

`catalogue:verify` fails on drift, so a plugin renamed or removed upstream breaks
the build rather than quietly becoming wrong advice. The weekly drift workflow
(Thursdays, after TinyMCE's usual Wednesday release) opens one pull request per
new release: it records the verified release, and lists the changelog entries
from `catalogue:review-changelog` to review before merging. It also runs
`docs:verify-links`, and keeps an issue open while either check has something to
report.

**When a new major version ships:** run `catalogue:diff-api` from the last
release of the previous major, and `catalogue:review-changelog`; add a catalogue
entry, with a public citation, for each change that breaks an upgrade; add the
new major to `--from` in `validate-config.mjs`; and read the new migration
guide's headings against the catalogue. Every citation must be public: the
`tinymce` repository, the changelog in the `tinymce-premium` npm package, or the
documentation. The self-test rejects private paths.

## Contributing

Skills are maintained by the TinyMCE team. To request a new skill or report an issue, [open a GitHub issue](https://github.com/tinymce/tinymce-ai-skills/issues).

### Feedback on the `tinymce` skill

Found wrong, stale, or missing guidance?
[Open an issue](https://github.com/tinymce/tinymce-ai-skills/issues/new?template=skill-feedback.yml)
using the skill feedback template. Agents are encouraged to file these when
reality contradicts the skill.

For bugs in TinyMCE itself use [`tinymce/tinymce`](https://github.com/tinymce/tinymce);
for documentation errors use [`tinymce/tinymce-docs`](https://github.com/tinymce/tinymce-docs).

To change the skill yourself, see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

MIT — see [LICENSE.md](LICENSE.md). TinyMCE® and Tiny® are registered trademarks of Tiny Technologies, Inc.
