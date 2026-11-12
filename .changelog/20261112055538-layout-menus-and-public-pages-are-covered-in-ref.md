---
section: TinyMCE AI
---
* **Layout, menus and public pages are covered in `references/tinymceai.md`.** `tinymceai_sidebar_type` (static or floating, fixed at init) and what each costs in a narrow layout, a height for Review, trimming `tinymceai_reviews` and `tinymceai_quickactions_menu` (the Chat commands stay in Quick Actions unless removed), enforcing a spelling variety with an integrator-defined review, and a token endpoint for pages without signed-in users: a random `sub` per session, only the permissions the toolbar uses, and rate limiting. Verification adds one real review run through `TinyMCEAIReviewProofread`, since no static or runtime check proves the token works.
