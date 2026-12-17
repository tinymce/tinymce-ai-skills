# Release process

This repository **builds no packages and publishes nothing to npm**. A release is
a version bump, a git tag, and a GitHub release page. Distribution happens by
git clone — `npx skills add tinymce/tinymce-ai-skills` reads this repository directly, so
pushing a tag *is* shipping.

## Versioning

The `tinymce` skill and the repository tooling share **one version**, stored in
four places. All of them are updated by `scripts/sync-version.mjs` — **never edit
them by hand**. The `tinymce-setup` skill versions itself and is not part of this
process; the `vX.Y.Z` tags and releases belong to the `tinymce` skill.

| File | Key |
| --- | --- |
| `package.json` | `version` |
| `.claude-plugin/plugin.json` | `version` |
| `.claude-plugin/marketplace.json` | `metadata.version` and `version` of every entry in `plugins` |
| `skills/tinymce/SKILL.md` | `metadata.version` in the YAML front matter |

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

Add a changelog entry with the change, as its own file in `.changelog/`, so pull
requests never conflict on `CHANGELOG.md`:

```bash
npm run changelog:add -- Validator "**What changed, in one bold phrase.** Why it matters."
```

The section is one of New, Validator, Health check, Upgrades, TinyMCE AI,
Troubleshooting, Corrections, Safety, Maintenance and Other. Edit the file if the
entry needs more than one bullet. Write it for the reader of the release notes,
not the reviewer of the diff. Purely internal work (CI, tooling) can skip it.
`npm run changelog:check` validates the entries; CI runs it on every push.

## Releasing

Prerequisites: the `main` branch, up to date with the remote, a clean working
tree, the GitHub CLI (`gh`) signed in, and permission to open pull requests and
push tags. `main` is protected (pull requests with two approvals, for admins
too), so the release commit goes through a pull request and only the tag is
pushed directly. `X.Y.Z` below stands for the version being released.

The whole release is three commands, each run when you decide:

```bash
npm run release:prepare -- X.Y.Z   # check, set the version, write the changelog section
npm run release:pr                 # commit, push and open the release pull request
npm run release:tag                # once it is merged: tag the release commit and push the tag
```

1. **Check, then prepare:**

   ```bash
   npm run release:prepare -- X.Y.Z --dry-run  # only the checks: is the project ready?
   npm run release:prepare -- X.Y.Z            # check, then set the version and write the changelog
   ```

   The check refuses to go on unless: the version is newer than the current one;
   the branch is `main` and current; the tree is clean; there is something to
   release; the changelog entries are valid; the version is consistent; the
   self-test passes; the catalogue matches the latest TinyMCE (exit 2, npm
   unreachable, also stops it); every newer TinyMCE release has been reviewed for
   the upgrade data; and every linked docs page exists. If the upgrade review or
   the docs links cannot be checked (no network), that is a warning, not a stop.
   Preparing then sets the version everywhere (`scripts/sync-version.mjs`) and
   turns the `## Unreleased` section and the `.changelog/` entries into
   `## X.Y.Z`, deleting the entry files. Nothing has left your machine yet.

2. **Review the diff**, especially the changelog section: it is the release notes.

3. **Open the release pull request:** `npm run release:pr`. It refuses to
   run unless every change in the working tree is one that preparing makes
   (the version files, `CHANGELOG.md` and the released `.changelog/` entries).
   It then creates `release/vX.Y.Z`, commits those files as
   `Release: vX.Y.Z`, pushes the branch, and opens the pull request with the
   release notes in its description.

   Merge nothing else into `main` between preparing and merging this pull
   request; if something does land first, close it and prepare again.

4. **Once it is merged, push the tag:** `npm run release:tag`. It switches to
   `main`, pulls, finds the `Release: vX.Y.Z` commit (whichever merge method
   was used), tags it `vX.Y.Z` and pushes only the tag. It refuses if the pull
   request is not merged yet or the tag already exists.

   Pushing the tag *is* shipping: `npx skills add tinymce/tinymce-ai-skills#vX.Y.Z --skill tinymce`
   resolves it at once. Installs from `main` already had the change when the
   pull request merged.

5. **The Release workflow** (`.github/workflows/release.yml`) runs on the tag. It
   checks that the tag matches the version and that the changelog has the
   section, runs the self-test, and creates the GitHub release with
   `tinymce-skill-<version>.tar.gz` attached. The notes are the changelog
   section followed by an install line. Confirm it with
   `gh release view vX.Y.Z`.

   Run the workflow by hand from the Actions tab, with the tag as input, to
   create the release page for a tag that has none, or to rewrite the notes and
   re-upload the archive of one that has.

## Verifying a release

Install from a clean directory and confirm the skill lands:

```bash
cd $(mktemp -d) && npx skills add tinymce/tinymce-ai-skills --skill tinymce -a claude-code -y
```

The files should appear under `.claude/skills/tinymce/`, and the
`metadata.version` in the installed `SKILL.md` should match the tag.

## Keeping the skill true

The release mechanics are the easy part. The skill's value depends entirely on
its guidance matching the current editor. CI checks the part that can be checked
mechanically:

* **Verify** (`.github/workflows/verify.yml`) runs on every push and pull
  request: the version check, the self-test, the changelog entry check, a syntax
  check of `health-check.js`, and the catalogue check, then the self-test again
  on every supported Node version (14 to 24). Drift fails the build; an npm
  outage is only a warning.
* **Catalogue drift** (`.github/workflows/drift.yml`) re-checks the catalogue
  against the latest TinyMCE release every Thursday, the morning after TinyMCE's
  usual Wednesday release, and can be run by hand from the Actions tab. It also
  runs on a push to `main` that changes `skills/tinymce/` or one of the check
  scripts, so the fix for an open issue closes it as soon as it lands. On drift it opens a single
  `catalogue-drift` issue and keeps it updated. On a clean check against a new
  release it opens **one pull request** with two commits:
  * one records the release in `catalogue.json` and in the skill's
    `verified_against` and `last_validated` front matter. **Never edit those two
    fields by hand**; they are only true if CI wrote them.
  * one marks the upgrade data as reviewed through the release
    (`changes.reviewedThrough`), and the description lists the release's
    changelog entries to review. For each entry that breaks an upgrade, push a
    catalogue entry to the pull request's branch; the rest need nothing.
    **Merging the pull request is the sign-off on that review.**

  A newer release replaces an unmerged pull request, because the new one lists
  every entry since the last review. The same workflow checks that every
  documentation page the skill links to still exists (`docs-links` issue). Run
  by hand on a branch other than `main`, it opens its pull request against that
  branch, which is how to test changes to the workflow.

Two standing obligations remain, because no check can replace them:

* **Triage `skill-feedback` issues.** Agents are instructed to file them when
  reality contradicts the skill. That is the correctness mechanism; if nobody
  reads them it does not work.
* **Re-read the skill on every TinyMCE major, and on any change to licensing,
  installation, or the wrapper surface.** Those are the areas the skill asserts
  most confidently, and therefore the areas where staleness does the most damage.
