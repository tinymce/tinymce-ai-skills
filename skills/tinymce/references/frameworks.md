# Framework integration

> Wiring differs per framework, changes per release, and runs long. Rather than
> duplicating it, this file records only what stays true across versions plus the
> traps that cut across all of them, then sends you to the official guide.

## Baseline: TinyMCE runs in any JS setup

TinyMCE is a **plain JavaScript library**. It runs anywhere JavaScript runs.

**No official wrapper does not mean unsupported.** For Solid, Astro, Ember, Qwik,
plain HTML, or any framework without an official wrapper, integrate the editor
directly: render a `<textarea>` or target element, call `tinymce.init({ selector })`
in a client-side lifecycle hook, and `tinymce.remove()` on teardown. That is the
whole contract.

## Use the official wrapper when one exists

Detect the framework, then route to its doc. Verify the current version against
npm rather than quoting one — these release independently of the editor.

| Framework | Package |
|---|---|
| React | `@tinymce/tinymce-react` |
| Vue (3+) | `@tinymce/tinymce-vue` |
| Angular | `@tinymce/tinymce-angular` |
| Svelte | `@tinymce/tinymce-svelte` |
| jQuery | `@tinymce/tinymce-jquery` |
| Web component | `@tinymce/tinymce-webcomponent` |
| Blazor | `TinyMCE.Blazor` (**NuGet**, not npm) |

Two wrapper-specific traps worth carrying:

- **Blazor props are PascalCase** (`ApiKey`, `CloudChannel`), unlike every other
  wrapper. A model will reach for camelCase.
- **The web component uses kebab-case HTML attributes**, not JS props.

## The wrapper still has to find the editor

This is the durable mistake, and it is unique to TinyMCE's model: **the wrapper
is not the editor**. Each wrapper must be told where to load `tinymce` from, and
the two paths are mutually exclusive:

- **Cloud** — supply the API key (and optionally a channel/version). The wrapper
  injects the CDN script.
- **Self-hosted** — point the wrapper at a locally served `tinymce.min.js`
  (`tinymceScriptSrc`, or `TINYMCE_SCRIPT_SRC` in Angular) or import `tinymce`
  into the bundle, do **not** supply an API key, and set the wrapper's
  `licenseKey` prop.

**A license key alone does not make a wrapper self-hosted.** With no API key and
no local TinyMCE, every wrapper loads Tiny Cloud with `no-api-key`, and the editor
is disabled — `licenseKey="gpl"` does not change where TinyMCE comes from.

Supplying neither produces an editor that loads from the cloud with no key and
shows the API-key warning. Supplying both is contradictory. Look up the exact
prop names per wrapper — they differ.

### Credentials go in props, NOT in `init`

**This is the highest-risk mistake in any wrapper integration.** The wrappers
build the editor's config themselves, and what happens to a `license_key` placed
in it depends on the wrapper:

| Wrapper | Correct | Wrong | What the wrong form does |
|---|---|---|---|
| Vue | `license-key` / `licenseKey` prop | inside `:init` | **Dropped** — replaced by the unset prop; a self-hosted editor is read-only |
| Svelte | `licenseKey` prop | inside `conf` | **Dropped**, as Vue |
| Angular | `licenseKey` input | inside `[init]` | **Replaced by `gpl`**, the input's default — premium plugins do not load |
| React | `licenseKey` prop | `init={{ license_key: … }}` | Kept, but `tsc` rejects it (typed as `DoNotUse`), and a `licenseKey` prop replaces it |
| Blazor | `LicenseKey` parameter | inside `Conf` | Kept, unless `LicenseKey` is also set |

The API key always goes in the wrapper's `apiKey` prop: it is what builds the
Tiny Cloud script URL, so an `api_key` inside the config never reaches it. A
wrapper given no `apiKey` and no self-hosted script (`tinymceScriptSrc`, or an
imported `tinymce`) loads Tiny Cloud with `no-api-key`, and the editor is
disabled. If an editor will not accept typing in a wrapper integration, check
this before anything else.

Angular is worth knowing separately: because its `licenseKey` input **defaults
to `'gpl'`**, an Angular app is licensed for open source use without setting
anything. Set it explicitly for a commercial key.

The web component has **no license-key attribute**. For a self-hosted build, put
`license_key` in a global config object and name it with the `config` attribute;
for Tiny Cloud, use the `api-key` attribute.

