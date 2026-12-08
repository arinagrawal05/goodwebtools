// thetools.site Companion — service worker.
//
// Responsibilities:
//   1. Right-click menus: send an image, selected text, a link or the page URL to
//      the matching thetools.site tool. The data is handed over through content.js
//      (see lib/handoff-store.js) — nothing is uploaded anywhere.
//   2. Launcher popup support: open a tool, optionally with data.
//   3. Global hotkey (commands API) → capture the screen → open the region-select
//      overlay so the user can crop / download / copy, even while another app is
//      focused. This is the capability a web page cannot have.
//   4. Bridge for the web app: content.js relays "capture" and "handoff-get".
//
// The actual pixel grab needs a DOM (getUserMedia + canvas), which a service
// worker doesn't have — so we run it in an offscreen document.

import { PARENT_ID, DEFAULT_BASE, pickLang, toolUrl, findMenuItem, buildMenuSpecs } from './lib/menus.js';
import { createHandoffStore, bytesToBase64 } from './lib/handoff-store.js';
import { colorPickerOverlay, collectPageImages, collectPageMedia, pageMetrics, scrollForCapture, restoreAfterCapture, pageText, collectPageLinks, insertIntoField } from './lib/inject.js';
import { capturePlan, strongPassword } from './lib/page-helpers.js';
import { saveShot } from './lib/recordings-db.js';
import { FILE_TYPES, localMenuId, parseLocalMenuId, parseWebMenuId, targetUrl, fileNameFromUrl } from './lib/filetypes.js';
import { devItemsFor, DEV_ITEM_IDS, TEXT_ITEM_IDS } from './lib/selection-kind.js';
import { runLocalAction } from './lib/local-actions.js';

const handoffs = createHandoffStore(chrome.storage.session);
const MAX_HANDOFF_BYTES = 50 * 1024 * 1024;
/** Notification that leads to the popup page, where site access can be granted. */
const NEED_ACCESS = 'tt-need-access';

const OFFSCREEN_PATH = 'offscreen.html';

async function hasOffscreen() {
  // getContexts is available in Chrome 116+.
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
    });
    return contexts.length > 0;
  }
  return false;
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ['DISPLAY_MEDIA', 'USER_MEDIA', 'AUDIO_PLAYBACK'],
    justification: 'Grab a frame for a screenshot, and record the chosen tab or screen (playing the tab\'s sound back while it is captured).',
  });
}

/** The offscreen document shows Chrome's picker and grabs one frame as a PNG. */
async function grabFrame() {
  await ensureOffscreen();
  return chrome.runtime.sendMessage({ target: 'offscreen', type: 'grab' });
}

/**
 * Full capture flow: pick source → grab frame.
 * Returns { dataUrl, width, height } or throws.
 */
async function capture() {
  const res = await grabFrame();
  if (!res || res.error) throw new Error(res?.error || 'grab-failed');
  return res;
}

const CAPTURE_WAIT = 'tt-capture-wait';

function notify(title, message, id = '') {
  try {
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title,
      message,
    });
  } catch {
    /* notifications are best-effort */
  }
}

// --- Global hotkey → capture → open the crop overlay -------------------------
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === 'toggle-recording') {
    const res = (await recState()) ? await stopRecording() : await startRecording('tab', tab);
    if (!res.ok && res.error !== 'cancelled') notify(msg('notifyRecFailedTitle'), res.error);
    return;
  }
  if (command !== 'capture-screenshot') return;
  await captureToOverlay();
});

/**
 * Picker → capture → open the crop overlay. Runs entirely in the worker, so it
 * keeps going when the popup closes (Chrome's picker takes focus and closes it).
 */
async function captureToOverlay() {
  try {
    const shot = await capture();
    // Stash the capture for the overlay page (data URLs are too big for a query string).
    await chrome.storage.session.set({ pendingCapture: shot });
    await chrome.tabs.create({ url: chrome.runtime.getURL('select.html') });
  } catch (e) {
    if (e.message !== 'cancelled') notify(msg('notifyCaptureFailedTitle'), e.message === 'no-frame' ? msg('notifyCaptureNoFrame') : e.message);
  }
}

