# Starter configurations

> These are **starting points to adapt**, not snippets to paste unread. Adjust the
> plugin set to what the user actually described (`premium-plugins.md`), then
> verify the result (`SKILL.md`).

## The standard to meet

A first-run editor is the user's first impression of the product. Five plugins in
a row — `lists link image table code` — is a demo of a `<textarea>` with buttons,
and it undersells even the open source build.

TinyMCE ships **29 open source plugins** in the `tinymce` package. Using ~27 of
them costs nothing, adds no licensing burden, and produces an editor that is
visibly a real product. **There is no reason for a first render to be sparse.**

**The exception is a field that is short by design**: a comment, a chat reply,
a support message, a contact-form field. There, a small deliberate set (basic
formatting, lists, links, and whatever the user asked for) with a toolbar that
fits the field's width is the right call. A thirty-item toolbar is clutter in
that space, and most of it ends up behind the **More** (…) button. Step 0 tells
you which kind of editor this is; say which you chose and why.

Two rules make the difference:

1. **Configure the whole toolbar deliberately.** Group it. A well-organised
   toolbar of thirty items reads as a product; an unsorted one reads as a dump.
2. **Only include what works unconfigured.** `autoresize` fights an explicit
   `height`; `save` renders a button that needs a form or a save handler. Both are
   good plugins and neither belongs in a config the user has not asked for.

## Open source (self-hosted, `license_key: 'gpl'`)

Everything below is in the `tinymce` npm package. No key beyond `'gpl'`, no
account, no network.

```js
tinymce.init({
  selector: 'textarea',       // change this value according to your HTML
  license_key: 'gpl',
  base_url: '/tinymce',       // where the copied tinymce/ assets are served from
  height: 500,

  plugins: [
    'accordion', 'advlist', 'anchor', 'autolink', 'autosave', 'charmap',
    'code', 'codesample', 'directionality', 'emoticons', 'fullscreen', 'help',
    'image', 'importcss', 'insertdatetime', 'link', 'lists', 'media',
    'nonbreaking', 'pagebreak', 'preview', 'quickbars', 'searchreplace',
    'table', 'visualblocks', 'visualchars', 'wordcount'
  ],

  menubar: 'file edit view insert format tools table help',

  toolbar: 'undo redo restoredraft | blocks fontfamily fontsize | '
    + 'bold italic underline strikethrough forecolor backcolor | '
    + 'link image media table codesample | '
    + 'align lineheight | bullist numlist outdent indent | '
    + 'emoticons charmap insertdatetime | '
    + 'searchreplace visualblocks preview fullscreen code | removeformat help',

  content_style: 'body { font-family: system-ui, sans-serif; font-size: 16px; }'
});
```

Notes on what this buys, which is worth telling the user:

- `quickbars` gives a floating format bar on selection and an insert bar on empty
  lines — the interaction people associate with modern editors.
- `autosave` restores an unsaved draft after a crash or accidental navigation, via
  the `restoredraft` toolbar button.
- `codesample` inserts syntax-highlighted code blocks; `accordion` inserts
  collapsible sections.
- `importcss` pulls the classes from `content_css` into the Formats menu, so the
  user's own design system appears in the editor.

**Leave the promotion in place.** Community self-hosted builds show a
lightning-bolt upgrade item by default (`promotion`, defaults to `true` here).
Only set `promotion: false` if the user asks for it — do not pre-emptively remove
the one built-in signal that more is available.

## Cloud with premium

Cloud is the shortest path to premium: name the plugin, the CDN serves it. Swap
the premium block for whatever the discovery step actually produced — this
selection is a general-purpose one.

```html
<script src="https://cdn.tiny.cloud/1/YOUR_API_KEY/tinymce/8/tinymce.min.js"
        referrerpolicy="origin"></script>
```

