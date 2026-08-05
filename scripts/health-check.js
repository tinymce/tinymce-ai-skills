/**
 * TinyMCE runtime health check.
 *
 * Paste into the browser console on a page where the editor should be running,
 * or evaluate it through a browser MCP (Playwright / Chrome DevTools). Returns a
 * structured report; also logs a readable summary.
 *
 * Answers the questions a screenshot cannot: is it read-only, did every
 * configured plugin actually load, and is the licence healthy.
 */
(() => {
  const report = { ok: false, checks: {}, problems: [], notes: [] };
  const fail = (m) => report.problems.push(m);
  const note = (m) => report.notes.push(m);

  if (typeof tinymce === 'undefined') {
    fail('`tinymce` is not defined — the script did not load. Check the CDN URL or the self-hosted path.');
    console.error('TinyMCE health check: FAILED\n- ' + report.problems.join('\n- '));
    return report;
  }

  report.checks.version = tinymce.majorVersion + '.' + tinymce.minorVersion;

  const editors = tinymce.editors || [];
  report.checks.editorCount = editors.length;
  if (!editors.length) {
    fail('No editor instances. `tinymce.init()` did not resolve — check the `selector` matches an element that exists at init time.');
    console.error('TinyMCE health check: FAILED\n- ' + report.problems.join('\n- '));
    return report;
  }

  const ed = tinymce.activeEditor || editors[0];
  report.checks.id = ed.id;
  report.checks.initialised = !!ed.initialized;
  if (!ed.initialized) fail('Editor exists but has not finished initialising.');

  // Read-only is the signature of a licensing failure and looks fine in a screenshot.
  const mode = ed.mode && ed.mode.get ? ed.mode.get() : 'unknown';
  report.checks.mode = mode;
  if (mode === 'readonly') {
    fail('Editor is READ-ONLY. On a self-hosted build this is almost always licensing: '
      + 'missing `license_key`, a v7-format key on v8, or a missing `licensekeymanager` addon.');
  }

  // Configured vs actually loaded — catches premium plugins that failed silently.
  const raw = ed.settings && ed.settings.plugins;
  const configured = (Array.isArray(raw) ? raw : String(raw || '').split(/[\s,]+/)).filter(Boolean);
  const loaded = Object.keys(ed.plugins || {});
  report.checks.pluginsConfigured = configured.length;
  report.checks.pluginsLoaded = loaded.length;
  const missing = configured.filter((p) => !loaded.includes(p));
  report.checks.pluginsMissing = missing;
  if (missing.length) {
    fail('Configured but NOT loaded: ' + missing.join(', ')
      + ' — a missing required option, a plan that does not cover it, a self-hosted build without tinymce-premium, or a wrong identifier.');
  }

  // Required options for the premium plugins that fail silently without them.
  const required = {
    tinymceai: 'tinymceai_token_provider',
    tinycomments: 'tinycomments_mode',
    revisionhistory: 'revisionhistory_fetch',
    mergetags: 'mergetags_list',
    advtemplate: 'advtemplate_list',
    uploadcare: 'uploadcare_public_key'
  };
  const missingOpts = [];
  for (const [plugin, opt] of Object.entries(required)) {
    if (loaded.includes(plugin) && (ed.settings || {})[opt] === undefined) missingOpts.push(plugin + ' → ' + opt);
  }
  report.checks.missingRequiredOptions = missingOpts;
  if (missingOpts.length) fail('Loaded without required option: ' + missingOpts.join('; '));

  // AI loaded but not reachable from a custom toolbar.
  if (loaded.includes('tinymceai')) {
    const tb = ed.settings && ed.settings.toolbar;
    if (typeof tb === 'string' && tb && !/tinymceai-(chat|quickactions|review)/.test(tb)) {
      fail('`tinymceai` is loaded but no AI button is in the custom toolbar — the AI features are invisible.');
    }
  }

  // Credential shape
  const s = ed.settings || {};
  report.checks.credential = s.api_key ? 'api_key' : s.license_key ? 'license_key: ' + String(s.license_key).slice(0, 8) + '…' : 'none found in settings';
  if (s.api_key && s.license_key) fail('Both `api_key` and `license_key` are set — pick one channel.');
  if (!s.api_key && !s.license_key) note('No credential in settings — fine if it comes from the CDN URL or a wrapper prop.');

  const content = ed.getContent();
  report.checks.contentReadable = typeof content === 'string';
  if (typeof content !== 'string') fail('`getContent()` did not return a string.');

  report.ok = report.problems.length === 0;

  const lines = Object.entries(report.checks).map(([k, v]) =>
    '  ' + k.padEnd(24) + (Array.isArray(v) ? (v.length ? v.join(', ') : '(none)') : String(v)));
  console.log(
    'TinyMCE health check: ' + (report.ok ? 'PASS' : 'FAIL') + '\n' + lines.join('\n')
    + (report.problems.length ? '\nProblems:\n- ' + report.problems.join('\n- ') : '')
    + (report.notes.length ? '\nNotes:\n- ' + report.notes.join('\n- ') : '')
  );
  return report;
})();
