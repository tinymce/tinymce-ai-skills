# Switching from another editor

> Scope: **adding TinyMCE to a project that already has a rich text editor**, and
> matching the feature set it already has. Upgrading an older TinyMCE to
> TinyMCE 8 is a different job — see `upgrading.md`.

## Default posture: add alongside, do not rip out

Unless the user explicitly asks you to remove the incumbent:

- **Never delete or edit the existing editor's files, imports, or config.**
- **Never reuse its mount point.** If Quill owns `#editor`, TinyMCE gets its own
  element — hijacking it breaks the running app and makes the change hard to undo.
- **Leave its dependencies in `package.json`.**
- Put TinyMCE in a **new file or component** so both can run and be compared.

A side-by-side comparison lets the user judge TinyMCE on their own content, and
it is reversible. Deleting the incumbent before TinyMCE is proven removes the
user's fallback.

### When the user asks to replace it

Replace only after TinyMCE is proven in the same place: it renders, accepts the
existing content, saves, and passes the verification in `SKILL.md`. Then, in
this order: point the component or page at TinyMCE, move the save and load code
to `editor.getContent()` / `setContent()` (or the wrapper's binding), remove the
old editor's imports, styles, and initialization, and only then remove its
packages. Search for its CSS classes and global objects afterwards (`.ql-`,
`.ck-`, `.fr-`, `ProseMirror`) — leftovers are what make the new editor look
wrong.

## Existing content

TinyMCE reads and writes **HTML**. Find out how the old editor's content is
stored before anything else, because it decides whether a migration is a config
change or a data migration:

| Stored as | Typical sources | What to do |
|---|---|---|
| HTML | CKEditor, Froala, Summernote, Jodit; Quill and Tiptap when the app saved their HTML | Loads directly. Check editor-specific markup (below). |
| Quill Delta (JSON) | `quill.getContents()` | Convert with Quill itself: Quill 2's `getSemanticHTML()`, or Quill 1's `quill.root.innerHTML` after `setContents()`. |
| Tiptap or ProseMirror JSON | `editor.getJSON()`, `doc.toJSON()` | Tiptap's `generateHTML(json, extensions)` with the same extensions; ProseMirror's `DOMSerializer`. |
| Lexical editor state | `editorState.toJSON()` | `$generateHtmlFromNodes` from `@lexical/html`, inside `editor.update()` or `editorState.read()`. |
| Draft.js raw state | `convertToRaw()` | `stateToHTML` from `draft-js-export-html`. |
| Slate JSON | the app's own schema | The app's own serializer — Slate has none built in. |
| Markdown | Toast UI, some Tiptap setups | Convert with a Markdown library the project already uses. |

- **Convert with the old editor's own libraries**, using the same extensions or
  schema the app used. Do not write a converter of your own: it loses formatting
  on the cases nobody tested (a link, a nested list, an alignment). Write one only
  when no library can render the format, say so, and prove it with the check
  below on real records.
- **Convert once, in a script, and keep the originals**, rather than on every
  load. Converting on load is acceptable only as a temporary step, and is
  stated as such.
- **Editor-specific markup survives the move.** Quill writes `ql-align-*`,
  `ql-indent-*`, and `<pre class="ql-syntax">`; other editors have their own
  classes. Either convert them to plain HTML (`text-align` styles, `<pre>`
  blocks) or carry the old CSS into `content_css`, and say which.
- **TinyMCE filters content to its schema.** Elements and attributes outside it
  are removed on load. Load a sample of real records, compare the output with
  the input, and widen the schema (`extended_valid_elements`) only for markup
  the app needs.
- Data migrations touch production content: **propose the script, do not run it
  against real data** without the user's go-ahead.

### Check that nothing was lost

Compare what TinyMCE holds with the old editor's own rendering of the same
record. Do not judge by eye: a dropped link or a flattened list looks fine on
screen.

1. Render a sample of real records with the old editor's library (the table
   above) and save each as an HTML file. For Quill 2:
   `quill.setContents(delta); quill.getSemanticHTML()`. Pick records that use
   the features the app relies on: nested lists, links, tables, images, code
   blocks, alignment.
2. Load the same record into TinyMCE the way the app will.
3. Run the health check with that file as the expected content:

   ```bash
   node <skill-dir>/scripts/health-check.mjs http://localhost:5173/edit/42 --expect-content record-42.html
   ```

   Without the headless runner, set `window.TINYMCE_EXPECTED_CONTENT` to the
   HTML in the browser console, then paste `<skill-dir>/scripts/health-check.js`.

