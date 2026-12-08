import { describe, it, expect } from 'vitest';
import { PDFDocument } from '../vendor/pdf-lib.js';
import { unzipSync } from '../vendor/fflate.js';
import { readFileSync } from 'node:fs';
import { buildMenuSpecs, PARENT_ID } from './menus.js';
import { devItemsFor } from './selection-kind.js';
import { OPEN_ACTIONS, webMenuId, parseWebMenuId, groupId, typeSurfaces, LOCAL_ACTIONS, FILE_TYPES, typeFromUrl, urlPatterns, parseLocalMenuId, localMenuId, findLocalAction, fileNameFromUrl, splitName } from './filetypes.js';
import { runLocalAction, parseCsv, toCsv, HANDLERS } from './local-actions.js';

const run = (id, bytes, name) => runLocalAction(findLocalAction(id), bytes, name);

describe('file types', () => {
  it('detects the kind from a URL, ignoring query, hash and case', () => {
    expect(typeFromUrl('https://x.com/a/Report.PDF?download=1#p=2')).toBe('pdf');
    expect(typeFromUrl('https://x.com/a.jpeg')).toBe('image');
    expect(typeFromUrl('file:///Users/me/data.csv')).toBe('csv');
    expect(typeFromUrl('https://x.com/page.html')).toBeNull();
    expect(typeFromUrl('https://x.com/download')).toBeNull();
    expect(typeFromUrl('data:application/pdf;base64,AAAA')).toBe('pdf');
    expect(typeFromUrl('data:image/webp;base64,AAAA')).toBe('image');
  });
  it('only offers actions of the file kind, limited to that kind\'s URLs', () => {
    for (const a of LOCAL_ACTIONS) expect(FILE_TYPES[a.type]).toBeTruthy();
    const specs = buildMenuSpecs((k) => k);
    const pdf = specs.filter((s) => s.id.startsWith('loc:pdf-') || s.id.startsWith('web:') && s.id.includes(':pdf:'));
    expect(pdf.length).toBeGreaterThan(0);
    for (const s of pdf) {
      const pats = s.targetUrlPatterns || s.documentUrlPatterns;
      expect(pats).toContain('*://*/*.pdf');
      expect(pats.some((p) => /\.(png|json|csv)/.test(p))).toBe(false);
    }
    expect(urlPatterns('image')).toContain('*://*/*.PNG?*');
  });
  it('uses document patterns for page entries and target patterns for link entries', () => {
    for (const s of buildMenuSpecs((k) => k).filter((x) => /^(loc|web):/.test(x.id) && !x.id.endsWith(':image'))) {
      const page = s.contexts[0] === 'page';
      expect(page ? s.documentUrlPatterns : s.targetUrlPatterns).toBeTruthy();
      expect(page ? s.targetUrlPatterns : s.documentUrlPatterns).toBeUndefined();
    }
  });
  it('has unique menu ids that round-trip', () => {
    const ids = buildMenuSpecs((k) => k).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const a = findLocalAction('pdf-split');
    expect(parseLocalMenuId(localMenuId(a, 'link'))).toEqual({ action: a, ctx: 'link' });
    expect(parseLocalMenuId('img-compress')).toBeNull();
  });
  it('names files', () => {
    expect(fileNameFromUrl('https://x.com/a/my%20file.pdf')).toBe('my file.pdf');
    expect(splitName('a.b.pdf')).toEqual({ base: 'a.b', ext: 'pdf' });
  });
});

