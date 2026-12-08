// Pure helpers for analytics: no DOM/network access, so they're trivially testable.
// Nothing here ever sees file contents or typed text — only coarse buckets,
// categories and sanitized UI labels.

export type TrafficSource =
  | 'extension'
  | 'desktop_app'
  | 'pwa'
  | 'paid'
  | 'organic_search'
  | 'social'
  | 'ai_assistant'
  | 'email'
  | 'internal'
  | 'referral'
  | 'direct';

export type Surface =
  | 'web'
  | 'extension_sidepanel'
  | 'extension_launched'
  | 'embedded_iframe'
  | 'desktop_app'
  | 'pwa';

export type PageType = 'home' | 'tool' | 'category' | 'guide' | 'page' | 'not_found';

export interface PageInfo {
  page_type: PageType;
  /** Path with the locale prefix removed and no trailing slash ('/' for home). */
  path: string;
  tool_id?: string;
  category_slug?: string;
  guide_slug?: string;
  /** For `page`: the first path segment (about, privacy, extension, …). */
  page_name?: string;
}

const LOCALE_PREFIX = /^\/id(?=\/|$)/;

/** Classify a pathname into a page type + ids. Locale-aware (`/id/...`). */
export function parsePath(pathname: string): PageInfo {
  const stripped = pathname.replace(LOCALE_PREFIX, '') || '/';
  const path = stripped.length > 1 ? stripped.replace(/\/+$/, '') : stripped;
  const seg = path.split('/').filter(Boolean);
  if (seg.length === 0) return { page_type: 'home', path: '/' };
  if (seg[0] === 'tools' && seg[1]) return { page_type: 'tool', path, tool_id: seg[1].replace(/\.md$/, '') };
  if (seg[0] === 'category' && seg[1]) return { page_type: 'category', path, category_slug: seg[1] };
  if (seg[0] === 'guides' && seg[1]) return { page_type: 'guide', path, guide_slug: seg[1] };
  if (seg[0] === '404') return { page_type: 'not_found', path };
  return { page_type: 'page', path, page_name: seg[0] };
}

const SEARCH_HOSTS = /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|brave|startpage|naver|seznam|qwant|kagi)\./i;
const SOCIAL_HOSTS = /(^|\.)(twitter\.com|x\.com|t\.co|facebook\.com|fb\.com|instagram\.com|linkedin\.com|lnkd\.in|reddit\.com|youtube\.com|youtu\.be|pinterest\.com|tiktok\.com|whatsapp\.com|wa\.me|telegram\.org|t\.me|news\.ycombinator\.com|substack\.com|medium\.com|threads\.net|bsky\.app|mastodon\.social|discord\.com|producthunt\.com|dev\.to|hashnode\.com)$/i;
const AI_HOSTS = /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|you\.com|phind\.com|poe\.com|deepseek\.com|grok\.com)$/i;
const MAIL_HOSTS = /(^|\.)(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com)$/i;

export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export interface Attribution {
  traffic_source: TrafficSource;
  /** Finer label: the utm_medium, or the referrer host for referrals/search/social. */
  traffic_medium?: string;
  referrer_domain?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
}

export interface AttributionInput {
  referrer: string;
  search: string;
  hostname: string;
  surface: Surface;
}

