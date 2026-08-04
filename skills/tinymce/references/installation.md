# Installation methods

> Version numbers, plugin inventories, and option names all move — read them from
> the live documentation (Kapa MCP, `llms-full.txt`, or
> <https://www.tiny.cloud/docs/tinymce/latest/>) at the moment you need them.
> Recorded below is only what outlives a release.

## The distribution model

TinyMCE ships as a **single npm package, `tinymce`**, containing the editor core
and all open source plugins. Premium plugins are **not** on public npm — they are
delivered through Tiny Cloud (loaded from the CDN by API key) or, for self-hosted
customers, as a downloadable bundle from the Tiny Account.

Rules that do not change between versions:

- **One editor build, not per-feature packages.** There is no `tinymce-premium`
  npm package to install alongside — premium plugins arrive with the cloud bundle
  or the customer download.
- **Framework wrappers do not contain the editor.** `@tinymce/tinymce-react` and
  friends are thin components; they still load `tinymce` itself from either the
  cloud or a local copy. See `frameworks.md`.
- **TypeScript types ship with the `tinymce` package.** Do not hand-write `.d.ts`.
- **A license key or API key is required on v8.** This is not optional and is the
  single most common setup failure. See `licensing.md`.

## Fork ①: choosing a method

There are three, and the docs are organised around them. Resolve this fork first —
it determines the licensing channel, the script URL, and which doc tree applies.

### Cloud / CDN (default when there is no build step, or when premium is wanted)

The editor is served from Tiny Cloud and authenticated with an **API key**.

```html
<script src="https://cdn.tiny.cloud/1/<API_KEY>/tinymce/<VERSION>/tinymce.min.js"
        referrerpolicy="origin"></script>
```

```js
tinymce.init({
  selector: 'textarea'
});
```

- This is the **only** path that loads premium plugins without a self-hosted
  premium bundle — listing a premium plugin in `plugins` is enough, the cloud
  serves it.
- The API key also satisfies licensing; do **not** additionally set
  `license_key: 'gpl'` on a cloud build.
- An invalid or missing key produces a visible in-editor warning, not a silent
  failure. See `gotchas.md`.

### npm / bundler (default when a build step exists and hosting is self-managed)

```bash
npm install tinymce
```

The editor needs its **static assets** (skins, icons, plugin files, content CSS)
reachable at runtime. This is the durable difficulty of the npm path, and it has
two shapes the docs treat separately:

- **Package manager with hosting** — copy `node_modules/tinymce` into a public
  served directory and point `base_url` at it. Simpler, and the recommended
  default.
- **Package manager with bundling** — import the editor and its resources through
  the bundler so they are emitted into the build output.

Pick by whether the project already copies static vendor assets. Look up the
current per-bundler guidance rather than improvising a webpack config.

### ZIP / self-hosted (locked-down, offline, or air-gapped)

Download the versioned ZIP, serve the extracted files, and load
`tinymce.min.js` with a `<script>` tag. Self-hosted **commercial** deployments
additionally need the `licensekeymanager` addon present in the plugins directory —
see `licensing.md`.

## Fork ②: framework

Detect the framework only to route to the right wrapper doc — it is a *light*
branch and does not change the install method above. See `frameworks.md`.

## Versions

Install the **latest** release. The docs publish every major line (5, 6, 7, 8)
at version-segmented URLs, so a project pinned to an older major still has
first-class documentation — see **Version routing** in `documentation-access.md`.
Cross-major upgrades and breaking-change fixes are **out of scope** for this
skill; route those to the migration guides.