describe('local actions', () => {
  it('every action points at a handler', () => {
    for (const a of LOCAL_ACTIONS) expect(HANDLERS[a.run]).toBeTypeOf('function');
  });
  async function samplePdf(pages = 3) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i++) doc.addPage([200, 200]);
    doc.setTitle('Hello');
    return doc.save();
  }
  it('splits a PDF into a zip of single pages', async () => {
    const r = await run('pdf-split', await samplePdf(3), 'doc.pdf');
    expect(r.files[0].name).toBe('doc-pages.zip');
    const zip = unzipSync(r.files[0].bytes);
    expect(Object.keys(zip)).toEqual(['doc-page-1.pdf', 'doc-page-2.pdf', 'doc-page-3.pdf']);
    expect((await PDFDocument.load(zip['doc-page-2.pdf'])).getPageCount()).toBe(1);
  });
  it('rotates, strips metadata and reports info', async () => {
    const src = await samplePdf(2);
    const rot = await PDFDocument.load((await run('pdf-rotate', src, 'a.pdf')).files[0].bytes);
    expect(rot.getPage(0).getRotation().angle).toBe(90);
    const clean = await PDFDocument.load((await run('pdf-strip', src, 'a.pdf')).files[0].bytes);
    expect(clean.getTitle() || '').toBe('');
    expect((await run('pdf-info', src, 'a.pdf')).notice).toMatch(/^2 pages/);
  });
  it('merges two PDFs in pick order', async () => {
    const a = await samplePdf(2);
    const b = await samplePdf(3);
    const r = await runLocalAction(findLocalAction('pdf-merge'), b, 'b.pdf', {}, { first: { name: 'a.pdf', bytes: a } });
    expect(r.files[0].name).toBe('a-merged.pdf');
    expect((await PDFDocument.load(r.files[0].bytes)).getPageCount()).toBe(5);
  });
  it('rejects non-PDF bytes with a readable error', async () => {
    await expect(run('pdf-rotate', new Uint8Array([1, 2, 3]), 'x.pdf')).rejects.toThrow(/Could not read this PDF/);
  });
  it('formats and minifies JSON, and reports bad JSON', async () => {
    const bytes = new TextEncoder().encode('{"a":[1,2],"b":"x"}');
    const pretty = new TextDecoder().decode((await run('json-format', bytes, 'd.json')).files[0].bytes);
    expect(pretty).toBe('{\n  "a": [\n    1,\n    2\n  ],\n  "b": "x"\n}');
    expect(new TextDecoder().decode((await run('json-minify', new TextEncoder().encode(pretty), 'd.json')).files[0].bytes)).toBe('{"a":[1,2],"b":"x"}');
    await expect(run('json-format', new TextEncoder().encode('{oops'), 'd.json')).rejects.toThrow(/Invalid JSON/);
  });
  it('converts between CSV and JSON', async () => {
    expect(parseCsv('a,b\n1,"x, ""y"""\r\n2,z\n')).toEqual([['a', 'b'], ['1', 'x, "y"'], ['2', 'z']]);
    const r = await run('csv-json', new TextEncoder().encode('﻿name,age\nAda,36\n'), 'p.csv');
    expect(JSON.parse(new TextDecoder().decode(r.files[0].bytes))).toEqual([{ name: 'Ada', age: '36' }]);
    expect(r.files[0].name).toBe('p.json');
    expect(toCsv([{ a: 1, b: 'x,y' }, { a: 2, c: true }])).toBe('a,b,c\n1,"x,y",\n2,,true');
    expect(() => toCsv({ a: 1 })).toThrow(/array of objects/);
  });
});

describe('open in tool', () => {
  const tools = new Set(JSON.parse(readFileSync('extension/data/tools-index.json', 'utf8')).map((t) => t.id));
  it('only lists tools that exist on the site', () => {
    for (const [type, ids] of Object.entries(OPEN_ACTIONS)) {
      expect(FILE_TYPES[type]).toBeTruthy();
      for (const id of ids) expect(tools.has(id), `${type}: ${id}`).toBe(true);
    }
  });
  it('round-trips menu ids and keeps group ids per kind', () => {
    expect(parseWebMenuId(webMenuId('pdf-split', 'pdf', 'link'))).toEqual({ tool: 'pdf-split', type: 'pdf', ctx: 'link' });
    expect(parseWebMenuId('web:nope:pdf:link')).toBeNull();
    expect(groupId('local', 'pdf', 'link')).not.toBe(groupId('local', 'image', 'link'));
  });
  it('restricts each surface to the kind, by target or document URL', () => {
    for (const s of typeSurfaces('pdf')) expect(s.ctx === 'page' ? s.documentUrlPatterns : s.targetUrlPatterns).toContain('*://*/*.pdf');
  });
});

describe('selection kind', () => {
  const has = (t, id) => devItemsFor(t).has(id);
  it('offers no developer tools for ordinary prose', () => {
    expect(devItemsFor('CI – Continuous Integration').size).toBe(0);
    expect(devItemsFor('It is a software development practice of merging code changes.').size).toBe(0);
    expect(devItemsFor('').size).toBe(0);
  });
  it('recognises developer-shaped text', () => {
    expect(has('{"a": [1, 2]}', 'sel-json')).toBe(true);
    expect(has('{not json}', 'sel-json')).toBe(false);
    expect(has('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-_', 'sel-jwt')).toBe(true);
    expect(has('SGVsbG8gd29ybGQ=', 'sel-base64')).toBe(true);
    expect(has('1700000000', 'sel-time')).toBe(true);
    expect(has('2026-12-08T10:00:00Z', 'sel-time')).toBe(true);
    expect(has('SELECT * FROM users', 'sel-sql')).toBe(true);
    expect(has('a%20b', 'sel-url')).toBe(true);
    expect(has('# Title\n- item', 'sel-md')).toBe(true);
  });
  it('shows hash and regex alongside any developer match, never alone', () => {
    const s = devItemsFor('{"a":1}');
    expect(s.has('sel-hash') && s.has('sel-regex')).toBe(true);
    expect(devItemsFor('plain words').has('sel-hash')).toBe(false);
  });
});


