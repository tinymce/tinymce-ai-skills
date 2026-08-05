# Editor configuration

> Look up the **exact** option names, the full toolbar item list, and current
> plugin names in the live docs. This file carries the durable concepts and the
> mistakes that do not change between versions.

## The init call

Everything is configured through a single call:

```js
tinymce.init({
  selector: 'textarea',  // change this value according to your HTML
  plugins: [ /* ... */ ],
  toolbar: '...'
});
```

**For the plugin and toolbar contents, start from `starter-configs.md`** — it has
full open source and premium configurations to adapt. A handful of plugins in a
row is a smoke test, not a configuration.

`selector` uses CSS selector syntax and is **required**. `tinymce.init()` returns
a promise resolving to the created editors; `tinymce.remove()` tears them down.

For a target element you already hold a reference to, use `target` instead of
`selector`. Do not pass both.

## Editor modes

The mode is chosen in the core workflow (`SKILL.md`) and changes the DOM shape:

- **Classic (iframe)** — the default. Content lives in an **iframe**, isolated
  from page CSS. This isolation is the source of the most common styling
  confusion — see below.
- **Inline** — `inline: true`. Content is edited in place in the host page and
  **inherits page CSS**. No iframe.
- **Distraction-free** — inline plus a floating toolbar.

## Features: plugins and toolbar are two steps

**Loading a plugin is what enables a feature** — the single most common
configuration mistake. `toolbar` only controls *which buttons show*; the feature
itself is enabled by naming its **plugin** in `plugins`. Surfacing a toolbar
feature is therefore two steps:

1. Add the plugin name to `plugins`.
2. Add its button identifier to `toolbar`.

A button named in `toolbar` whose plugin is absent simply does not render — there
is no error. Conversely a plugin loaded without its toolbar entry is active but
invisible.

Both accept a space-separated string or an array. `|` inserts a separator in
`toolbar`. The docs publish exhaustive lists of **available toolbar buttons** and
**available menu items**, each stating the plugin that provides it — use those
rather than guessing identifiers.

### Menu bar

`menubar` controls the top menu. It is a **space-separated list of menus**
(`file edit view insert format tools table help`), not a boolean list of items —
though `menubar: false` disables it entirely. Plugins contribute their own items
into the relevant menus automatically.

## Content styling (the iframe trap)

In classic mode the content is inside an iframe, so **page CSS does not reach it**.
Two options bridge this, and confusing them is a durable mistake:

- **`content_css`** — load a stylesheet **into the editor's content area** by URL.
- **`content_style`** — inject a CSS **string** into the content area. Useful for
  a few rules without a separate file.

Neither affects the editor **UI** (toolbar, menus, dialogs) — that is the skin.

Separately: **content authored in the editor is rendered elsewhere by your app.**
Whatever CSS you apply via `content_css` in the editor must also be applied to the
page that displays the saved output, or published content will not match what was
authored. TinyMCE does not scope this for you.

## Size

`height` and `width` accept numbers or CSS strings. There are also
`min_height` / `max_height` and autoresize behaviour via the `autoresize` plugin.
Setting height via external CSS on the original textarea does **not** work — the
editor replaces it.

## Data, lifecycle, and persistence

- **In vanilla JS** call `editor.getContent()` / `editor.setContent(html)`, and
  manage lifecycle with `tinymce.init()` / `tinymce.remove()`.
- **In the official wrappers you usually do not call `init()`** — the component
  does, and exposes its own binding (React's `value` + `onEditorChange`, Vue's
  `v-model`, Angular's `[(ngModel)]`). Use the binding rather than reaching for
  `getContent()`.
- **Form integration is automatic in the common case.** When the editor replaces a
  `<textarea>` inside a form, TinyMCE writes content back on submit. A great deal
  of hand-rolled save wiring is unnecessary.
- **Persistence is the integrator's call, and optional for a valid setup.** An
  initialised, rendering, typeable editor is "done."
- Default to storing **HTML** — `getContent()`'s default output.

## Content filtering

TinyMCE filters content on input, paste, and load. If markup disappears, it was
filtered, not lost — see `gotchas.md`. The relevant durable options are
`valid_elements`, `extended_valid_elements`, and `invalid_elements`. **TinyMCE 8
tightened sanitisation** (a DOMPurify update); markup that survived on v7 may not
on v8.

## Localisation

UI language is set with `language`, and non-English translations require the
language pack to be available. Cloud builds resolve packs automatically;
self-hosted builds need the `langs` directory present. Content direction is
separate (`directionality`).

## TypeScript

Types **ship with the `tinymce` package** — no setup beyond installing. **Never
hand-write `.d.ts` shims.** The wrappers ship their own types.

## Content Security Policy

CSP-restricted apps need a policy that permits the editor's inline styles and,
for cloud builds, the CDN and licence check origins. Be aware it is required;
look up the exact directives in the CSP guide rather than guessing.
