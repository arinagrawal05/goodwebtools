// File-type aware right-click actions that run inside the extension (no website).
// Pure data + helpers, so they can be unit-tested outside Chrome.

/** File kinds the menu knows about. `contexts` = where the menu can show for it. */
export const FILE_TYPES = {
  pdf: { exts: ['pdf'], contexts: ['link', 'page'] },
  image: { exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'], contexts: ['image', 'link'] },
  json: { exts: ['json'], contexts: ['link', 'page'] },
  csv: { exts: ['csv', 'tsv'], contexts: ['link', 'page'] },
};

/**
 * Local actions per file kind. `message` is the i18n key of the menu title, `run`
 * the handler name in lib/local-actions.js. Only the actions for the right-clicked
 * file's kind are ever shown.
 */
export const LOCAL_ACTIONS = [
  // PDF
  { id: 'pdf-info', type: 'pdf', message: 'locPdfInfo', run: 'pdfInfo' },
  { id: 'pdf-split', type: 'pdf', message: 'locPdfSplit', run: 'pdfSplit' },
  { id: 'pdf-rotate', type: 'pdf', message: 'locPdfRotate', run: 'pdfRotate' },
  { id: 'pdf-merge', type: 'pdf', message: 'locPdfMerge', run: 'pdfMerge' },
  { id: 'pdf-compress', type: 'pdf', message: 'locPdfCompress', run: 'pdfCompress' },
  { id: 'pdf-strip', type: 'pdf', message: 'locPdfStrip', run: 'pdfStrip' },
  // Image
  { id: 'image-png', type: 'image', message: 'locImgPng', run: 'imageConvert', args: { format: 'png' } },
  { id: 'image-jpg', type: 'image', message: 'locImgJpg', run: 'imageConvert', args: { format: 'jpg' } },
  { id: 'image-webp', type: 'image', message: 'locImgWebp', run: 'imageConvert', args: { format: 'webp' } },
  { id: 'image-compress', type: 'image', message: 'locImgCompress', run: 'imageCompress' },
  { id: 'image-half', type: 'image', message: 'locImgHalf', run: 'imageResize', args: { scale: 0.5 } },
  { id: 'image-rotate', type: 'image', message: 'locImgRotate', run: 'imageRotate' },
  // JSON
  { id: 'json-format', type: 'json', message: 'locJsonFormat', run: 'jsonFormat', args: { indent: 2 } },
  { id: 'json-minify', type: 'json', message: 'locJsonMinify', run: 'jsonFormat', args: { indent: 0 } },
  { id: 'json-csv', type: 'json', message: 'locJsonCsv', run: 'jsonToCsv' },
  // CSV
  { id: 'csv-json', type: 'csv', message: 'locCsvJson', run: 'csvToJson' },
];

/**
 * "Open in tool": site tools that take this kind of file (the file is handed over
 * pre-loaded, like the existing image items). Ids match data/tools-index.json.
 */
export const OPEN_ACTIONS = {
  pdf: ['pdf-compress', 'pdf-split', 'pdf-rotate', 'pdf-organize', 'pdf-merge', 'pdf-to-image', 'pdf-to-docx', 'pdf-sign', 'pdf-watermark', 'pdf-protect', 'pdf-unlock', 'pdf-scrub-metadata'],
  image: ['image-convert', 'image-compress', 'image-resize', 'image-crop', 'image-bg-remove', 'image-annotate', 'image-watermark', 'image-palette', 'image-ocr', 'image-upscale', 'images-to-pdf'],
  json: ['json-format', 'json-viewer', 'json-yaml', 'json-xml', 'json-toml', 'json-compare'],
  csv: ['csv-json'],
};

export const WEB_PREFIX = 'web';
export const webMenuId = (tool, type, ctx) => `${WEB_PREFIX}:${tool}:${type}:${ctx}`;

/** Inverse of webMenuId; null for any other menu item. */
export function parseWebMenuId(menuItemId) {
  const [prefix, tool, type, ctx] = String(menuItemId).split(':');
  if (prefix !== WEB_PREFIX || !OPEN_ACTIONS[type]?.includes(tool)) return null;
  return { tool, type, ctx };
}

/** Submenu ids: one "Do it here" and one "Open in tool" per (file kind, context). */
export const groupId = (kind, type, ctx) => `gwt-${ctx}-${type}-${kind}`;

/** Where a file kind's menus show, with the URL patterns that restrict them. */
export function typeSurfaces(type) {
  const patterns = urlPatterns(type);
  return FILE_TYPES[type].contexts.map((ctx) => {
    // A right-clicked <img> is already known to be an image, whatever its URL looks like
    // (CDN images often have no extension), so don't filter it by URL.
    if (type === 'image' && ctx === 'image') return { ctx };
    return { ctx, ...(ctx === 'page' ? { documentUrlPatterns: patterns } : { targetUrlPatterns: patterns }) };
  });
}

export const LOCAL_PREFIX = 'loc';

export function findLocalAction(id) {
  return LOCAL_ACTIONS.find((a) => a.id === id) || null;
}

/** Menu item id for an action in a context, e.g. "loc:pdf-split:link". */
export const localMenuId = (action, ctx) => `${LOCAL_PREFIX}:${action.id}:${ctx}`;

/** Inverse of localMenuId; null for any other menu item. */
export function parseLocalMenuId(menuItemId) {
  const [prefix, id, ctx] = String(menuItemId).split(':');
  if (prefix !== LOCAL_PREFIX) return null;
  const action = findLocalAction(id);
  return action ? { action, ctx } : null;
}

const MIME_TO_TYPE = {
  'application/pdf': 'pdf',
  'application/json': 'json',
  'text/csv': 'csv',
  'text/tab-separated-values': 'csv',
};

/** File kind of a URL: by extension (query/hash ignored), or by MIME for data: URLs. */
export function typeFromUrl(url) {
  if (!url) return null;
  if (url.startsWith('data:')) {
    const mime = (/^data:([^;,]+)/.exec(url) || [])[1]?.toLowerCase() || '';
    return mime.startsWith('image/') ? 'image' : MIME_TO_TYPE[mime] || null;
  }
  let path = url;
  try { path = new URL(url).pathname; } catch { path = url.split(/[?#]/)[0]; }
  const ext = /\.([a-z0-9]{2,5})$/i.exec(path)?.[1]?.toLowerCase();
  if (!ext) return null;
  return Object.keys(FILE_TYPES).find((t) => FILE_TYPES[t].exts.includes(ext)) || null;
}

/**
 * Match patterns that select a kind's files. Chrome match patterns are
 * case-sensitive, so lower- and upper-case extensions are both listed.
 */
export function urlPatterns(type) {
  const out = [];
  for (const ext of FILE_TYPES[type].exts) {
    for (const e of [ext, ext.toUpperCase()]) {
      out.push(`*://*/*.${e}`, `*://*/*.${e}?*`, `file:///*.${e}`);
    }
  }
  return out;
}

/** The URL an entry acts on, given Chrome's click info. */
export function targetUrl(ctx, info) {
  if (ctx === 'image') return info.srcUrl || '';
  if (ctx === 'link') return info.linkUrl || '';
  return info.pageUrl || '';
}

/** "Name.ext" from a URL, falling back to a default. */
export function fileNameFromUrl(url, fallback = 'file') {
  try {
    const n = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    if (n) return n.slice(0, 120);
  } catch { /* data: URL */ }
  return fallback;
}

/** Split "report.final.pdf" → { base: "report.final", ext: "pdf" }. */
export function splitName(name) {
  const m = /^(.*?)(?:\.([a-z0-9]{1,5}))?$/i.exec(name);
  return { base: m[1] || 'file', ext: (m[2] || '').toLowerCase() };
}
