---
section: Corrections
---
* **Three corrections in the reference files.** The self-hosted premium example in `starter-configs.md` paired a commercial `T8LK:` key with `online_license_services_opt_in: true`, but the opt-in works for trial keys only, so a paid customer following it got service-backed plugins such as Spell Checker, Export to PDF and Word, and TinyMCE AI that failed without an error. It now says that a commercial key needs each plugin's service URL, as `licensing.md` and `tinymceai.md` do. `premium-plugins.md` no longer names a `tinymce-premium` version that CI does not update, and the Tiny Drive note no longer says "either" under a one-row table.
