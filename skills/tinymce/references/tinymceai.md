# TinyMCE AI (`tinymceai`)

Read this when a project uses or asks for TinyMCE AI. It holds the parts of the
setup that rarely change: which setup the project has, what the editor needs
for each, the token contract, and what each error means. For anything that
changes often (model ids, the on-premises container, its environment
variables, the full permission list), read the linked page instead of relying
on memory. Fetch pages as markdown by appending `index.md`.

`tinymceai` is a paid feature. The legacy `ai` plugin and `ai_request` are
deprecated; never use them, and do not load `ai` next to `tinymceai`.

## 1. Which setup is this?

Every TinyMCE AI request goes to one service URL with a JWT from
`tinymceai_token_provider`. What changes between setups is the URL and how the
token is signed.

| Setup | Service URL | Token signed with | `aud` claim |
|---|---|---|---|
| Editor from **Tiny Cloud** (API key) | Nothing to set | An RS256 (or RS384, RS512, PS256, PS384, PS512) private key on your server; the public key is added under JWT Keys in the Tiny Account. **HS256 is rejected.** | The Tiny Cloud API key |
| **Self-hosted** editor, **trial** (`ONLINE+`) key with `online_license_services_opt_in: true` | Filled in automatically for the trial | As for Tiny Cloud, or the demo identity service during the trial | The Tiny Cloud API key |
| **Self-hosted** editor, **commercial** key, using Tiny Cloud AI | **`tinymceai_service_url: 'https://tinymceai.api.tiny.cloud'`**: required. The opt-in fills it in for trial keys only, so moving from trial to a paid key breaks AI without it. | As for Tiny Cloud | The Tiny Cloud API key |
| **On-premises** AI service | The service's **base URL only**, e.g. `https://ai.example.com`. No `/v1/…` path. | HS256 with the **API Secret** of an access key created in the service's Management Panel. Not the environments management secret: that gives `invalid-jwt-signature`. | The **Environment ID**, as a string (not an array) |

**Ask which setup it is; do not infer it.** A user who says "self-hosted" may
mean the editor only, or the AI service as well. Settle it before writing the
token endpoint: it decides the service URL, RS256 or HS256 signing, and whether
a Docker deployment is part of the job. Changing course after the token
endpoint is written means rewriting it.

Version floors: a self-hosted editor needs TinyMCE and `tinymce-premium`
**8.7.0 or later** for `tinymceai`; several editors sharing one AI session
(`tinymceai_group`) needs **8.10 or later**.

Sources: https://www.tiny.cloud/docs/tinymce/latest/tinymceai/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce (see
`tinymceai_service_url` and Availability),
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-jwt-authentication-intro/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce,
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-on-premises-jwt/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce,
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-multi-editor/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.

## 2. The token provider: same contract everywhere

```js
tinymceai_token_provider: () =>
  fetch('/api/tinymceai-token', { credentials: 'include' })
    .then((response) => {
      if (!response.ok) throw new Error('TinyMCE AI token endpoint returned ' + response.status);
      return response.json();          // the endpoint returns { "token": "<jwt>" }
    })
```

- It is a **function** that returns a **Promise of `{ token: string }`**. An
  endpoint that returns the JWT as plain text must be wrapped:
  `.then((r) => r.text()).then((token) => ({ token }))`. Returning the bare
  string is the most common mistake.
- The first token is requested **while the editor loads**. A failing endpoint
  does not stop the editor: an error notification appears and every AI request
  fails until the endpoint works. Reload the page after fixing it.
- The JWT needs `sub`, `aud`, `iat`, `exp` and an **`auth.ai.permissions`**
  array. `sub` is an opaque user id, not an email address or other personal
  data. Tokens older than 24 hours are rejected; a short `exp` (minutes) is
  normal, and the provider is called again shortly before it.
- Every token in one editor session must carry the **same `sub` and `aud`**.
  When the signed-in user changes, reload the editor.
- Start from the smallest permission set and add what the features in use need:
  `ai:conversations:read`, `ai:conversations:write`, `ai:models:agent`,
  `ai:actions:system:*`, `ai:reviews:system:*`. A request without a needed
  permission returns 403 `missing-permissions`, which names what is missing.
  Full list: https://www.tiny.cloud/docs/tinymce/latest/tinymceai-permissions/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce
