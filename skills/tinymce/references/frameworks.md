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
- **Self-hosted** — point the wrapper at a locally served `tinymce.min.js` and do
  **not** supply an API key; set `license_key` in the init config instead.

Supplying neither produces an editor that loads from the cloud with no key and
shows the API-key warning. Supplying both is contradictory. Look up the exact
prop names per wrapper — they differ.

## SSR and client-only rendering (the cross-cutting gotcha)

Initialising the editor touches `window` and `document` immediately. Under any
server-rendering arrangement it therefore has to be created **in the browser
only**; otherwise expect `window is not defined` or a hydration mismatch:

- **Next.js** — `dynamic(() => import('…'), { ssr: false })`; App Router
  components need `'use client'`.
- **Nuxt** — wrap in `<ClientOnly>`.
- **Angular SSR** — guard creation so it runs only in the browser
  (for example `isPlatformBrowser`).
- **SvelteKit** — create in `onMount`, or gate on `browser`.

For any other SSR framework, apply the same principle: defer editor creation to a
browser-only lifecycle.

## Shadow DOM and micro-frontends

TinyMCE supports being initialised inside a shadow root, but it is a distinct
setup with its own constraints. If the host app uses web components or a
micro-frontend shell, route to the shadow DOM guide rather than debugging
styling and focus symptoms from first principles.

## Where to stop and read the official guide

React StrictMode double-mount, Vue `v-model` binding, Angular `formControlName`
and `ViewEncapsulation`, and data-binding timing are real but framework- and
version-specific. Do not bake fixes in here — point to the official integration
doc for current guidance.

## Backend framework integrations

Django, Laravel, Ruby on Rails, Node/Express, PHP, .NET, and WordPress have their
own documented paths. These are mostly about **serving the editor assets and
handling upload endpoints**, not about the editor API. Route to the relevant guide.
