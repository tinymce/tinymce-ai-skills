# Failure modes

The failures that make a TinyMCE setup look finished when it is not. Each entry
has the same shape, so it can be read by an agent or parsed by a script:

- a `## <id>` heading — the id the validator prints (`See references/failure-modes.md → <id>`),
- a table of **Symptom**, **Root cause**, **Affected versions**, **Validator rule**, and **Source**,
- a **Wrong** configuration and a **Correct** one.

Every Wrong example triggers the rule it names and every Correct example passes
`<skill-dir>/scripts/validate-config.mjs`; the repository's self-test enforces both.
Version facts are taken from the TinyMCE migration guides and release notes, not
from memory. Look up anything version-specific in the live docs before relying on
it — see `documentation-access.md`.

## license-key-missing

**Self-hosted editor with no license key**

| Field | Value |
|---|---|
| Symptom | The editor renders and looks initialized, but will not accept typing. A notification and the console say: *The editor is disabled because a TinyMCE license key has not been provided.* |
| Root cause | TinyMCE 8 requires a credential. A self-hosted build without a valid `license_key` is set to read-only. Models trained on TinyMCE 5, 6 or 7 omit it, because those versions needed none. |
| Affected versions | 8.x (self-hosted: npm, ZIP, or a public CDN such as jsDelivr). On 7.x the editor still works and the console reports evaluation mode; the validator reports a warning there, and nothing on 5.x or 6.x, which had no license key. |
| Validator rule | `missing-license-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  plugins: ['lists', 'link'],
  toolbar: 'bullist numlist link'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists', 'link'],
  toolbar: 'bullist numlist link'
});
```

## license-key-placeholder

**A stand-in where the license key should be**

| Field | Value |
|---|---|
| Symptom | The config looks complete, but the editor will not accept typing. With the license key manager loaded, a notification and the console say *The editor is disabled because the license key provided is invalid*, with a type such as `[key-format-invalid]` in the console. Without it, they say *The editor is disabled because the TinyMCE license key could not be validated* and name the missing License Key Manager. |
| Root cause | TinyMCE treats any value other than `gpl` or a real key as a commercial key to validate — including `''`, `'your-license-key'` and `'T8LK:...'`. Validation fails, so the editor is disabled exactly as if the key were missing, but the config reads as if it were set. Every message and its cause is listed under License Key Error Messages on the license key page. |
| Affected versions | 8.x (self-hosted). On 7.x the console reports evaluation mode instead. |
| Validator rule | `placeholder-license-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

When the user has no key yet, this finding is expected: report the key as the one
thing missing rather than presenting the setup as finished.

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'your-license-key',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: import.meta.env.VITE_TINYMCE_LICENSE_KEY,
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

## api-key-placeholder

**A stand-in where the Tiny Cloud API key should be**

| Field | Value |
|---|---|
| Symptom | The editor loads from Tiny Cloud, then will not accept typing. A notification says: *The editor is disabled because the API key could not be validated by the API key validation server.* The console adds *A valid API key is required to continue using TinyMCE.* |
| Root cause | The key in the script URL (`cdn.tiny.cloud/1/<key>/…`) or in a wrapper's `apiKey` prop is `no-api-key`, `YOUR_API_KEY` or similar. A framework wrapper, or the web component, given no API key and no self-hosted script, loads `no-api-key` itself. |
| Affected versions | 8.x on Tiny Cloud |
| Validator rule | `placeholder-api-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/cloud-troubleshooting/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

When the user has no key yet, this finding is expected: report the key as the one
thing missing rather than presenting the setup as finished.

**Wrong**

```jsx
<Editor
  apiKey="your-api-key"
  init={{ plugins: ['lists'], toolbar: 'bullist numlist' }}
/>
```

**Correct**

```jsx
<Editor
  apiKey={import.meta.env.VITE_TINYMCE_API_KEY}
  init={{ plugins: ['lists'], toolbar: 'bullist numlist' }}
/>
```

## v7-license-key

**A TinyMCE 7 license key on TinyMCE 8**