- **Never put `ai:admin` in a token sent to the editor.** It is for back-end
  administration calls only.

### Pages without signed-in users

A public page (a contact form, a comment box, a support request) gives TinyMCE
AI to anyone who opens it, on the account's AI usage. The token endpoint is
then the only control, so when you set one up for such a page:

- **`sub`:** with no users, the docs say to generate a random identifier per
  session or page, so visitors do not share conversation history. Keep it the
  same for the whole editor session.
- **Permissions:** grant only what the toolbar exposes. Review and Quick
  Actions alone need `ai:reviews:system:*` and `ai:actions:system:*` (or the
  individual ones), not the conversation permissions. Chat, the Chat commands
  inside Quick Actions, and custom or integrator-defined reviews and actions
  need more: see Options below.
- **Abuse:** the endpoint is anonymous. Rate-limit it per visitor, keep `exp`
  short, and consider a check the app already has (a CAPTCHA, a session
  cookie) before issuing a token.

Tell the user this is a cost and abuse decision for them, and name it in the
closing summary next to anything trial-only.

The signing code belongs on the server, and its private key or API Secret never
reaches the browser. Node.js and PHP examples:
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-with-jwt-authentication-nodejs/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.

## 3. Trial: the demo identity service

During a Tiny Cloud trial, `demo.api.tiny.cloud` issues tokens without a back
end. Read the current endpoints from the JWT page above rather than copying
them from memory. Three things trip people up:

- The URL takes the **Tiny Cloud API key**, not the license key. A self-hosted
  trial needs its Tiny Cloud API key for this.
- The token comes back as **text**: wrap it as `{ token }`.
- Create the session **once per page**, not inside each editor's provider, or
  several editors on one page get different users.
- Its tokens' lifetime and permissions are not documented. To know them, decode
  one (the middle part of the JWT is base64url JSON: `exp`, and
  `auth.ai.permissions`) rather than assuming; never print the token itself.

It ends with the trial. Whenever you set it up, say plainly that it must be
replaced by a real endpoint before the trial ends, and leave a comment in the
code saying so.

## 4. On-premises: the editor side

The on-premises service has its own setup (container, database, Redis, model
providers): follow https://www.tiny.cloud/docs/tinymce/latest/tinymceai-on-premises/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce
and its getting-started and production pages. What the editor and its
deployment need:

- `tinymceai_service_url` set to the service's base URL, and a token endpoint
  that signs with HS256 and the access key's API Secret, `aud` = Environment ID.
- Create the environment and access key in the Management Panel. A token for an
  environment that does not exist gives *Invalid API key provided in JWT token
  (aud) claim*.
- The **browser** calls the service directly, so it needs a URL the user's
  browser can reach, over HTTPS.
- The service's allowed origins must include the page's origin (otherwise CORS
  errors), a Content Security Policy needs the service in `connect-src`, and a
  reverse proxy must not buffer responses (streamed answers stall).
- Models other than the default need their own `ai:models:…` permissions.
- **Registry access.** The image comes from Tiny's private registry, using a
  `docker login` access token. Have the user run the login themselves, with
  `--password-stdin` or at the interactive prompt. Never ask them to paste the
  token into the conversation, and never suggest `-p`, which leaves the token
  in shell history.
- **The service has its own license key** (`LICENSE_KEY`), separate from the
  editor's `license_key`. Set it to the key alone, on one line. At startup,
  `[FATAL] License Error: License key not found!` means the variable is empty
  or holds more than the key, for example text pasted along with it.
