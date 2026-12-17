# Checking the project's custom editor styles across an upgrade

A build that passes and an editor that loads say nothing about the project's own
CSS. When the editor's markup or its skin changes, a selector the project wrote
stops matching, or matches an element that now looks different, and nothing
reports it. This check finds those cases. It is an extra check during an upgrade
(`upgrading.md`, steps 1, 6 and 7); it does not replace the migration guide.

The **old version** is the installed version from step 1 (for a repair, the last
version that worked). The **new version** is the target.

## 1. The style inventory (step 1 of the upgrade)

Search the project, excluding `node_modules` and build output, for CSS that
targets the editor:

- **The editor's interface** (toolbar, menus, dialogs, the editor frame):
  selectors with `.tox` or a `.tox-*` class, and on TinyMCE 4 and 5 `.mce-*`
  classes. Look in stylesheets, Sass and Less, CSS modules, scoped styles of a
  framework component (Vue, Svelte, Angular), and CSS-in-JS.
- **The content inside the editor:** the files named in `content_css`, the
  string in `content_style`, and `body_class` / `body_id` rules. In classic
  mode these apply inside the editor's iframe; in inline mode the page's own CSS
  styles the content.
- **A custom skin:** `skin_url` or `skin: '<name>'` pointing at the project's own
  skin. A custom skin is built from TinyMCE's skin source for one version and
  must be rebuilt against the new version.
- **TinyMCE's CSS variables:** any `--tox-private-*` property the project sets.
  TinyMCE 8's skin reads its colors and sizes through these, but they are named
  private: they are not a supported theming interface and can change in any
  release. Name each one in the report.

Write the inventory down: each selector or property, the file and line, and
whether it styles the interface or the content. If it is empty, skip the rest of
this check and say so in the report.

## 2. The selectors still match (in the browser)

Run this in the page with the editor, once on the old version (with the feature
baseline in step 1) and once on the new version (in step 7). Open the menus,
dialogs and toolbar overflow that the inventory's selectors target first: they
are only in the page while open.

```js
// The project's selectors from the inventory.
const selectors = ['.tox .tox-toolbar__primary', '.tox-dialog__title', '.mce-content-body p'];
JSON.stringify(tinymce.get().map((ed) => {
  const doc = ed.getDoc();
  return {
    editor: ed.id,
    counts: selectors.map((s) => ({
      selector: s,
      page: document.querySelectorAll(s).length,
      content: doc && doc !== document ? doc.querySelectorAll(s).length : null,
    })),
  };
}));
```

A selector that matched something on the old version and matches nothing on the
new one is a **finding**: the element was renamed, restructured or removed.
Look for its replacement in the new editor's DOM. Known changes:

- **6.0** — new default skin and markup throughout; `skin: 'tinymce-5'` keeps the
  TinyMCE 5 look.
- **7.0** — custom tooltips; buttons with a visible label have no `title`.
- **7.1** — the dialog title is an `h1`, not a `div`.
- **8.0** — each split button is two buttons, `.tox-split-button__main` and
  `.tox-split-button__chevron`.

## 3. The styles still apply (computed styles)

Matching is not enough: the new skin can set a property more specifically, so the
project's rule still matches but no longer wins. Compare computed styles on a
plain test page in a temporary directory outside the project. It needs no
license key and no running editor.

1. **Get the editor CSS of both versions.** After the install, `node_modules`
   has only the new version, so download both with `npm pack tinymce@<version>`
   into separate temporary directories (each contains a `package/` folder). A
   Tiny Cloud project uses the same skin files. The interface CSS is
   `skins/ui/<skin>/skin.css`; the content CSS is
   `skins/content/<content_css>/content.css` plus `skins/ui/<skin>/content.css`.
2. **Take the real markup.** In the running editor on each version, copy
   `tinymce.activeEditor.getContainer().outerHTML` (with any open dialog, which
   is a separate element under `body`). Use the old markup with the old CSS and
   the new markup with the new CSS.
3. **Build the page four times:** old CSS without the project's CSS, old CSS with
   it, new CSS without it, new CSS with it. Load the CSS in the same order as the
   application, with rules that are not plain stylesheets (Sass, CSS modules,
   scoped styles, CSS-in-JS) copied in as plain CSS. Turn off transitions and
   animations.
4. **Read the computed styles** (`getComputedStyle`, every longhand property, not
   custom properties) of every element the inventory's selectors match, in the
   states the selectors name (`:hover`, `:focus`, `.tox-tbtn--enabled`, and so
   on: set focus from a script and check it matches). Save each run to a file and
   compare them with a script. Values that only follow the element's size
   (`width`, `transform-origin`, an `auto` margin) are not findings.

A property the project's CSS changed on the old version (run 2 differs from
run 1) that does not have the same value on the new version with the project's
CSS (run 4 against run 2) is a **finding**: the customization no longer applies.
Change the project's rule (a new selector, or more specificity) until run 4
matches run 2, unless the user prefers the new look.

## 4. Report

For each inventory entry: still applies, changed (what changed and the fix), or
gone (the element no longer exists, and what replaced it). Name every
`--tox-private-*` property the project relies on, and every custom skin that has
to be rebuilt. Without a browser, give the user the inventory and the selector
check above, and say in the report that the styles were not compared.
