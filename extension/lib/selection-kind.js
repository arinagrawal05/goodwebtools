// Decide which text tools are worth offering for a selection, so ordinary prose
// doesn't get a "Developer" menu. Pure, so it can be unit-tested outside Chrome.

const MAX = 20000;

function isJson(t) {
  if (!/^[[{]/.test(t) || !/[\]}]$/.test(t)) return false;
  try { JSON.parse(t); return true; } catch { return false; }
}

/** Menu item ids (from lib/menus.js) that fit this selection. `sel-hash`/`sel-regex` ride along with any other. */
export function devItemsFor(text) {
  const t = String(text || '').slice(0, MAX).trim();
  const out = new Set();
  if (!t) return out;
  if (isJson(t)) { out.add('sel-json'); out.add('sel-json-tree'); }
  if (/^eyJ[\w-]*\.[\w-]+\.[\w-]*$/.test(t)) out.add('sel-jwt');
  if (!/\s/.test(t) && t.length >= 8 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(t) && !/^\d+$/.test(t)) out.add('sel-base64');
  if (/%[0-9a-f]{2}/i.test(t) || /^https?:\/\/\S+$/i.test(t)) out.add('sel-url');
  if (/^\d{10}(\d{3})?$/.test(t) || /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/.test(t)) out.add('sel-time');
  if (/^\s*(select|insert\s+into|update|delete\s+from|with|create\s+table|alter\s+table)\b/i.test(t)) out.add('sel-sql');
  if (/^(#{1,6}\s\S|\s*[-*]\s\S|\s*\d+\.\s\S|```)/m.test(t) || /\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)/.test(t)) out.add('sel-md');
  if (/[{};]|=>|<\/?[a-z][\w-]*>/i.test(t) && t.length > 2) out.add('sel-regex');
  if (out.size) { out.add('sel-hash'); out.add('sel-regex'); }
  return out;
}

export const DEV_ITEM_IDS = ['sel-json', 'sel-json-tree', 'sel-base64', 'sel-hash', 'sel-jwt', 'sel-url', 'sel-time', 'sel-sql', 'sel-regex', 'sel-md'];

/** The always-on text tools (shown for plain selected text, never for a selected link or file name). */
export const TEXT_ITEM_IDS = ['sel-count', 'sel-speak', 'sel-case', 'sel-qr', 'sel-compare'];
