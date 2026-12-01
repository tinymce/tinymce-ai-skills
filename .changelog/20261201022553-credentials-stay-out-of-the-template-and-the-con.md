---
section: Safety
---
* **Credentials stay out of the template and the conversation.** `references/deployment.md` and `references/tinymceai.md` tell the agent to create gitignored env files with empty named variables for the user to fill, leave `.env.example` values empty, never ask for a key, secret or registry token in the chat, and check a value is set without printing it.
