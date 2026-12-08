import { describe, it, expect } from 'vitest';
import { parsePath, classifySource, detectSurface, sizeBucket, lengthBucket, fileExt, sanitizeLabel, deviceType } from './analytics-utils';

describe('parsePath', () => {
  it('classifies pages and strips the locale', () => {
    expect(parsePath('/')).toEqual({ page_type: 'home', path: '/' });
    expect(parsePath('/id/')).toEqual({ page_type: 'home', path: '/' });
    expect(parsePath('/tools/json-format/')).toMatchObject({ page_type: 'tool', tool_id: 'json-format', path: '/tools/json-format' });
    expect(parsePath('/id/tools/base64')).toMatchObject({ page_type: 'tool', tool_id: 'base64' });
    expect(parsePath('/category/pdf/')).toMatchObject({ page_type: 'category', category_slug: 'pdf' });
    expect(parsePath('/guides/x')).toMatchObject({ page_type: 'guide', guide_slug: 'x' });
    expect(parsePath('/privacy/')).toMatchObject({ page_type: 'page', page_name: 'privacy' });
  });
});

describe('classifySource', () => {
  const base = { hostname: 'thetools.site', surface: 'web' as const };
  it('direct when there is no referrer', () => {
    expect(classifySource({ ...base, referrer: '', search: '' }).traffic_source).toBe('direct');
  });
  it('extension via utm_source or surface', () => {
    expect(classifySource({ ...base, referrer: '', search: '?utm_source=extension&utm_medium=popup' })).toMatchObject({ traffic_source: 'extension', traffic_medium: 'popup' });
    expect(classifySource({ ...base, surface: 'extension_sidepanel', referrer: '', search: '?embed=1' }).traffic_source).toBe('extension');
  });
  it('search, social, ai, referral, internal, paid', () => {
    expect(classifySource({ ...base, referrer: 'https://www.google.com/', search: '' }).traffic_source).toBe('organic_search');
    expect(classifySource({ ...base, referrer: 'https://t.co/abc', search: '' }).traffic_source).toBe('social');
    expect(classifySource({ ...base, referrer: 'https://chatgpt.com/', search: '' }).traffic_source).toBe('ai_assistant');
    expect(classifySource({ ...base, referrer: 'https://some-blog.dev/post', search: '' })).toMatchObject({ traffic_source: 'referral', referrer_domain: 'some-blog.dev' });
    expect(classifySource({ ...base, referrer: 'https://thetools.site/tools/x', search: '' }).traffic_source).toBe('internal');
    expect(classifySource({ ...base, referrer: 'https://www.google.com/', search: '?gclid=1' }).traffic_source).toBe('paid');
  });
  it('lowercases and keeps utm params', () => {
    expect(classifySource({ ...base, referrer: '', search: '?utm_source=Newsletter&utm_campaign=Dec' })).toMatchObject({ traffic_source: 'email', utm_campaign: 'dec' });
  });
});

describe('detectSurface', () => {
  const i = { search: '', hash: '', tauri: false, standalone: false, inIframe: false };
  it('detects each container', () => {
    expect(detectSurface(i)).toBe('web');
    expect(detectSurface({ ...i, tauri: true })).toBe('desktop_app');
    expect(detectSurface({ ...i, standalone: true })).toBe('pwa');
    expect(detectSurface({ ...i, search: '?embed=1', inIframe: true, parentOrigin: 'chrome-extension://abc' })).toBe('extension_sidepanel');
    expect(detectSurface({ ...i, search: '?embed=1', inIframe: true, parentOrigin: 'https://other.com' })).toBe('embedded_iframe');
    expect(detectSurface({ ...i, hash: '#tt-handoff=abcdefgh' })).toBe('extension_launched');
  });
});

describe('buckets and sanitizers', () => {
  it('sizeBucket / lengthBucket', () => {
    expect(sizeBucket(0)).toBe('0');
    expect(sizeBucket(5 * 1024)).toBe('<10KB');
    expect(sizeBucket(5 * 1024 * 1024)).toBe('1-10MB');
    expect(sizeBucket(3 * 1024 ** 3)).toBe('>1GB');
    expect(lengthBucket(0)).toBe('0');
    expect(lengthBucket(50)).toBe('11-100');
    expect(lengthBucket(20000)).toBe('>10K');
  });
  it('fileExt never returns the name', () => {
    expect(fileExt('Tax Return 2024.PDF')).toBe('pdf');
    expect(fileExt('noext')).toBe('');
  });
  it('sanitizeLabel drops anything that could be user data', () => {
    expect(sanitizeLabel('  Compress  ')).toBe('Compress');
    expect(sanitizeLabel('Remove passport.jpg')).toBeUndefined();
    expect(sanitizeLabel('me@example.com')).toBeUndefined();
    expect(sanitizeLabel('Order 1234567')).toBeUndefined();
    expect(sanitizeLabel('x'.repeat(41))).toBeUndefined();
    expect(sanitizeLabel('')).toBeUndefined();
  });
  it('deviceType', () => {
    expect(deviceType(1400, 'Mozilla/5.0 (Macintosh)')).toBe('desktop');
    expect(deviceType(400, 'Mozilla/5.0 (iPhone) Mobile')).toBe('mobile');
    expect(deviceType(800, 'Mozilla/5.0 (iPad)')).toBe('tablet');
  });
});
