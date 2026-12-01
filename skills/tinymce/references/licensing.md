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
> Vue and Svelte **drop** a `license_key` in the config and the editor renders
> read-only with no error; Angular replaces it with `gpl`; React's types reject
> it. The API key only works as the `apiKey` prop. See `frameworks.md`.

> **An invented key is as broken as none.** `''`, `'your-license-key'` or
> `'T8LK:...'` is validated as a commercial key, fails, and disables the editor.
> Without a real key, leave the slot visibly unfilled — for example read from an
> environment variable — and tell the user it is the one thing missing.

## Open source (GPL)

- Set `license_key: 'gpl'` to accept the open source license terms.
- Self-hosted only. A cloud/CDN build authenticates with its API key instead.
- Only open source plugins are available on this path.
- A **premium upgrade promotion** (a lightning-bolt toolbar item) appears by
  default in community self-hosted instances. It is controlled by the
  `promotion` option (`Boolean`, defaults to `true` in community self-hosted,
  `false` otherwise) — set `promotion: false` to remove it. This is a supported
  option, not a license workaround.

## Commercial keys

- Commercial keys use a **`T8LK:` prefix**; GPL-with-premium-features keys use
  **`GPL+T8LK:`**; self-hosted **trial** keys start with **`ONLINE+`**. A trial
  key works only when TinyMCE itself is self-hosted (never with a Tiny Cloud
  script or a wrapper's `apiKey`), and only in a secure context (HTTPS or
  `localhost`).
- **TinyMCE 7 keys are not compatible with TinyMCE 8.** A v7 key on a v8 build
  disables the editor: *the license key provided is invalid*, with
  `[key-format-invalid]` in the console.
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

## The failure mode to recognize

**Self-hosted with no valid key, the editor is set to `readonly`.** It renders,
looks approximately correct, and will not accept typing. The console carries a
message advising to supply a valid key or add `license_key: 'gpl'`.

If a user reports "the editor loads but I cannot type" on a self-hosted build,
check the license before anything else.

## Free trial and the Tiny Account

Premium plugins need a commercial or trial license. To obtain one:

1. Start a trial or subscribe via <https://www.tiny.cloud/>.
2. Retrieve the **API key** (Cloud tab) or **license key** (Self-hosted tab) from
   the Tiny Account. These are **two different keys** and a trial issues both.
3. For self-hosted premium, install `tinymce-premium` from npm (see
   `installation.md`) — it includes `licensekeymanager`, which commercial keys
   require.

### The self-hosted trial

**A trial does not have to mean cloud.** This path is routinely missed, and it is
the only way an integrator with an on-premises requirement can evaluate premium
features at all — do not push someone to the CDN when their constraint is that
they cannot use it.

```bash
npm install tinymce@^8 tinymce-premium@^8
```

```js
tinymce.init({
  selector: 'textarea',
  license_key: 'your-trial-license-key',   // Self-hosted tab of the Customer Portal
  online_license_services_opt_in: true,    // opt in to cloud-backed premium services
  plugins: [ /* ... */ ],
});
```

- **`online_license_services_opt_in`** is the option that makes the
  service-backed premium plugins work during a self-hosted trial. Without it the
  editor is fully licensed and operational, but Spell Checker, Link Checker,
  Enhanced Media Embed, Export to PDF/Word, Import from Word, Enhanced Image
  Editing, and TinyMCE AI have no service, and the console says so per plugin
  (for example *You need to specify the linkchecker_service_url setting*, *The
  Export to PDF plugin requires the exportpdf_service_url to be configured*, *No
  service URL provided in "tinymceai_service_url" option*). That symptom reads
  as "premium is broken" and is really one missing boolean. The opt-in applies
  to trial keys only: with a commercial key, set each plugin's service URL, for
  TinyMCE AI `tinymceai_service_url: 'https://tinymceai.api.tiny.cloud'` (see
  `tinymceai.md`).
- It opens an outbound connection to `*.api.tiny.cloud`. Say so — an air-gapped
  or proxied environment needs that allowed, and some users will want it off.
  Every other premium plugin works with no cloud connection at all.
- **Trial license keys require a secure context** — HTTPS or `localhost`. A trial
  key served over plain HTTP on a LAN address fails key validation, which
  presents as an unlicensed editor.
- TinyMCE AI still needs its `tinymceai_token_provider` on top of the opt-in.
- Self-hosted trials are for **new customers only**.

> How an integrator **stores** the key is their decision — out of scope. We only
> help obtain and wire it. Note that an API key in a CDN URL is public by design
> and is domain-restricted rather than secret; a self-hosted `license_key` is not
> public and should not be committed casually.

## Premium plugins

The full catalogue — identifiers, toolbar ids, required config, and what each one
is actually for — is in **`premium-plugins.md`**. Licensing decides *whether* a
user can have them; that file decides *which* ones they should have.

**Is a given plugin premium?** Open source plugins ship inside the `tinymce`
package; premium plugins ship in `tinymce-premium`. The doc pages do not state a
plan; see the pricing page.

## Plans

Plans are tiered (essential / professional, plus custom enterprise plans) and the
mapping changes. **Do not assert which tier includes what from memory** — route to
https://www.tiny.cloud/pricing. Six plugins are **paid add-ons** that may sit
outside a plan, and their doc pages say so: Export to PDF, Export to Word,
Import from Word, Math, Revision History and Suggested Edits.

How to handle an unknown plan without stalling the setup is covered in
`premium-plugins.md` — short version: configure the best fit, say plainly that a
plugin which fails to load is a plan question, and never substitute a lesser
plugin silently.

## Cloud vs self-hosted premium services

Several premium features are backed by **server-side services** (spell checking,
document conversion for import/export, AI). These can
run against Tiny-hosted endpoints or be self-hosted as containers, and the choice
affects credentials and configuration. Some also carry **service license keys**
distinct from the editor license key. Route to the current docs rather than
quoting deployment details — these are the pages (append `index.md` for
markdown):

| On-premises service | Used by | Start at |
|---|---|---|
| Overview of the server-side services | — | `https://www.tiny.cloud/docs/tinymce/latest/bundle-intro-setup/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Spelling | `tinymcespellchecker` | `https://www.tiny.cloud/docs/tinymce/latest/individual-spelling-container/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Hyperlinking | `linkchecker`, `mediaembed` | `https://www.tiny.cloud/docs/tinymce/latest/individual-hyperlinking-container/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Image Proxy | `editimage` | `https://www.tiny.cloud/docs/tinymce/latest/individual-image-proxy-container/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Export to PDF | `exportpdf` | `https://www.tiny.cloud/docs/tinymce/latest/individual-export-to-pdf-on-premises/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Import from Word, Export to Word | `importword`, `exportword` | `https://www.tiny.cloud/docs/tinymce/latest/individual-import-from-word-and-export-to-word-on-premises/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| TinyMCE AI | `tinymceai` | `https://www.tiny.cloud/docs/tinymce/latest/tinymceai-on-premises/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Service license keys | the Docker-based services | `https://www.tiny.cloud/docs/tinymce/latest/service-license-keys/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
| Configuration and troubleshooting | all of them | `https://www.tiny.cloud/docs/tinymce/latest/configure-required-services/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`, `https://www.tiny.cloud/docs/tinymce/latest/troubleshoot-server/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce` |
