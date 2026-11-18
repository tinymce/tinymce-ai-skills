---
section: Troubleshooting
---
* **A PEM private key in `.env` must be quoted.** dotenv-style loaders read only the first line of an unquoted multi-line value, so JWT signing for Export, Import and TinyMCE AI fails with an error that looks like a broken service; `deployment.md` gives both safe forms and a one-line check, and notes that prefixed client keys need a dev-server restart or rebuild.