| Field | Value |
|---|---|
| Symptom | The editor is read-only and disabled even though a `license_key` is set. The console reports that the license key is invalid. |
| Root cause | The key format changed in TinyMCE 8. A TinyMCE 8 key starts `T8LK:` (or `GPL+T8LK:`, for GPL use with premium plugins). A TinyMCE 7 key is a plain string of 64 to 255 characters with no prefix, and TinyMCE 8 does not accept it. |
| Affected versions | 8.x, after an upgrade from 7.x. On a TinyMCE 7 project the old key is correct; the validator stays quiet when the script URL or `package.json` shows version 7. |
| Validator rule | `v7-license-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

## credential-in-wrapper-init

**License key inside a framework wrapper's config**

| Field | Value |
|---|---|
| Symptom | Depends on the wrapper. Vue and Svelte: the editor will not accept typing, although `license_key` is visibly set — *a TinyMCE license key has not been provided.* Angular: premium plugins do not load. React: a TypeScript build fails; plain JavaScript works. |
| Root cause | Vue and Svelte set `license_key` from their `licenseKey` prop after reading the config, so a key in `:init` or `conf` is replaced by `undefined`. Angular does the same with its `licenseKey` input, which defaults to `gpl`, so a commercial key in `[init]` becomes `gpl`. React keeps a `license_key` in `init` unless the `licenseKey` prop is set, but its types reject it. Blazor keeps it. For every wrapper, an API key belongs in the `apiKey` prop: it builds the Tiny Cloud script URL. |
| Affected versions | 8.x with `@tinymce/tinymce-vue`, `-svelte`, `-angular` and `-react` |
| Validator rule | `credential-in-init` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/vue-ref/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```vue
<editor
  tinymce-script-src="/tinymce/tinymce.min.js"
  :init="{ license_key: 'gpl', plugins: 'lists', toolbar: 'bullist numlist' }"
/>
```

**Correct**

```vue
<editor
  tinymce-script-src="/tinymce/tinymce.min.js"
  license-key="gpl"
  :init="{ plugins: 'lists', toolbar: 'bullist numlist' }"
/>
```

## cloud-and-self-hosted-mixed

**An API key and a self-hosted license key in one config**

| Field | Value |
|---|---|
| Symptom | License warnings or an unexpected read-only editor after moving between Tiny Cloud and self-hosting. |
| Root cause | Tiny Cloud (CDN) uses an API key; self-hosted builds use `license_key`. Setting both mixes two channels, and an API key makes the editor validate online. |
| Affected versions | 8.x |
| Validator rule | `mixed-credentials` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  api_key: 'your-cloud-api-key',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

For Tiny Cloud, drop `license_key` instead and load the editor from
`https://cdn.tiny.cloud/1/<api-key>/tinymce/8/tinymce.min.js`.

A hybrid deployment is not this mistake: a self-hosted editor that loads premium
plugins from `https://cdn.tiny.cloud/1/<api-key>/tinymce/8/plugins.min.js` has the
API key in that URL and `license_key` in the configuration, and the validator
reports it as `hybrid-deployment`. See `deployment.md` → Hybrid.

## premium-on-gpl-license

**Premium plugins with `license_key: 'gpl'`**

| Field | Value |
|---|---|
| Symptom | The premium plugins never appear; the open source features work. |
| Root cause | `'gpl'` licenses the open source editor only. Premium plugins need a commercial or trial key. |
| Affected versions | 8.x |
| Validator rule | `premium-on-gpl` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists', 'powerpaste'],
  toolbar: 'bullist numlist'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

With a commercial or trial key in place of `'gpl'`, keep `powerpaste`.

## removed-identifier

**Plugin, toolbar or menu names from TinyMCE 5 or 6**

