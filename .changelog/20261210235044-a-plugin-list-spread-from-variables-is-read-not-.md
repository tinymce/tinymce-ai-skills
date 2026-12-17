---
section: Validator
---
* **A plugin list spread from variables is read, not reported as unknown plugins.** `plugins: [...freePlugins, ...premiumPlugins]` gave two `unknown-plugin` errors for the variable names, which pushed an agent to rewrite working code. Arrays defined in the files checked are now resolved and checked; others give an `unverifiable-plugins` warning.
