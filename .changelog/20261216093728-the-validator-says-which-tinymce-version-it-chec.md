---
section: Validator
---
* **The validator says which TinyMCE version it checked against.** On a TinyMCE 5, 6 or 7 project, a clean run now prints "Checked as TinyMCE 6, the version this project uses. Run with --upgrade to check it against TinyMCE 8.", and `--json` output has a `target` field. Before, a clean run on an older project could read as fine on TinyMCE 8.