## SSR and client-only rendering

**Start here: the official wrappers are safe to server-render.** They render a
placeholder element on the server and start the editor from a browser lifecycle
hook (`componentDidMount`, `onMount`, and equivalents) that never runs during
SSR. **Do not reach for a client-only escape hatch by reflex.**

Verified: `@tinymce/tinymce-react` in a Next.js 16 App Router project, imported
directly by a Server Component with **no `dynamic()` and no `ssr: false`** —
builds, prerenders as static, and the editor initializes in the browser
(`mode.get() === 'design'`, license applied). The other wrappers follow the same
lifecycle pattern, though only React has been confirmed end to end.

Client-only rendering is genuinely required when **you** call `tinymce.init()`
yourself — in vanilla JavaScript or a framework with no wrapper. Do that from a
browser-only lifecycle:

- **Nuxt** — wrap in `<ClientOnly>`.
- **Angular SSR** — guard creation with `isPlatformBrowser`.
- **SvelteKit** — create in `onMount`, or gate on `browser`.
- **Next.js** — see the App Router note below.

Symptoms that indicate you actually need this: `window is not defined`, or a
hydration mismatch.

### Next.js App Router: only if you use `dynamic()`

`dynamic(..., { ssr: false })` is **not needed for `@tinymce/tinymce-react`** —
importing the `'use client'` editor component straight from the page works. If
you have a separate reason to defer loading: everything in `app/` is a Server
Component unless it declares `'use client'`, and Next.js **rejects `ssr: false`
in a Server Component**:

```text
`ssr: false` is not allowed with `next/dynamic` in Server Components.
Please move it into a Client Component.
```

Adding `'use client'` to the page removes the error but converts the whole page —
and its subtree — into a Client Component, which is usually not what the app
wants. The correct shape is a **dedicated client boundary that owns the dynamic
import**, rendered from the server page:

```tsx
// app/components/RichTextEditorClient.tsx
'use client';

import dynamic from 'next/dynamic';

const Editor = dynamic(
  () => import('@tinymce/tinymce-react').then((mod) => mod.Editor),
  { ssr: false }
);

export default function RichTextEditorClient() {
  return (
    <Editor
      apiKey="YOUR_API_KEY"       // or point tinymceScriptSrc at a self-hosted build
      init={{
        plugins: 'lists link image table code',
        toolbar: 'undo redo | bold italic | bullist numlist | link image code'
      }}
    />
  );
}
```

```tsx
// app/page.tsx — stays a Server Component, no 'use client'
import RichTextEditorClient from './components/RichTextEditorClient';

export default function Page() {
  return <RichTextEditorClient />;
}
```

**Do not put the `dynamic(...)` call in `page.tsx`.** The client boundary has to
exist first; the server page then renders it.

## Shadow DOM and micro-frontends

TinyMCE supports being initialized inside a shadow root, but it is a distinct
setup with its own constraints. If the host app uses web components or a
micro-frontend shell, route to the shadow DOM guide rather than debugging
styling and focus symptoms from first principles.

## Re-creating the editor (skin, theme or settings change)

Options such as `skin`, `content_css` and `plugins` are read once at init, so a
light/dark switch or a settings screen re-creates the editor. In Vue, put the
`:key` that forces this on a **wrapper element**, not on `<Editor>`:

```vue
<div :key="theme">
  <Editor v-model="html" :init="initFor(theme)" />
</div>
```

The editor inserts its UI next to the element it replaces, so with the key on
`<Editor>` itself Vue's patch fails (`Failed to execute 'insertBefore' on
'Node'`) and the editor disappears. Reproduced with `@tinymce/tinymce-vue`
6.3.0 and TinyMCE 8.11.1; with the key on the wrapper, each change creates one
editor with the new options.

## Where to stop and read the official guide

React StrictMode double-mount, Vue `v-model` binding, Angular `formControlName`
and `ViewEncapsulation`, and data-binding timing are real but framework- and
version-specific. Do not bake fixes in here — point to the official integration
doc for current guidance.

## Backend framework integrations

Django, Laravel, Ruby on Rails, Node/Express, PHP, .NET, and WordPress have their
own documented paths. These are mostly about **serving the editor assets and
handling upload endpoints**, not about the editor API. Route to the relevant guide.