// --- Bridge from the web app (via content.js) --------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target === 'offscreen') return; // offscreen replies handled inline
  if (msg.type === 'selection') { void syncSelectionMenu(msg.text, !!msg.inLink); return; }
  if (msg.type === 'ping') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return; // sync response
  }
  if (msg.type === 'capture') {
    capture()
      .then((shot) => sendResponse({ ok: true, ...shot }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true; // async response
  }
});

// --- Bridge from other extensions / allowlisted origins (externally_connectable)
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'ping') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return;
  }
  if (msg?.type === 'capture') {
    capture()
      .then((shot) => sendResponse({ ok: true, ...shot }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
});

// --- Right-click menus --------------------------------------------------------
function msg(key) {
  return chrome.i18n.getMessage(key) || key;
}

let selectionSig = null;

/** Tool names in the site language, for "Open in tool" titles. */
async function toolNames() {
  try {
    const { lang } = await siteSettings();
    const list = await (await fetch(chrome.runtime.getURL('data/tools-index.json'))).json();
    return Object.fromEntries(list.map((t) => [t.id, (lang === 'id' && t.nameId) || t.name]));
  } catch { return {}; }
}

/** Show only the Developer tools that fit the selected text (needs site access, see inject/selection-watch.js). */
async function syncSelectionMenu(text, inLink = false) {
  // Selected link text (e.g. a PDF's file name) gets no text tools; plain text gets the basics
  // plus only the developer tools that fit it.
  const keep = inLink ? new Set() : devItemsFor(text);
  const basics = !inLink;
  const sig = `${basics}|${[...keep].sort().join()}`;
  if (sig === selectionSig) return;
  selectionSig = sig;
  const upd = (id, visible) => chrome.contextMenus.update(id, { visible }, () => void chrome.runtime.lastError);
  upd(`${PARENT_ID}-selection-dev`, keep.size > 0);
  for (const id of DEV_ITEM_IDS) upd(id, keep.has(id));
  for (const id of TEXT_ITEM_IDS) upd(id, basics);
}

async function createMenus() {
  selectionSig = null;
  await chrome.contextMenus.removeAll();
  const names = await toolNames();
  for (const spec of buildMenuSpecs(msg, names)) chrome.contextMenus.create(spec);
  void syncSelectionMenu(''); // Developer tools stay hidden until the selection calls for them
  void syncCompareTitle();
  void syncMergeTitle();
}

// --- Compare two selections: the first click remembers, the second opens Text Diff ---
const COMPARE_KEY = 'compareFirst';
async function syncCompareTitle() {
  const { [COMPARE_KEY]: first } = await chrome.storage.session.get(COMPARE_KEY);
  chrome.contextMenus.update('sel-compare', { title: msg(first ? 'menuSelCompareWith' : 'menuSelCompare') }, () => void chrome.runtime.lastError);
}
async function compareSelection(text, tab) {
  const { [COMPARE_KEY]: first } = await chrome.storage.session.get(COMPARE_KEY);
  if (!first) {
    await chrome.storage.session.set({ [COMPARE_KEY]: text });
    await syncCompareTitle();
    notify(msg('notifyCompareFirstTitle'), msg('notifyCompareFirst'));
    return;
  }
  await chrome.storage.session.remove(COMPARE_KEY);
  await syncCompareTitle();
  await openTool('text-diff', { kind: 'texts', texts: [first, text] }, tab);
}

/** "This page" actions that hand the page's text, links or look to a tool. */
async function pageAction(kind, tab, toolId) {
  if (kind === 'page-text') {
    const { text } = await inTab(tab, pageText);
    if (!text) throw new Error(msg('notifyNoText'));
    return openTool(toolId, { kind: 'text', text }, tab);
  }
  if (kind === 'page-links') {
    const found = await inTab(tab, collectPageLinks);
    await chrome.storage.session.set({ pageLinks: { ...found, at: Date.now() } });
    return chrome.tabs.create({ url: chrome.runtime.getURL('links.html'), index: tab.index + 1, openerTabId: tab.id });
  }
  if (kind === 'page-shot') {
    // What's on screen now, as a PNG for the Color Palette tool.
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const blob = await (await fetch(dataUrl)).blob();
    return openTool(toolId, { kind: 'file', name: 'page.png', type: 'image/png', base64: bytesToBase64(new Uint8Array(await blob.arrayBuffer())) }, tab);
  }
  throw new Error(kind);
}

/** Fill the right-clicked field with a strong password, made here and never stored. */
async function insertPassword(info, tab) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [info.frameId ?? 0] }, func: insertIntoField, args: [strongPassword(20)] });
  if (!res?.result) throw new Error(msg('notifyNoField'));
}
chrome.runtime.onInstalled.addListener((d) => {
  void createMenus();
  void syncJsonTabs();
  // First run: the launcher page has the site-access button that makes the menus smart.
  if (d.reason === 'install') void chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
});
chrome.runtime.onStartup.addListener(() => { void syncJsonTabs(); });

