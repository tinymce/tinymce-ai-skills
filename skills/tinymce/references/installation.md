# Installation methods

> Version numbers, plugin inventories, and option names all move — read them from
> the live documentation (Kapa MCP, `llms-full.txt`, or
> <https://www.tiny.cloud/docs/tinymce/latest/?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce>) at the moment you need them.
> Recorded below is only what outlives a release.

## The distribution model

TinyMCE ships as **two npm packages**:

| Package | Contains | Needs |
|---|---|---|
| `tinymce` | editor core + all 29 open source plugins | nothing, or `license_key: 'gpl'` |
| `tinymce-premium` | all premium plugins, premium skins, icon packs, premium language packs, and `licensekeymanager` | a commercial or trial license key |

`tinymce-premium` is **published publicly on npm** and has been since TinyMCE
8.3.0. It is the **recommended** way to obtain premium plugins for a self-hosted
build — the addon ZIPs from the Tiny Account remain available as the alternative.

```bash
npm install tinymce@^8 tinymce-premium@^8
```

The gate on `tinymce-premium` is the **license key**, not registry access:
anyone can install it, but the plugins only operate under a valid commercial or
trial key. Do not tell a user the package does not exist or is unavailable to
them.

Rules that do not change between versions:

- **Package versions must match.** Keep `tinymce` and `tinymce-premium` on the
  same version — mismatched pairs are unsupported.
- **Dictionaries are not in the package.** Spell Checker dictionaries remain a
  separate download.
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

- **The shortest path to premium.** Listing a premium plugin in `plugins` is
  enough — the cloud serves it, authenticated by the API key. Nothing to install.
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

When bundling, load the skin in **one** of the two documented ways, never a mix:

- **JS resources** (Vite and most modern bundlers): import
  `tinymce/skins/ui/oxide/skin.js`, `tinymce/skins/ui/oxide/content.js` and
  `tinymce/skins/content/default/content.js`, and leave `skin` and
  `content_css` at their defaults.
- **CSS imports** (bundlers set up to import CSS as strings): import the `.css`
  files, set `skin: false` and `content_css: false`, and pass the CSS through
  `content_style`.

Importing `skin.js` and also setting `skin: false` renders an unstyled,
collapsed editor with no console error. See `failure-modes.md` →
`bundled-skin-disabled`.

**Premium plugins on the npm path** (TinyMCE 8.3+):

```bash
npm install tinymce-premium@^8
```

Then either bundle them:

```js
import 'tinymce-premium/plugins/licensekeymanager';   // required for commercial keys
import 'tinymce-premium/plugins/advcode';
import 'tinymce-premium/plugins/tinycomments';
```

…or serve them alongside the core plugins and load them with `external_plugins`.
Both are fully supported.

**Hosting rather than bundling?** The framework guides' copy scripts copy only
`node_modules/tinymce`. Copy each premium plugin the editor uses from
`node_modules/tinymce-premium/plugins/<name>/` into the served
`tinymce/plugins/<name>/` in the same step, so the editor resolves it from
`base_url` like a core plugin. With a commercial key, always include
`licensekeymanager`. Without this step a premium plugin named in `plugins`
fails to load. Pointing `external_plugins` at the copied files works too. Premium skins live in `tinymce-premium/skins/` and
premium language packs in `tinymce-premium/langs/` — when hosting from
`node_modules`, these need copying into the matching `tinymce/` directories, or
`skin_url` pointed at them.

`licensekeymanager` is **not optional** for commercial self-hosted builds. See
`licensing.md`.

### ZIP / self-hosted (locked-down, offline, or air-gapped)

Download the versioned ZIP, serve the extracted files, and load
`tinymce.min.js` with a `<script>` tag. Self-hosted **commercial** deployments
additionally need the `licensekeymanager` addon present in the plugins directory —
see `licensing.md`.

Premium plugins are **not** in the core ZIP. Commercial customers on this path can
still install the `tinymce-premium` npm package and point `external_plugins` at
the files, or take the individual addon ZIPs from the Tiny Account. TinyMCE AI is
addon-only — it is in `tinymce-premium` and as a standalone ZIP, and is not
bundled into any core ZIP.

## Fork ②: framework

Detect the framework only to route to the right wrapper doc — it is a *light*
branch and does not change the install method above. See `frameworks.md`.

## Versions

Install the **latest** release. The docs publish every major line (5, 6, 7, 8)
at version-segmented URLs, so a project pinned to an older major still has
first-class documentation — see **Version routing** in `documentation-access.md`.
To move a project from TinyMCE 5, 6, or 7 to 8, follow `upgrading.md`.
