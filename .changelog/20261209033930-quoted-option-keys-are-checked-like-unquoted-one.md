---
section: Validator
---
* **Quoted option keys are checked like unquoted ones.** A config written with `"plugins": […]` or `'toolbar': '…'` (JSON-style, or a snapshot of a config built at runtime, which is how the snapshot script in `references/configuration.md` writes it) had its plugin, toolbar and menu checks skipped without a word, so a broken upgrade could look clean. Every check now reads both forms.