| Field | Value |
|---|---|
| Symptom | A plugin fails to load, or a toolbar button or menu item silently renders nothing. |
| Root cause | Identifiers from older versions no longer exist. Folded into core in 6.0: `paste`, `hr`, `print`, `noneditable`, `colorpicker`, `contextmenu`, `textcolor`, `textpattern`, `tabfocus`. Replaced by premium plugins in 6.0: `imagetools` (`editimage`), `fullpage` (`fullpagehtml`), `toc` (`tableofcontents`). Removed in 6.0: `bbcode`, `legacyoutput`, `spellchecker`. Removed in 7.0: `template` (`advtemplate`). Toolbar buttons renamed in 6.0: `formatselect` → `blocks`, `styleselect` → `styles`, `fontselect` → `fontfamily`, `fontsizeselect` → `fontsize`, `toc` → `tableofcontents`, `tocupdate` → `tableofcontentsupdate`. Menu items renamed in 6.0: `blockformats` → `blocks`, `formats` → `styles`, `fontformats` → `fontfamily`, `fontsizes` → `fontsize`, `toc` → `tableofcontents`. `table` and `nonbreaking` are still plugins. |
| Affected versions | 6.x, 7.x and 8.x, when a configuration is carried over from 4.x or 5.x |
| Validator rule | `removed-plugin`, `renamed-button`, `renamed-menu-item` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/migration-from-5x-to-8x/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists', 'textcolor'],
  toolbar: 'formatselect bold forecolor bullist',
  menu: { format: { title: 'Format', items: 'bold italic | formats blockformats' } }
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'blocks bold forecolor bullist',
  menu: { format: { title: 'Format', items: 'bold italic | styles blocks' } }
});
```

## invented-api

**An API member that does not exist in TinyMCE 8**

| Field | Value |
|---|---|
| Symptom | The editor renders, then a feature does nothing, or the console shows `TypeError: Cannot read properties of undefined`. When the call is in `setup` or an `init` handler, the toolbar or the whole editor can be missing. |
| Root cause | The code uses a member TinyMCE does not have: usually an invented replacement for a removed API, or a misspelling. `editor.documentBaseUrl` was removed in 8.0 and its replacement is `editor.documentBaseURI.getURI()`; `editor.editorManager.documentBaseURI.getURI()` looks plausible but `EditorManager` has no `documentBaseURI`, so it throws. The validator checks member chains from `tinymce` and from an editor against the type definitions published in the `tinymce` package. |
| Affected versions | 8.x |
| Validator rule | `unknown-api` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/apis/tinymce.editor/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  setup: (editor) => {
    editor.on('init', () => {
      console.log('Base URL:', editor.editorManager.documentBaseURI.getURI());
    });
  }
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  setup: (editor) => {
    editor.on('init', () => {
      console.log('Base URL:', editor.documentBaseURI.getURI());
    });
  }
});
```

## premium-required-option-missing

**A premium plugin without its required option**

| Field | Value |
|---|---|
| Symptom | The plugin loads, its button may even appear, but it does nothing. Some say why only in the console (`mergetags` logs that its button and menu item are hidden; `advtemplate` logs `AdvTemplateError: advtemplate_list option is not configured`); `tinymceai` also shows an error notification when the editor loads (`No token provider configured`). |
| Root cause | Several premium plugins need an option to work: `tinycomments` needs `tinycomments_mode`, `revisionhistory` needs `revisionhistory_fetch`, `mergetags` needs `mergetags_list`, `advtemplate` needs `advtemplate_list` (or `advtemplate_templates` for a fixed list), `tinymceai` needs `tinymceai_token_provider`, and `uploadcare` needs a real `uploadcare_public_key`. |
| Affected versions | 8.x |
| Validator rule | `missing-required-option` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/plugins/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['mergetags'],
  toolbar: 'mergetags'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['mergetags'],
  toolbar: 'mergetags',
  mergetags_list: [{ value: 'Client.Name', title: 'Client name' }]
});
```

## template-without-id

**Templates data without an `id` on every category and template**

| Field | Value |
|---|---|
| Symptom | The Templates button does nothing. The console logs `AdvTemplateError: advtemplate_list response contains invalid data`. |
| Root cause | Every category and template that `advtemplate_list` returns needs a unique, non-empty `id`. One missing `id` makes the plugin reject the whole list. A fixed list in `advtemplate_templates` is exempt: the plugin assigns ids itself. |
| Affected versions | 8.x |
| Validator rule | `template-without-id` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/advanced-templates/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['advtemplate'],
  toolbar: 'inserttemplate',
  advtemplate_list: () => Promise.resolve([
    { title: 'Letters', items: [
      { title: 'Offer letter', content: '<p>Dear candidate,</p>' }
    ]}
  ])
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['advtemplate'],
  toolbar: 'inserttemplate',
  advtemplate_list: () => Promise.resolve([
    { id: 'letters', title: 'Letters', items: [
      { id: 'offer-letter', title: 'Offer letter', content: '<p>Dear candidate,</p>' }
    ]}
  ])
});
```

