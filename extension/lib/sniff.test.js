import { describe, it, expect } from 'vitest';
import { sniffFile, isImage, nameWithExt } from './sniff.js';

const bytes = (...a) => new Uint8Array(a);
const text = (s) => new TextEncoder().encode(s);
const riff = (tag) => new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, ...text(tag)]);
const ftyp = (brand) => new Uint8Array([0, 0, 0, 24, ...text('ftyp'), ...text(brand), 0, 0, 0, 0]);

describe('sniffFile', () => {
  it('recognises images by their bytes, not their name or Content-Type', () => {
    expect(sniffFile(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a))).toEqual({ mime: 'image/png', ext: 'png' });
    expect(sniffFile(bytes(0xff, 0xd8, 0xff, 0xe0, 0))).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(sniffFile(text('GIF89a....'))).toEqual({ mime: 'image/gif', ext: 'gif' });
    expect(sniffFile(riff('WEBPVP8 '))).toEqual({ mime: 'image/webp', ext: 'webp' });
    expect(sniffFile(text('BM......'))).toEqual({ mime: 'image/bmp', ext: 'bmp' });
    expect(sniffFile(ftyp('avif'))).toEqual({ mime: 'image/avif', ext: 'avif' });
    expect(sniffFile(ftyp('heic'))).toEqual({ mime: 'image/heic', ext: 'heic' });
    expect(sniffFile(text('%PDF-1.7'))).toEqual({ mime: 'application/pdf', ext: 'pdf' });
  });
  it('recognises SVG, with or without a prolog', () => {
    expect(sniffFile(text('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))?.mime).toBe('image/svg+xml');
    expect(sniffFile(text('<?xml version="1.0"?>\n<!-- c -->\n<svg width="1"></svg>'))?.mime).toBe('image/svg+xml');
  });
  it('rejects what is not an image (an HTML error page served as 200, JSON, empty)', () => {
    expect(sniffFile(text('<!doctype html><html><body>Access denied</body></html>'))).toBeNull();
    expect(sniffFile(text('{"error":"forbidden"}'))).toBeNull();
    expect(sniffFile(new Uint8Array())).toBeNull();
    expect(isImage(null)).toBe(false);
    expect(isImage({ mime: 'application/pdf' })).toBe(false);
  });
});

describe('nameWithExt', () => {
  it('fixes a missing or wrong extension to the real format', () => {
    expect(nameWithExt('https://cdn.x/a/hqdefault', 'webp')).toBe('hqdefault.webp');
    expect(nameWithExt('https://cdn.x/photo.php?id=1', 'png')).toBe('photo.png');
    expect(nameWithExt('https://cdn.x/pic.jpg', 'webp')).toBe('pic.webp');
  });
  it('keeps an already-correct name (jpg/jpeg count as the same)', () => {
    expect(nameWithExt('https://x/a.jpeg', 'jpg')).toBe('a.jpeg');
    expect(nameWithExt('https://x/my%20pic.PNG', 'png')).toBe('my pic.PNG');
  });
  it('falls back for data: and blob: URLs', () => {
    expect(nameWithExt('data:image/png;base64,AAAA', 'png')).toBe('image.png');
    expect(nameWithExt('blob:https://x/1234-abcd', 'png')).toBe('1234-abcd.png');
  });
});
