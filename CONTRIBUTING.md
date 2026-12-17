# Contributing

Thanks for helping keep the TinyMCE skill accurate. The skill is Markdown that AI coding agents read, plus a few small scripts, so most contributions are a correction or a new piece of guidance in `skills/tinymce/`.

This repository holds two skills: `tinymce` (`skills/tinymce/`) and `tinymce-setup` (`skills/tinymce-setup/`). This guide, the scripts, the checks and the release process are for the `tinymce` skill.

## Where to report what

* **Wrong, stale or missing guidance in the skill:** open an issue with the [skill feedback template](https://github.com/tinymce/tinymce-ai-skills/issues/new?template=skill-feedback.yml). Agents file these too.
* **A request for a new skill**, or for a feature, workflow or integration the skill does not cover: [open an issue](https://github.com/tinymce/tinymce-ai-skills/issues/new) and say what you need.
* **A security vulnerability:** do not open an issue. Report it privately as [`SECURITY.md`](SECURITY.md) describes.
* **A bug in TinyMCE itself:** [`tinymce/tinymce`](https://github.com/tinymce/tinymce).
* **An error in the documentation:** [`tinymce/tinymce-docs`](https://github.com/tinymce/tinymce-docs).
* **Accounts, licenses and billing:** the [Tiny Account](https://www.tiny.cloud/my-account) and support, not this repository.

Issues and pull requests here are public. Never include API keys, license keys, JWT secrets, `.env` contents, customer code or customer content; use placeholders.

## Setup

There is nothing to install or build: the repository has no dependencies. Clone it and use Node 14 or later for the self-test, and Node 18 or later for the checks that use the network.

```bash
npm test                    # the self-test: configs, fixtures, cross-references, links, rules
npm run changelog:check     # changelog entries are valid
npm run catalogue:verify    # the plugin catalogue matches the published npm packages (needs network)
```

`skills/tinymce/README.md` lists what each file does. The other maintenance commands are in the Maintenance section of [`README.md`](README.md#maintenance).

## Making a change

1. **Fork the repository and branch from `main`**, and keep a pull request to one change.
2. **Cite public sources only** for facts about TinyMCE: the `tinymce` repository, the changelog in the `tinymce-premium` npm package, or the documentation. No private repository paths, commit hashes or source code; the self-test rejects private paths.
3. **Documentation links** to `https://www.tiny.cloud/docs/` in `SKILL.md` and `references/` carry tracking parameters. After adding one, run `npm run docs:tracking` to add them; the self-test checks they are there.
4. **Do not edit** the version, or `verified_against` and `last_validated` in `SKILL.md`. The version is set when releasing, and the other two are written by CI when it verifies a TinyMCE release.
5. **Run `npm test`** before pushing.
6. **Add a changelog entry**, below, unless the change is internal only.

## Changelog entries

Each change that someone using the skill would notice gets its own small file in `.changelog/`, so pull requests never conflict on `CHANGELOG.md`. Create it with:

```bash
npm run changelog:add -- Troubleshooting "**What changed, in one bold phrase.** Why it matters to someone using the skill."
```

That writes `.changelog/<UTC timestamp>-<slug>.md`:

```markdown
---
section: Troubleshooting
---
* **What changed, in one bold phrase.** Why it matters to someone using the skill.
```

* **The section** is one of New, Validator, Health check, Upgrades, TinyMCE AI, Troubleshooting, Corrections, Safety, Maintenance and Other.
* **Write for the reader of the release notes**, not the reviewer of the diff: what an agent or developer will now see or do differently. Name the reference file if it helps them find it.
* **Edit the file** if the entry needs more than one bullet. Every bullet starts with `* `.
* **Skip the entry** for internal-only work (tests, tooling, CI, repository docs) and say so in the pull request.

At release time, `npm run release:prepare` merges every entry into `CHANGELOG.md` under the new version and deletes the files. The section becomes the GitHub release notes.

## Pull requests

* Fill in the pull request template's checklist.
* **Verify** runs on every push and pull request: the version check, the self-test (on Node 14 to 24), the changelog check and the catalogue check.
* Code owners in `.github/CODEOWNERS` are asked for a review automatically.

## Releases

Maintainers release by tagging `main`; pushing the tag is what ships. See [`docs/release-process.md`](docs/release-process.md).

## Code of conduct

Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).

## License

Contributions are made under the repository's [MIT License](LICENSE.md).
