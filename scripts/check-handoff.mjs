// End-to-end check of "right-click an image → open in tool, already uploaded".
// Runs the REAL extension in Chromium against the REAL site (a local dev server) and asserts the
// image arrived in the tool's file input — for awkward images too (no extension, wrong
// Content-Type, an HTML "access denied" page served as 200, cross-origin).
//
//   npm run dev                      # in one terminal (http://localhost:4321)
//   npm run check:handoff            # in another
// SITE=<url> to test another build. It can't click Chrome's native menu; it calls the same click
// handler the menu does (the extension exposes it only in this check's test build, version_name "e2e").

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
const SITE = (process.env.SITE || 'http://localhost:4321').replace(/\/$/, '');

try { await fetch(SITE); } catch { console.error(`Site not reachable at ${SITE}. Start it with: npm run dev`); process.exit(2); }

const work = mkdtempSync(join(tmpdir(), 'tt-handoff-'));
const extDir = join(work, 'ext');
cpSync(join(root, 'extension'), extDir, { recursive: true });
const manifest = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'));
manifest.host_permissions = [...new Set([...(manifest.host_permissions || []), '<all_urls>'])];
manifest.version_name = 'e2e';
writeFileSync(join(extDir, 'manifest.json'), JSON.stringify(manifest));

function chromiumPath() {
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  try { if (existsSync(chromium.executablePath())) return chromium.executablePath(); } catch { /* any installed build */ }
  const dir = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop() : null;
  return dir ? join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing') : undefined;
}