/** Where did this visit come from? UTM params win, then the surface, then the referrer. */
export function classifySource({ referrer, search, hostname, surface }: AttributionInput): Attribution {
  const q = new URLSearchParams(search);
  const utm = (k: string) => (q.get(k) || '').toLowerCase().slice(0, 100) || undefined;
  const utm_source = utm('utm_source');
  const utm_medium = utm('utm_medium');
  const refHost = hostOf(referrer);
  const base: Attribution = {
    traffic_source: 'direct',
    referrer_domain: refHost && refHost !== hostname.replace(/^www\./, '') ? refHost : undefined,
    utm_source,
    utm_medium,
    utm_campaign: utm('utm_campaign'),
    utm_content: utm('utm_content'),
    utm_term: utm('utm_term'),
  };
  const done = (traffic_source: TrafficSource, traffic_medium?: string): Attribution => ({
    ...base,
    traffic_source,
    traffic_medium: traffic_medium ?? utm_medium ?? base.referrer_domain,
  });

  if (utm_source === 'extension') return done('extension');
  if (surface === 'extension_sidepanel' || surface === 'extension_launched') return done('extension');
  if (surface === 'desktop_app') return done('desktop_app');
  if (q.has('gclid') || q.has('gbraid') || q.has('wbraid') || /^(cpc|ppc|paid|paidsocial|display|ads?)$/.test(utm_medium || '')) {
    return done('paid');
  }
  if (utm_medium === 'email' || utm_source === 'newsletter' || (base.referrer_domain && MAIL_HOSTS.test(base.referrer_domain))) {
    return done('email');
  }
  if (utm_source && AI_HOSTS.test(utm_source.includes('.') ? utm_source : `${utm_source}.com`)) return done('ai_assistant');
  if (base.referrer_domain) {
    if (AI_HOSTS.test(base.referrer_domain)) return done('ai_assistant');
    if (SEARCH_HOSTS.test(base.referrer_domain)) return done('organic_search');
    if (SOCIAL_HOSTS.test(base.referrer_domain)) return done('social');
    return done('referral');
  }
  if (referrer && !base.referrer_domain) return done('internal');
  if (surface === 'pwa') return done('pwa');
  if (utm_source) return done('referral');
  return done('direct');
}

export interface SurfaceInput {
  search: string;
  hash: string;
  /** Running inside the Tauri desktop app. */
  tauri: boolean;
  standalone: boolean;
  inIframe: boolean;
  /** location.ancestorOrigins[0], where the browser exposes it. */
  parentOrigin?: string;
}

/** Which "container" is the user in: plain web, the extension's side panel, the desktop app, an installed PWA… */
export function detectSurface(i: SurfaceInput): Surface {
  if (i.tauri) return 'desktop_app';
  const embed = /(^|[?&])embed=1(&|$)/.test(i.search);
  if (i.inIframe || embed) {
    return (i.parentOrigin || '').startsWith('chrome-extension://') ? 'extension_sidepanel' : embed || i.inIframe ? (/chrome-extension:/.test(i.parentOrigin || '') ? 'extension_sidepanel' : 'embedded_iframe') : 'web';
  }
  if (/(^|[?&])utm_source=extension(&|$)/.test(i.search) || /#gwt-handoff=/.test(i.hash)) return 'extension_launched';
  if (i.standalone) return 'pwa';
  return 'web';
}

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

export function sizeBucket(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown';
  if (bytes === 0) return '0';
  if (bytes < 10 * KB) return '<10KB';
  if (bytes < 100 * KB) return '10-100KB';
  if (bytes < MB) return '100KB-1MB';
  if (bytes < 10 * MB) return '1-10MB';
  if (bytes < 100 * MB) return '10-100MB';
  if (bytes < GB) return '100MB-1GB';
  return '>1GB';
}

export function lengthBucket(n: number): string {
  if (!Number.isFinite(n) || n < 0) return 'unknown';
  if (n === 0) return '0';
  if (n <= 10) return '1-10';
  if (n <= 100) return '11-100';
  if (n <= 1000) return '101-1K';
  if (n <= 10000) return '1K-10K';
  return '>10K';
}

/** File extension from a name, lowercased (no dot); '' when there is none. Never the name itself. */
export function fileExt(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

/**
 * A short, safe label for a UI control. Returns undefined when the text could carry
 * user data (looks like a file name, e-mail, long number) or is too long to be a
 * control label.
 */
export function sanitizeLabel(raw: string | null | undefined, max = 40): string | undefined {
  const text = (raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  if (text.length > max) return undefined;
  if (/\.[A-Za-z0-9]{2,5}\b/.test(text)) return undefined; // file name / domain
  if (/@/.test(text)) return undefined; // e-mail
  if (/\d{5,}/.test(text)) return undefined; // long number (id, phone, …)
  return text;
}

export function deviceType(width: number, ua: string): 'mobile' | 'tablet' | 'desktop' {
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua) || width < 640) return 'mobile';
  return 'desktop';
}

export function browserName(ua: string): string {
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Other';
}

export function osName(ua: string): string {
  if (/Windows/.test(ua)) return 'Windows';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac OS X|Macintosh/.test(ua)) return 'Mac OS X';
  if (/CrOS/.test(ua)) return 'Chrome OS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}
