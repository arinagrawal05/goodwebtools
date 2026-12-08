// Pre-flight check for the browser extension: loads it in real Chromium, drives some
// pages, and fails on ANY error (service worker, content scripts, pages). Run it before
// testing by hand:   npm run check:extension
//
// What it covers: startup, menu creation, the selection watcher (Developer tools hidden for
// prose, shown for JSON) and the file actions with real canvas/PDF code. (The "Extension context
// invalidated" case after a reload can't be reproduced here: chrome.runtime.reload() doesn't
// restart an automated browser. It is unit-tested in extension/lib/content-scripts.test.js.)
// What it can't do: look at Chrome's native right-click menu or click its items.
//
// CHECK_EXT_DIR=<dir> checks another copy of the extension (used to prove the check catches bugs).

import { cpSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');

const srcDir = process.env.CHECK_EXT_DIR || join(root, 'extension');
const work = mkdtempSync(join(tmpdir(), 'gwt-check-'));
const extDir = join(work, 'ext');
cpSync(srcDir, extDir, { recursive: true });
// Grant "site access" up front: the real extension asks for it from the popup, a script can't click that.
const manifest = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'));
manifest.host_permissions = [...new Set([...(manifest.host_permissions || []), '<all_urls>'])];
writeFileSync(join(extDir, 'manifest.json'), JSON.stringify(manifest));

function chromiumPath() {
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  try { if (existsSync(chromium.executablePath())) return chromium.executablePath(); } catch { /* use any installed build */ }
  const dir = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop() : null;
  return dir ? join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing') : undefined;
}

// --- Test site ---------------------------------------------------------------
const pdf = Buffer.from(await (await PDFDocument.create().then(async (d) => { d.addPage([100, 100]); return d; })).save());
const PAGE = `<!doctype html><meta charset=utf-8><title>t</title>
<p id=prose>CI – Continuous Integration is a software development practice.</p>
<pre id=json>{"name": "Ada", "tags": [1, 2, 3]}</pre>
<p><a id=pdf href="/files/report.pdf">report</a> <a id=img href="/files/pic.png">pic</a></p>
<textarea id=ta>hello</textarea>`;
const server = createServer((req, res) => {
  if (req.url.startsWith('/files/report.pdf')) { res.setHeader('content-type', 'application/pdf'); res.end(pdf); return; }
  res.setHeader('content-type', 'text/html'); res.end(PAGE);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

// --- Run ---------------------------------------------------------------------
const problems = [];
const note = (where, text) => problems.push(`${where}: ${text}`);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : detail ? ` — ${detail}` : ''}`); if (!ok) note('check', name + (detail ? ` (${detail})` : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ctx = await chromium.launchPersistentContext(join(work, 'profile'), {
  headless: false,
  executablePath: chromiumPath(),
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--headless=new'],
});

function watchPage(page) {
  page.on('pageerror', (e) => note('page', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|Failed to load resource/i.test(m.text())) note('page console', m.text());
  });
}
function watchWorker(sw) {
  sw.on('console', (m) => { if (['error', 'warning'].includes(m.type())) note('service worker', m.text()); });
}
ctx.on('page', watchPage);

let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
watchWorker(sw);
await sleep(2000); // onInstalled: menus + content script registration

const trackMenus = (worker) => worker.evaluate(() => {
  if (globalThis.__tracked) return;
  globalThis.__tracked = true;
  globalThis.__updates = [];
  const orig = chrome.contextMenus.update.bind(chrome.contextMenus);
  chrome.contextMenus.update = (id, props, cb) => { globalThis.__updates.push([id, props.visible]); return orig(id, props, cb); };
});
const lastVisible = (worker, id) => worker.evaluate((i) => { const u = (globalThis.__updates || []).filter((x) => x[0] === i).pop(); return u ? u[1] : undefined; }, id);
const waitVisible = async (worker, id, want) => { for (let i = 0; i < 20; i++) { if ((await lastVisible(worker, id)) === want) return true; await sleep(150); } return false; };

console.log('\nStartup');
check('extension loaded', (await sw.evaluate(() => chrome.runtime.getManifest().name)).length > 0);
const scripts = await sw.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id));
check('selection watcher registered', scripts.includes('gwt-selection-watch'), JSON.stringify(scripts));

console.log('\nSelection → Developer menu');
await trackMenus(sw);
const page = await ctx.newPage();
await page.goto(base);
await sleep(400);
await page.click('#prose', { clickCount: 3 });
check('prose selected: Developer stays hidden (no JSON/JWT/… tools offered)', !(await waitVisible(sw, 'gwt-selection-dev', true)) );
await page.click('#json', { clickCount: 3 });
check('JSON selected: Developer shown', await waitVisible(sw, 'gwt-selection-dev', true));
check('JSON selected: JSON formatter offered', await waitVisible(sw, 'sel-json', true));
check('JSON selected: JWT decoder not offered', (await lastVisible(sw, 'sel-jwt')) !== true);
await page.click('#prose', { clickCount: 3 });
check('prose again: Developer hidden again', await waitVisible(sw, 'gwt-selection-dev', false));
check('prose selected: basic text tools shown', await waitVisible(sw, 'sel-count', true));
await page.evaluate(() => window.getSelection().selectAllChildren(document.getElementById('pdf')));
check('PDF link text selected: text tools hidden', await waitVisible(sw, 'sel-count', false));
check('PDF link text selected: Developer hidden', await waitVisible(sw, 'gwt-selection-dev', false));
await page.click('#prose', { clickCount: 3 });
check('plain text again: text tools back', await waitVisible(sw, 'sel-count', true));
await page.click('#ta'); await page.keyboard.press('Meta+A'); await page.keyboard.press('Control+A');
await page.dispatchEvent('#pdf', 'contextmenu');

console.log('\nNo errors from the content script while interacting');
await page.click('#json', { clickCount: 3 });
await page.click('#prose', { clickCount: 3 });
await page.dispatchEvent('#pdf', 'contextmenu');
await sleep(700);
check('no errors in the page or service worker', problems.length === 0, problems.join(' | '));

console.log('\nFile actions (real canvas / PDF code)');
const ext = await ctx.newPage();
await ext.goto(new URL('/popup.html', sw.url()).href);
const out = await ext.evaluate(async (pdfB64) => {
  const { runLocalAction } = await import('./lib/local-actions.js');
  const { findLocalAction, LOCAL_ACTIONS } = await import('./lib/filetypes.js');
  const c = new OffscreenCanvas(200, 100); const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 200, 100);
  const png = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  const pdfBytes = Uint8Array.from(atob(pdfB64), (ch) => ch.charCodeAt(0));
  const text = new TextEncoder().encode('[{"a":1}]');
  const inputs = { image: [png, 'p.png'], pdf: [pdfBytes, 'd.pdf'], json: [text, 'd.json'], csv: [new TextEncoder().encode('a,b\n1,2'), 'd.csv'] };
  const res = {};
  for (const a of LOCAL_ACTIONS) {
    if (a.run === 'pdfMerge') continue; // needs two files, unit-tested
    const [bytes, name] = inputs[a.type];
    try { const r = await runLocalAction(findLocalAction(a.id), bytes, name); res[a.id] = r.files.length || r.notice ? 'ok' : 'empty'; }
    catch (e) { res[a.id] = 'ERR ' + e.message; }
  }
  return res;
}, pdf.toString('base64'));
for (const [id, r] of Object.entries(out)) check(`action ${id}`, r === 'ok', r);

await ctx.close();
server.close();

console.log('');
const failed = results.filter((r) => !r.ok).length;
const unique = [...new Set(problems.filter((p) => !p.startsWith('check:')))];
if (unique.length) { console.log('Errors seen while running:'); for (const p of unique) console.log('  • ' + p); }
console.log(failed || unique.length ? `\nFAILED (${failed} checks, ${unique.length} errors)` : `\nAll ${results.length} checks passed, no errors.`);
process.exit(failed || unique.length ? 1 : 0);
