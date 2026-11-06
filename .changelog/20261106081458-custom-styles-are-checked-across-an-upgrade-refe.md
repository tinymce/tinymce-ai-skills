---
section: Upgrades
---
* **Custom styles are checked across an upgrade** (`references/custom-css-check.md`). The project's editor and content CSS is inventoried first; after the upgrade the agent checks each selector still matches in the running editor, and compares computed styles of the old and new skins on a test page, so a rule that silently stopped applying is found. TinyMCE 8's `--tox-private-*` CSS variables are named as private, not a theming interface.
