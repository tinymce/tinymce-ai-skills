---
section: Maintenance
---
* **Documentation requests are tagged** with `utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`, so the documentation team can see which pages agents read. The parameters carry nothing about the user or the project and are never written into the user's code. `scripts/docs-tracking.mjs` adds them and keeps the rules in sync; the self-test checks both.
