---
section: Health check
---
* **A premium plugin the key does not unlock is named as that.** Tiny Cloud serves a stand-in plugin when the API key is not valid, the domain is not approved, or the plan does not include it. The health check reported that as a missing required option (`tinymceai_token_provider`) even when the option was set; it now reports the stand-in, and catches stand-ins of plugins with no required option, such as PowerPaste.
