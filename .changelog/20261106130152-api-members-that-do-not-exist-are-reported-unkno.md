---
section: Validator
---
* **API members that do not exist are reported (`unknown-api`).** Member chains from `tinymce` and from an editor are checked against TinyMCE 8's public API, read from the type definitions in the `tinymce` package, so an invented replacement for a removed API (`editor.editorManager.documentBaseURI`) or a misspelling is an error with the right member suggested, instead of an editor with no toolbar. The weekly drift check keeps the API list current.
