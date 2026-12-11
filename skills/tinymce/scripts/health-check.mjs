#!/usr/bin/env node
/**
 * Run the TinyMCE runtime health check in a headless browser, for an agent that has
 * no browser tool. It does what pasting health-check.js into the console does, and
 * adds what the console would have shown: errors the page threw, console errors, and
 * requests that failed.
 *
 *   node <skill-dir>/scripts/health-check.mjs <url> [--json] [--timeout <ms>]
 *        [--channel chrome] [--screenshot <file.png>] [--viewport <width>x<height>]
 *        [--expect-content <file.html> [--editor <id>]] [--playwright <dir>]
 *   node <skill-dir>/scripts/health-check.mjs --serve [<port>]
 *
 * It uses the Playwright the project already has (`playwright`, `playwright-core` or
 * `@playwright/test`, resolved from the current directory) and installs nothing. Without
 * one it says so and exits 2, so the agent can ask the user before installing anything.
 * `--playwright <dir>` resolves Playwright from another directory instead, such as a scratch
 * directory outside the project where the user agreed to install it, so the project itself
 * gains no dependency. `--channel chrome` uses an installed Google Chrome instead of
 * Playwright's Chromium, so no browser download is needed either.
 *
 * `--serve` needs no Playwright: for an agent with a browser tool (a browser MCP), it serves
 * health-check.js on 127.0.0.1 and prints a one-line expression to evaluate in the page instead
 * of pasting the whole script. The expression returns the same report. It serves only that
 * file, and stops after 15 minutes or on Ctrl-C.
 * `--viewport 1440x900` sets the page size (default 1280x720). The report's toolbar check is
 * judged at the editor's width, so check at the widths the app is used at.
 *
 * It opens <url>, waits for every editor to finish initializing, focuses each inline editor
 * once (an inline editor builds its toolbar on first focus, so its toolbar can be checked),
 * evaluates health-check.js from this directory in the page, and prints the report. It types
 * nothing and changes no content; the page itself loads whatever it normally loads, Tiny Cloud
 * included.
 *
 * --expect-content compares the editor's content with an HTML file, by text and structure
 * (headings, lists and nesting, links, images, tables, formatting): the old editor's own rendering
 * after a migration, or `getContent()` saved before an upgrade. It applies to the first editor, or
 * to the one --editor names. A difference is a problem.
 *
 * Exit codes: 0 healthy, 1 problems found (including an error the page threw), 2 could not run.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const usage = 'usage: node <skill-dir>/scripts/health-check.mjs <url> [--json] [--timeout <ms>] [--channel chrome] [--screenshot <file.png>] [--viewport <width>x<height>] [--expect-content <file.html> [--editor <id>]] [--playwright <dir>]\n'
  + '       node <skill-dir>/scripts/health-check.mjs --serve [<port>]';
const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] ?? ''; };
const flags = new Set(['--json']);
const withValue = new Set(['--timeout', '--channel', '--screenshot', '--viewport', '--expect-content', '--editor', '--playwright']);
const positional = args.filter((a, i) => !flags.has(a) && !withValue.has(a) && !withValue.has(args[i - 1]));
const url = positional[0];
const json = args.includes('--json');
const timeout = Number(value('--timeout') ?? 20000);
const channel = value('--channel');
const screenshot = value('--screenshot');
const expectFile = value('--expect-content');
const editorId = value('--editor');
const viewportArg = value('--viewport');
const viewportMatch = viewportArg === null ? null : /^(\d{2,5})x(\d{2,5})$/.exec(viewportArg);
const playwrightDir = value('--playwright');
const healthPath = join(dirname(fileURLToPath(import.meta.url)), 'health-check.js');

const stop = (message) => {
  if (json) console.log(JSON.stringify({ ok: false, ran: false, error: message }, null, 2));
  else console.error(message);
  process.exit(2);
};
// --serve: hand health-check.js to a browser tool without pasting it.
if (args[0] === '--serve') {
  const port = args[1] === undefined ? 0 : Number(args[1]);
  if (!Number.isInteger(port) || port < 0 || port > 65535) stop(`--serve takes a port number.\n${usage}`);
  const { createServer } = await import('node:http');
  const server = createServer((req, res) => {
    // Any page may fetch it (the page under test is on another origin); Chrome asks a public
    // page's permission to reach 127.0.0.1 with a preflight, answered here.
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-private-network': 'true', 'cache-control': 'no-store' };
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...headers, 'access-control-allow-methods': 'GET' }); return res.end(); }
    if (req.method !== 'GET' || req.url.split('?')[0] !== '/health-check.js') { res.writeHead(404, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'content-type': 'text/javascript; charset=utf-8' });
    res.end(readFileSync(healthPath, 'utf8'));
  });
  server.on('error', (e) => stop(`Could not serve on port ${port}: ${e.code ?? e.message}`));
  server.listen(port, '127.0.0.1', () => {
    const at = `http://127.0.0.1:${server.address().port}/health-check.js`;
    console.log(`Serving ${at} for 15 minutes (Ctrl-C to stop).\n`
      + 'Evaluate this in the page with the browser tool; it returns the report:\n\n'
      + `fetch('${at}').then((r) => r.text()).then((s) => (0, eval)(s))\n\n`
      + 'If the page sets window.TINYMCE_EXPECTED_CONTENT first, the content is compared too. '
      + 'A page whose Content-Security-Policy blocks eval or this fetch needs the console instead.');
    // the listening server keeps the process alive; this only ends it
    setTimeout(() => process.exit(0), 15 * 60 * 1000).unref();
  });
} else {
if (!url || args.includes('--help') || !Number.isFinite(timeout)) stop(usage);
if (viewportArg !== null && !viewportMatch) stop(`--viewport takes <width>x<height>, for example 1440x900.\n${usage}`);
if (!/^https?:\/\//.test(url)) stop(`The URL must start with http:// or https:// — got "${url}".\n${usage}`);
// The expected content: a fragment, or the body of a full HTML document.
let expected;
if (expectFile !== null) {
  let html;
  try { html = readFileSync(resolve(expectFile), 'utf8'); } catch (e) { stop(`Could not read --expect-content ${expectFile}: ${e.code ?? e.message}`); }
  const body = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
  html = body ? body[1] : html;
  expected = editorId ? { [editorId]: html } : html;
} else if (editorId !== null) stop(`--editor needs --expect-content.\n${usage}`);

// Playwright from the project (or the directory --playwright names), never installed by this script.
const projectRequire = createRequire(join(resolve(playwrightDir ?? process.cwd()), 'package.json'));
let playwright = null;
for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
  try { playwright = await import(pathToFileURL(projectRequire.resolve(name)).href); break; } catch { /* try the next */ }
}
if (!playwright) {
  stop((playwrightDir ? `Playwright was not found in ${resolve(playwrightDir)}` : 'Playwright is not installed in this project')
    + ', so the health check cannot run headless. In order of preference:\n'
    + '- With a browser tool: run this script with --serve and evaluate the one line it prints in the page.\n'
    + '- With the user\'s agreement, install playwright-core in a scratch directory outside the project '
    + '(`npm install --prefix <dir> playwright-core`) and run this again with --playwright <dir> --channel chrome: '
    + 'the project gains no dependency and an installed Google Chrome needs no browser download.\n'
    + '- Otherwise ask the user to open the page and paste scripts/health-check.js into the browser console.');
}
const chromium = playwright.chromium ?? playwright.default?.chromium;
if (!chromium) stop('The installed Playwright package has no Chromium launcher.');

