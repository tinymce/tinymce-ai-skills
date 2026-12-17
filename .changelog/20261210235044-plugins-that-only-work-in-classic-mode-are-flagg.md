---
section: Validator
---
* **Plugins that only work in classic mode are flagged in an inline editor.** `fullscreen`, `fullpagehtml`, `tinymceai`, `suggestededits`, `revisionhistory` and `tinycomments` are not supported in inline mode, and team testing saw `tinymceai` leave an inline editor's toolbar empty. The list is `classicOnly` in the catalogue, so the check works with no access to the docs, and the skill now says what switching to inline mode loses before doing it.