## toolbar-button-without-plugin

**A toolbar button whose plugin is not loaded**

| Field | Value |
|---|---|
| Symptom | The button is missing from the toolbar. No error. |
| Root cause | A toolbar entry only shows a feature; the plugin that provides it must be named in `plugins`. |
| Affected versions | All |
| Validator rule | `button-without-plugin` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/available-toolbar-buttons/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist link'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists', 'link'],
  toolbar: 'bullist numlist link'
});
```

## ai-buttons-hidden

**A custom toolbar that hides TinyMCE AI**

| Field | Value |
|---|---|
| Symptom | `tinymceai` is loaded and configured, but there are no AI buttons on the toolbar. With the menu bar shown, the AI items are still in the Tools menu; with `menubar: false` they cannot be reached at all. |
| Root cause | The default toolbar includes the AI buttons. A custom `toolbar` string replaces it and must list them (`tinymceai-chat`, `tinymceai-quickactions`, `tinymceai-review`, or individual `ai-quickactions-…` and `ai-chat-…` items). |
| Affected versions | 8.x with `tinymceai` |
| Validator rule | `ai-buttons-hidden` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/tinymceai/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['tinymceai'],
  toolbar: 'bold italic',
  tinymceai_token_provider: () => fetch('/api/ai-token').then((r) => r.json())
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['tinymceai'],
  toolbar: 'bold italic | tinymceai-chat tinymceai-quickactions tinymceai-review',
  tinymceai_service_url: 'https://tinymceai.api.tiny.cloud',
  tinymceai_token_provider: () => fetch('/api/ai-token').then((r) => r.json())
});
```

**Listed, and still out of sight.** With `toolbar_mode` set to `'floating'` (the
default) or `'sliding'`, toolbar groups that do not fit the editor's width move
behind the **More** (…) button. AI buttons added to the end of a long toolbar in
a narrow editor are the first to go there. The validator cannot see width; the
health check names every button that is only behind More at the width it ran.
Keep them visible with `toolbar_mode: 'wrap'`, a shorter toolbar, or the AI
group nearer the start.

## plugin-conflict

**Media Optimizer alongside the image plugins**

