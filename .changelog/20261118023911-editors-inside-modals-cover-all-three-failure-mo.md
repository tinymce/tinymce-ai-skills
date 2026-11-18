---
section: Troubleshooting
---
* **Editors inside modals cover all three failure modes.** Focus traps, the pointer lock that Radix and shadcn/ui modals put on `<body>` (clicks in TinyMCE's dialogs fell through and closed the modal), and outside-click and Escape handlers (Escape in a TinyMCE menu closed the modal and lost unsaved edits) each get a fix, a way to confirm the diagnosis, and a row in the diagnostic table.
