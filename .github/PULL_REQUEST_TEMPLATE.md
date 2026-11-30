<!--
This repository holds two skills. The checklist below is for changes to the `tinymce` skill
(skills/tinymce/) and the repository tooling. For a change only to skills/tinymce-setup/,
replace the checklist with a short description of how you tested it.

If this changes what an agent or a developer using the tinymce skill will notice, add a changelog entry:

    node scripts/changelog.mjs add <section> "**What changed.** Why it matters."

Sections: New, Validator, Health check, Upgrades, TinyMCE AI, Troubleshooting, Corrections,
Safety, Maintenance, Other. Internal-only changes (tests, tooling, CI) need no entry; say so below.
CONTRIBUTING.md explains how to write a good entry.
-->

### Summary

What this changes, and why.

### Related issues

* Closes #

### Checklist

- [ ] `npm test` passes.
- [ ] A changelog entry is in `.changelog/`, or this change is internal only.
- [ ] Facts about TinyMCE cite public sources only: the `tinymce` repository, the
      `tinymce-premium` npm package's CHANGELOG, or the documentation. No private repository
      paths, commit hashes or source code.
- [ ] No credentials, customer code or customer content anywhere in the change, including
      examples and test fixtures.
- [ ] The version number is unchanged (it is set when releasing).
