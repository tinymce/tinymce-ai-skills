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
tree, and permission to push to `main` and to push tags.

1. **Check, then prepare:**

   ```bash
   npm run release:prepare -- 0.8.0 --dry-run  # only the checks: is the project ready?
   npm run release:prepare -- 0.8.0            # check, then set the version and write the changelog
   ```

   The check refuses to go on unless: the branch is `main` and current; the tree
   is clean; there is something to release; the changelog entries are valid; the
   version is consistent; the self-test passes; the catalogue matches the latest
   TinyMCE (exit 2, npm unreachable, also stops it); every newer TinyMCE release
   has been reviewed for the upgrade data; and every linked docs page exists.
   Preparing then sets the version everywhere (`scripts/sync-version.mjs`) and
   turns the `## Unreleased` section and the `.changelog/` entries into
   `## 0.8.0`, deleting the entry files. Nothing has left your machine yet.

2. **Review the diff**, especially the changelog section: it is the release notes.

3. **Commit, tag and push** with the commands `release:prepare` prints. Pushing
   the tag *is* shipping: `npx skills add tinymce/skills#v0.8.0` resolves it at
   once, and installs from `main` already have the change.

4. **The Release workflow** (`.github/workflows/release.yml`) runs on the tag. It
   checks that the tag matches the version and that the changelog has the
   section, runs the self-test, and creates the GitHub release with the
   changelog section as its notes and `tinymce-skill-<version>.tar.gz` attached.
   Run it by hand (with the tag as input) to create the release page for a tag
   that has none.

## Verifying a release

Install from a clean directory and confirm the skill lands:

```bash
cd $(mktemp -d) && npx skills add tinymce/skills --skill tinymce -a claude-code -y
```

The files should appear under `.claude/skills/tinymce/`, and the
`metadata.version` in the installed `SKILL.md` should match the tag.

## Keeping the skill true

The release mechanics are the easy part. The skill's value depends entirely on
its guidance matching the current editor. CI checks the part that can be checked
mechanically:

* **Verify** (`.github/workflows/verify.yml`) runs the version check, the
  self-test, and the catalogue check on every push and pull request. Drift fails
  the build; an npm outage is only a warning.
* **Catalogue drift** (`.github/workflows/drift.yml`) re-checks the catalogue
  against the latest TinyMCE release every Thursday, the morning after TinyMCE's
  usual Wednesday release, and can be run by hand from the Actions tab. On drift it opens a single
  `catalogue-drift` issue and keeps it updated. On a clean check against a new
  release it records the release in `catalogue.json` and in the skill's
  `verified_against` and `last_validated` front matter — **never edit those two
  fields by hand**; they are only true if CI wrote them. The same workflow lists
  the changelog entries of TinyMCE releases the upgrade data has not been
  reviewed against (`upgrade-review` issue) and checks that every documentation
  page the skill links to still exists (`docs-links` issue).

Two standing obligations remain, because no check can replace them:

* **Triage `skill-feedback` issues.** Agents are instructed to file them when
  reality contradicts the skill. That is the correctness mechanism; if nobody
  reads them it does not work.
* **Re-read the skill on every TinyMCE major, and on any change to licensing,
  installation, or the wrapper surface.** Those are the areas the skill asserts
  most confidently, and therefore the areas where staleness does the most damage.