const ctx = await chromium.launchPersistentContext(join(work, 'profile'), {
  headless: false, executablePath: chromiumPath(),
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--headless=new'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Record the file the moment the site's handoff code delivers it to a file input. (Some tools replace
// their upload field as soon as the image loads, so looking at the input afterwards would miss it.)
await ctx.addInitScript(() => {
  document.addEventListener('change', (e) => {
    const f = e.target && e.target.type === 'file' && e.target.files && e.target.files[0];
    if (f) window.__ttReceived = { name: f.name, type: f.type, size: f.size };
  }, true);
});

// Real image bytes, made by the browser itself.
const maker = await ctx.newPage();
await maker.goto('about:blank');
const make = (mime) => maker.evaluate(async (m) => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 48;
  const g = c.getContext('2d'); g.fillStyle = '#d97757'; g.fillRect(0, 0, 64, 48); g.fillStyle = '#141413'; g.fillRect(8, 8, 24, 16);
  const blob = await new Promise((r) => c.toBlob(r, m, 0.9));
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, mime);
const png = Buffer.from(await make('image/png'));
const jpg = Buffer.from(await make('image/jpeg'));
const webp = Buffer.from(await make('image/webp'));
await maker.close();

// Images as real-world servers serve them.
const IMAGES = {
  '/img/plain.png':   { body: png,  type: 'image/png' },
  '/img/noextension': { body: png,  type: 'image/png' },
  '/img/octet.png':   { body: png,  type: 'application/octet-stream' },
  '/img/liar.jpg':    { body: webp, type: 'image/jpeg' },          // WebP bytes labelled JPEG
  '/img/photo.php':   { body: jpg,  type: 'text/html' },            // dynamic script, wrong type
  '/img/untyped':     { body: jpg,  type: '' },
  '/img/denied':      { body: Buffer.from('<!doctype html><html><body>Access denied</body></html>'), type: 'text/html' },
};
const pdfDoc = await PDFDocument.create(); pdfDoc.addPage([200, 200]); pdfDoc.addPage([200, 200]);
const pdfBytes = Buffer.from(await pdfDoc.save());
const FILES = {
  '/files/report.pdf':  { body: pdfBytes, type: 'application/pdf' },
  '/files/download':    { body: pdfBytes, type: 'application/octet-stream' },  // a PDF served as octet-stream
  '/files/data.json':   { body: Buffer.from('[{"a":1,"b":"x"}]'), type: 'application/json' },
  '/files/data.csv':    { body: Buffer.from('a,b\n1,x\n'), type: 'text/csv' },
};
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  const file = FILES[path];
  if (file) { res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', file.type); res.end(file.body); return; }
  const img = IMAGES[path];
  if (img) { res.setHeader('access-control-allow-origin', '*'); if (img.type) res.setHeader('content-type', img.type); res.end(img.body); return; }
  res.setHeader('content-type', 'text/html');
  res.end(`<!doctype html><title>host</title>${Object.keys(IMAGES).map((p) => `<img src="${p}" width=32>`).join('')}${Object.keys(FILES).map((p) => `<a href="${p}">${p}</a>`).join(' ')}`);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
// A different origin from the site, so these are genuine cross-origin reads.

let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
await sleep(1500);
await sw.evaluate((site) => chrome.storage.local.set({ ttBase: site, ttLang: 'en' }), SITE);

const host = await ctx.newPage();
await host.goto(`${ORIGIN}/host.html`);

const { MENU_ITEMS } = await import(join(extDir, 'lib/menus.js'));
const imageTools = MENU_ITEMS.filter((m) => m.contexts.includes('image') && m.payload === 'image');

const results = [];
function report(name, ok, detail = '') { results.push(ok); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${detail}` : ''}`); }

/** Press a menu item the way Chrome does; resolve with the tool page it opens (or null). */
async function press(item, srcPath, { expectPage = true, link = false } = {}) {
  const opened = expectPage ? ctx.waitForEvent('page', { timeout: 20000 }).catch(() => null) : Promise.resolve(null);
  await sw.evaluate(async ({ id, url, link, pageUrl }) => {
    const [tab] = await chrome.tabs.query({ url: pageUrl });
    globalThis.__tt.handleMenuClick({ menuItemId: id, ...(link ? { linkUrl: url } : { srcUrl: url }), frameId: 0, pageUrl }, tab);
  }, { id: item.id, url: `${ORIGIN}${srcPath}`, link, pageUrl: `${ORIGIN}/host.html` });
  const page = await opened;
  if (!page) return null;
  // Only a tab on the site counts as "a tool opened" (the extension's own welcome page doesn't).
  for (let i = 0; i < 24 && (page.url() === 'about:blank' || page.url() === ''); i++) await sleep(250);
  if (!page.url().startsWith(SITE)) { await page.close().catch(() => {}); return null; }
  return page;
}
/** What the tool's file input received. */
async function received(page, tries = 160) {
  for (let i = 0; i < tries; i++) {
    const f = await page.evaluate(() => window.__ttReceived || null).catch(() => null);
    if (f) return f;
    await sleep(250);
  }
  return null;
}

console.log(`Site: ${SITE}   Images from: ${ORIGIN}\n`);
console.log('Every image tool, with a normal image');
for (const item of imageTools) {
  const page = await press(item, '/img/plain.png');
  const f = page ? await received(page) : null;
  const where = page ? new URL(page.url()).pathname : 'no tab opened';
  report(`${item.tool}`, !!f && f.type === 'image/png' && f.size === png.length && /\.png$/.test(f.name), f ? `${f.name} ${f.type} ${f.size}B` : `file not received (${where})`);
  await page?.close();
}

console.log('\nAwkward images (as many real sites serve them)');
const cases = [
  ['no file extension', '/img/noextension', 'image/png', /\.png$/],
  ['served as octet-stream', '/img/octet.png', 'image/png', /\.png$/],
  ['WebP labelled as JPEG', '/img/liar.jpg', 'image/webp', /\.webp$/],
  ['dynamic .php, wrong Content-Type', '/img/photo.php', 'image/jpeg', /\.jpg$/],
  ['no Content-Type at all', '/img/untyped', 'image/jpeg', /\.jpg$/],
];
const probe = imageTools.find((t) => t.tool === 'image-compress');
for (const [label, path, mime, nameRe] of cases) {
  const page = await press(probe, path);
  const f = page ? await received(page) : null;
  report(label, !!f && f.type === mime && nameRe.test(f.name), f ? `${f.name} ${f.type}` : 'file not received');
  await page?.close();
}

const { OPEN_ACTIONS, webMenuId } = await import(join(extDir, 'lib/filetypes.js'));
const fileCases = [
  ['pdf', '/files/report.pdf', 'application/pdf', /\.pdf$/, 'PDF tools, from a PDF link'],
  ['json', '/files/data.json', 'application/json', /\.json$/, 'JSON tools, from a JSON link'],
  ['csv', '/files/data.csv', 'text/csv', /\.csv$/, 'CSV tools, from a CSV link'],
];
for (const [type, path, mime, nameRe, title] of fileCases) {
  console.log(`\n${title}`);
  for (const tool of OPEN_ACTIONS[type]) {
    const page = await press({ id: webMenuId(tool, type, 'link') }, path, { link: true });
    const f = page ? await received(page, 40) : null;
    report(tool, !!f && nameRe.test(f.name) && f.size > 0, f ? `${f.name} ${f.type} ${f.size}B` : `file not received${page ? ` (${new URL(page.url()).pathname})` : ' (no tab)'}`);
    await page?.close();
  }
}
console.log('\nA PDF served as octet-stream, with no extension in the URL');
{
  const page = await press({ id: webMenuId('pdf-compress', 'pdf', 'link') }, '/files/download', { link: true });
  const f = page ? await received(page) : null;
  report('type and name are corrected from the file itself', !!f && f.type === 'application/pdf' && /\.pdf$/.test(f.name), f ? `${f.name} ${f.type}` : 'file not received');
  await page?.close();
}

console.log('\nNot an image (error page served with status 200)');
const page = await press(probe, '/img/denied', { expectPage: true });
report('does not open a tool with a broken file', !page, page ? `opened ${page.url()}` : '');
await page?.close();

await ctx.close();
server.close();
const bad = results.filter((r) => !r).length;
console.log(bad ? `\nFAILED (${bad} of ${results.length})` : `\nAll ${results.length} checks passed: the image arrives in the tool already uploaded.`);
process.exit(bad ? 1 : 0);