| Field | Value |
|---|---|
| Symptom | Media Optimizer does not start. A notification says *Unable to initialize uploadcare due to the presence of incompatible plugins*, and the console names them. |
| Root cause | `uploadcare` replaces image handling and refuses to run alongside `image` or `editimage`. |
| Affected versions | 8.x |
| Validator rule | `plugin-conflict` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/uploadcare/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['uploadcare', 'image'],
  toolbar: 'uploadcare',
  uploadcare_public_key: 'demopublickey123'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['uploadcare'],
  toolbar: 'uploadcare',
  uploadcare_public_key: 'demopublickey123'
});
```

## classic-only-plugin-inline

**A classic-only plugin in an inline editor**

| Field | Value |
|---|---|
| Symptom | After switching to inline mode, the toolbar appears with no buttons, or a feature is missing. With `tinymceai`, the console shows a `TypeError` from `tinymceai-sidebar` during a toolbar button's `onSetup`, and the whole toolbar renders empty. |
| Root cause | `fullscreen`, `fullpagehtml`, `tinymceai`, `suggestededits`, `revisionhistory` and `tinycomments` are only supported in classic (iframe) mode: Comments needs the sidebar, which inline and distraction-free editors do not have. The list is `classicOnly` in `scripts/catalogue.json`. |
| Affected versions | 8.x |
| Validator rule | `classic-only-plugin` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/use-tinymce-inline/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

Switching an existing editor to inline is the user's decision once they know
what it costs: name the classic-only plugins the config has and ask whether to
remove them or keep classic mode. `tinymceai_sidebar_type: 'floating'` does not
make TinyMCE AI work inline.

**Wrong**

```js
tinymce.init({
  selector: '#article',
  inline: true,
  license_key: 'T8LK:your-commercial-key',
  plugins: ['lists', 'link', 'fullscreen', 'tinycomments'],
  toolbar: 'bold italic bullist link | addcomment fullscreen',
  tinycomments_mode: 'embedded'
});
```

**Correct**

```js
tinymce.init({
  selector: '#article',
  inline: true,
  license_key: 'T8LK:your-commercial-key',
  plugins: ['lists', 'link'],
  toolbar: 'bold italic bullist link'
});
```

## bundled-skin-disabled

**Bundled skin imported, then turned off**

| Field | Value |
|---|---|
| Symptom | The editor appears as a narrow unstyled strip: the toolbar collapses to one or two controls, the editing area is a small unstyled box, and typing may not reach it. The console shows nothing, and the build and type check pass. |
| Root cause | Two bundling patterns were mixed. Importing `skins/ui/<skin>/skin.js` and `content.js` only registers their CSS for TinyMCE to use when it loads that skin. `skin: false` and `content_css: false` stop it loading, so the registered CSS is never applied. `skin: false` belongs to the other pattern, where the `.css` files are imported and passed through `content_style`. |
| Affected versions | 6.8 and later (the release that added `skin.js` and `content.js`), self-hosted with a bundler (npm or ZIP) |
| Validator rule | `skin-disabled`, `content-css-disabled` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/bundling-guide/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
import tinymce from 'tinymce';
import 'tinymce/models/dom';
import 'tinymce/themes/silver';
import 'tinymce/icons/default';
import 'tinymce/skins/ui/oxide/skin.js';
import 'tinymce/skins/ui/oxide/content.js';
import 'tinymce/skins/content/default/content.js';
import 'tinymce/plugins/lists';

tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist',
  skin: false,
  content_css: false
});
```

**Correct**

```js
import tinymce from 'tinymce';
import 'tinymce/models/dom';
import 'tinymce/themes/silver';
import 'tinymce/icons/default';
import 'tinymce/skins/ui/oxide/skin.js';
import 'tinymce/skins/ui/oxide/content.js';
import 'tinymce/skins/content/default/content.js';
import 'tinymce/plugins/lists';

tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'bullist numlist'
});
```

## autoresize-height-ignored

**`autoresize` with a fixed `height`**

| Field | Value |
|---|---|
| Symptom | The editor is not the height `height` asks for. It opens at the height of its content, so an empty editor is only a few lines tall below the menu bar and toolbar. |
| Root cause | `autoresize` sizes the editor to its content and ignores `height`. The smallest it goes is `min_height`, which is 100 px by default and includes the menu bar and toolbar. |
| Affected versions | 6.x–8.x |
| Validator rule | `autoresize-height-ignored` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/autoresize/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['autoresize', 'lists'],
  toolbar: 'bullist numlist',
  height: 600
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['autoresize', 'lists'],
  toolbar: 'bullist numlist',
  min_height: 300,
  max_height: 800
});
```

## export-without-token

**Export to PDF, Export to Word or Import from Word on Tiny Cloud without a token provider**

| Field | Value |
|---|---|
| Symptom | During a trial everything works, but exported files carry a watermark (and Import from Word stops after a page limit). After the trial the feature stops working. |
| Root cause | On Tiny Cloud these plugins call Tiny's conversion service, which requires a JWT from `exportpdf_token_provider`, `exportword_token_provider` or `importword_token_provider`. The JWT is signed by the project's server with a key from the Tiny Customer Portal. A trial accepts requests without one and watermarks the result; after the trial the plugin needs its paid add-on and a JWT. A self-hosted conversion service set with `<plugin>_service_url` does not use this. |
| Affected versions | 7.x–8.x |
| Validator rule | `missing-token-provider` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/exportpdf/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```jsx
<Editor
  apiKey={import.meta.env.VITE_TINYMCE_API_KEY}
  init={{ plugins: ['exportpdf'], toolbar: 'exportpdf' }}