/** Site base URL (overridable for local development) and language. */
async function siteSettings() {
  const { ttBase, ttLang } = await chrome.storage.local.get(['ttBase', 'ttLang']);
  return { base: ttBase || DEFAULT_BASE, lang: pickLang(ttLang, chrome.i18n.getUILanguage()) };
}

/** Open a tool, handing it a payload when given. */
async function openTool(toolId, payload, openerTab, replace = false) {
  const { base, lang } = await siteSettings();
  const id = payload ? await handoffs.put(payload) : undefined;
  // "Open data files automatically": the viewer takes the file's place in the same tab.
  if (replace && openerTab?.id) { await chrome.tabs.update(openerTab.id, { url: toolUrl(base, toolId, lang, id, 'auto_open') }); return; }
  await chrome.tabs.create({
    url: toolUrl(base, toolId, lang, id, 'context_menu'),
    index: openerTab ? openerTab.index + 1 : undefined,
    openerTabId: openerTab?.id,
  });
}

/** Selected text, read in the page so line breaks survive (info.selectionText flattens them). */
async function readSelection(info, tab) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
      func: () => {
        const el = document.activeElement;
        if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') && typeof el.selectionStart === 'number') {
          return el.value.slice(el.selectionStart, el.selectionEnd);
        }
        return String(window.getSelection() || '');
      },
    });
    if (res?.result) return res.result;
  } catch { /* restricted page — fall back */ }
  return info.selectionText || '';
}

function nameFromUrl(src, type) {
  let name = 'image';
  try { name = decodeURIComponent(new URL(src).pathname.split('/').pop() || 'image'); } catch { /* data: URL */ }
  if (!/\.[a-z0-9]{2,5}$/i.test(name)) {
    const ext = (type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    name = `${name}.${ext}`;
  }
  return name.slice(0, 120);
}

async function blobToPayload(blob, src) {
  if (blob.size > MAX_HANDOFF_BYTES) throw new Error('too-big');
  const type = blob.type || 'image/png';
  return { kind: 'file', name: nameFromUrl(src, type), type, base64: bytesToBase64(new Uint8Array(await blob.arrayBuffer())) };
}

/** Read the right-clicked image's bytes. */
async function readImage(info, tab, granted) {
  const src = info.srcUrl;
  if (src.startsWith('data:')) return blobToPayload(await (await fetch(src)).blob(), src);
  if (granted && !src.startsWith('blob:')) {
    try {
      const res = await fetch(src, { credentials: 'include' });
      if (res.ok) return blobToPayload(await res.blob(), src);
    } catch { /* fall back to reading it in the page */ }
  }
  // blob: URLs (and same-site images without the optional permission) are read in the page.
  const [res] = await chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
    func: async (url) => {
      const blob = await (await fetch(url)).blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return { type: blob.type, base64: btoa(bin), size: blob.size };
    },
    args: [src],
  });
  const r = res?.result;
  if (!r) throw new Error('no-access');
  if (r.size > MAX_HANDOFF_BYTES) throw new Error('too-big');
  return { kind: 'file', name: nameFromUrl(src, r.type || 'image/png'), type: r.type || 'image/png', base64: r.base64 };
}

// --- Local file actions (PDF, image, JSON, CSV) --------------------------------
/** Read a file's bytes: data: and fetchable URLs here, otherwise inside the page. */
async function readFileBytes(url, info, tab, granted) {
  if (url.startsWith('data:') || granted) {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
    } catch { /* fall back to reading it in the page */ }
  }
  const [res] = await chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
    func: async (u) => {
      const bytes = new Uint8Array(await (await fetch(u)).arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    },
    args: [url],
  });
  if (!res?.result) throw new Error('no-access');
  return Uint8Array.from(atob(res.result), (c) => c.charCodeAt(0));
}

