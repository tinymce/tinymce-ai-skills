---
section: Validator
---
* **A plugin list spread from a call or a property is reported as not checked.** `...getExtra()` and `...cfg.more` used to pass silently, and the text arguments of a call, such as `'premium'` in `...getPlugins('premium')`, were reported as unknown plugins.
