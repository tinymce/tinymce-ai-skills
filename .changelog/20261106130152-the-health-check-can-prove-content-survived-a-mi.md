---
section: Health check
---
* **The health check can prove content survived a migration or an upgrade.** Pass the expected HTML (`--expect-content <file.html>`, or `window.TINYMCE_EXPECTED_CONTENT` in the console): the old editor's own rendering of a record, or `getContent()` saved before an upgrade. Text, headings, lists and their nesting, links, images, tables, formatting and alignment are compared, and each loss is named. `references/migration.md` now requires it after converting content, and says not to write a converter of your own.
