---
section: Health check
---
* **The health check runs without Playwright in the project.** `health-check.mjs --serve` serves `health-check.js` on 127.0.0.1 and prints one line for a browser tool to evaluate, instead of pasting the whole script; `--playwright <dir>` uses a Playwright installed in a scratch directory, with `--channel chrome`, so the project gains no dependency.
