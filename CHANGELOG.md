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
