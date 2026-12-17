# TinyMCE AI skills

A collection of **[Agent Skills](https://agentskills.io/)** for TinyMCE products, portable across AI coding agents (Claude Code, Codex, Cursor, GitHub Copilot, Google Antigravity, Windsurf, OpenCode, Gemini, Cline, AMP, Zed, and any tool that supports the open skill format).

These skills give your coding agent deep, task-specific knowledge about TinyMCE so it can guide you through real work — no re-explaining your setup in every session.

> **New to TinyMCE skills?** Start with [Using the TinyMCE agent skill](https://www.tiny.cloud/docs/tinymce/latest/tinymce-agent-skill/). It explains what the skills do, which agents are supported, and how to install and update them.

> **Want a skill for something else?** This repository is meant to grow beyond setup and upgrades. If you'd like a skill for a specific feature, workflow or integration, [open an issue](https://github.com/tinymce/tinymce-ai-skills/issues) and tell us what you need: requests help decide what to build next.

## Skills

Both skills ask what you are building and recommend plugins to match, with a comment in the code explaining each choice. Both read your project to detect the framework and any existing editor, and write the integration code for any JavaScript framework. Installed together, `tinymce-setup` handles the first install from Tiny Cloud, and `tinymce` takes over for tuning, other installation options, and later changes.

| Skill | Description |
| ----- | ----------- |
| [`tinymce-setup`](skills/tinymce-setup/SKILL.md) | A guided, step-by-step setup for a first install of TinyMCE from Tiny Cloud. It suggests plugins that suit your use case and are available for your API key. It can also set TinyMCE up alongside CKEditor, Quill, Tiptap, or Froala. See the [`tinymce-setup` skill README](skills/tinymce-setup/README.md). |
| [`tinymce`](skills/tinymce/SKILL.md) | A TinyMCE skill for the whole project lifecycle. It handles Tiny Cloud and self-hosted installs (npm or ZIP), tuning and changes to an existing editor, GPL and commercial license keys, on-premises premium plugins, upgrades from TinyMCE 5, 6, and 7, moving between Tiny Cloud and self-hosted, switching from another editor, and troubleshooting. It makes the changes in your project and checks them in the browser, with a config validator and a browser health check. Its plugin suggestions are not filtered by plan. See the [`tinymce` skill README](skills/tinymce/README.md). |

## Install

Install any skill in this repo with a single command using the [open skills CLI](https://github.com/vercel-labs/skills):

```bash
npx skills add tinymce/tinymce-ai-skills
```

The CLI downloads the repo, detects which agent(s) you have installed, and copies the skills into the right place automatically. Once installed, the skills load on their own whenever you ask your agent to install, set up, configure, or troubleshoot TinyMCE.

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

**An install is a copy. It does not update itself** — a project keeps the version it was installed with until someone updates it.

**Installed with `npx skills add`:**

```bash
npx skills update
```

This refreshes the skill from the ref it was installed from. An install pinned to a tag (`npx skills add tinymce/tinymce-ai-skills#v0.9.0 --skill tinymce`) stays on that tag; to move it to the latest version, run the install again without a tag:

```bash
npx skills add tinymce/tinymce-ai-skills --skill tinymce
```

Re-running the install overwrites the installed copy and unpins it.

**Installed from the Claude Code plugin marketplace:**

```bash
claude plugin marketplace update tinymce
claude plugin update tinymce@tinymce
```

Marketplace installs update by version number, so they pick up a change only once it is released with a new version.

**Manual copies** are updated by copying the skill folder (for example `skills/tinymce/`) again.

## Connect your agent to the documentation

The skills work on their own. They work better when the agent can read the current TinyMCE documentation instead of relying on its training data. There are four ways to give the agent access:

- **TinyMCE documentation MCP server:** search the documentation from inside the agent. Endpoint: `https://tinymcedocs.mcp.kapa.ai` (requires signing in).
- **Context7:** library ID `/tinymce/tinymce-docs`.
- **Markdown pages:** add `index.md` to the end of any documentation page URL.
- **llms.txt files:** `https://www.tiny.cloud/docs/llms.txt` (an overview) and `https://www.tiny.cloud/docs/llms-full.txt` (every page).

For setup steps for each agent, see [Connecting AI coding agents to the TinyMCE documentation](https://www.tiny.cloud/docs/tinymce/latest/ai-coding-agents/).

## Contributing

Skills are maintained by the TinyMCE team. To request a new skill or report an issue, [open a GitHub issue](https://github.com/tinymce/tinymce-ai-skills/issues).

### Feedback

Found wrong, stale, or missing guidance? [Open an issue](https://github.com/tinymce/tinymce-ai-skills/issues/new?template=skill-feedback.yml) using the skill feedback template. Agents are encouraged to file these when reality contradicts the skill.

For bugs in TinyMCE itself use [`tinymce/tinymce`](https://github.com/tinymce/tinymce); for documentation errors use [`tinymce/tinymce-docs`](https://github.com/tinymce/tinymce-docs).

To change a skill yourself, see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

MIT — see [LICENSE.md](LICENSE.md). TinyMCE® and Tiny® are registered trademarks of Tiny Technologies, Inc.

## Maintenance 

**For internal use.**

To keep the skills up to date:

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

`catalogue:verify` fails on drift, so a plugin renamed or removed upstream breaks the build rather than quietly becoming wrong advice. The weekly drift workflow (Thursdays, after TinyMCE's usual Wednesday release) opens one pull request per new release: it records the verified release, and lists the changelog entries from `catalogue:review-changelog` to review before merging. It also runs `docs:verify-links`, and keeps an issue open while either check has something to report.

**When a new major version ships:** run `catalogue:diff-api` from the last release of the previous major, and `catalogue:review-changelog`; add a catalogue entry, with a public citation, for each change that breaks an upgrade; add the new major to `--from` in `validate-config.mjs`; and read the new migration guide's headings against the catalogue. Every citation must be public: the `tinymce` repository, the changelog in the `tinymce-premium` npm package, or the documentation. The self-test rejects private paths.