/>
```

**Correct**

```jsx
<Editor
  apiKey={import.meta.env.VITE_TINYMCE_API_KEY}
  init={{
    plugins: ['exportpdf'],
    toolbar: 'exportpdf',
    // The project's own endpoint: it signs a JWT with the key from the Tiny Customer Portal.
    exportpdf_token_provider: () =>
      fetch('/api/tinymce/jwt', { method: 'POST' }).then((response) => response.json())
  }}
/>
```

If the endpoint does not exist yet, say that it is the one thing missing rather
than pointing the option at a URL that will fail: a token provider that fails
breaks the export even during the trial.

## tinymceai-service-url-missing

**Self-hosted TinyMCE AI without a service URL**

| Field | Value |
|---|---|
| Symptom | The editor works and the AI buttons appear, but every AI request fails. The console says `No service URL provided in "tinymceai_service_url" option`. Typical after moving from a trial key to a commercial key. |
| Root cause | A self-hosted editor has no default AI service. The trial opt-in (`online_license_services_opt_in: true` with an `ONLINE+` key) fills in the Tiny Cloud AI URL for the trial only. With a commercial key, set `tinymceai_service_url` to `https://tinymceai.api.tiny.cloud` or to an on-premises service's base URL. Self-hosted `tinymceai` also needs TinyMCE and `tinymce-premium` 8.7.0 or later. |
| Affected versions | 8.7+ self-hosted |
| Validator rule | `ai-service-url-missing` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/tinymceai/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce#tinymceai_service_url |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['tinymceai'],
  toolbar: 'tinymceai-chat tinymceai-quickactions tinymceai-review',
  tinymceai_token_provider: () => fetch('/api/ai-token').then((r) => r.json())
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:your-commercial-key',
  plugins: ['tinymceai'],
  toolbar: 'tinymceai-chat tinymceai-quickactions tinymceai-review',
  tinymceai_service_url: 'https://tinymceai.api.tiny.cloud',
  tinymceai_token_provider: () => fetch('/api/ai-token').then((r) => r.json())
});
```

## tinymceai-token

**A TinyMCE AI token the service rejects, or one that grants too much**

| Field | Value |
|---|---|
| Symptom | An error notification when the editor loads, and `TinyMCE AI Error: …` in the console: `Invalid JWT token payload`, `Invalid API key provided in JWT token (aud) claim`, or a 403 `missing-permissions`. Or nothing visible at all, because the token carries `ai:admin` and every user can do everything. |
| Root cause | Tiny Cloud AI accepts tokens signed with an asymmetric algorithm (RS256 and similar), never HS256, with `aud` set to the API key. An on-premises service takes HS256 with the access key's API Secret and `aud` set to the Environment ID. Every token needs `sub`, `aud`, `iat`, `exp` and `auth.ai.permissions`. `ai:admin` is for back-end administration calls only. |
| Affected versions | 8.x with `tinymceai` |
| Validator rule | `ai-admin-permission` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/tinymceai-jwt-authentication-intro/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
// Token endpoint (server)
const payload = {
  aud: process.env.TINYMCE_API_KEY,
  sub: user.id,
  auth: { ai: { permissions: ['ai:admin'] } }
};
```

**Correct**

```js
// Token endpoint (server): signed with RS256 and the private key paired with the Tiny Account's JWT key
const payload = {
  aud: process.env.TINYMCE_API_KEY,
  sub: user.id,
  auth: { ai: { permissions: ['ai:conversations:read', 'ai:conversations:write', 'ai:models:agent', 'ai:actions:system:*', 'ai:reviews:system:*'] } }
};
```

Section 2 of `tinymceai.md` has the full token contract and section 6 maps each
error message to its fix.

## trial-key-on-cloud

**A trial (`ONLINE+`) license key on an editor loaded from Tiny Cloud**

| Field | Value |
|---|---|
| Symptom | The editor is disabled. The console says *The editor is disabled because an ONLINE+ license key can only be configured for a self-hosted deployment*. |
| Root cause | Trial keys (`ONLINE+…`) work only when TinyMCE itself is self-hosted. A Tiny Cloud script or a wrapper's `apiKey` loads the editor from Tiny Cloud, where the API key is the credential. A trial key also needs a secure context (HTTPS or `localhost`). |
| Affected versions | 8.x |
| Validator rule | `online-plus-not-self-hosted` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce#online-plus-config-conflict |

