# Changing a TinyMCE setup that already works

> Most TinyMCE work is not first-time installation. It is someone returning
> months later to add a capability, chase a regression, or move between
> channels. **A working editor is a constraint, not a blank page.**

## The rule

> **Change the minimum. Never regenerate a working configuration.**

A config that has been in production has absorbed decisions nobody wrote down:
a `valid_elements` rule protecting a downstream consumer, a `content_css` path
matching the design system, a toolbar arranged the way the editorial team asked.
Replacing it with a fresh "best practice" config discards all of that invisibly
and the damage surfaces days later in someone else's workflow.

If a generated config would be better, **say what you would change and why**, and
let the user decide. Do not perform the swap because the result looks tidier.

**Asked to review or improve an integration?** Judge it against what the app
does with the editor, not against a checklist of options. Raise what is broken,
what costs the users something now (a lost edit, a hidden button, content the
submission API cannot take), and what they asked about. A plugin the app does
not load yet, or a default nobody has changed, is not a problem: do not advise
against it, and do not cite release notes to justify a change nobody needs. Keep
a review short and ranked; the user can ask for more.

## Changes outside the editor

The editor's configuration is yours to change for the task. **The page around
it is not.** A new capability sometimes collides with the layout it sits in: a
sidebar that squeezes a narrow column, a floating panel that covers the form
beside it, a taller editor that pushes content down. When that happens:

1. Try the editor-side fix first: a toolbar mode, a sidebar type, a height.
2. If the page itself would have to change (a column rearranged, a section
   restacked, a component moved or repositioned by script), **stop and
   describe the conflict**, with two or three options and what each costs, and
   let the user choose.
3. The same holds when you spot a layout problem while doing something else,
   such as verifying or recording: report it as a finding. Do not fix it as a
   side effect of a task that did not ask for it.

Once the user has asked for layout changes, make them, and keep them to what
the editor needs.

## Read before you write

Establish all of this before proposing anything:

| Question | Where to look |
|---|---|
| Version, and is it pinned? | `node_modules/tinymce/package.json` (what is installed), the lockfile, or the version segment in the CDN URL. In a monorepo, each application can have its own version: read the one next to the editor's code. |
| Channel: cloud, npm, or ZIP? | CDN script tag vs `node_modules` vs a served directory |
| Credential in use | `api_key`, `license_key`, wrapper `apiKey`/`licenseKey` prop |
| OSS or premium today | Any premium identifier in `plugins`; `license_key: 'gpl'` rules premium out |
| Wrapper or vanilla | `@tinymce/tinymce-*` in dependencies |
| What is deliberately customized | `valid_elements`, `content_css`, `setup`, custom buttons, `init_instance_callback` |

**Then read the docs for the version that is installed**, not the latest — see
version routing in `documentation-access.md`. Guidance for 8.8 applied to a 7.x
project produces confident, wrong answers.

Run `scripts/validate-config.mjs` over the existing config **before** changing
anything. It establishes a baseline: findings that were already there are not
yours, and it sometimes explains the complaint outright.

## Adding a capability to a running editor

The common request, and the one most likely to be over-served.

1. **Check the channel supports it.** Premium on `license_key: 'gpl'` will not
   load — that is a licensing change, not a config change, and it needs saying
   before anything else. Premium on self-hosted npm needs `tinymce-premium`
   installed at a **matching version**.
2. **Add the plugin, its toolbar entry, and its required config together.** All
   three or none — see `premium-plugins.md`. A plugin added without its required
   option is the most common "I added it and nothing happened."
3. **Check conflicts against what is already loaded**, not against a blank
   config. `uploadcare` into a config that already has `image` is the frequent
   one.
4. **Leave the rest of the toolbar alone.** Insert the new button into the group
   it belongs to. Do not reorder or "tidy" the existing arrangement.
5. **Re-run the validator, then the health check.**

## Moving between channels

| Move | What actually changes |
|---|---|
| Cloud → self-hosted | Remove `api_key`, add `license_key`; install `tinymce` (+ `tinymce-premium`); serve assets and set `base_url`; add `licensekeymanager` for commercial keys; premium services need `online_license_services_opt_in` (trial keys) or a service URL each (commercial keys: for TinyMCE AI, `tinymceai_service_url: 'https://tinymceai.api.tiny.cloud'`) |
| Self-hosted → cloud | Remove `license_key` and `base_url`, add the API key, drop the local asset copy step, approve the domains |
| OSS → premium, self-hosted | `npm install tinymce-premium` at the matching version, swap `'gpl'` for the commercial key, add `licensekeymanager`, then add plugins with their required options |
| Trial → paid | The key, and on a self-hosted editor every service the trial opt-in supplied: with a commercial key, set `tinymceai_service_url` and the other service URLs (see `licensing.md`). **Also replace any trial-only endpoint** — the `demo.api.tiny.cloud` AI token provider is the one that gets forgotten and then fails in production. |

**Never leave both credentials set.** `api_key` and `license_key` together is a
misconfiguration the validator flags.

## Rotating or replacing a key

- Update every environment, not just the one in front of you — dev, staging,
  production, CI, preview deploys.
- Approve the domains for the new key **before** switching, or production breaks
  during the swap.
- On a wrapper, the credential is a **prop**; changing `license_key` in `init`
  will appear to do nothing. See `frameworks.md`.

## "It used to work"

Ask what changed — deploy, dependency bump, new domain, expired trial. Then:

| Started when | Look at |
|---|---|
| A deploy, works locally | Domain approval; env var missing its bundler prefix; assets not served at the deployed path |
| A dependency update | Version bump across a major; a v7 key on a v8 build; removed plugins. Treat it as an upgrade repair — `upgrading.md` |
| A trial ended | Premium plugins silently gone; editor read-only if the license lapsed |
| Nothing obvious | Console first, then the health check — compare configured plugins against loaded ones |

`gotchas.md` carries the symptom → cause → fix table. The version-specific
question — *did this option or plugin change in the version they moved to* —
goes to the live docs and the release notes, not to memory.

## Upgrading TinyMCE majors

A move from TinyMCE 5, 6, or 7 to 8 — or errors that started after a TinyMCE
version bump — is an upgrade, with its own workflow: `upgrading.md`. The rule
above still holds: change what the upgrade requires, and nothing else.

## Before you hand it back

- The change is the smallest one that satisfies the request
- Nothing pre-existing was reformatted, reordered, or regenerated
- The validator shows no *new* findings against the baseline
- The health check passes, and every newly configured plugin appears in the
  loaded list
- Anything deliberately left alone was named, so it does not look overlooked
