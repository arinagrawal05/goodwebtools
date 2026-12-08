// Mixpanel analytics for thetools.site — a tiny first-party client (no SDK, no
// cookies) that posts to Mixpanel's HTTP tracking API.
//
// Privacy rules (see /privacy):
//   • Nothing is sent until the visitor accepts the cookie banner ('tt-consent' =
//     'granted'). Before that, events wait in memory only; declining drops them.
//   • Only production hosts (and the desktop app) report; forks/staging/localhost don't.
//   • We never send file contents, file names, typed text or tool results — only
//     tool ids, coarse buckets (size/length), file extensions and UI labels.
import { MIXPANEL_TOKEN, MIXPANEL_API_HOST, GA_ALLOWED_HOSTS } from '@/config';
import {
  parsePath,
  classifySource,
  detectSurface,
  deviceType,
  browserName,
  osName,
  hostOf,
  type Attribution,
  type Surface,
} from '@/lib/analytics-utils';

type Props = Record<string, unknown>;

interface Queued { event: string; props: Props; time: number }

const CONSENT_KEY = 'tt-consent';
const ID_KEY = 'tt-aid';
const FIRST_TOUCH_KEY = 'tt-ft';
const SESSION_KEY = 'tt-sess';
const MAX_QUEUE = 40;
const MAX_EVENTS_PER_PAGE = 300;

interface SessionState {
  id: string;
  start: number;
  pages: number;
  landing_path: string;
  attribution: Attribution;
  surface: Surface;
}

interface ToolContext { id: string; name?: string; category?: string; status?: string }

const isBrowser = typeof window !== 'undefined';
const debug = isBrowser && (import.meta.env.PUBLIC_MIXPANEL_DEBUG === '1' || import.meta.env.PUBLIC_MIXPANEL_DEBUG === 'true');

let consent: 'granted' | 'denied' | 'unknown' = 'unknown';
let distinctId = '';
let session: SessionState | null = null;
let firstTouch: (Attribution & { landing_path: string; ts: number }) | null = null;
let toolCtx: ToolContext | null = null;
let queue: Queued[] = [];
let pageEvents = 0;
let initialised = false;
let extensionInstalled: boolean | undefined;

/** Signals only available at load time (the hash is cleared once a hand-off is consumed). */
const entry = isBrowser
  ? {
      handoff: /#tt-handoff=/.test(location.hash),
      search: location.search,
      referrer: document.referrer,
    }
  : { handoff: false, search: '', referrer: '' };

const uuid = (): string =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

function enabledHere(): boolean {
  if (!isBrowser || !MIXPANEL_TOKEN) return false;
  return '__TAURI__' in window || GA_ALLOWED_HOSTS.includes(location.hostname);
}

/** True when events would be logged/sent from this page (token + production host, or debug mode). */
export function analyticsActive(): boolean {
  return debug || enabledHere();
}

