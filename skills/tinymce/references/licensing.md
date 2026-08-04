# Licensing (open source and premium)

> Look up current key formats, plan contents, and per-feature requirements in the
> live docs and the Tiny Account. This file carries the durable concepts only.

**This is the highest-value section of the skill.** TinyMCE 8 made licensing
mandatory, and a model trained on TinyMCE 5/6/7 will confidently omit it. An
editor that silently renders read-only is almost always this.

## Two credentials, one fork

TinyMCE has **two** separate licensing inputs, and which one applies is decided by
the install method (`installation.md`):

| Credential | Option | Applies to |
|---|---|---|
| API key | `api_key` (or embedded in the CDN script URL) | Cloud / CDN |
| License key | `license_key` | Self-hosted (npm / ZIP) |

The editor treats the presence of an API key as "online" and routes licensing
through the cloud. Self-hosted builds have no such fallback and must set
`license_key` explicitly.

> **Using a framework wrapper? The credential goes in a prop, not in `init`.**
> React, Vue, Angular, and Svelte all expose a `licenseKey` (and `apiKey`) prop
> and **overwrite** whatever `license_key` is in the init config. Putting it in
> `init` fails silently in JavaScript projects — the editor renders read-only
> with no error. See `frameworks.md`.

## Open source (GPL)

- Set `license_key: 'gpl'` to accept the open source licence terms.
- Self-hosted only. A cloud/CDN build authenticates with its API key instead.
- Only open source plugins are available on this path.
- A **premium upgrade promotion** (a lightning-bolt toolbar item) appears by
  default in community self-hosted instances. It is controlled by the
  `promotion` option (`Boolean`, defaults to `true` in community self-hosted,
  `false` otherwise) — set `promotion: false` to remove it. This is a supported
  option, not a licence workaround.

## Commercial keys

- Commercial keys use a **`T8LK:` prefix**; GPL-with-premium-features keys use
  **`GPL+T8LK:`**.
- **TinyMCE 7 keys are not compatible with TinyMCE 8.** A v7 key on a v8 build
  fails as though no key were supplied.
- **Self-hosted commercial deployments additionally require the License Key
  Manager addon** (`licensekeymanager`) present in the plugins directory. Without
  it the editor will not operate on a commercial key. Cloud deployments handle
  this automatically.

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'T8LK:...'
});
```

## The failure mode to recognise

**Self-hosted with no valid key, the editor is set to `readonly`.** It renders,
looks approximately correct, and will not accept typing. The console carries a
message advising to supply a valid key or add `license_key: 'gpl'`.

If a user reports "the editor loads but I cannot type" on a self-hosted build,
check the licence before anything else.

## Free trial and the Tiny Account

Premium plugins need a commercial or trial licence. To obtain one:

1. Start a trial or subscribe via <https://www.tiny.cloud/>.
2. Retrieve the **API key** (cloud) or **licence key** (self-hosted) from the
   Tiny Account.
3. For self-hosted premium, also download the premium plugin bundle and, for
   commercial keys, include the `licensekeymanager` addon.

> How an integrator **stores** the key is their decision — out of scope. We only
> help obtain and wire it. Note that an API key in a CDN URL is public by design
> and is domain-restricted rather than secret; a self-hosted `license_key` is not
> public and should not be committed casually.

## Premium plugin families

Premium plugins include accessibility checking, advanced code editing, advanced
tables and templates, AI, autocorrect, case change, checklists, image editing,
export (PDF / Word), import (Word), footnotes, format painter, link checking,
math, mentions, merge tags, page embed, permanent pen, PowerPaste, revision
history, real-time collaboration, and spell checking.

**This is not a complete list** and the mapping to plans changes — check the
plugin's own doc page, which states its minimum plan, rather than quoting tiers
from memory.

**Is a given plugin premium?** Its doc page declares a minimum plan. Open source
plugins ship inside the `tinymce` npm package; premium plugins do not.

## Plans

Plans are tiered (core / essential / professional, plus custom enterprise plans),
and each premium plugin's doc page names the minimum plan it requires. Route to
the pricing page and the plugin page for current contents rather than asserting
which tier includes what — this changes.

## Cloud vs self-hosted premium services

Several premium features are backed by **server-side services** (spell checking,
document conversion for import/export, AI, real-time collaboration). These can
run against Tiny-hosted endpoints or be self-hosted as containers, and the choice
affects credentials and configuration. Some also carry **service license keys**
distinct from the editor licence key. Route to the current docs rather than
quoting deployment details.