/** Save a result to Downloads (a data: URL — a worker can't make blob: URLs). */
function saveToDownloads(file) {
  const filename = file.name.replace(/[\\/:*?"<>|]+/g, '_');
  const url = `data:${file.type || 'application/octet-stream'};base64,${bytesToBase64(file.bytes)}`;
  return chrome.downloads.download({ url, filename: `My Tool/${filename}`, conflictAction: 'uniquify' });
}

// Result notifications remember their download, so a click can show it in the folder.
const JOBS_KEY = 'jobDownloads';
async function rememberDownload(notifId, downloadId) {
  const { [JOBS_KEY]: jobs = {} } = await chrome.storage.session.get(JOBS_KEY);
  const keep = Object.entries({ ...jobs, [notifId]: downloadId }).slice(-20);
  await chrome.storage.session.set({ [JOBS_KEY]: Object.fromEntries(keep) });
}

/** Run a job with a "Working…" notification, then swap it for the result (or the error). */
async function withProgress(title, fileName, work) {
  const id = `tt-job-${Date.now()}`;
  const base = { iconUrl: 'icons/icon128.png', title };
  try { await chrome.notifications.create(id, { ...base, type: 'progress', progress: 35, message: `${msg('notifyWorking')} ${fileName}` }); } catch { /* best-effort */ }
  try {
    const res = await work();
    chrome.notifications.clear(id);
    const doneId = `${id}-done`;
    if (res.downloadId != null) await rememberDownload(doneId, res.downloadId);
    notify(title, `${res.notice || msg('notifyDone')}${res.downloadId != null ? ` ${msg('notifyShowInFolder')}` : ''}`.trim(), doneId);
  } catch (e) {
    chrome.notifications.clear(id);
    if (e.message === 'too-big') notify(msg('notifyFailedTitle'), msg('notifyTooBig'));
    else if (e.message === 'no-access') notify(msg('notifyNoAccessTitle'), msg('notifyNoAccess'), NEED_ACCESS);
    else notify(msg('notifyFailedTitle'), String(e.message || e));
  }
}

async function readChecked(url, info, tab, granted) {
  const bytes = await readFileBytes(url, info, tab, granted);
  if (bytes.length > MAX_HANDOFF_BYTES) throw new Error('too-big');
  return bytes;
}

// --- Merge PDFs: the first pick is remembered (by URL), the second one merges ---
const MERGE_KEY = 'mergeFirst';
async function syncMergeTitle() {
  const { [MERGE_KEY]: first } = await chrome.storage.session.get(MERGE_KEY);
  for (const ctx of FILE_TYPES.pdf.contexts) {
    chrome.contextMenus.update(localMenuId({ id: 'pdf-merge' }, ctx), { title: msg(first ? 'locPdfMergeWith' : 'locPdfMerge') }, () => void chrome.runtime.lastError);
  }
}

async function localAction({ action, ctx }, info, tab, granted) {
  const url = targetUrl(ctx, info);
  const name = fileNameFromUrl(url, 'file');
  let extra = {};
  if (action.run === 'pdfMerge') {
    const { [MERGE_KEY]: first } = await chrome.storage.session.get(MERGE_KEY);
    if (!first || first.url === url) {
      await chrome.storage.session.set({ [MERGE_KEY]: { url, name } });
      await syncMergeTitle();
      notify(msg(action.message), msg('notifyMergeFirst'));
      return;
    }
    await chrome.storage.session.remove(MERGE_KEY);
    await syncMergeTitle();
    extra = { first: { name: first.name, load: () => readChecked(first.url, info, tab, granted) } };
  }
  return runLocal({ action, ctx }, url, name, info, tab, granted, extra);
}

function runLocal({ action }, url, name, info, tab, granted, extra) {
  return withProgress(msg(action.message), name, async () => {
    if (extra.first) extra = { first: { name: extra.first.name, bytes: await extra.first.load() } };
    const settings = await chrome.storage.local.get(['imgQuality']);
    const result = await runLocalAction(action, await readChecked(url, info, tab, granted), name, settings, extra);
    let downloadId;
    for (const f of result.files) downloadId = await saveToDownloads(f);
    return { notice: result.notice, downloadId };
  });
}

/** "Open in tool": the file goes, pre-loaded, to the site tool. */
async function webAction({ tool, ctx }, info, tab, granted) {
  const url = targetUrl(ctx, info);
  const name = fileNameFromUrl(url, 'file');
  const title = (await toolNames())[tool] || tool;
  return withProgress(title, name, async () => {
    const bytes = await readChecked(url, info, tab, granted);
    const type = url.startsWith('data:') ? /^data:([^;,]+)/.exec(url)?.[1] : undefined;
    await openTool(tool, { kind: 'file', name, type: type || mimeFromName(name), base64: bytesToBase64(bytes) }, tab);
    return { notice: undefined };
  });
}
const MIME = { pdf: 'application/pdf', json: 'application/json', csv: 'text/csv', tsv: 'text/tab-separated-values', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };
const mimeFromName = (name) => MIME[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase()] || 'application/octet-stream';

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const local = parseLocalMenuId(info.menuItemId);
  const web = local ? null : parseWebMenuId(info.menuItemId);
  if (local || web) {
    // Ask for site access synchronously inside the click's user gesture.
    const url = targetUrl((local || web).ctx, info);
    const access = /^https?:/.test(url) ? chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false) : Promise.resolve(true);
    void access.then((granted) => (local ? localAction(local, info, tab, granted) : webAction(web, info, tab, granted)));
    return;
  }
  const item = findMenuItem(info.menuItemId);
  if (!item) return;
  // Ask for site access first, synchronously inside the click's user gesture (no
  // await before this). It resolves at once without a prompt if already granted.
  const access = item.payload === 'image' && !info.srcUrl?.startsWith('data:')
    ? chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false)
    : Promise.resolve(true);
  void (async () => {
    try {
      if (item.payload === 'compare') { await compareSelection(await readSelection(info, tab), tab); return; }
      if (item.payload === 'password') { await insertPassword(info, tab); return; }
      if (item.payload.startsWith('page-')) { await pageAction(item.payload, tab, item.tool); return; }
      let payload;
      if (item.payload === 'image') payload = await readImage(info, tab, await access);
      else if (item.payload === 'selection') payload = { kind: 'text', text: await readSelection(info, tab), ...(item.field ? { field: item.field } : {}) };
      else if (item.payload === 'link') payload = { kind: 'text', text: info.linkUrl || '' };
      else payload = { kind: 'text', text: info.pageUrl || tab?.url || '' };
      await openTool(item.tool, payload, tab);
    } catch (e) {
      if (e.message === 'too-big') notify(msg('notifyFailedTitle'), msg('notifyTooBig'));
      else if (item.payload === 'image') notify(msg('notifyNoAccessTitle'), msg('notifyNoAccess'), NEED_ACCESS);
      else notify(msg('notifyFailedTitle'), String(e.message || e));
    }
  })();
});

