/**
 * TinyMCE runtime health check.
 *
 * Paste into the browser console on a page where the editor should be running,
 * or evaluate it through a browser MCP (Playwright / Chrome DevTools). Returns a
 * structured report; also logs a readable summary. It only reads: it changes no
 * content, option, or editor state, and makes no network requests.
 *
 * Answers the questions a screenshot cannot: is it read-only, did every
 * configured plugin actually load, and is the license healthy. It checks every
 * editor on the page, and runs on TinyMCE 5 to 8, so the same report can be taken
 * before and after an upgrade and compared plugin by plugin.
 *
 * Content check: set `window.TINYMCE_EXPECTED_CONTENT` first (an HTML string for the
 * first editor, or `{ editorId: html }`) and each editor's `getContent()` is compared
 * with it by text and structure — headings, lists and their nesting, links, images,
 * tables, formatting, alignment. Use it after converting content from another editor
 * (the old editor's own rendering is the expected HTML) and after an upgrade (the
 * content saved before it). Markup TinyMCE normalizes (`<b>` → `<strong>`, `&nbsp;`,
 * whitespace) is not counted as a difference.
 */
(() => {
  const report = { ok: false, checks: {}, editors: [], problems: [], notes: [] };
  const fail = (m) => report.problems.push(m);
  const note = (m) => report.notes.push(m);
  const summary = () => {
    const lines = [
      '  version'.padEnd(26) + report.checks.version,
      '  editors'.padEnd(26) + report.checks.editorCount,
    ];
    for (const e of report.editors) {
      lines.push('  [' + e.id + '] mode ' + e.mode + ', plugins ' + e.pluginsLoaded.length + ' loaded'
        + (e.pluginsMissing.length ? ', missing: ' + e.pluginsMissing.join(', ') : '')
        + ', toolbar buttons ' + e.toolbarButtons.length
        + (e.toolbarHidden === null ? ' (behind More: not measured on this version)'
          : e.toolbarHidden && e.toolbarHidden.length ? ' (' + e.toolbarHidden.length + ' only behind More)' : '')
        + ', credential ' + e.credential);
    }
    console.log(
      'TinyMCE health check: ' + (report.ok ? 'PASS' : 'FAIL') + '\n' + lines.join('\n')
      + (report.problems.length ? '\nProblems:\n- ' + report.problems.join('\n- ') : '')
      + (report.notes.length ? '\nNotes:\n- ' + report.notes.join('\n- ') : '')
    );
  };

  if (typeof tinymce === 'undefined') {
    fail('`tinymce` is not defined — the script did not load. Check the CDN URL or the self-hosted path.');
    console.error('TinyMCE health check: FAILED\n- ' + report.problems.join('\n- '));
    return report;
  }

  // The full running version, for example 8.10.1. During an upgrade, compare it with
  // the version the project installs: an older one means a stale copy is being served.
  report.checks.version = tinymce.majorVersion + '.' + tinymce.minorVersion;

  // `tinymce.get()` with no argument returns every editor on 5.x to 8.x;
  // `tinymce.editors` was removed in 6.0, so it is only a fallback.
  const editors = (typeof tinymce.get === 'function' ? tinymce.get() : tinymce.editors) || [];
  report.checks.editorCount = editors.length;
  if (!editors.length) {
    fail('No editor instances. `tinymce.init()` did not resolve — check the `selector` matches an element that exists at init time.');
    console.error('TinyMCE health check: FAILED\n- ' + report.problems.join('\n- '));
    return report;
  }

  // Required options for the premium plugins that fail silently without them. Where a plugin
  // takes either of two options, either one satisfies it.
  const required = {
    tinymceai: ['tinymceai_token_provider'],
    tinycomments: ['tinycomments_mode'],
    revisionhistory: ['revisionhistory_fetch'],
    mergetags: ['mergetags_list'],
    advtemplate: ['advtemplate_list', 'advtemplate_templates'],
    uploadcare: ['uploadcare_public_key']
  };
  // Plugins only supported in classic (iframe) mode, as `classicOnly` in catalogue.json lists them.
  const classicOnly = ['fullscreen', 'fullpagehtml', 'tinymceai', 'suggestededits', 'revisionhistory', 'tinycomments'];

  // A short, stable fingerprint of the content, so a before-and-after comparison does
  // not need the content itself.
  const hash = (s) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  };

  // What the content says, independent of how it is serialized: its text and how many of
  // each structure it has. Two serializations of the same document give the same signature.
  const decode = (str) => str
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&');
  const signature = (html) => {
    html = String(html || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
    const count = (re) => (html.match(re) || []).length;
    const text = decode(html
      .replace(/<\/?(?:p|div|h[1-6]|li|ul|ol|blockquote|pre|table|thead|tbody|tfoot|tr|td|th|caption|br|hr|figure|figcaption|section|article)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')).replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    let depth = 0, nesting = 0;
    (html.match(/<\/?(?:ul|ol)\b/gi) || []).forEach((t) => { depth += t[1] === '/' ? -1 : 1; nesting = Math.max(nesting, depth); });
    const attr = (tag, name) => (html.match(new RegExp('<' + tag + '\\b[^>]*>', 'gi')) || [])
      .map((t) => (t.match(new RegExp('\\b' + name + '\\s*=\\s*(["\'])(.*?)\\1', 'i')) || [])[2]).filter(Boolean).map(decode);
    return {
      text: text,
      links: attr('a', 'href').sort(),
      images: attr('img', 'src').sort(),
      counts: {
        'level 1 headings': count(/<h1\b/gi), 'level 2 headings': count(/<h2\b/gi), 'level 3 headings': count(/<h3\b/gi),
        'level 4-6 headings': count(/<h[4-6]\b/gi), paragraphs: count(/<p\b/gi),
        'bulleted lists': count(/<ul\b/gi), 'numbered lists': count(/<ol\b/gi), 'list items': count(/<li\b/gi), 'list nesting depth': nesting,
        bold: count(/<(?:strong|b)\b/gi) + count(/font-weight:\s*(?:bold|[6-9]00)/gi), italic: count(/<(?:em|i)\b/gi) + count(/font-style:\s*italic/gi),
        underline: count(/<u\b/gi) + count(/text-decoration[^;"']*underline/gi), strikethrough: count(/<(?:s|strike|del)\b/gi) + count(/text-decoration[^;"']*line-through/gi),
        superscript: count(/<sup\b/gi), subscript: count(/<sub\b/gi), 'block quotes': count(/<blockquote\b/gi),
        'code blocks': count(/<pre\b/gi), tables: count(/<table\b/gi), 'table cells': count(/<t[dh]\b/gi), 'horizontal rules': count(/<hr\b/gi),
        'aligned blocks': count(/text-align:\s*(?:center|right|justify)|\balign-(?:center|right|justify)\b/gi),
        'coloured text': count(/(?:^|[\s;"'])(?:background-)?color\s*:/gi),
      },
    };
  };
  const missingFrom = (want, got) => { const left = got.slice(); return want.filter((x) => { const i = left.indexOf(x); if (i < 0) return true; left.splice(i, 1); return false; }); };
  const compareContent = (expectedHtml, actualHtml) => {
    const want = signature(expectedHtml), got = signature(actualHtml), out = [];
    if (want.text !== got.text) {
      let i = 0;
      while (i < want.text.length && want.text[i] === got.text[i]) i++;
      const around = (t) => '"' + (i > 30 ? '…' : '') + t.slice(Math.max(0, i - 30), i + 40) + (t.length > i + 40 ? '…' : '') + '"';
      out.push('text differs at character ' + i + ': expected ' + around(want.text) + ', editor has ' + around(got.text)
        + ' (' + want.text.length + ' vs ' + got.text.length + ' characters)');
    }
    for (const k of Object.keys(want.counts)) {
      if (want.counts[k] !== got.counts[k]) out.push(k + ': expected ' + want.counts[k] + ', editor has ' + got.counts[k]);
    }
    const lostLinks = missingFrom(want.links, got.links), lostImages = missingFrom(want.images, got.images);
    if (lostLinks.length) out.push('links missing: ' + lostLinks.slice(0, 5).join(', ') + (lostLinks.length > 5 ? ' and ' + (lostLinks.length - 5) + ' more' : ''));
    if (lostImages.length) out.push('images missing: ' + lostImages.slice(0, 5).join(', ') + (lostImages.length > 5 ? ' and ' + (lostImages.length - 5) + ' more' : ''));
    return out;
  };
  // The expected content, set by the page (or by health-check.mjs --expect-content) before this runs.
  const expected = typeof TINYMCE_EXPECTED_CONTENT !== 'undefined' ? TINYMCE_EXPECTED_CONTENT
    : (typeof window !== 'undefined' ? window.TINYMCE_EXPECTED_CONTENT : undefined);
  const expectedFor = (ed, index) => (expected == null ? undefined
    : typeof expected === 'string' ? (index === 0 ? expected : undefined) : expected[ed.id]);

  editors.forEach((ed, index) => {
    const many = editors.length > 1;
    const problem = (m) => fail((many ? '[' + ed.id + '] ' : '') + m);
    const e = { id: ed.id };
    report.editors.push(e);

    // Options come from `editor.options` on 6.x and later; `editor.settings` was removed
    // in 6.0 and is read only on 5.x.
    const legacy = ed.settings || {};
    const opt = (name) => (ed.options ? ed.options.get(name) : legacy[name]);
    const isSet = (name) => (ed.options ? ed.options.isSet(name) : legacy[name] !== undefined);

    e.initialized = !!ed.initialized;
    if (!ed.initialized) problem('Editor exists but has not finished initializing.');

    // Read-only is the signature of a licensing failure and looks fine in a screenshot.
    // TinyMCE 8 with no valid license sets both read-only mode and the `disabled` option.
    e.mode = ed.mode && ed.mode.get ? ed.mode.get() : 'unknown';
    e.disabled = ed.options && ed.options.get ? ed.options.get('disabled') === true : false;
    if (e.mode === 'readonly' && !isSet('readonly')) {
      problem('Editor is READ-ONLY' + (e.disabled ? ' and disabled' : '') + ' although the configuration does not ask for it. '
        + 'On TinyMCE 8 this is almost always licensing: a missing `license_key`, a key that is not a TinyMCE 8 key, '
        + 'or a commercial key without the `licensekeymanager` addon. The console names the cause.');
    } else if (e.mode === 'readonly') {
      note('[' + ed.id + '] is read-only because the configuration sets `readonly`.');
    }

    // Configured vs actually loaded — catches premium plugins that failed silently.
    const raw = opt('plugins');
    const configured = (Array.isArray(raw) ? raw : String(raw || '').split(/[\s,]+/)).filter(Boolean);
    e.pluginsConfigured = configured;
    e.pluginsLoaded = Object.keys(ed.plugins || {}).sort();
    e.pluginsMissing = configured.filter((p) => !e.pluginsLoaded.includes(p));
    // `licensekeymanager` registers as the editor's license key manager, not as an editor plugin,
    // so it never appears in `editor.plugins` even when it loaded. When it is needed and did not
    // load, TinyMCE disables the editor, which the read-only check above reports.
    if (e.pluginsMissing.includes('licensekeymanager')) {
      e.pluginsMissing = e.pluginsMissing.filter((p) => p !== 'licensekeymanager');
      e.licenseKeyManager = !!ed.licenseKeyManager;
    }
    if (e.pluginsMissing.length) {
      problem('Configured but NOT loaded: ' + e.pluginsMissing.join(', ')
        + ' — a missing required option, a plan that does not cover it, a self-hosted build without tinymce-premium, '
        + 'a plugin removed in this version, or a wrong identifier.');
    }

    // Tiny Cloud serves a stand-in (`isStub`) for a premium plugin the API key does not unlock: an
    // invalid key, a domain not approved for it, or a plan without that plugin. The stand-in
    // registers none of the plugin's options, so it is reported as that, not as missing options.
    e.pluginsStubbed = e.pluginsLoaded.filter((p) => !!(ed.plugins[p] && ed.plugins[p].isStub));
    if (e.pluginsStubbed.length) {
      problem('Stand-in only, the real plugin did not load: ' + e.pluginsStubbed.join(', ')
        + ' — Tiny Cloud serves a stand-in when the API key does not unlock a premium plugin: the key is not valid, '
        + 'this domain is not approved for it, or the plan does not include it. Check the console and the Tiny Account.');
    }

    e.missingRequiredOptions = [];
    for (const [plugin, options] of Object.entries(required)) {
      if (e.pluginsLoaded.includes(plugin) && !e.pluginsStubbed.includes(plugin) && !options.some(isSet)) e.missingRequiredOptions.push(plugin + ' → ' + options.join(' or '));
    }
    if (e.missingRequiredOptions.length) problem('Loaded without required option: ' + e.missingRequiredOptions.join('; '));

    // The toolbar as configured, by identifier: compare this first across an upgrade.
    const tbOpt = opt('toolbar');
    e.toolbarConfigured = isSet('toolbar') ? (Array.isArray(tbOpt) ? tbOpt.join(' | ') : tbOpt) : '(default)';

    // The buttons actually rendered, by their accessible label. Unlike the toolbar
    // option, this shows what the user sees, including buttons a removed plugin dropped.
    // One entry per button the user sees: a split button is one button, although TinyMCE 5–7
    // render it as a wrapper around two parts and TinyMCE 8 as a main button plus a chevron, and
    // the More (…) button is not one of the configured buttons.
    const container = typeof ed.getContainer === 'function' ? ed.getContainer() : null;
    const hasClass = (b, c) => !!(b.classList && b.classList.contains(c));
    const isMore = (b) => b.getAttribute('data-mce-name') === 'overflow-button'
      || /^(?:More\.\.\.|Reveal or hide additional toolbar items)$/.test(b.getAttribute('aria-label') || '');
    const isSplitPart = (b) => hasClass(b, 'tox-split-button__chevron')
      || (!hasClass(b, 'tox-split-button') && typeof b.closest === 'function' && !!b.closest('.tox-split-button'));
    const rendered = container && container.querySelectorAll
      ? Array.prototype.slice.call(container.querySelectorAll('.tox-toolbar__group .tox-tbtn, .tox-toolbar__group .tox-split-button'))
      : [];
    const moreShown = rendered.some((b) => isMore(b) || (typeof b.closest === 'function' && !!b.closest('.tox-toolbar__overflow')));
    e.toolbarButtons = rendered.filter((b) => !isMore(b) && !isSplitPart(b))
      .map((b) => b.getAttribute('aria-label') || b.getAttribute('title') || '?');

    // A toolbar identifier that is not a button in this version (renamed, or from a plugin that did not
    // load) renders nothing. The theme's own items are not in the registry, so they are listed here.
    const themeItems = ['blocks', 'styles', 'fontfamily', 'fontsize', 'fontsizeinput', 'align'];
    const registry = Number(tinymce.majorVersion) >= 6 && ed.ui && ed.ui.registry;
    const registered = registry && typeof registry.getAll === 'function' ? registry.getAll().buttons : null;
    if (registered && typeof tbOpt === 'string') {
      const unknown = tbOpt.split(/[\s|]+/).filter((t) => t && themeItems.indexOf(t.toLowerCase()) < 0
        && !Object.prototype.hasOwnProperty.call(registered, t.toLowerCase()));
      if (unknown.length) problem('Toolbar items that are not buttons in TinyMCE ' + tinymce.majorVersion + ' render nothing: ' + unknown.join(', ') + '.');
    }

    // A configured toolbar that rendered no buttons: the editor looks like it loaded, but an
    // error during setup or a toolbar of identifiers that no longer exist left it empty. An
    // inline editor builds its toolbar the first time it is focused (or at init with
    // `toolbar_persist`), attaching its container to the page then, so it is judged only once
    // that has happened. health-check.mjs focuses each inline editor before running this.
    const toolbarOff = tbOpt === false || (typeof tbOpt === 'string' && !tbOpt.trim());
    const inlineRendered = !!(ed.inline && container && container.isConnected);
    if (container && container.querySelector && (!ed.inline || inlineRendered) && !toolbarOff && !e.toolbarButtons.length) {
      problem('The toolbar rendered no buttons. An error during editor setup (check the console) or toolbar identifiers '
        + 'that do not exist in this version leave it empty while the editor still looks loaded.'
        + (ed.inline ? ' In an inline editor, a plugin that only works in classic mode is the usual cause.' : ''));
    } else if (ed.inline && !inlineRendered && !toolbarOff) {
      note((many ? '[' + ed.id + '] ' : '') + 'Inline editor not focused yet, so its toolbar has not been built and was not checked. '
        + 'Focus it (`editor.focus()`) and run the check again; health-check.mjs does this.');
    }

    // Plugins that only work in classic mode, loaded in an inline editor: unsupported, and
    // TinyMCE AI's toolbar setup throws there, which can leave the whole toolbar empty.
    e.classicOnlyInline = ed.inline ? e.pluginsLoaded.filter((p) => classicOnly.indexOf(p) !== -1) : [];
    if (e.classicOnlyInline.length) {
      problem('Inline editor with plugins that only work in classic mode: ' + e.classicOnlyInline.join(', ')
        + '. Remove them, or use classic mode; see references/failure-modes.md → classic-only-plugin-inline.');
    }

    // Buttons only reachable through the toolbar's "More" (…) button. With `toolbar_mode`
    // 'floating' (the default) or 'sliding', toolbar groups that do not fit the editor's width
    // move into a drawer that opens only on click, so a configured button can load and still go
    // unseen. Judged at the width the editor has now, which is reported with it.
    e.editorWidth = container && container.offsetWidth ? container.offsetWidth : null;
    e.toolbarHidden = [];
    const moreButton = container && container.querySelector ? container.querySelector('[data-mce-name="overflow-button"]') : null;
    // TinyMCE 5 and 6 do not name their toolbar buttons (`data-mce-name` arrived in 7), so the
    // buttons behind More cannot be told apart: report "not measured" rather than none.
    const named = rendered.some((b) => !!b.getAttribute('data-mce-name'));
    if (!named && moreShown && isSet('toolbar') && !toolbarOff) {
      e.toolbarHidden = null;
      note((many ? '[' + ed.id + '] ' : '') + 'The toolbar has a More (…) button, but TinyMCE ' + tinymce.majorVersion
        + ' does not name its buttons, so which ones are behind it is not measured. Open More to see them; compare toolbar identifiers, not this count, across an upgrade.');
    } else if (moreButton && isSet('toolbar') && !toolbarOff) {
      const configured = (Array.isArray(tbOpt) ? tbOpt : [tbOpt])
        .map((t) => (t && typeof t === 'object' && Array.isArray(t.items) ? t.items.join(' ') : String(t || '')))
        .join(' ').split(/[\s,]+/).filter((id) => id && id !== '|');
      const registry = ed.ui && ed.ui.registry && typeof ed.ui.registry.getAll === 'function' ? ed.ui.registry.getAll() : null;
      const registered = registry && registry.buttons ? Object.keys(registry.buttons).map((k) => k.toLowerCase()) : null;
      const inDrawer = (b) => typeof b.closest === 'function' && b.closest('.tox-toolbar__overflow');
      const shown = Array.prototype.filter.call(container.querySelectorAll('.tox-toolbar__group [data-mce-name]'), (b) => !inDrawer(b))
        .map((b) => String(b.getAttribute('data-mce-name') || '').toLowerCase());
      e.toolbarHidden = configured.filter((id, i) => configured.indexOf(id) === i && !shown.includes(id.toLowerCase())
        && (!registered || registered.includes(id.toLowerCase())));
      if (e.toolbarHidden.length) {
        const aiHidden = e.toolbarHidden.some((id) => /^tinymceai-|^ai-(quickactions|chat)-/.test(id))
          && !shown.some((id) => /^tinymceai-|^ai-(quickactions|chat)-/.test(id));
        note((many ? '[' + ed.id + '] ' : '') + e.toolbarHidden.length + ' toolbar button(s) are only behind the More (…) button at this width'
          + (e.editorWidth ? ' (' + e.editorWidth + ' px)' : '') + ': ' + e.toolbarHidden.join(', ') + '.'
          + (aiHidden ? ' That includes every AI button, so users are unlikely to find TinyMCE AI.' : '')
          + " To keep them visible, set `toolbar_mode: 'wrap'`, shorten the toolbar, or move those groups nearer the start.");
      }
    }

    // An editing area with no height: the menu bar and toolbar render, but there is nowhere to type.
    const area = typeof ed.getContentAreaContainer === 'function' ? ed.getContentAreaContainer() : null;
    if (area && !ed.inline && container && container.offsetHeight > 0) {
      e.editingAreaHeight = area.offsetHeight;
      if (area.offsetHeight < 20) {
        problem('The editing area is ' + area.offsetHeight + ' px tall, so there is nowhere to type.'
          + (e.pluginsLoaded.includes('autoresize')
            ? ' `autoresize` ignores `height`; set `min_height` to at least the toolbar height plus a few lines.'
            : ' Check `height` and the CSS around the editor.'));
      }
    }

    // AI loaded but not reachable from a custom toolbar.
    if (e.pluginsLoaded.includes('tinymceai')) {
      const tbRaw = opt('toolbar');
      const tb = Array.isArray(tbRaw) ? tbRaw.join(' ') : tbRaw;
      if (isSet('toolbar') && typeof tb === 'string' && tb && !/tinymceai-(chat|quickactions|review)|\bai-(quickactions|chat)-[\w-]+/.test(tb)) {
        // The default Tools menu lists the AI items, so with a menu bar they are reachable.
        (opt('menubar') === false ? problem : (m) => note((many ? '[' + ed.id + '] ' : '') + m))(
          '`tinymceai` is loaded but no AI button is in the custom toolbar'
          + (opt('menubar') === false ? ' and the menu bar is off — the AI features cannot be reached.' : '; the AI items are only in the Tools menu.'));
      }
      // A self-hosted editor has no default AI service; the trial opt-in fills it in for trial keys only.
      const trialOptIn = /^ONLINE\+/i.test(String(opt('license_key') || '')) && opt('online_license_services_opt_in') === true;
      if (!opt('api_key') && !opt('tinymceai_service_url') && !trialOptIn) {
        problem('`tinymceai` is loaded on a self-hosted editor with no `tinymceai_service_url`, so every AI request fails. '
          + "Set it to 'https://tinymceai.api.tiny.cloud' for Tiny Cloud AI, or to the on-premises service's base URL.");
      }
    }

    // Credential shape. The key itself is never reported, only its kind and prefix.
    const apiKey = opt('api_key');
    const licenseKey = opt('license_key');
    e.credential = apiKey ? 'api_key' : licenseKey
      ? 'license_key ' + (String(licenseKey) === 'gpl' ? 'gpl' : String(licenseKey).slice(0, 5) + '…')
      : 'none in the editor options';
    // Both set is a mistake only when it breaks something. The Angular wrapper always passes
    // `license_key` ('gpl' unless told otherwise), so every Angular Tiny Cloud editor has both.
    if (apiKey && licenseKey) {
      const broken = (e.mode === 'readonly' && !isSet('readonly')) || e.pluginsMissing.length;
      (broken ? problem : (m) => note((many ? '[' + ed.id + '] ' : '') + m))(
        'Both `api_key` and `license_key` are set' + (broken
          ? ' and the editor is not working as configured — use one: an API key for Tiny Cloud, `license_key` for self-hosted.'
          : '; the editor is editable and every plugin loaded, so this is harmless here (the Angular wrapper always sets `license_key`, and in a hybrid deployment Tiny Cloud\'s `plugins.min.js` supplies the API key).'));
    }
    // Trial keys (ONLINE+) work only on a fully self-hosted editor, in a secure context.
    if (/^ONLINE\+/i.test(String(licenseKey || ''))) {
      if (apiKey) problem('A trial (`ONLINE+`) license key is set on an editor that also has an API key: trial keys work only when TinyMCE is self-hosted.');
      if (typeof isSecureContext !== 'undefined' && isSecureContext === false) {
        problem('A trial (`ONLINE+`) license key needs a secure context: serve the page over HTTPS or from localhost.');
      }
      if (opt('online_license_services_opt_in') !== true) {
        note((many ? '[' + ed.id + '] ' : '') + 'Trial key without `online_license_services_opt_in: true`: service-backed premium plugins (spell checking, link checking, export, import, AI) have no service.');
      }
    }

    // Error and warning notifications the editor is showing, with what usually causes each.
    // The wording is TinyMCE's; the hint points at the fix. See references/gotchas.md.
    const hints = [
      [/token|JWT|TinyMCE AI/i, 'TinyMCE AI authentication: see references/tinymceai.md, section 6.'],
      [/license key has not been provided/i, 'set `license_key` (`gpl`, or a TinyMCE 8 key).'],
      [/license key could not be validated/i, 'the License Key Manager did not load (serve or import `licensekeymanager` from `tinymce-premium`), or the key is a placeholder.'],
      [/license key provided is invalid/i, 'not a valid TinyMCE 8 key: paste the exact key (a TinyMCE 7 key or a placeholder gives this).'],
      [/not valid with this version/i, 'the key is locked to another TinyMCE version: use that version, or get a key for this one.'],
      [/expired/i, 'the license key has expired or is in its grace period: replace it.'],
      [/API key could not be validated/i, 'check the API key and that its subscription is active; a self-hosted editor should have no `api_key`.'],
      [/domain is not registered/i, 'approve this domain for the API key in the Tiny Account.'],
      [/premium plugins are disabled|not enabled on your API key/i, 'a premium plugin is not covered: a `gpl` key, or a plan without it.'],
      [/ONLINE\+/, 'a trial key problem: see the ONLINE+ entries under License Key Error Messages on the license key page.'],
      [/incompatible plugins/i, 'remove the plugins the console names (for example `image` or `editimage` with `uploadcare`).'],
      [/Failed to initialize plugin/i, 'a plugin threw during setup: the console has the error.'],
    ];
    const notes = ed.notificationManager && typeof ed.notificationManager.getNotifications === 'function'
      ? ed.notificationManager.getNotifications() : [];
    e.notifications = [];
    for (const n of notes) {
      const type = n && n.settings ? n.settings.type : undefined;
      const el = n && typeof n.getEl === 'function' ? n.getEl() : null;
      const text = String((n && n.settings && n.settings.text) || (el && el.textContent) || '').trim();
      if (!text) continue;
      e.notifications.push({ type: type || 'info', text: text });
      if (type !== 'error' && type !== 'warning') continue;
      const hint = hints.find(([re]) => re.test(text));
      problem('Notification: "' + text + '"' + (hint ? ' — ' + hint[1] : ''));
    }

    if (!apiKey && !licenseKey) {
      note((many ? '[' + ed.id + '] ' : '') + 'No credential in the editor options — fine if it comes from the Tiny Cloud script URL'
        + (Number(tinymce.majorVersion) < 7 ? ' or the version has no license key (5.x and 6.x).' : '.'));
    }

    const content = ed.getContent();
    if (typeof content !== 'string') {
      problem('`getContent()` did not return a string.');
    } else {
      e.contentLength = content.length;
      e.contentHash = hash(content);
      const want = expectedFor(ed, index);
      if (typeof want === 'string') {
        e.contentDifferences = compareContent(want, content);
        e.contentMatches = e.contentDifferences.length === 0;
        if (e.contentDifferences.length) problem('Content differs from the expected HTML: ' + e.contentDifferences.join('; ') + '.');
        else note((many ? '[' + ed.id + '] ' : '') + 'Content matches the expected HTML (text and structure).');
      }
    }
  });
  if (expected != null && typeof expected === 'object') {
    for (const id of Object.keys(expected)) {
      if (!editors.some((ed) => ed.id === id)) fail('Expected content was given for editor `' + id + '`, but there is no editor with that id.');
    }
  }

  // Kept at the top level for a single-editor page, as in earlier versions of this report.
  const first = report.editors[0];
  report.checks.id = first.id;
  report.checks.mode = first.mode;
  report.checks.pluginsLoaded = first.pluginsLoaded.length;
  report.checks.pluginsMissing = first.pluginsMissing;

  report.ok = report.problems.length === 0;
  summary();
  return report;
})();
