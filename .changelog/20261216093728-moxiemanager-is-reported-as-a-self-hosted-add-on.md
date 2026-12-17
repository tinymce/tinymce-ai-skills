---
section: Validator
---
* **MoxieManager is reported as a self-hosted add-on, not an unknown plugin.** `plugins: "moxiemanager link image"`, as on its integration page, gave an `unknown-plugin` error and exit code 1, which could lead an agent to remove a paid plugin that works. It is now an INFO: the plugin is installed from its own package, so it is not checked.