**Wrong**

```jsx
<Editor
  apiKey={import.meta.env.VITE_TINYMCE_API_KEY}
  licenseKey="ONLINE+T8LK:eyJh.eyJi.c2ln"
  init={{ plugins: ['lists'], toolbar: 'bullist numlist' }}
/>
```

**Correct**

```jsx
<Editor
  apiKey={import.meta.env.VITE_TINYMCE_API_KEY}
  init={{ plugins: ['lists'], toolbar: 'bullist numlist' }}
/>
```

## plugin-dependency-missing

**A plugin that needs another plugin**

| Field | Value |
|---|---|
| Symptom | List styles do nothing and the console says *Please use the Lists plugin together with the List Styles plugin.*, or Enhanced Media Embed has no button. |
| Root cause | `advlist` works only with `lists`, and `mediaembed` works only with the core `media` plugin, whose button it uses. |
| Affected versions | 6.x–8.x |
| Validator rule | `plugin-requires` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/advlist/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['advlist'],
  toolbar: 'bullist numlist'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['advlist', 'lists'],
  toolbar: 'bullist numlist'
});
```

## stale-self-hosted-copy

**The served copy of TinyMCE is older than the installed one**

| Field | Value |
|---|---|
| Symptom | After an upgrade the build and type check pass, but the browser still runs the old version (`tinymce.majorVersion` shows it). Options and APIs from the new version do nothing or throw, and license behavior is the old version's. |
| Root cause | The project copies `node_modules/tinymce` into a served folder (`public/tinymce`, `static/tinymce`, …) from a `postinstall` script. `npm install tinymce@<version>` and `pnpm add` do not run the project's own `postinstall`; only a bare `npm install` does. The new version lands in `node_modules` and the served copy keeps the old one. |
| Affected versions | All, self-hosted with a copy step |
| Validator rule | `stale-self-hosted-copy` (reported when the validator runs inside the project, where it can compare the served copy with `node_modules/tinymce`) |
| Source | https://www.tiny.cloud/docs/tinymce/latest/react-pm-host/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```js
// The project's copy script, run only from "postinstall".
// `npm install tinymce@^8` does not run it, so public/tinymce keeps the old version.
import { cpSync } from 'node:fs';
cpSync('node_modules/tinymce', 'public/tinymce', { recursive: true });
```

**Correct**

```js
// The same copy script, run from "postinstall" and again from "predev" and "prebuild",
// so every dev server and build serves the installed version.
import { cpSync, rmSync } from 'node:fs';
rmSync('public/tinymce', { recursive: true, force: true });
cpSync('node_modules/tinymce', 'public/tinymce', { recursive: true });
```

## server-rendering

**The editor created during server-side rendering**

| Field | Value |
|---|---|
| Symptom | `window is not defined` or a hydration error; with Next.js, `ssr: false is not allowed with next/dynamic in Server Components`. |
| Root cause | The editor uses browser APIs the moment it initializes. The official wrappers create it in a client-side lifecycle hook and server-render safely; the failures come from calling `tinymce.init` on the server, or from `dynamic(..., { ssr: false })` placed in a Next.js Server Component. |
| Affected versions | All, in any server-rendering framework |
| Validator rule | none — found at build or run time |
| Source | https://www.tiny.cloud/docs/tinymce/latest/react-cloud/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce |

**Wrong**

```jsx
// app/page.jsx — a Server Component
import dynamic from 'next/dynamic';
const RichText = dynamic(() => import('../components/RichText'), { ssr: false });
export default function Page() { return <RichText />; }
```

**Correct**

```jsx
// app/page.jsx — import the 'use client' editor component directly
import RichText from '../components/RichText';
export default function Page() { return <RichText />; }
```

`components/RichText.jsx` starts with `'use client'` and renders the wrapper's
`<Editor>`. Details for Nuxt, Angular SSR and SvelteKit are in `frameworks.md`.
