---
section: Health check
---
* **Toolbar items that are not buttons are reported.** A renamed item, such as `formatselect` (now `blocks`), or a button from a plugin that did not load renders nothing, and the check still passed while other buttons rendered. It now names those items. Checked on TinyMCE 6.8, 7.9 and 8.11.