const healthSrc = readFileSync(healthPath, 'utf8');

let browser;
try {
  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
} catch (e) {
  stop(`Could not start the browser: ${String(e.message).split('\n')[0]}\n`
    + (channel ? `Check that ${channel} is installed.` : 'Playwright is installed but its Chromium is not: ask before running `npx playwright install chromium`, or pass --channel chrome to use an installed Google Chrome.'));
}

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
let report = null;
let initialized = true;
let gotoError = null;
try {
  // bypassCSP so the report can be evaluated on a page whose Content-Security-Policy forbids eval.
  const context = await browser.newContext({
    bypassCSP: true,
    ...(viewportMatch ? { viewport: { width: Number(viewportMatch[1]), height: Number(viewportMatch[2]) } } : {}),
  });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  page.on('requestfailed', (r) => failedRequests.push(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`); });

  try {
    await page.goto(url, { waitUntil: 'load', timeout });
  } catch (e) {
    gotoError = String(e.message).split('\n')[0];
  }
  if (!gotoError) {
    try {
      await page.waitForFunction(() => {
        const t = window.tinymce;
        const eds = t && typeof t.get === 'function' ? t.get() : [];
        return eds.length > 0 && eds.every((ed) => ed.initialized);
      }, null, { timeout });
    } catch {
      initialized = false;   // the report says what is missing
    }
    // Premium plugins, skins and autoresize settle just after init.
    await page.waitForTimeout(1000);
    // An inline editor builds its toolbar the first time it is focused. Focus each one so an
    // error in that build (a plugin that only works in classic mode, for example) shows up as
    // a page error and an empty toolbar, instead of the toolbar going unchecked.
    const inlineCount = await page.evaluate(() => {
      const eds = window.tinymce && typeof window.tinymce.get === 'function' ? window.tinymce.get() : [];
      let n = 0;
      for (const ed of eds) {
        if (!ed.inline) continue;
        n++;
        try { ed.focus(); } catch (e) { setTimeout(() => { throw e; }); }
      }
      return n;
    }).catch(() => 0);
    if (inlineCount) await page.waitForTimeout(500);
    if (expected !== undefined) await page.evaluate((exp) => { window.TINYMCE_EXPECTED_CONTENT = exp; }, expected);
    report = await page.evaluate((src) => (0, eval)(src), healthSrc);
    if (screenshot) await page.screenshot({ path: resolve(screenshot), fullPage: true });
  }
} finally {
  await browser.close();
}

if (gotoError) {
  const message = `Could not open ${url}: ${gotoError}\nIs the app running? A Tiny Cloud key accepts only the domains approved for it, such as localhost (not 127.0.0.1).`;
  if (json) console.log(JSON.stringify({ ok: false, ran: false, url, error: message }, null, 2));
  else console.error(message);
  process.exit(2);
}

// An error the page threw is a problem even when the editor looks healthy: an exception in
// `setup` or an `init` handler can leave a feature, or the whole toolbar, missing.
const problems = [...(report?.problems ?? []), ...pageErrors.map((m) => `The page threw an error: ${m}`)];
if (!initialized && report?.editors?.length) problems.push(`Not every editor finished initializing within ${timeout} ms.`);
const ok = problems.length === 0;

if (json) {
  console.log(JSON.stringify({ ok, ran: true, url, report, problems, consoleErrors, failedRequests }, null, 2));
} else {
  const out = [`TinyMCE health check: ${ok ? 'PASS' : 'FAIL'}  ${url}`];
  if (report?.checks?.version) out.push(`  version ${report.checks.version}, editors ${report.checks.editorCount}`);
  for (const e of report?.editors ?? []) {
    out.push(`  [${e.id}] mode ${e.mode}, plugins ${e.pluginsLoaded?.length ?? 0} loaded`
      + (e.pluginsMissing?.length ? `, missing: ${e.pluginsMissing.join(', ')}` : '')
      + `, toolbar buttons ${e.toolbarButtons?.length ?? 0}`
      + (e.toolbarHidden === null ? ' (behind More: not measured on this version)'
        : e.toolbarHidden?.length ? ` (${e.toolbarHidden.length} only behind More)` : '')
      + (e.editingAreaHeight !== undefined ? `, editing area ${e.editingAreaHeight} px` : '')
      + (e.contentMatches !== undefined ? `, content ${e.contentMatches ? 'matches' : 'DIFFERS'}` : ''));
  }
  const section = (title, items) => { if (items.length) out.push(`${title}:`, ...items.map((m) => `  - ${m}`)); };
  section('Problems', problems);
  section('Notes', report?.notes ?? []);
  section('Console errors', consoleErrors);
  section('Failed requests', failedRequests);
  if (screenshot) out.push(`Screenshot: ${resolve(screenshot)}`);
  console.log(out.join('\n'));
}
process.exit(ok ? 0 : 1);
}
