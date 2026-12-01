# Getting it deployed

> The gap this file closes: **an editor that works on `localhost` and breaks in
> production.** A cloud key is bound to approved domains, so the most common
> post-setup failure happens at the moment the user stops watching. Cover this
> before declaring a setup finished.

## Say this before you finish

Three things, in one short block, every time a cloud key is involved:

1. **Approve the domains.** The key must list every origin the editor will run
   on — production, staging, preview URLs, and `localhost` for development. Tiny
   Account → Integrate → approved domains.
2. **Where the key lives** in this project (see the table below).
3. **What is still trial-only**, if anything — most often the AI token provider.

Skipping this is how a setup that verified cleanly becomes a support ticket a
week later.

## The API key is not a secret — say so accurately

The Tiny Cloud API key is **public by design**. It ships in the CDN URL, it is
visible in the network tab, and it is protected by **domain approval**, not by
secrecy. Do not tell users to hide it, and do not imply a leaked key is a breach.

What environment variables are actually for here: **keeping dev, staging, and
production on different keys**, and not hard-coding a value that has to change
per environment.

Two things that *are* sensitive and should not be committed casually:

- a self-hosted **`license_key`** (`T8LK:` / `GPL+T8LK:`),
- the key a token endpoint signs JWTs with: the **private key** (RS256) for
  Tiny Cloud services such as TinyMCE AI and Export to PDF, or the access key's
  **API Secret** (HS256) for an on-premises TinyMCE AI service. It belongs on the
  server, never in client code.

**A PEM private key in `.env` must be quoted.** A PEM key spans several lines.
dotenv-style loaders (Next.js, Vite and most Node tools) read an unquoted value
only up to the end of its first line, so the server gets just
`-----BEGIN PRIVATE KEY-----`. Signing then fails and the token endpoint errors
(Node: `error:1E08010C:DECODER routines::unsupported`), which looks like a broken
service. Wrap the whole value in double quotes, or keep it on one line with `\n`
escapes and convert them when reading. Before debugging the service, check that
the server parses it: `crypto.createPrivateKey(process.env.MY_KEY)` must not throw.

```js
// One-line form: TINYMCE_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----"
import { createPrivateKey } from 'node:crypto';
const privateKey = createPrivateKey(process.env.TINYMCE_JWT_PRIVATE_KEY.replace(/\\n/g, '\n'));
```

## Where the key goes, per build tool

Client-side bundlers only expose variables carrying their prefix. A missing
prefix yields `undefined` at runtime and an unkeyed editor — with no build error.

| Tool | `.env` name | Read it as |
|---|---|---|
| Vite | `VITE_TINYMCE_API_KEY` | `import.meta.env.VITE_TINYMCE_API_KEY` |
| Next.js | `NEXT_PUBLIC_TINYMCE_API_KEY` | `process.env.NEXT_PUBLIC_TINYMCE_API_KEY` |
| Create React App | `REACT_APP_TINYMCE_API_KEY` | `process.env.REACT_APP_TINYMCE_API_KEY` |
| Nuxt | `NUXT_PUBLIC_TINYMCE_API_KEY` | `useRuntimeConfig().public.tinymceApiKey` |
| SvelteKit | `PUBLIC_TINYMCE_API_KEY` | `import { PUBLIC_TINYMCE_API_KEY } from '$env/static/public'` |
| Angular CLI | — | `src/environments/environment.ts` + `environment.prod.ts` |
| Plain HTML, no build step | — | the key sits in the CDN script URL; swap per environment at deploy |

```jsx
<Editor apiKey={import.meta.env.VITE_TINYMCE_API_KEY} init={{ /* ... */ }} />
```

Prefixed client variables are inlined when the bundle is built or the dev server
starts. After setting or changing the key, **restart the dev server or rebuild**;
a running app keeps the old value, or none.