It compares text and structure (headings, lists and their nesting, links,
images, tables, bold, italic, underline, strikethrough, alignment, coloured text)
and ignores how the HTML is written (`<b>` or `<strong>`, `&nbsp;`, whitespace).
Each difference names what was lost. Fix the conversion, never the expected
file, and report the result per record.

## Detection

Scan `package.json` dependencies plus source imports and CDN `<script>` tags:

| Editor | Packages / patterns |
|---|---|
| CKEditor 5 | `@ckeditor/ckeditor5-*`, `ckeditor5`, `ckeditor5-premium-features` |
| CKEditor 4 | `ckeditor4`, `ckeditor4-*`, `cdn.ckeditor.com/4.*` |
| Quill | `quill`, `react-quill`, `vue-quill-editor`, `ngx-quill`, `cdn.quilljs.com` |
| Tiptap | `@tiptap/core`, `@tiptap/react`, `@tiptap/vue-2`, `@tiptap/vue-3`, `@tiptap/starter-kit` |
| ProseMirror | `prosemirror-*` — if Tiptap is also present, treat it as Tiptap |
| Slate | `slate`, `slate-react`, `slate-history` |
| Draft.js | `draft-js`, `react-draft-wysiwyg`, `draft-js-plugins-editor` |
| Lexical | `lexical`, `@lexical/react`, `@lexical/rich-text` |
| Froala | `froala-editor`, `react-froala-wysiwyg`, `angular-froala-wysiwyg`, `cdn.froala.com` |
| Summernote | `summernote`, `jsdelivr.net/npm/summernote` |
| Jodit | `jodit`, `jodit-react`, `jodit-vue` |
| Toast UI | `@toast-ui/editor`, `@toast-ui/editor-plugin-*` |

Then find its configuration to read off the active feature set:

| Editor | Look for |
|---|---|
| CKEditor 5 | `ClassicEditor.create()` / `BalloonEditor.create()` / `DecoupledEditor.create()` — `plugins:` and `toolbar:` |
| CKEditor 4 | `CKEDITOR.replace()` / `.inline()` — `toolbar`, `extraPlugins` |
| Quill | `new Quill()` — the `modules:` object |
| Tiptap | `new Editor({ extensions })` / `useEditor({ extensions })` |
| ProseMirror | `new EditorView()` — `plugins:` in the state config |
| Slate | `renderElement` / `renderLeaf` switch cases |
| Draft.js | `EditorState` decorators and plugin arrays |
| Lexical | `<LexicalComposer>` `initialConfig.nodes`, plus `<*Plugin />` children |
| Froala | `new FroalaEditor()` — `pluginsEnabled`, `toolbarButtons` |
| Summernote | `$(el).summernote()` — `toolbar:` |
| Jodit | `Jodit.make()` / `new Jodit()` — `buttons`, `extraPlugins` |
| Toast UI | `new Editor()` — `plugins`, `toolbarItems` |

## Feature mapping

Free plugins are marked *(free)*; everything else is premium and carries the
required config from `premium-plugins.md`.

### CKEditor 5

| CKEditor 5 | TinyMCE |
|---|---|
| `TrackChanges` | `suggestededits` |
| `Comments` | `tinycomments` |
| `RevisionHistory` | `revisionhistory` |
| `RealTimeCollaboration` | No equivalent: TinyMCE 7 and 8 have no real-time co-editing. Say so (see **Gaps** below); `tinycomments` and `suggestededits` cover asynchronous review. |
| `ExportPdf` | `exportpdf` |
| `ExportWord` | `exportword` |
| `ImportWord` | `importword` |
| `PasteFromOffice`, `PasteFromOfficeEnhanced` | `powerpaste` |
| `Table`, `TableToolbar` | `table` *(free)* + `advtable` |
| `CodeBlock` | `codesample` *(free)*; `advcode` for a full code editor |
| `Markdown` | `markdown` |
| `FindAndReplace` | `searchreplace` *(free)* |
| `WordCount` | `wordcount` *(free)* |
| `Fullscreen` | `fullscreen` *(free)* |
| `Image`, `ImageUpload`, `ImageResize` | `image` *(free)* + `editimage` |
| `MediaEmbed` | `media` *(free)*; `mediaembed` for rich previews |
| `Link` | `link` *(free)*; `linkchecker` to validate |
| `List`, `ListProperties` | `lists` + `advlist` *(free)* |
| `TodoList` | `checklist` |
| `PageBreak` | `pagebreak` *(free)* |
| `SpecialCharacters` | `charmap` *(free)* |
| `Accessibility`, `AccessibilityChecker` | `a11ychecker` |
| `SpellCheck`, `WProofreader` | `tinymcespellchecker` |
| `MergeFields` | `mergetags` |
| `Mention` | `mentions` |
| `CKBox` | `uploadcare` |
| `AIAssistant` | `tinymceai` |
| `FormatPainter` | `formatpainter` |
| `CaseChange` | `casechange` |
| `TableOfContents` | `tableofcontents` |
| `Template` | `advtemplate` |
| `Math`, `MathType` | `math` |
| `Autoformat` | core autoformatting + `autolink` *(free)* |