describe('menu structure', () => {
  const flat = buildMenuSpecs((k) => k, {}, { localActions: false });
  const both = buildMenuSpecs((k) => k);
  for (const [name, specs] of [['Do it here + Open in tool (default)', both], ['Do it here off', flat]]) {
    describe(name, () => {
      it('has exactly one top-level item, so Chrome never nests "My Tool" inside "My Tool"', () => {
        expect(specs.filter((s) => !s.parentId).map((s) => s.id)).toEqual([PARENT_ID]);
      });
      it('has unique ids and every parent exists', () => {
        const ids = specs.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const s of specs) if (s.parentId) expect(ids).toContain(s.parentId);
      });
      it('shows the top item in every context its children use', () => {
        const top = specs.find((s) => s.id === PARENT_ID);
        for (const s of specs) for (const c of s.contexts) expect(top.contexts).toContain(c);
      });
      it('never creates an empty submenu', () => {
        for (const g of specs.filter((s) => s.id.startsWith('gwt-'))) expect(specs.some((s) => s.parentId === g.id)).toBe(true);
      });
    });
  }

  it('with Do it here off: no local actions and no "Open in tool" folder', () => {
    expect(flat.some((s) => s.id.startsWith('loc:') || s.id.includes('-local'))).toBe(false);
    expect(flat.some((s) => s.title === 'menuGroupLocal' || s.title === 'menuGroupWeb')).toBe(false);
  });
  it('with Do it here off, lists a file type\'s tools directly under the top item, only for that type\'s files', () => {
    const pdfLink = flat.filter((s) => s.id.startsWith('web:') && s.id.endsWith(':pdf:link'));
    expect(pdfLink.length).toBe(OPEN_ACTIONS.pdf.length);
    for (const s of pdfLink) { expect(s.parentId).toBe(PARENT_ID); expect(s.targetUrlPatterns).toContain('*://*/*.pdf'); }
    expect(flat.find((s) => s.id === 'web:pdf-split:pdf:page').documentUrlPatterns).toContain('*://*/*.pdf');
    // images right-clicked directly: the 12 site tools, also straight under the top item
    expect(flat.find((s) => s.id === 'img-compress').parentId).toBe(PARENT_ID);
  });
  it('lists "Do it here" above "Open in tool" in every context', () => {
    const at = (id) => both.findIndex((s) => s.id === id);
    expect(at('gwt-image-image-local')).toBeLessThan(at('gwt-image-web'));
    expect(at('gwt-link-pdf-local')).toBeLessThan(at('gwt-link-pdf-web'));
    expect(at('gwt-page-pdf-local')).toBeLessThan(at('gwt-page-pdf-web'));
  });
  it('by default each file type gets "Do it here" and "Open in tool" submenus limited to its files', () => {
    const g = both.find((s) => s.id === 'gwt-link-pdf-local');
    expect(g.targetUrlPatterns).toContain('*://*/*.pdf');
    expect(both.find((s) => s.id === 'web:pdf-split:pdf:link').parentId).toBe('gwt-link-pdf-web');
    expect(both.find((s) => s.id === 'gwt-link-pdf-web').title).toBe('menuGroupWeb');
    expect(both.find((s) => s.id === 'gwt-link-pdf-local').title).toBe('menuGroupLocal');
    // a right-clicked <img> gets Do it here + Open in tool whatever its URL (many CDN images have no extension)
    const img = both.find((s) => s.id === 'gwt-image-image-local');
    expect(img).toBeTruthy();
    expect(img.targetUrlPatterns).toBeUndefined();
    expect(both.find((s) => s.id === 'gwt-image-web')).toBeTruthy(); // the 12 site tools
    expect(both.find((s) => s.id === 'loc:image-png:image').targetUrlPatterns).toBeUndefined();
    // a PDF's submenus are never offered on other file types
    expect(both.find((s) => s.id === 'gwt-link-image-local').targetUrlPatterns).not.toContain('*://*/*.pdf');
    expect(both.find((s) => s.id === 'loc:pdf-split:link').parentId).toBe('gwt-link-pdf-local');
  });
});
