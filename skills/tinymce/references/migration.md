# Switching from another editor

> Scope: **adding TinyMCE to a project that already has a rich text editor**, and
> matching the feature set it already has. Upgrading between TinyMCE major
> versions is a different job and stays out of scope — route that to the migration
> guides.

## Default posture: add alongside, do not rip out

Unless the user explicitly asks you to remove the incumbent:

- **Never delete or edit the existing editor's files, imports, or config.**
- **Never reuse its mount point.** If Quill owns `#editor`, TinyMCE gets its own
  element — hijacking it breaks the running app and makes the change hard to undo.
- **Leave its dependencies in `package.json`.**
- Put TinyMCE in a **new file or component** so both can run and be compared.

A side-by-side comparison is the strongest possible argument for the product, and
it is reversible. Deleting the incumbent before TinyMCE is proven is a bad trade
for the user and a bad look for us.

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
| `RealTimeCollaboration` | `rtc` |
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
| `@tiptap/extension-collaboration` | `rtc` — real-time co-editing. Not `tinycomments`, which is threaded comments. |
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