### Tiptap

| Tiptap extension | TinyMCE |
|---|---|
| `@tiptap/extension-collaboration` | No equivalent: TinyMCE 7 and 8 have no real-time co-editing. Say so; `tinycomments` (threaded comments) is not a substitute. |
| `@tiptap/extension-table` | `table` *(free)* + `advtable` |
| `@tiptap/extension-code-block`, `-lowlight` | `codesample` *(free)*; `advcode` |
| `@tiptap/extension-image` | `image` *(free)* |
| `@tiptap/extension-link` | `link` *(free)* |
| `@tiptap/extension-mention` | `mentions` |
| `@tiptap/extension-task-list`, `-task-item` | `checklist` |
| `@tiptap/extension-placeholder` | `placeholder` option — no plugin needed |
| `@tiptap/extension-character-count` | `wordcount` *(free)* |
| `@tiptap/extension-youtube` | `media` *(free)* |
| `@tiptap/extension-mathematics` | `math` |
| `@tiptap/extension-text-align` | core `align` toolbar item |

### Quill

| Quill module | TinyMCE |
|---|---|
| `syntax` | `codesample` *(free)*; `advcode` |
| `toolbar` | the `toolbar` option — no plugin |
| `image-resize`, `image-drop` | `image` *(free)* + `editimage` |
| `quilljs-table`, `better-table` | `table` *(free)* + `advtable` |
| `mention` | `mentions` |
| `quill-magic-url` | `autolink` *(free)* |

### Froala

The documentation has a step-by-step guide:
<https://www.tiny.cloud/docs/tinymce/latest/migration-from-froala/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce>.

| Froala plugin | TinyMCE |
|---|---|
| `trackChanges` | `suggestededits` |
| `table` | `table` *(free)* + `advtable` |
| `codeView` | `code` *(free)*; `advcode` |
| `image`, `imageManager` | `image` *(free)* + `editimage`; `uploadcare` for managed media |
| `video` | `media` *(free)* |
| `link` | `link` *(free)* |
| `lists` | `lists` + `advlist` *(free)* |
| `charCounter` | `wordcount` *(free)* |
| `fullscreen` | `fullscreen` *(free)* |
| `spellChecker` | `tinymcespellchecker` |
| `specialCharacters` | `charmap` *(free)* |
| `wordPaste` | `powerpaste` |
| `print` | `preview` *(free)* for print preview; `exportpdf` if the real goal is a PDF file |

### Draft.js, Lexical, Slate, ProseMirror, Summernote, Jodit, Toast UI

These have custom or highly composable plugin systems, so there is no fixed table:

1. Read the **toolbar button names** and **custom node/component names** — those
   are the active feature set.
2. Map by feature (bold, link, image, table, code block, list, embed, mention) to
   the free plugin of the same name.
3. Check `package.json` for third-party add-ons (`draft-js-export-html`,
   `lexical-table`, `slate-table`) and map by what they do.

## Gaps: say something

Where a feature has no TinyMCE equivalent, **do not invent a mapping and do not
quietly drop it**. One line is enough:

> "Your Tiptap setup has a custom `slash-command` extension — there's no direct
> TinyMCE equivalent, so it isn't in this config. If that's important, TinyMCE has
> an autocompleter API that can do it."

A migration that silently loses a feature the team depends on gets discovered in
review, and it damages trust in everything else you configured. Naming the gap
costs one sentence and usually surfaces a real solution.

## Then continue normally

Merge the mapped plugins with what the discovery step suggested
(`premium-plugins.md`), deduplicate, and follow the normal workflow —
credential, config, and the **mandatory verification** in `SKILL.md`. A migration
is done when the new editor demonstrably works, not when the config is written.