// --- Handoff + launcher messages (content.js / popup) --------------------------
chrome.runtime.onMessage.addListener((m, sender, sendResponse) => {
  if (m?.target === 'offscreen') return; // meant for the offscreen document
  if (m?.type === 'handoff-get') {
    handoffs.take(m.handoffId).then((payload) => sendResponse({ ok: !!payload, payload }));
    return true;
  }
  if (m?.type === 'rec-start') {
    // A screen recording needs no tab; tabs.get(undefined) would throw synchronously.
    const tab = Number.isInteger(m.tabId) ? chrome.tabs.get(m.tabId).catch(() => null) : Promise.resolve(null);
    tab.then((t) => startRecording(m.source, t)).then(sendResponse);
    return true;
  }
  if (m?.type === 'rec-stop' || m?.type === 'rec-ended') {
    stopRecording().then(sendResponse);
    return true;
  }
  if (m?.type === 'page-tool') {
    // Popup "This page" buttons for page text, links and colors.
    chrome.tabs.get(m.tabId).then((tab) => pageAction(m.kind, tab, m.tool))
      .then(() => sendResponse({ ok: true }), (e) => { notify(msg('notifyFailedTitle'), e.message); sendResponse({ ok: false, error: e.message }); });
    return true;
  }
  if (m?.type === 'page-color' || m?.type === 'page-images' || m?.type === 'page-shot') {
    const run = { 'page-color': pickColor, 'page-images': saveImages, 'page-shot': fullPageShot }[m.type];
    chrome.tabs.get(m.tabId).then(run).then((r) => sendResponse({ ok: true, ...r }), (e) => {
      // The popup has already closed, so say what went wrong in a notification.
      notify(msg('notifyPageFailedTitle'), e.message || String(e));
      sendResponse({ ok: false, error: e.message || String(e) });
    });
    return true;
  }
  if (m?.type === 'capture-waiting') {
    // The picked tab/window isn't showing, so it sends no frames yet.
    const kind = m.surface === 'window' ? 'Window' : 'Tab';
    notify(msg(`notifyWait${kind}Title`), msg(m.what === 'rec' ? `notifyWait${kind}Rec` : `notifyWait${kind}Shot`), CAPTURE_WAIT);
    return;
  }
  if (m?.type === 'capture-waiting-done') {
    chrome.notifications.clear(CAPTURE_WAIT).catch(() => {});
    return;
  }
  if (m?.type === 'capture-open') {
    void captureToOverlay();
    sendResponse({ ok: true });
    return;
  }
  if (m?.type === 'json-tabs') {
    syncJsonTabs(m.enabled).then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (m?.type === 'rec-state') {
    recState().then((state) => sendResponse({ ok: true, state }));
    return true;
  }
  if (m?.type === 'open-tool') {
    openTool(m.tool, m.payload, sender.tab, !!m.replace).then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
});

// "Can't read that image" → open the launcher page, which has the allow button.
chrome.notifications.onClicked.addListener(async (id) => {
  if (id.startsWith('tt-job-')) {
    const { [JOBS_KEY]: jobs = {} } = await chrome.storage.session.get(JOBS_KEY);
    if (jobs[id] != null) chrome.downloads.show(jobs[id]);
    chrome.notifications.clear(id);
    return;
  }
  if (id === NEED_ACCESS) chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
});

// --- Recording (tab via tabCapture, screen/window via the offscreen picker) ---
const REC_KEY = 'rec';

async function recState() {
  return (await chrome.storage.session.get(REC_KEY))[REC_KEY] || null;
}

function setBadge(on) {
  chrome.action.setBadgeText({ text: on ? 'REC' : '' });
  if (on) chrome.action.setBadgeBackgroundColor({ color: '#dc2626' });
}

/** Start recording "tab" (the given tab, no picker) or "screen" (screen/window picker). */
async function startRecording(source, tab) {
  if (await recState()) return { ok: false, error: 'already-recording' };
  try {
    let streamId;
    if (source === 'tab') {
      if (!tab?.id) return { ok: false, error: 'no-tab' };
      streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    } else {
      streamId = null; // the offscreen document shows Chrome's picker (getDisplayMedia)
    }
    const { recMic } = await chrome.storage.local.get('recMic');
    await ensureOffscreen();
    const res = await chrome.runtime.sendMessage({
      target: 'offscreen', type: 'rec-start', source: source === 'tab' ? 'tab' : 'display', streamId, mic: !!recMic,
    });
    if (!res?.ok) return { ok: false, error: res?.error || 'record-failed' };
    await chrome.storage.session.set({ [REC_KEY]: { source, startedAt: res.startedAt, title: tab?.title || '' } });
    setBadge(true);
    return { ok: true, startedAt: res.startedAt };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}

/** Stop, save (offscreen → IndexedDB) and open the result page. */
async function stopRecording() {
  if (!(await recState())) return { ok: false, error: 'not-recording' };
  await chrome.storage.session.remove(REC_KEY);
  setBadge(false);
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'rec-stop' }).catch((e) => ({ error: e.message }));
  if (!res?.ok) return { ok: false, error: res?.error || 'stop-failed' };
  await chrome.tabs.create({ url: chrome.runtime.getURL('recording.html') });
  return { ok: true, ...res };
}

// A restarted worker shouldn't show a stale badge.
recState().then((state) => setBadge(!!state));

// --- Page helpers (run on the current tab, with the popup's activeTab grant) --
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function inTab(tab, func, args = []) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
  return res?.result;
}

