// Delegated, tool-agnostic tracking. One set of document-level listeners gives every
// tool (200+) the same events without touching each island:
//   Link Clicked / Extension Install Clicked / Support Link Clicked / Outbound Link Clicked
//   Tool Action · Tool Option Changed · Text Entered · File Selected · Tool Used
//   Result Copied · Client Error · Page Engaged · PWA Installed
// Tool-scoped events only fire inside an element marked `data-tt-tool` (see ToolHost).
import { track, getToolContext } from '@/lib/analytics';
import { CHROME_EXTENSION_URL } from '@/config';
import { parsePath, hostOf, sizeBucket, lengthBucket, fileExt, sanitizeLabel } from '@/lib/analytics-utils';

const LAST_CLICK_KEY = 'tt-last-click';

let installed = false;
let toolUsedThisPage = false;
let interactions = 0;
let maxScroll = 0;
let activeMs = 0;
let visibleSince = 0;
let engagedSent = false;
let errorsThisPage = 0;
const textSeen = new Set<Element>();
const lastOptionAt = new Map<string, number>();

const toolOf = (el: Element | null): string | undefined =>
  el?.closest<HTMLElement>('[data-tt-tool]')?.dataset.ttTool || undefined;

/** First meaningful interaction with a tool on this page view = activation. */
function markToolUsed(trigger: string, props: Record<string, unknown> = {}): void {
  if (toolUsedThisPage) return;
  toolUsedThisPage = true;
  const ctx = getToolContext();
  track('Tool Used', { trigger, tool_id: ctx?.id, tool_category: ctx?.category, ...props });
}

/** Where on the page a link/button lives: header, footer, main, … or an explicit data-track-loc. */
function locationOf(el: Element): string {
  const explicit = el.closest<HTMLElement>('[data-track-loc]')?.dataset.trackLoc;
  if (explicit) return explicit;
  if (el.closest('[data-testid=extension-promo]')) return 'extension_promo';
  if (el.closest('nav[aria-label="Jump to category"]')) return 'category_jump_nav';
  if (el.closest('[cmdk-root]')) return 'search_palette';
  if (el.closest('header')) return 'header';
  if (el.closest('footer')) return 'footer';
  if (el.closest('aside')) return 'sidebar';
  if (el.closest('nav')) return 'nav';
  if (el.closest('main')) return 'main';
  return 'other';
}

function controlLabel(el: Element): string | undefined {
  const h = el as HTMLElement;
  const labelled = el.getAttribute('aria-label') || el.getAttribute('title');
  const byFor = (el as HTMLInputElement).id ? document.querySelector(`label[for="${CSS.escape((el as HTMLInputElement).id)}"]`)?.textContent : undefined;
  const wrapped = el.closest('label')?.textContent;
  return sanitizeLabel(labelled) ?? sanitizeLabel(byFor) ?? sanitizeLabel(wrapped) ?? sanitizeLabel(h.innerText ?? h.textContent);
}

function onClick(e: MouseEvent): void {
  interactions++;
  const target = e.target as Element | null;
  if (!target?.closest) return;

  const a = target.closest<HTMLAnchorElement>('a[href]');
  if (a) {
    handleLink(a);
    return;
  }

  const btn = target.closest<HTMLElement>('button, [role=button], [role=tab], [role=menuitem], summary');
  if (!btn || btn.closest('[data-no-track]')) return;
  const toolId = toolOf(btn);
  if (!toolId) return;
  const label = controlLabel(btn);
  track('Tool Action', {
    tool_id: toolId,
    action_label: label,
    element: btn.getAttribute('role') || btn.tagName.toLowerCase(),
    is_primary: /primary|accent/.test(btn.className) || undefined,
  });
  markToolUsed('button', { action_label: label });
}