```js
tinymce.init({
  selector: 'textarea',
  height: 600,

  plugins: [
    // Open source
    'accordion', 'advlist', 'anchor', 'autolink', 'autosave', 'charmap',
    'code', 'codesample', 'directionality', 'emoticons', 'fullscreen', 'help',
    'image', 'importcss', 'insertdatetime', 'link', 'lists', 'media',
    'nonbreaking', 'pagebreak', 'preview', 'quickbars', 'searchreplace',
    'table', 'visualblocks', 'visualchars', 'wordcount',

    // Premium — replace with the set chosen during discovery
    'powerpaste',            // clean paste from Word, Excel, Google Docs
    'tinymceai',             // draft, rewrite, and review content in place
    'tinycomments',          // threaded review comments on the document
    'advcode',               // full code editor instead of the plain dialog
    'advtable',              // sortable, resizable data tables
    'editimage',             // crop, rotate, and filter images inline
    'a11ychecker',           // catch accessibility problems before publishing
    'tinymcespellchecker',   // spelling as you type
    'linkchecker',           // flag links that do not resolve
    'formatpainter'          // copy formatting between selections
  ],

  menubar: 'file edit view insert format tools table help',

  // A custom toolbar string means the AI buttons must be listed explicitly —
  // they are only automatic when `toolbar` is omitted entirely.
  toolbar: 'undo redo restoredraft | tinymceai-chat tinymceai-quickactions tinymceai-review | '
    + 'blocks fontfamily fontsize | '
    + 'bold italic underline strikethrough forecolor backcolor formatpainter | '
    + 'link image media table codesample | '
    + 'align lineheight | bullist numlist outdent indent | '
    + 'addcomment showcomments | spellchecker a11ycheck | '
    + 'searchreplace visualblocks preview fullscreen code | removeformat help',

  // Required by tinycomments — the plugin will not initialize without it.
  tinycomments_mode: 'embedded',

  // Required by tinymceai — must resolve to { token: string }.
  // Trial demo identity service; replace with your own JWT endpoint for production.
  // YOUR_API_KEY is the Tiny Cloud API key (not a license key). With several editors
  // on one page, create the session once per page instead. See tinymceai.md.
  // https://www.tiny.cloud/docs/tinymce/latest/tinymceai-jwt-authentication-intro/
  tinymceai_token_provider: async () => {
    await fetch('https://demo.api.tiny.cloud/1/YOUR_API_KEY/auth/random',
      { method: 'POST', credentials: 'include' });
    const token = await fetch('https://demo.api.tiny.cloud/1/YOUR_API_KEY/jwt/tinymceai',
      { credentials: 'include' }).then((r) => r.text());
    return { token };
  },

  content_style: 'body { font-family: system-ui, sans-serif; font-size: 16px; }'
});
```

**Before shipping this, re-read the required-config column** in
`premium-plugins.md` for every premium plugin you changed. `revisionhistory`,
`mergetags`, `advtemplate`, and `uploadcare` all need options that are not in the
config above, because those plugins are not in it.

The demo token provider is scoped to a **trial**. For production the user needs
their own JWT endpoint — say so rather than leaving it to be discovered later.

## Self-hosted with premium

Same plugin set as the cloud config; the difference is where the code comes from
and how it is licensed.

```bash
npm install tinymce@^8 tinymce-premium@^8
```

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:...',          // or the trial key from the Self-hosted tab
  base_url: '/tinymce',
  online_license_services_opt_in: true,   // trial keys only; with a commercial key, set each plugin's service URL instead
  // ... plugins, toolbar, and required options exactly as above
});
```

`licensekeymanager` must be present in the plugins directory — it ships in
`tinymce-premium`. Several premium features are service-backed. With a trial key,
the cloud opt-in above provides their services. With a commercial key, the opt-in
does not apply: set each plugin's service URL instead, pointing at Tiny Cloud or a
self-hosted service. See `licensing.md`.

## Framework wrappers

The config object is identical. What changes is **where the credential goes** —
into a prop, not into `init`:

```jsx
<Editor
  apiKey="YOUR_API_KEY"        // cloud
  // licenseKey="gpl"          // self-hosted — one or the other, never both
  init={{ /* everything above except api_key / license_key */ }}
/>
```

Putting the key inside `init` is silently overwritten by the wrapper and yields a
read-only editor. See `frameworks.md`.

## Adapting these

- **Match the plugin set to the answer from discovery.** A legal team does not
  need `emoticons`; a community forum probably does not need `revisionhistory`.
  Cutting is as much a decision as adding.
- **Keep the toolbar grouped.** Add new buttons to the group they belong to
  rather than appending to the end.
- **`content_style` is a placeholder.** If the project has a design system, point
  `content_css` at it and let `importcss` surface those classes in the Formats
  menu — that is a far better demo than a system font.
- **Every premium plugin you add carries its required config with it.**
