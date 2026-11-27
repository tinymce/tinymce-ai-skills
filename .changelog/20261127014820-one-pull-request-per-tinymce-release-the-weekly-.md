---
section: Maintenance
---
* **One pull request per TinyMCE release.** The weekly drift workflow records the verified release and marks the upgrade data as reviewed through it in the same pull request, listing the changelog entries to review in its description. Merging it is the sign-off, so a new release no longer also opens an `upgrade-review` issue or fails the run until someone reviews it. `scripts/verify-upgrade-changelog.mjs --record` writes `changes.reviewedThrough`.