/** Color picker panel in the page (EyeDropper needs a click inside the page). */
async function pickColor(tab) {
  const t = {};
  for (const k of ['title', 'hint', 'pick', 'copy', 'copied', 'close', 'unsupported']) t[k] = msg(`color_${k}`);
  await inTab(tab, colorPickerOverlay, [t]);
  return {};
}

/** Collect the page's images, audio and video, then show them on images.html to pick and download. */
async function saveImages(tab) {
  const found = await inTab(tab, collectPageImages);
  const media = await inTab(tab, collectPageMedia).catch(() => null);
  await chrome.storage.session.set({ pageImages: { ...found, media: media?.media || [], streamed: !!media?.streamed, drm: !!media?.drm, restricted: media?.restricted || 0, at: Date.now() } });
  await chrome.tabs.create({ url: chrome.runtime.getURL('images.html'), index: tab.index + 1, openerTabId: tab.id });
  return { count: found?.images?.length || 0 };
}

/**
 * Full-page screenshot: scroll the page a viewport at a time, capture each view
 * (Chrome allows ~2 captures a second), stitch them in an OffscreenCanvas.
 */
async function fullPageShot(tab) {
  // captureVisibleTab grabs whichever tab is active, so make sure it's this one.
  await chrome.tabs.update(tab.id, { active: true });
  const m = await inTab(tab, pageMetrics);
  // Keep the stitched image inside canvas limits (~30k device pixels tall).
  const plan = capturePlan(m.scrollHeight, m.innerHeight, Math.floor(30000 / m.dpr));
  let canvas = null;
  let ctx = null;
  try {
    for (let i = 0; i < plan.ys.length; i++) {
      const y = await inTab(tab, scrollForCapture, [plan.ys[i], i > 0]);
      await sleep(i ? 550 : 150); // let the page settle; respect the capture rate limit
      const [active] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
      if (active?.id !== tab.id) throw new Error(msg('shotTabChanged'));
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
      const scale = bmp.width / m.innerWidth;
      if (!canvas) {
        canvas = new OffscreenCanvas(bmp.width, Math.round(plan.height * scale));
        ctx = canvas.getContext('2d');
      }
      ctx.drawImage(bmp, 0, Math.round(y * scale));
      bmp.close();
    }
  } finally {
    await inTab(tab, restoreAfterCapture, [m.x, m.y]).catch(() => {});
  }
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  await saveShot({ blob, width: canvas.width, height: canvas.height, truncated: plan.truncated, title: tab.title || '', at: Date.now() });
  await chrome.tabs.create({ url: chrome.runtime.getURL('shot.html'), index: tab.index + 1, openerTabId: tab.id });
  return { width: canvas.width, height: canvas.height };
}

