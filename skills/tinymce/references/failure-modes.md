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

**Self-hosted editor with no licence key**

| Field | Value |
|---|---|
| Symptom | The editor renders and looks initialised, but will not accept typing. A notification and the console say: *The editor is disabled because a TinyMCE license key has not been provided.* |
| Root cause | TinyMCE 8 requires a credential. A self-hosted build without a valid `license_key` is set to read-only. Models trained on TinyMCE 5, 6 or 7 omit it, because those versions needed none. |
| Affected versions | 8.x (self-hosted: npm, ZIP, or a public CDN such as jsDelivr). On 7.x the editor still works and the console reports evaluation mode; the validator reports a warning there, and nothing on 5.x or 6.x, which had no licence key. |
| Validator rule | `missing-license-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/ |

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

**A stand-in where the licence key should be**

| Field | Value |
|---|---|
| Symptom | The config looks complete, but the editor will not accept typing. A notification and the console say: *The editor is disabled because the TinyMCE license key could not be validated.* |
| Root cause | TinyMCE treats any value other than `gpl` or a real key as a commercial key to validate — including `''`, `'your-license-key'` and `'T8LK:...'`. Validation fails, so the editor is disabled exactly as if the key were missing, but the config reads as if it were set. |
| Affected versions | 8.x (self-hosted). On 7.x the console reports evaluation mode instead. |
| Validator rule | `placeholder-license-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/ |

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
| Source | https://www.tiny.cloud/docs/tinymce/latest/cloud-troubleshooting/ |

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

**A TinyMCE 7 licence key on TinyMCE 8**

| Field | Value |
|---|---|
| Symptom | The editor is read-only even though a `license_key` is set. |
| Root cause | The key format changed in TinyMCE 8. v8 keys start `T8LK:` (commercial) or `GPL+T8LK:`; a `T7LK:` key is not accepted. |
| Affected versions | 8.x, after an upgrade from 7.x. On a TinyMCE 7 project a `T7LK:` key is correct; the validator stays quiet when the script URL or `package.json` shows version 7. |
| Validator rule | `v7-license-key` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/ |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T7LK:your-old-key',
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

**Licence key inside a framework wrapper's config**

| Field | Value |
|---|---|
| Symptom | Depends on the wrapper. Vue and Svelte: the editor will not accept typing, although `license_key` is visibly set — *a TinyMCE license key has not been provided.* Angular: premium plugins do not load. React: a TypeScript build fails; plain JavaScript works. |
| Root cause | Vue and Svelte set `license_key` from their `licenseKey` prop after reading the config, so a key in `:init` or `conf` is replaced by `undefined`. Angular does the same with its `licenseKey` input, which defaults to `gpl`, so a commercial key in `[init]` becomes `gpl`. React keeps a `license_key` in `init` unless the `licenseKey` prop is set, but its types reject it. Blazor keeps it. For every wrapper, an API key belongs in the `apiKey` prop: it builds the Tiny Cloud script URL. |
| Affected versions | 8.x with `@tinymce/tinymce-vue`, `-svelte`, `-angular` and `-react` |
| Validator rule | `credential-in-init` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/vue-ref/ |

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

**An API key and a self-hosted licence key in one config**

| Field | Value |
|---|---|
| Symptom | Licence warnings or an unexpected read-only editor after moving between Tiny Cloud and self-hosting. |
| Root cause | Tiny Cloud (CDN) uses an API key; self-hosted builds use `license_key`. Setting both mixes two channels, and an API key makes the editor validate online. |
| Affected versions | 8.x |
| Validator rule | `mixed-credentials` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/ |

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

## premium-on-gpl-licence

**Premium plugins with `license_key: 'gpl'`**

| Field | Value |
|---|---|
| Symptom | The premium plugins never appear; the open source features work. |
| Root cause | `'gpl'` licenses the open source editor only. Premium plugins need a commercial or trial key. |
| Affected versions | 8.x |
| Validator rule | `premium-on-gpl` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/license-key/ |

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
| Source | https://www.tiny.cloud/docs/tinymce/latest/migration-from-5x-to-8x/ |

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

## premium-required-option-missing

**A premium plugin without its required option**

| Field | Value |
|---|---|
| Symptom | The plugin loads, its button may even appear, but it does nothing. No error. |
| Root cause | Several premium plugins need an option to work: `tinycomments` needs `tinycomments_mode`, `revisionhistory` needs `revisionhistory_fetch`, `mergetags` needs `mergetags_list`, `advtemplate` needs `advtemplate_list`, `tinymceai` needs `tinymceai_token_provider`, and `uploadcare` needs a real `uploadcare_public_key`. |
| Affected versions | 8.x |
| Validator rule | `missing-required-option` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/plugins/ |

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

## toolbar-button-without-plugin

**A toolbar button whose plugin is not loaded**

| Field | Value |
|---|---|
| Symptom | The button is missing from the toolbar. No error. |
| Root cause | A toolbar entry only shows a feature; the plugin that provides it must be named in `plugins`. |
| Affected versions | All |
| Validator rule | `button-without-plugin` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/available-toolbar-buttons/ |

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
| Symptom | `tinymceai` is loaded and configured, but no AI features are visible. |
| Root cause | The AI buttons are added automatically only when `toolbar` is omitted. A custom `toolbar` string must list them. |
| Affected versions | 8.x with `tinymceai` |
| Validator rule | `ai-buttons-hidden` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/tinymceai/ |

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
  tinymceai_token_provider: () => fetch('/api/ai-token').then((r) => r.json())
});
```

## plugin-conflict

**Media Optimizer alongside the image plugins**

| Field | Value |
|---|---|
| Symptom | Duplicate image buttons, or two upload handlers competing. |
| Root cause | `uploadcare` replaces image handling and conflicts with `image` and `editimage`. |
| Affected versions | 8.x |
| Validator rule | `plugin-conflict` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/uploadcare/ |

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

## server-rendering

**The editor created during server-side rendering**

| Field | Value |
|---|---|
| Symptom | `window is not defined` or a hydration error; with Next.js, `ssr: false is not allowed with next/dynamic in Server Components`. |
| Root cause | The editor uses browser APIs the moment it initialises. The official wrappers create it in a client-side lifecycle hook and server-render safely; the failures come from calling `tinymce.init` on the server, or from `dynamic(..., { ssr: false })` placed in a Next.js Server Component. |
| Affected versions | All, in any server-rendering framework |
| Validator rule | none — found at build or run time |
| Source | https://www.tiny.cloud/docs/tinymce/latest/react-cloud/ |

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
