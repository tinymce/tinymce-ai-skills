# Release process

This repository **builds no packages and publishes nothing to npm**. A release is
a version bump, a git tag, and a GitHub release page. Distribution happens by
git clone — `npx skills add tinymce/skills` reads this repository directly, so
pushing a tag *is* shipping.

## Versioning

Everything in the repository shares **one version**, stored in four places. All
of them are updated by `scripts/sync-version.mjs` — **never edit them by hand**:

| File | Key |
| --- | --- |
| `package.json` | `version` |
| `.claude-plugin/plugin.json` | `version` |
| `.claude-plugin/marketplace.json` | `metadata.version` and `version` of every entry in `plugins` |
| `skills/*/SKILL.md` | `metadata.version` in the YAML front matter |

Check they agree at any time:

```bash
npm run version:check
```

Since the skills are documentation for agents rather than an API, use this rule
of thumb:

* **patch** — typos, clarifications, link fixes, small corrections that do not
  change what the agent is told to do,
* **minor** — new guidance, a new reference file, a new skill, meaningful changes
  to the existing instructions,
* **major** — a removed or renamed skill, or a change that breaks how the skill
  is installed or consumed.

## While working on a change

Add a bullet to the unreleased section of `CHANGELOG.md` alongside the change it
describes. Write it for the reader of the release notes, not the reviewer of the
diff.

Every user-facing change should come with an entry. Purely internal work (CI,
tooling) can skip it.

## Releasing

Prerequisites: the `main` branch, up to date with the remote, clean working tree,
and permission to push to `main`.

1. **Bump the version everywhere:**

   ```bash
   npm run version:set -- 0.2.0
   npm run version:check
   ```

2. **Finalise the changelog** — move the unreleased entries under a `## 0.2.0`
   heading. Review the wording; this is the release notes text.

3. **Commit and tag:**

   ```bash
   git add -A
   git commit -m "Release: v0.2.0"
   git tag -a v0.2.0 -m "v0.2.0"
   ```

   Nothing has left your machine yet. Inspect `git show HEAD` before continuing.

4. **Publish:**

   ```bash
   git push origin main --follow-tags
   ```

   Then create the GitHub release page for the tag, using the changelog section
   as its description.

## Verifying a release

Install from a clean directory and confirm the skill lands:

```bash
cd $(mktemp -d) && npx skills add tinymce/skills --skill tinymce -a claude-code -y
```

The files should appear under `.claude/skills/tinymce/`, and the
`metadata.version` in the installed `SKILL.md` should match the tag.

## Keeping the skill true

The release mechanics are the easy part. The skill's value depends entirely on
its guidance matching the current editor, and **nothing in CI checks that**.

Two standing obligations:

* **Triage `skill-feedback` issues.** Agents are instructed to file them when
  reality contradicts the skill. That is the correctness mechanism; if nobody
  reads them it does not work.
* **Re-read the skill on every TinyMCE major, and on any change to licensing,
  installation, or the wrapper surface.** Those are the areas the skill asserts
  most confidently, and therefore the areas where staleness does the most damage.