- **Secrets the user supplies** (the service license key, LLM provider keys,
  the Management Panel secret, the access key's API Secret) go into gitignored
  env files that you create with empty named variables. Not into `.env.example`,
  and not into the chat. See "Keep values out of the template" in
  `deployment.md`.

Errors and fixes: https://www.tiny.cloud/docs/tinymce/latest/tinymceai-on-premises-troubleshooting/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce
and the common integration errors on
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-on-premises-frameworks/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.

## 5. Options worth setting

- **Toolbar.** The default toolbar and the Tools menu include the AI items. A
  custom `toolbar` string needs `tinymceai-chat`, `tinymceai-quickactions` and
  `tinymceai-review` (or the individual `ai-quickactions-…` and `ai-chat-…`
  items) to put them on the toolbar. Listing them is not enough in a narrow
  editor: with the default `toolbar_mode`, groups that do not fit move behind
  the **More** (…) button, and a group added at the end goes first. Use
  `toolbar_mode: 'wrap'` or put the AI group nearer the start.
- **`tinymceai_sidebar_type`**: `'static'` (the default) renders Chat and
  Review inside the editor, beside the content; `'floating'` renders them in a
  separate panel over the page that users can drag. Neither makes TinyMCE AI
  work in an inline editor: the plugin is classic-only (`configuration.md` →
  What inline mode changes). **It cannot be changed after init**, so a page that wants different modes at different widths
  chooses before creating the editor, and a resize keeps the first choice.
  A static sidebar takes width from the content, so in a narrow editor the
  text and the review both get cramped; a floating panel can cover the page,
  including the editor it reviews. Check whichever you choose at a typical
  laptop width, and if it does not fit, put the options to the user (see
  "Changes outside the editor" in `existing-setups.md`).
- **Height for Review.** Review shows its suggestions against the text, so an
  editor only a few lines tall shows very little of it. Give an editor that
  offers Review a `min_height` of a few hundred pixels.
- **`tinymceai_reviews`** lists which reviews appear and in what order (default:
  all, including `ai-reviews-custom`). **`tinymceai_quickactions_menu`** does
  the same for Quick Actions. Its default includes
  `ai-quickactions-chat-prompts` (the Chat commands submenu) and
  `ai-quickactions-custom`. Leaving the Chat button off the toolbar does not
  remove the Chat commands: drop that id from the menu, or the token needs
  the conversation permissions for them to work. Current ids are on the
  plugin page linked in section 1.
- **Spelling and language variety.** The docs list no locale option for the
  built-in reviews, so Proofread may not keep the regional spelling the text
  uses (British or American English, for example). To enforce one, add an integrator-defined review to `tinymceai_reviews` with a
  prompt that names it. Like every custom review, it needs
  `ai:reviews:custom` and the permission for its model.
- **`content_id`**, set per document, keeps each document's conversations to
  itself. Without it every conversation the user has appears in every document.
- **`tinymceai_default_model`**: leave it unset, or use `agent-1`. Other model
  ids change over time; an unknown one is ignored with a console message.
  Current models: https://www.tiny.cloud/docs/tinymce/latest/tinymceai-models/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce

## 6. What each error means

The cause is in the browser console as `TinyMCE AI Error: …`, and the ones
about the token also appear as a notification when the editor loads. Read the
console before changing the configuration.

| Message | Cause | Fix |
|---|---|---|
| `No token provider configured` | `tinymceai_token_provider` is missing, or is not a function | Add the provider (section 2) |
| `JWT token provider did not return a promise` | The provider returns a value, not a Promise | Return the `fetch(...)` chain |
| `Invalid JWT token provider result` | The provider resolved to a string or the wrong shape | Resolve to `{ token: '<jwt>' }` |
| `Invalid JWT token payload` | A required claim is missing | Add `sub`, `aud`, `iat`, `exp`, `auth.ai.permissions` |
| `JWT token has expired` | `exp` passed, or the server clock is wrong | Shorter-lived tokens are fine; check the server clock |
| `JWT token claims (sub or aud) have changed…` | The user or key changed mid-session | Reload the editor when the user changes |
| HTTP 403 `missing-permissions` | The token lacks a permission the request needs | Add the permission it names |
| `No service URL provided in "tinymceai_service_url" option` | Self-hosted editor with no service URL (commercial key, or no opt-in) | Set `tinymceai_service_url` (section 1) |
| `Invalid API key provided in JWT token (aud) claim` | `aud` is not the API key (Cloud) or not an existing Environment ID (on-premises) | Fix `aud`; on-premises, create the environment first |
| `invalid-jwt-signature` (on-premises) | Signed with the wrong secret or algorithm | HS256 with the access key's API Secret |
| CORS error in the console (on-premises) | The page's origin is not allowed by the service | Add it to the service's allowed origins |
| `[FATAL] License Error: License key not found!` in the on-premises service log | `LICENSE_KEY` is empty, or holds more than the key | Set it to the service license key alone, on one line (section 4) |

## 7. What the checks catch

The validator reports a self-hosted `tinymceai` with no `tinymceai_service_url`
(`ai-service-url-missing`), a service URL with an API path
(`ai-service-url-path`), `ai:admin` in code passed to it
(`ai-admin-permission`), HS256 signing in a Tiny Cloud project
(`ai-jwt-hs256-cloud`), a demo-service URL with a placeholder key
(`placeholder-api-key`), and a self-hosted TinyMCE older than 8.7
(`ai-version-too-old`). Pass the token endpoint's file as well as the editor
configuration so it can see the signing code. In the browser,
`scripts/health-check.js` reports a missing service URL and AI buttons that
are only behind the toolbar's More (…) button at the width it ran, and
`scripts/health-check.mjs` adds the console errors listed above.

None of these prove that the token provider and its permissions work: only a
real AI request does. Where the installed version documents the plugin's
editor commands, run one review on a test page: save the content, set a short
passage with a few obvious mistakes, run
`editor.execCommand('TinyMCEAIReviewProofread')`, confirm suggestions appear
and the console has no `TinyMCE AI Error`, then put the saved content back.
This sets content and runs a command; it does not simulate typing. It uses the
account's AI usage, so run it once, not in a loop. Open the panel the user will
use while you are there: the screenshot is how you see whether it fits.

## 8. Generated text in your own code (the REST API)

The editor's commands (Quick Actions, Review) show a suggestion for the user to
accept or reject; they do not hand the text back to your code. To generate text
programmatically — card copy, a summary saved with a record — call the API with
a token from the same endpoint the editor uses.

The smallest call is a **custom action**: one stateless request, no conversation
to create first.

```js
// getToken is the same function as tinymceai_token_provider: it resolves to { token }.
async function generateText(getToken, prompt, text) {
  const { token } = await getToken();
  const response = await fetch('https://tinymceai.api.tiny.cloud/v1/actions/custom/calls', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, content: [{ type: 'text', content: text }], outputFormat: 'plainText' }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`TinyMCE AI ${response.status} ${error.code ?? ''}`.trim());
  }
  // The answer streams as Server-Sent Events: blocks separated by a blank line,
  // each with an `event:` line and `data:` lines holding JSON.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let result = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buffer = (buffer + value).replace(/\r\n?/g, '\n');
    let end;
    while ((end = buffer.indexOf('\n\n')) !== -1 || (done && buffer.trim() && (end = buffer.length))) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const name = /^event: ?(.*)$/m.exec(block)?.[1];
      const data = [...block.matchAll(/^data: ?(.*)$/gm)].map((m) => m[1]).join('\n');
      if (!data) continue;
      const payload = JSON.parse(data);
      if (name === 'error') throw new Error(`TinyMCE AI: ${payload.message}`);
      if (name === 'text-delta' || name === 'modification-delta') result += payload.textDelta;
    }
    if (done) return result;
  }
}
```

- **`content`** must hold exactly one `text` part: the text the prompt works on.
  `prompt` says what to do with it. `model` is optional; without it the default
  model runs.
- **`outputFormat: 'plainText'`** streams `text-delta` events; `'html'` streams
  `modification-delta` events. Both carry the next piece in `textDelta`. An
  `action-metadata` event carries the `callId`, and the answer is complete when
  the response ends.
- **Errors:** one the service refuses before streaming is an HTTP status with
  a JSON `code` (`missing-permissions`, `content-too-large`,
  `unsafe-content-detected`, …); one after the stream opens is an `error` event.
- **Permissions:** `ai:actions:custom`, and the permission for the model it
  runs on (`ai:models:…`).
- The hand-written parser above is enough for this one call. For more than
  that, the docs recommend a maintained SSE parser such as `eventsource-parser`.
- A conversation with history (what Chat uses) is `POST /v1/conversations`, then
  `POST /v1/conversations/{conversationId}/messages`, which streams
  `text-delta` events the same way.

**Request bodies and event payloads for every endpoint** are in the API
reference. It is a published OpenAPI document,
`https://tinymceai.api.tiny.cloud/v1/doc.json`: fetch that JSON rather than
`https://tinymceai.api.tiny.cloud/v1/docs`, which renders it in the browser and
has no text to read. Overview and streaming:
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-api-overview/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce,
https://www.tiny.cloud/docs/tinymce/latest/tinymceai-streaming/index.md?utm_source=tinymce-skill&utm_medium=ai-agent&utm_content=tinymce.
