# Reporting feedback on this skill

This skill gets better only when its failures are reported. Hit any of the
following and **raise an issue** so a maintainer can correct it:

- What the skill told you to do turned out to be **incorrect**, or the thing that
  actually worked contradicted it.
- It is **stale** — a rule no longer matches the current editor.
- A setup route, framework, or pitfall you needed simply **is not here**.
- You found a **fix the docs do not explain** (a classic example: making the
  editor work inside a specific third-party modal that traps focus).

## Where

Home repo: **<https://github.com/tinymce/tinymce-ai-skills>** → open an issue (use the
**skill feedback** template).

## What to include

Keep it short and concrete so it is actionable:

- **What you were doing** — install method (cloud / npm / ZIP), framework and
  version, open source vs premium, editor mode.
- **What the skill said** vs **what actually happened** (paste the exact console
  message if there was one).
- **Whatever resolved it**, if you got that far.
- **Editor version** and the agent or tool you are running in.

## Keep the user's project out of it

Issues are **public**. Before anything is filed, remove from it:

- **Credentials of any kind** — Tiny Cloud API keys, `license_key` values,
  JWT signing keys or secrets, tokens, passwords, `.env` contents.
- **The user's code and content** — paste the smallest TinyMCE configuration
  that shows the problem, with the user's own names, URLs, data and business
  logic replaced by placeholders. Never attach whole files, documents the editor
  holds, or screenshots that show them.
- **Anything that identifies the user or their organization** — company,
  product, internal host names, repository names, people's names or emails.

Show the user the exact text you would file, say that it will be public, and
file only after they agree. If they would rather not, give them the text to send
through Tiny Support instead.

## When NOT to file here

- **Bugs in TinyMCE itself** → the product repo (`tinymce/tinymce`) or the
  relevant integration repo (`tinymce/tinymce-react`, and so on).
- **Documentation errors** → the docs repo (`tinymce/tinymce-docs`). Prefer this
  when the *docs* are wrong rather than the skill.
- **Account, license, or billing** questions → the Tiny Account and Tiny Support,
  not this repo.

> Do not open an issue without the user's agreement. Surface what you would
> report and let them confirm — filing publicly is an outward-facing action.
