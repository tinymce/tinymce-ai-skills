---
section: Health check
---
* **An inline editor's toolbar is checked.** An inline editor builds its toolbar on first focus, so the check skipped it and passed an inline editor whose toolbar was empty. `health-check.mjs` now focuses each inline editor first, `health-check.js` checks the toolbar once it has been built (and says when it has not), and both report classic-only plugins in an inline editor.