function currentSurface(): Surface {
  const nav = navigator as Navigator & { standalone?: boolean };
  let inIframe = false;
  try { inIframe = window.self !== window.top; } catch { inIframe = true; }
  return detectSurface({
    search: entry.search,
    hash: entry.handoff ? '#tt-handoff=x' : location.hash,
    tauri: '__TAURI__' in window,
    standalone: (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || nav.standalone === true,
    inIframe,
    parentOrigin: (location.ancestorOrigins && location.ancestorOrigins[0]) || undefined,
  });
}

function readJSON<T>(storage: Storage, key: string): T | null {
  try { const v = storage.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
function writeJSON(storage: Storage, key: string, value: unknown): void {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
}

function newSession(): SessionState {
  const surface = currentSurface();
  const attribution = classifySource({ referrer: entry.referrer, search: entry.search, hostname: location.hostname, surface });
  return {
    id: uuid(),
    start: Date.now(),
    pages: 0,
    landing_path: parsePath(location.pathname).path,
    attribution,
    surface,
  };
}

/** Restore (after consent) or create the visitor id, session and first-touch record. */
function hydrateState(): void {
  try {
    distinctId = localStorage.getItem(ID_KEY) || '';
    if (!distinctId) { distinctId = uuid(); localStorage.setItem(ID_KEY, distinctId); }
  } catch { distinctId = distinctId || uuid(); }

  const stored = readJSON<SessionState>(sessionStorage, SESSION_KEY);
  if (stored) {
    // A session already started this tab: keep it, but carry over any pre-consent page counts.
    const pages = Math.max(stored.pages, session?.pages ?? 0);
    session = { ...stored, pages };
  } else {
    session = session ?? newSession();
  }
  writeJSON(sessionStorage, SESSION_KEY, session);

  const ft = readJSON<NonNullable<typeof firstTouch>>(localStorage, FIRST_TOUCH_KEY);
  if (ft) firstTouch = ft;
  else {
    firstTouch = { ...session.attribution, landing_path: session.landing_path, ts: Date.now() };
    writeJSON(localStorage, FIRST_TOUCH_KEY, firstTouch);
  }
}

function persistSession(): void {
  if (consent === 'granted' && session) writeJSON(sessionStorage, SESSION_KEY, session);
}

/** Properties attached to EVERY event, so any event can be sliced by source, surface, tool, language… */
function superProps(): Props {
  const s = session ?? (session = newSession());
  const page = parsePath(location.pathname);
  const ua = navigator.userAgent;
  const a = s.attribution;
  const ft = firstTouch;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return {
    // Where they came from
    traffic_source: a.traffic_source,
    traffic_medium: a.traffic_medium,
    referrer_domain: a.referrer_domain,
    utm_source: a.utm_source,
    utm_medium: a.utm_medium,
    utm_campaign: a.utm_campaign,
    utm_content: a.utm_content,
    utm_term: a.utm_term,
    landing_path: s.landing_path,
    first_touch_source: ft?.traffic_source,
    first_touch_medium: ft?.traffic_medium,
    first_touch_referrer_domain: ft?.referrer_domain,
    first_touch_utm_campaign: ft?.utm_campaign,
    first_touch_landing_path: ft?.landing_path,
    is_returning_visitor: ft ? ft.ts < s.start - 1000 : false,
    // Which container they're in
    surface: s.surface,
    from_extension: s.surface === 'extension_sidepanel' || s.surface === 'extension_launched' || a.traffic_source === 'extension',
    extension_installed: extensionInstalled,
    handoff_entry: entry.handoff || undefined,
    is_desktop_app: '__TAURI__' in window,
    // Where they are
    page_type: page.page_type,
    page_path: page.path,
    page_name: page.page_name,
    tool_id: toolCtx?.id ?? page.tool_id,
    tool_category: toolCtx && toolCtx.id === page.tool_id ? toolCtx.category : undefined,
    category_slug: page.category_slug,
    guide_slug: page.guide_slug,
    lang: location.pathname.startsWith('/id') ? 'id' : 'en',
    theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    // Who/what they are
    device_type: nav.userAgentData?.mobile ? 'mobile' : deviceType(window.innerWidth, ua),
    viewport_width: window.innerWidth,
    viewport_height: window.innerHeight,
    $browser: browserName(ua),
    $os: osName(ua),
    $current_url: location.origin + location.pathname,
    $referrer: entry.referrer || undefined,
    $referring_domain: hostOf(entry.referrer) || undefined,
    // Session / build
    session_id: s.id,
    session_page_count: s.pages,
    session_seconds: Math.round((Date.now() - s.start) / 1000),
    build_sha: import.meta.env.PUBLIC_BUILD_SHA || 'dev',
    app: 'thetools.site',
  };
}

function clean(p: Props): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') out[k] = v;
  return out;
}

function toBase64Utf8(text: string): string {
  let bin = '';
  new TextEncoder().encode(text).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

function send(batch: { event: string; properties: Props }[]): void {
  const url = `${MIXPANEL_API_HOST}/track/?verbose=0&ip=1`;
  const body = new URLSearchParams({ data: toBase64Utf8(JSON.stringify(batch)) });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return;
  } catch { /* fall through to fetch */ }
  void fetch(url, { method: 'POST', body, keepalive: true, mode: 'no-cors' }).catch(() => {});
}

function emit(event: string, props: Props, time: number): void {
  const properties = clean({
    ...superProps(),
    ...props,
    token: MIXPANEL_TOKEN,
    distinct_id: distinctId,
    $device_id: distinctId,
    $insert_id: uuid().replace(/-/g, '').slice(0, 24),
    time,
  });
  if (debug) {
    console.debug('[analytics]', event, properties);
    if (!enabledHere()) return;
  }
  send([{ event, properties }]);
}

/** Track an event. Safe to call anywhere, any time: it no-ops when analytics is off or declined. */
export function track(event: string, props: Props = {}): void {
  if (!isBrowser || !analyticsActive() || consent === 'denied') return;
  if (pageEvents++ >= MAX_EVENTS_PER_PAGE) return;
  const time = Date.now();
  if (consent === 'granted') { emit(event, props, time); return; }
  // Waiting for a decision: hold in memory (never persisted, never sent).
  if (queue.length < MAX_QUEUE) queue.push({ event, props: { ...props, ...snapshotProps() }, time });
}

/** Page context captured at queue time, so a flushed event reports the page it happened on. */
function snapshotProps(): Props {
  const p = parsePath(location.pathname);
  return { page_type: p.page_type, page_path: p.path, page_name: p.page_name, tool_id: toolCtx?.id ?? p.tool_id, category_slug: p.category_slug, guide_slug: p.guide_slug };
}

function onConsent(value: 'granted' | 'denied'): void {
  consent = value;
  if (value === 'denied') { queue = []; return; }
  hydrateState();
  const pending = queue;
  queue = [];
  if (pending.length) track('Consent Granted', { queued_events: pending.length });
  else track('Consent Granted');
  // Replay, oldest first, keeping their original timestamps.
  for (const q of pending) emit(q.event, q.props, q.time);
}

/** Record which tool the visitor is on, so every later event carries its id and category. */
export function setToolContext(ctx: ToolContext | null): void { toolCtx = ctx; }
export function getToolContext(): ToolContext | null { return toolCtx; }

/** Called once per page view (initial load + each Astro client-side navigation). */
let lastViewKey = '';
let lastViewAt = 0;
export function trackPageView(): void {
  if (!analyticsActive()) return;
  // The initial load fires both our direct call and astro:page-load — count it once.
  const key = location.href;
  if (key === lastViewKey && Date.now() - lastViewAt < 800) return;
  lastViewKey = key; lastViewAt = Date.now();
  toolCtx = null; // a new page clears the previous tool
  pageEvents = 0;
  if (!session) session = newSession();
  session.pages += 1;
  persistSession();
  const first = session.pages === 1;
  const nav = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
  if (first) track('Session Started', {});
  track('Page Viewed', {
    page_title: document.title,
    is_landing_page: first,
    load_ms: first && nav ? Math.round(nav.loadEventEnd || nav.domContentLoadedEventEnd) || undefined : undefined,
  });
}

/** Wire everything up. Idempotent; call once from the base layout. */
export function initAnalytics(): void {
  if (!isBrowser || initialised) return;
  initialised = true;
  if (!analyticsActive()) return;

  let stored: string | null = null;
  try { stored = localStorage.getItem(CONSENT_KEY); } catch { /* blocked */ }
  session = newSession();
  if (stored === 'granted') { consent = 'granted'; hydrateState(); }
  else if (stored === 'denied') { consent = 'denied'; return; }

  window.addEventListener('tt:consent', (e) => {
    const v = (e as CustomEvent).detail;
    if (v === 'granted' || v === 'denied') onConsent(v);
  });

  // Is the Companion extension installed? (progressive: resolves a moment later)
  void import('@/services/companion').then(({ detectCompanion }) => detectCompanion(1500)).then((v) => { extensionInstalled = v; }).catch(() => {});

  document.addEventListener('astro:page-load', trackPageView);
  void import('@/lib/analytics-auto').then((m) => m.installAutoTracking());
  trackPageView();
}