function handleLink(a: HTMLAnchorElement): void {
  let url: URL;
  try { url = new URL(a.href, location.href); } catch { return; }
  if (!/^https?:$/.test(url.protocol) && url.protocol !== 'mailto:') return;
  const where = locationOf(a);
  const label = sanitizeLabel(a.getAttribute('aria-label') || a.textContent);

  if (a.href.startsWith(CHROME_EXTENSION_URL) || /chromewebstore\.google\.com|chrome\.google\.com\/webstore/.test(a.href)) {
    track('Extension Install Clicked', { link_location: where, link_label: label });
    return;
  }
  if (/buymeacoffee\.com|polar\.sh/.test(url.hostname)) {
    track('Support Link Clicked', { link_location: where, link_label: label });
    return;
  }
  if (url.protocol === 'mailto:') { track('Contact Link Clicked', { link_location: where }); return; }
  if (url.origin !== location.origin) {
    const isDownload = /github\.com$/.test(url.hostname) && /\/releases\//.test(url.pathname);
    track(isDownload ? 'Desktop Download Clicked' : 'Outbound Link Clicked', {
      link_location: where,
      link_label: label,
      target_domain: hostOf(url.href),
      target_path: url.pathname.slice(0, 80),
      asset: isDownload ? url.pathname.split('/').pop()?.slice(0, 80) : undefined,
    });
    return;
  }
  // Internal navigation: remember how the visitor got to the next page ("entry method").
  const target = parsePath(url.pathname);
  try { sessionStorage.setItem(LAST_CLICK_KEY, JSON.stringify({ loc: where, ts: Date.now(), to: target.tool_id })); } catch { /* ignore */ }
  if (target.page_type === 'tool') {
    track('Tool Link Clicked', { target_tool_id: target.tool_id, link_location: where });
  } else if (target.page_type === 'category') {
    track('Category Link Clicked', { target_category_slug: target.category_slug, link_location: where });
  } else {
    track('Link Clicked', { target_path: target.path, target_page_type: target.page_type, link_location: where, link_label: label });
  }
}

/** How did the visitor arrive at this tool? Consumed by ToolHost's "Tool Opened". */
export function takeEntryMethod(toolId: string): string {
  try {
    const raw = sessionStorage.getItem(LAST_CLICK_KEY);
    if (raw) {
      sessionStorage.removeItem(LAST_CLICK_KEY);
      const c = JSON.parse(raw) as { loc: string; ts: number; to?: string };
      if (Date.now() - c.ts < 30_000 && (!c.to || c.to === toolId)) return `link:${c.loc}`;
    }
  } catch { /* ignore */ }
  return 'direct_url';
}

function onChange(e: Event): void {
  interactions++;
  const el = e.target as HTMLInputElement | HTMLSelectElement | null;
  if (!el?.closest) return;
  const toolId = toolOf(el);
  if (!toolId || el.closest('[data-no-track]')) return;

  if (el instanceof HTMLInputElement && el.type === 'file') {
    reportFiles(Array.from(el.files ?? []), 'picker', toolId, el.multiple);
    return;
  }
  if (el instanceof HTMLInputElement && (el.type === 'password' || el.type === 'email' || el.type === 'tel')) return;
  const isChoice = el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type));
  const isRange = el instanceof HTMLInputElement && el.type === 'range';
  if (!isChoice && !isRange) return;
  const label = controlLabel(el);
  const key = `${toolId}:${label ?? el.name ?? el.type}`;
  const now = Date.now();
  if (now - (lastOptionAt.get(key) ?? 0) < 1000) return; // sliders fire a lot
  lastOptionAt.set(key, now);
  track('Tool Option Changed', {
    tool_id: toolId,
    control: el instanceof HTMLSelectElement ? 'select' : el.type,
    option_label: label,
    // Choice values (format, quality preset, …) are safe; free-form/slider values are not recorded.
    option_value: isChoice ? sanitizeLabel(el instanceof HTMLInputElement && el.type === 'checkbox' ? String(el.checked) : el.value, 30) : undefined,
  });
  markToolUsed('option', { option_label: label });
}

function reportFiles(files: File[], method: string, toolId: string, multiple?: boolean): void {
  if (!files.length) return;
  const total = files.reduce((n, f) => n + f.size, 0);
  const exts = [...new Set(files.map((f) => fileExt(f.name) || (f.type.split('/')[1] ?? '')).filter(Boolean))].slice(0, 6);
  const mimes = [...new Set(files.map((f) => f.type || 'unknown'))].slice(0, 6);
  track('File Selected', {
    tool_id: toolId,
    method, // picker | drop | paste
    file_count: files.length,
    multiple: multiple || files.length > 1,
    file_extensions: exts,
    file_mime_types: mimes,
    total_size_bucket: sizeBucket(total),
    largest_size_bucket: sizeBucket(Math.max(...files.map((f) => f.size))),
  });
  markToolUsed(`file_${method}`, { file_count: files.length });
}

function onDrop(e: DragEvent): void {
  const toolId = toolOf(e.target as Element);
  const files = Array.from(e.dataTransfer?.files ?? []);
  if (toolId && files.length) reportFiles(files, 'drop', toolId);
}

