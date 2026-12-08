// Tells the extension what is selected, ahead of the right-click, so the menu
// can hide tools that make no sense for it. Sends text to the extension only;
// nothing leaves the browser. Registered only when the user grants site access.
(() => {
  let timer = 0;
  let last = '';
  const read = () => {
    const el = document.activeElement;
    if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') && typeof el.selectionStart === 'number') {
      return el.value.slice(el.selectionStart, el.selectionEnd);
    }
    return String(window.getSelection() || '');
  };
  // After the extension is reloaded or updated, this copy keeps running in open tabs but
  // can no longer reach it (chrome.runtime is gone and sendMessage throws). Stop quietly.
  const alive = () => { try { return !!chrome.runtime?.id; } catch { return false; } };
  const stop = () => {
    clearTimeout(timer);
    for (const [type, fn, capture] of listeners) document.removeEventListener(type, fn, capture);
  };
  // Selected link text (a file's name, say) isn't "plain text": the link's own menu applies instead.
  const inLink = (e) => {
    const sel = window.getSelection();
    const node = sel && sel.rangeCount ? sel.getRangeAt(0).commonAncestorContainer : null;
    const el = (n) => (n && n.nodeType === 1 ? n : n && n.parentElement);
    return !!(el(node)?.closest('a[href]') || (e && e.target && el(e.target)?.closest?.('a[href]')));
  };
  const send = (e) => {
    if (!alive()) { stop(); return; }
    const text = read().slice(0, 20000);
    const link = inLink(e instanceof Event ? e : null);
    const sig = `${link ? 1 : 0}:${text}`;
    if (sig === last) return;
    last = sig;
    if (!text) return;
    try {
      chrome.runtime.sendMessage({ type: 'selection', text, inLink: link }).catch(() => {});
    } catch {
      stop();
    }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(send, 120); };
  const listeners = [
    ['selectionchange', later, false],
    ['mouseup', later, true],
    ['keyup', later, true],
    // Last chance if the above missed it (e.g. selection inside an input).
    ['contextmenu', send, true],
  ];
  for (const [type, fn, capture] of listeners) document.addEventListener(type, fn, capture);
})();
