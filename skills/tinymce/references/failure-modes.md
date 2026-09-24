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
| Symptom | The editor renders and looks initialised, but will not accept typing. The console advises supplying a valid key or `license_key: 'gpl'`. |
| Root cause | TinyMCE 8 requires a credential. A self-hosted build without a valid `license_key` is set to read-only. Models trained on TinyMCE 5, 6 or 7 omit it, because those versions needed none. |
| Affected versions | 8.x (self-hosted: npm, ZIP, or a public CDN such as jsDelivr) |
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

## v7-license-key

**A TinyMCE 7 licence key on TinyMCE 8**

| Field | Value |
|---|---|
| Symptom | The editor is read-only even though a `license_key` is set. |
| Root cause | The key format changed in TinyMCE 8. v8 keys start `T8LK:` (commercial) or `GPL+T8LK:`; a `T7LK:` key is not accepted. |
| Affected versions | 8.x, after an upgrade from 7.x |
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

**Licence key inside a framework wrapper's `init`**

| Field | Value |
|---|---|
| Symptom | A React, Vue, Angular or Svelte editor is read-only although `license_key` is visibly set. No error in a JavaScript project. |
| Root cause | The wrappers take the credential as a prop (`licenseKey`, `apiKey`) and overwrite `license_key` in the config, so the value placed in `init` is dropped. |
| Affected versions | 8.x with the official framework wrappers |
| Validator rule | `credential-in-init` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/react-ref/ |

**Wrong**

```jsx
<Editor
  init={{ license_key: 'gpl', plugins: ['lists'], toolbar: 'bullist numlist' }}
/>
```

**Correct**

```jsx
<Editor
  licenseKey="gpl"
  init={{ plugins: ['lists'], toolbar: 'bullist numlist' }}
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

**Plugin or toolbar names from TinyMCE 5 or 6**

| Field | Value |
|---|---|
| Symptom | A plugin fails to load, or a toolbar button silently renders nothing. |
| Root cause | Identifiers from older versions no longer exist. Folded into core in 6.0: `paste`, `hr`, `print`, `noneditable`, `colorpicker`, `contextmenu`, `textcolor`, `textpattern`, `tabfocus`. Replaced by premium plugins in 6.0: `imagetools` (`editimage`), `fullpage` (`fullpagehtml`), `toc` (`tableofcontents`). Removed in 6.0: `bbcode`, `legacyoutput`, `spellchecker`. Removed in 7.0: `template` (`advtemplate`). Toolbar buttons renamed in 6.0: `formatselect` → `blocks`, `styleselect` → `styles`, `fontselect` → `fontfamily`, `fontsizeselect` → `fontsize`. `table` and `nonbreaking` are still plugins. |
| Affected versions | 6.x, 7.x and 8.x, when a configuration is carried over from 4.x or 5.x |
| Validator rule | `removed-plugin`, `renamed-button` |
| Source | https://www.tiny.cloud/docs/tinymce/latest/migration-from-5x-to-8x/ |

**Wrong**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists', 'textcolor'],
  toolbar: 'formatselect bold forecolor bullist'
});
```

**Correct**

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'gpl',
  plugins: ['lists'],
  toolbar: 'blocks bold forecolor bullist'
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
