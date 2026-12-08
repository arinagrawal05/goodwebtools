// Work out what a file really is from its first bytes, not from the server's Content-Type or
// the URL. CDNs often serve images as application/octet-stream (or with the wrong image type,
// or no extension); a site tool that gets such a file refuses it, so the handoff must say
// what it truly is. Pure, so it can be unit-tested outside Chrome.

const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to));

/** { mime, ext } for the bytes, or null if they aren't a known image/PDF. */
export function sniffFile(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 4) return null;
  if (b[0] === 0x89 && ascii(b, 1, 4) === 'PNG') return { mime: 'image/png', ext: 'png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (ascii(b, 0, 4) === 'GIF8') return { mime: 'image/gif', ext: 'gif' };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (ascii(b, 0, 2) === 'BM') return { mime: 'image/bmp', ext: 'bmp' };
  if (ascii(b, 0, 4) === '%PDF') return { mime: 'application/pdf', ext: 'pdf' };
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a)) return { mime: 'image/tiff', ext: 'tiff' };
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return { mime: 'image/x-icon', ext: 'ico' };
  if (b.length >= 12 && ascii(b, 4, 8) === 'ftyp') {
    const brand = ascii(b, 8, 12);
    if (brand === 'avif' || brand === 'avis') return { mime: 'image/avif', ext: 'avif' };
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return { mime: 'image/heic', ext: 'heic' };
  }
  // SVG is text: look for an <svg tag near the start (after any BOM, XML prolog, comments or doctype).
  const head = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 2048))).replace(/^﻿/, '');
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(head)) return { mime: 'image/svg+xml', ext: 'svg' };
  return null;
}

export const isImage = (kind) => !!kind && kind.mime.startsWith('image/');

/** Same format, ignoring jpg/jpeg and tif/tiff spelling. */
const family = (ext) => ({ jpeg: 'jpg', jpe: 'jpg', tif: 'tiff' })[ext] || ext;

/**
 * File name for the handoff: the URL's file name, with its extension corrected to the real format.
 * ("photo.php" → "photo.png"; "pic" → "pic.webp"; "a.jpeg" stays "a.jpeg" for a JPEG.)
 */
export function nameWithExt(url, ext, fallback = 'image') {
  let name = fallback;
  try {
    const u = new URL(url);
    // data: URLs have no file name (their "path" is the MIME type and payload).
    if (u.protocol !== 'data:') name = decodeURIComponent(u.pathname.split('/').pop() || '') || fallback;
  } catch { /* not a URL */ }
  const m = /^(.*?)\.([a-z0-9]{1,5})$/i.exec(name);
  if (m && family(m[2].toLowerCase()) === family(ext)) return name.slice(0, 120);
  return `${(m ? m[1] : name) || fallback}.${ext}`.slice(0, 120);
}
