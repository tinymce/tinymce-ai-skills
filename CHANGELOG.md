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
