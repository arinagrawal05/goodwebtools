// "Extension context invalidated": after the extension is reloaded, the content scripts already
// running in open tabs lose chrome.runtime. They must go quiet, not throw on every selection.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';

const load = (file) => (0, eval)(readFileSync(`extension/${file}`, 'utf8'));
const selectText = (text) => {
  const ta = document.createElement('textarea');
  ta.value = text; document.body.append(ta); ta.focus(); ta.setSelectionRange(0, text.length);
  return ta;
};

describe('selection-watch.js', () => {
  const errors = [];
  const onError = (e) => errors.push(e.error || e.message);
  beforeEach(() => { vi.useFakeTimers(); errors.length = 0; window.addEventListener('error', onError); });
  afterEach(() => { vi.useRealTimers(); window.removeEventListener('error', onError); delete globalThis.chrome; document.body.innerHTML = ''; });

  it('sends the selection to the extension', () => {
    const sendMessage = vi.fn(() => Promise.resolve());
    globalThis.chrome = { runtime: { id: 'abc', sendMessage } };
    load('inject/selection-watch.js');
    selectText('{"a":1}').dispatchEvent(new Event('contextmenu', { bubbles: true }));
    expect(sendMessage).toHaveBeenCalledWith({ type: 'selection', text: '{"a":1}', inLink: false });
  });

  it('does not throw once the extension is gone (chrome.runtime undefined)', () => {
    globalThis.chrome = { runtime: { id: 'abc', sendMessage: vi.fn(() => Promise.resolve()) } };
    load('inject/selection-watch.js');
    globalThis.chrome = {}; // what an orphaned tab sees after a reload
    const ta = selectText('hello world');
    expect(() => { ta.dispatchEvent(new Event('contextmenu', { bubbles: true })); vi.runAllTimers(); }).not.toThrow();
    expect(errors).toEqual([]);
  });

  it('does not throw when sendMessage itself throws "Extension context invalidated"', () => {
    const sendMessage = vi.fn(() => { throw new Error('Extension context invalidated.'); });
    globalThis.chrome = { runtime: { id: 'abc', sendMessage } };
    load('inject/selection-watch.js');
    const ta = selectText('some text');
    expect(() => { ta.dispatchEvent(new Event('contextmenu', { bubbles: true })); vi.runAllTimers(); }).not.toThrow();
    // and stops listening afterwards
    sendMessage.mockClear();
    selectText('other text').dispatchEvent(new Event('contextmenu', { bubbles: true }));
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

describe('content.js (web-app bridge)', () => {
  it('answers "not available" instead of throwing when the extension is gone', async () => {
    globalThis.chrome = { runtime: { id: 'abc', getManifest: () => ({ version: '1' }), sendMessage: vi.fn() } };
    const posted = [];
    window.addEventListener('message', (e) => { if (e.data?.source === 'gwt-ext') posted.push(e.data); });
    load('content.js');
    globalThis.chrome = {}; // extension reloaded
    // (jsdom's postMessage leaves event.source empty, which content.js requires to be the window)
    const fromPage = (data) => window.dispatchEvent(new MessageEvent('message', { data: { source: 'gwt-page', ...data }, source: window }));
    fromPage({ type: 'handoff-get', id: 7, handoffId: 'x' });
    fromPage({ type: 'capture', id: 8 });
    fromPage({ type: 'ping', id: 9 });
    await new Promise((r) => setTimeout(r, 20));
    expect(posted.find((m) => m.type === 'handoff-result' && m.id === 7)).toMatchObject({ ok: false });
    expect(posted.find((m) => m.type === 'capture-result' && m.id === 8)).toMatchObject({ ok: false, error: 'extension-reloaded' });
    expect(posted.find((m) => m.type === 'pong' && m.id === 9)).toBeUndefined();
    delete globalThis.chrome;
  });
});
