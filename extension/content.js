// Bridge between the thetools.site web app and the extension.
//
// The web page can't call chrome.* APIs and doesn't know our extension id, so it
// talks to us with window.postMessage and we relay to the service worker. This
// keeps the bridge working for unpacked / self-hosted builds where the id varies.
//
// Page → us:   { source: 'gwt-page', type: 'ping' | 'capture' | 'handoff-get', id }
// Us → page:   { source: 'gwt-ext',  type: 'pong' | 'capture-result' | 'handoff-result', id, ... }

const PAGE = 'gwt-page';
const EXT = 'gwt-ext';

function post(msg) {
  window.postMessage({ source: EXT, ...msg }, window.location.origin);
}

// After the extension is reloaded or updated, this copy stays in open tabs with a dead
// chrome.runtime. Answer "not available" instead of throwing; a page refresh reconnects.
const alive = () => { try { return !!chrome.runtime?.id; } catch { return false; } };

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== PAGE) return;

  if (!alive()) {
    if (data.type === 'handoff-get') post({ type: 'handoff-result', id: data.id, ok: false });
    if (data.type === 'capture') post({ type: 'capture-result', id: data.id, ok: false, error: 'extension-reloaded' });
    return; // ping: no pong, so the page treats the extension as absent
  }

  if (data.type === 'ping') {
    post({ type: 'pong', id: data.id, version: chrome.runtime.getManifest().version });
    return;
  }

  if (data.type === 'handoff-get') {
    chrome.runtime.sendMessage({ type: 'handoff-get', handoffId: String(data.handoffId || '') }, (res) => {
      const ok = !chrome.runtime.lastError && !!res?.ok;
      post({ type: 'handoff-result', id: data.id, ok, payload: ok ? res.payload : undefined });
    });
    return;
  }

  if (data.type === 'capture') {
    chrome.runtime.sendMessage({ type: 'capture' }, (res) => {
      if (chrome.runtime.lastError) {
        post({ type: 'capture-result', id: data.id, ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      post({ type: 'capture-result', id: data.id, ...res });
    });
  }
});

// Announce presence so a tool mounted after us can detect the extension without polling.
if (alive()) post({ type: 'pong', id: 'hello', version: chrome.runtime.getManifest().version });