// --- JSON tabs: offer the JSON Viewer on pages that are JSON ------------------
const JSON_SCRIPT = 'tt-json-tabs';
const SELECTION_SCRIPT = 'tt-selection-watch';

/** Register the JSON detector when the setting is on and site access is granted. */
async function syncJsonTabs(enabled) {
  if (typeof enabled === 'boolean') await chrome.storage.local.set({ jsonTabs: enabled });
  const { jsonTabs } = await chrome.storage.local.get('jsonTabs');
  const allowed = await chrome.permissions.contains({ origins: ['<all_urls>'] });
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [JSON_SCRIPT] });
  // Selection watcher: lets the menu hide tools that don't fit the selected text.
  const watch = await chrome.scripting.getRegisteredContentScripts({ ids: [SELECTION_SCRIPT] });
  if (allowed && !watch.length) {
    await chrome.scripting.registerContentScripts([{ id: SELECTION_SCRIPT, matches: ['<all_urls>'], allFrames: true, js: ['inject/selection-watch.js'], runAt: 'document_start' }]);
    // Registered scripts only load on new page loads; put it in the tabs that are already open too.
    for (const t of await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })) {
      chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ['inject/selection-watch.js'] }).catch(() => {});
    }
  } else if (!allowed && watch.length) {
    await chrome.scripting.unregisterContentScripts({ ids: [SELECTION_SCRIPT] });
  }
  const want = !!jsonTabs && allowed;
  if (want && !existing.length) {
    await chrome.scripting.registerContentScripts([{ id: JSON_SCRIPT, matches: ['<all_urls>'], js: ['inject/json-detect.js'], runAt: 'document_idle' }]);
  } else if (!want && existing.length) {
    await chrome.scripting.unregisterContentScripts({ ids: [JSON_SCRIPT] });
  }
}
chrome.permissions.onRemoved.addListener(() => { void syncJsonTabs(); });
chrome.permissions.onAdded.addListener(() => { void syncJsonTabs(); });
