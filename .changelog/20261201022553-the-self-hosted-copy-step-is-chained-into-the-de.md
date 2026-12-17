---
section: Troubleshooting
---
* **The self-hosted copy step is chained into the `dev` and `build` scripts, and served files are checked by content type.** `references/deployment.md` no longer relies only on `predev`/`prebuild` hooks, which pnpm 8 skipped in testing, and says to restart a dev server that was running before the first copy, because it can answer newly copied files, a premium plugin included, with its HTML fallback.