Add the variable to `.env.example` (or the project's equivalent) as well as
`.env`, so the next person knows it is required. Check whether `.env` is already
gitignored rather than assuming.

**Keep values out of the template, and out of the conversation.** `.env.example`
is committed, so leave its values empty. When the user has to supply a
credential, create the gitignored file yourself (for Vite, `.env.local`) with
the variable names and empty values, and tell them to type the values there.
One obvious place stops keys landing in the committed template, and it keeps
them out of the chat transcript, logs and shell history. Never ask the user to
paste a license key, private key or secret into the conversation. To confirm a
value is set, check that it is non-empty, or check its length or prefix,
without printing it.

## Self-hosted: serve the assets

A self-hosted build needs skins, icons, plugin files, and content CSS reachable
at runtime. Local dev often works by accident and production 404s.

- Copy `node_modules/tinymce` (and `node_modules/tinymce-premium` where used)
  into a served directory as a **build step**, not by hand — a manual copy is a
  step someone forgets on the next deploy.
- **After any change to the `tinymce` version, run the copy step again.**
  `npm install tinymce@<version>` and `pnpm add` do not run the project's own
  `postinstall`, so a copy made there keeps the old version while the build and
  type check pass. Run the copy before every dev server start and every build
  as well, and check `tinymce.majorVersion` in the browser. The validator
  reports a served copy that does not match (`failure-modes.md` →
  `stale-self-hosted-copy`).
- **Chain the copy into the `dev` and `build` scripts themselves**, for example
  `"dev": "node copy-tinymce.mjs && vite"`, rather than relying only on
  `predev` and `prebuild` hooks. Not every package manager runs those hooks for
  a user script: pnpm 8 skipped them in testing, while pnpm 9 and 10 and npm
  ran them. A skipped hook raises no error; the copy just never happens.
- Set `base_url` to where those files are actually served from in each
  environment.
- Confirm the deployed path really serves them: request
  `<base_url>/skins/ui/oxide/skin.css` and expect 200, not the SPA fallback
  page. A SPA catch-all route returning `index.html` with a 200 is the classic
  false pass here. Check the `Content-Type` as well as the status: a dev server
  that was already running when the files were first copied can keep answering
  some of them with its HTML fallback (seen with Vite for a premium plugin
  copied into `public/`). Restart the dev server after the first copy, and
  request one premium plugin file too, for example
  `<base_url>/plugins/tinymceai/plugin.min.js`, expecting `text/javascript`.

## Hybrid: self-hosted editor, premium plugins from Tiny Cloud

A hybrid deployment self-hosts TinyMCE and loads the premium plugins from Tiny
Cloud. It is a supported setup, not a mix-up of the two channels, and the
validator reports it as `hybrid-deployment`.

Load the self-hosted editor first, then the Tiny Cloud plugins script with the
API key in its URL:

```html
<script src="/tinymce/tinymce.min.js"></script>
<script src="https://cdn.tiny.cloud/1/<api-key>/tinymce/8/plugins.min.js" referrerpolicy="origin" crossorigin="anonymous"></script>
```

- **`plugins.min.js` loads every premium plugin the API key is entitled to.**
  `cloud-plugins.min.js?<plugin>&<plugin>` loads only the ones named, and
  `plugins.min.js?<plugin>=sdk` leaves out a plugin the project self-hosts. See
  https://www.tiny.cloud/docs/tinymce/latest/editor-plugin-version/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.
- **Name the premium plugins in `plugins` as usual.** The API key goes only in
  the script URL — not in `api_key`, and not in a wrapper's `apiKey` prop, which
  would load the editor itself from Tiny Cloud.
- **Set `license_key` as for any self-hosted editor.** The license-key
  documentation lists hybrid deployments as needing both keys: the API key for
  the Tiny Cloud plugins, the license key for the self-hosted editor. Ask the
  user which key applies. If they do not have it yet, say that it is the one
  thing missing; do not add code that stops the editor from loading without it.
- **Approve the domains** for the API key, as for any Tiny Cloud key.
- **In a bundled application,** TinyMCE must be loaded before the plugins script
  runs; the documentation shows only the script-tag form above. Confirm in the
  browser that every premium plugin is in `Object.keys(editor.plugins)`.

Sources: https://www.tiny.cloud/docs/tinymce/latest/features-only/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce and
https://www.tiny.cloud/docs/tinymce/latest/license-key/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.

## TinyMCE AI: trial vs production

The demo identity service at `demo.api.tiny.cloud` exists **for trials**. It
needs no back end and is not a production authentication mechanism. Going to
production means a server endpoint that signs a JWT and a
`tinymceai_token_provider` that calls it. `tinymceai.md` has the token
contract, the signing algorithm and claims for Tiny Cloud and on-premises, and
the service URL a self-hosted editor needs.

Whenever you ship the trial provider, **say plainly that it must be replaced**,
and leave the comment in the code. An unflagged demo endpoint in production is a
failure that surfaces to end users, not to the developer who set it up.

## Content Security Policy

CSP-restricted apps need the editor's origins allowed. Get the current
directives from the CSP guide rather than guessing, but know what to ask about:

- the **CDN origin** for cloud builds,
- **`*.api.tiny.cloud`** wherever cloud-backed premium services are used —
  including self-hosted builds with `online_license_services_opt_in: true`,
- the editor's **inline styles**,
- `blob:` / `data:` where image handling needs it.

If the network sits behind a forward proxy or firewall, `*.api.tiny.cloud` needs
outbound HTTPS.

## Before you call it done

- [ ] Every deployment origin is approved for the key — including staging and
      preview URLs
- [ ] The key is read from the environment, with the right prefix for the bundler
- [ ] `.env.example` documents the variable
- [ ] Self-hosted: assets are copied by a build step and `base_url` resolves in
      each environment
- [ ] Any trial-only endpoint is flagged in the code and named to the user
- [ ] TinyMCE AI on a page without sign-in: the token endpoint is rate-limited
      and grants only what the toolbar exposes (`tinymceai.md`, section 2)
- [ ] CSP and firewall allowances raised where relevant
- [ ] The config passes `scripts/validate-config.mjs`
- [ ] The running editor passes the health check in `SKILL.md`

## Next steps to hand over

Close with two or three links that match what was actually configured — use
`https://www.tiny.cloud/docs/tinymce/latest/<plugin-name>/` — plus the note that
AI-optimized documentation is available at
`https://www.tiny.cloud/docs/llms.txt?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce`, and that connecting the documentation MCP
server keeps future work current. Generic link dumps are noise; two relevant
links are not.