function onPaste(e: ClipboardEvent): void {
  const toolId = toolOf(e.target as Element);
  if (!toolId) return;
  const files = Array.from(e.clipboardData?.files ?? []);
  if (files.length) { reportFiles(files, 'paste', toolId); return; }
  const text = e.clipboardData?.getData('text') ?? '';
  if (text) {
    track('Text Pasted', { tool_id: toolId, length_bucket: lengthBucket(text.length) });
    markToolUsed('paste');
  }
}

function onInput(e: Event): void {
  const el = e.target as HTMLInputElement | HTMLTextAreaElement | null;
  if (!el?.closest || textSeen.has(el)) return;
  const toolId = toolOf(el);
  if (!toolId || el.closest('[data-no-track]')) return;
  const isText = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ['text', 'search', 'url', 'number', ''].includes(el.type));
  if (!isText) return;
  textSeen.add(el); // once per field per page: "they typed", never what or how much per keystroke
  window.setTimeout(() => {
    track('Text Entered', { tool_id: toolId, field: el.tagName.toLowerCase(), length_bucket: lengthBucket(el.value.length) });
  }, 1200);
  markToolUsed('text');
}

function patchClipboard(): void {
  const cb = navigator.clipboard;
  if (!cb?.writeText || (cb.writeText as { __tt?: boolean }).__tt) return;
  const orig = cb.writeText.bind(cb);
  const wrapped = (text: string) => {
    const toolId = getToolContext()?.id;
    const p = orig(text);
    void p.then(() => track('Result Copied', { tool_id: toolId, kind: 'text', length_bucket: lengthBucket(String(text).length) })).catch(() => {});
    return p;
  };
  (wrapped as unknown as { __tt: boolean }).__tt = true;
  try { cb.writeText = wrapped; } catch { /* read-only in some browsers */ }
}

function sendEngaged(reason: string): void {
  if (visibleSince) { activeMs += Date.now() - visibleSince; visibleSince = 0; }
  if (engagedSent || (activeMs < 500 && !interactions)) return;
  engagedSent = true;
  const ctx = getToolContext();
  track('Page Engaged', {
    reason,
    active_seconds: Math.round(activeMs / 1000),
    interactions,
    max_scroll_percent: maxScroll,
    tool_id: ctx?.id,
    tool_used: toolUsedThisPage || undefined,
  });
}

function resetPage(): void {
  toolUsedThisPage = false; interactions = 0; maxScroll = 0; activeMs = 0; engagedSent = false; errorsThisPage = 0;
  visibleSince = document.visibilityState === 'visible' ? Date.now() : 0;
  textSeen.clear();
}

function onScroll(): void {
  const h = document.documentElement;
  const pct = Math.round(((window.scrollY + window.innerHeight) / Math.max(h.scrollHeight, 1)) * 100);
  if (pct > maxScroll) maxScroll = Math.min(100, Math.ceil(pct / 10) * 10);
}

export function installAutoTracking(): void {
  if (installed) return;
  installed = true;
  resetPage();

  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('input', onInput, true);
  document.addEventListener('drop', onDrop, true);
  document.addEventListener('paste', onPaste, true);
  window.addEventListener('scroll', onScroll, { passive: true });
  patchClipboard();

  window.addEventListener('error', (ev) => {
    if (errorsThisPage++ >= 5) return;
    track('Client Error', { kind: 'error', error_name: ev.error?.name, error_message: String(ev.message || '').slice(0, 120) });
  });
  window.addEventListener('unhandledrejection', (ev) => {
    if (errorsThisPage++ >= 5) return;
    const r = ev.reason as { name?: string; message?: string } | undefined;
    track('Client Error', { kind: 'unhandledrejection', error_name: r?.name, error_message: String(r?.message ?? r ?? '').slice(0, 120) });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { sendEngaged('hidden'); }
    else { visibleSince = Date.now(); engagedSent = false; }
  });
  window.addEventListener('pagehide', () => sendEngaged('pagehide'));
  // Client-side navigation: close out the previous page, then reset for the next.
  document.addEventListener('astro:before-swap', () => sendEngaged('navigation'));
  document.addEventListener('astro:page-load', resetPage);

  window.addEventListener('tt-installed', () => track('PWA Installed', {}));
  window.addEventListener('appinstalled', () => track('PWA Installed', {}));
  window.addEventListener('tt-installable', () => track('PWA Install Available', {}));
}
