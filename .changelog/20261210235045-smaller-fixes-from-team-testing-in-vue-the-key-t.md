---
section: Troubleshooting
---
* **Smaller fixes from team testing.** In Vue, the `:key` that re-creates the editor goes on a wrapper element: on `<Editor>` it fails with `insertBefore` and the editor disappears. TinyMCE's icons have no `viewBox`, so a smaller CSS box crops them. Inline mode's toolbar width follows `max_width`. tinymce-setup no longer gives two answers to a user who is not sure of their plan.
