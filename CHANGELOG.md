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
