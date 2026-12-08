// The file actions behind the right-click menu. Everything runs here, in the
// extension — the file never goes to a website or server.
//
// A handler takes { bytes, name, args } and returns
//   { files: [{ name, bytes, type }], notice?: string }
// `files` are saved to Downloads; `notice` is shown as a notification.
// (Handlers that make several files return them zipped.)

import { PDFDocument, degrees } from '../vendor/pdf-lib.js';
import { zipSync } from '../vendor/fflate.js';
import { splitName } from './filetypes.js';

const MB = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 2 : 1)} MB`;
const enc = new TextEncoder();
const dec = new TextDecoder();

const out = (name, bytes, type) => ({ name, bytes, type });
const withSuffix = (name, suffix, ext) => {
  const { base, ext: old } = splitName(name);
  return `${base}${suffix}.${ext || old}`;
};

// --- PDF ------------------------------------------------------------------------
async function loadPdf(bytes) {
  try {
    return await PDFDocument.load(bytes);
  } catch (e) {
    throw new Error(/encrypt/i.test(String(e)) ? 'This PDF is password-protected.' : 'Could not read this PDF.');
  }
}

async function pdfInfo({ bytes, name }) {
  const doc = await loadPdf(bytes);
  const lines = [`${doc.getPageCount()} pages · ${MB(bytes.length)}`];
  if (doc.getTitle()) lines.push(`Title: ${doc.getTitle()}`);
  if (doc.getAuthor()) lines.push(`Author: ${doc.getAuthor()}`);
  return { files: [], notice: lines.join('\n'), title: name };
}

async function pdfSplit({ bytes, name }) {
  const src = await loadPdf(bytes);
  const total = src.getPageCount();
  const { base } = splitName(name);
  const pad = String(total).length;
  const files = {};
  for (let i = 0; i < total; i++) {
    const doc = await PDFDocument.create();
    const [page] = await doc.copyPages(src, [i]);
    doc.addPage(page);
    files[`${base}-page-${String(i + 1).padStart(pad, '0')}.pdf`] = await doc.save();
  }
  return {
    files: [out(`${base}-pages.zip`, zipSync(files, { level: 0 }), 'application/zip')],
    notice: `Split into ${total} page${total === 1 ? '' : 's'} (ZIP).`,
  };
}

async function pdfRotate({ bytes, name }) {
  const doc = await loadPdf(bytes);
  for (const page of doc.getPages()) page.setRotation(degrees((page.getRotation().angle + 90) % 360));
  return { files: [out(withSuffix(name, '-rotated'), await doc.save(), 'application/pdf')] };
}

async function pdfCompress({ bytes, name }) {
  const doc = await loadPdf(bytes);
  // Repacks objects into compressed streams. It does not downsample images, so
  // scanned PDFs may barely shrink; the notice says so rather than pretending.
  const saved = await doc.save({ useObjectStreams: true });
  const smaller = saved.length < bytes.length;
  return {
    files: [out(withSuffix(name, '-compressed'), smaller ? saved : bytes, 'application/pdf')],
    notice: smaller
      ? `${MB(bytes.length)} → ${MB(saved.length)}`
      : 'Already compact — saved a copy unchanged.',
  };
}

async function pdfStrip({ bytes, name }) {
  const doc = await loadPdf(bytes);
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');
  return { files: [out(withSuffix(name, '-clean'), await doc.save(), 'application/pdf')], notice: 'Metadata removed.' };
}

/** Merge PDFs in the given order (args.first is the one picked earlier, `bytes` the second). */
async function pdfMerge({ bytes, name, args }) {
  const out1 = await PDFDocument.create();
  for (const src of [args.first, { bytes }]) {
    const doc = await loadPdf(src.bytes);
    for (const page of await out1.copyPages(doc, doc.getPageIndices())) out1.addPage(page);
  }
  const base = splitName(args.first.name).base;
  return { files: [out('' + base + '-merged.pdf', await out1.save(), 'application/pdf')], notice: `${out1.getPageCount()} pages.` };
}

// --- Images ---------------------------------------------------------------------
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

async function decodeImage(bytes) {
  try {
    return await createImageBitmap(new Blob([bytes]));
  } catch {
    throw new Error('Could not read this image.');
  }
}

/** Draw into a canvas (white behind transparency for JPEG) and encode. */
async function encodeImage(bitmap, { format, quality, width = bitmap.width, height = bitmap.height, turns = 0 }) {
  const quarter = turns % 2 === 1;
  const canvas = new OffscreenCanvas(quarter ? height : width, quarter ? width : height);
  const ctx = canvas.getContext('2d');
  if (format === 'jpg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(bitmap, -width / 2, -height / 2, width, height);
  const blob = await canvas.convertToBlob({ type: IMAGE_TYPES[format], quality });
  return new Uint8Array(await blob.arrayBuffer());
}

const imageFormatOf = (name) => {
  const { ext } = splitName(name);
  return ext === 'jpeg' ? 'jpg' : ext === 'webp' ? 'webp' : ext === 'png' ? 'png' : null;
};

async function imageConvert({ bytes, name, args }) {
  const bmp = await decodeImage(bytes);
  const data = await encodeImage(bmp, { format: args.format, quality: 0.92 });
  return { files: [out(withSuffix(name, '', args.format), data, IMAGE_TYPES[args.format])] };
}

async function imageCompress({ bytes, name, settings }) {
  const bmp = await decodeImage(bytes);
  // Lossy formats keep their type; PNG/GIF/etc. become WebP, which is where the savings are.
  const src = imageFormatOf(name);
  const format = src === 'jpg' ? 'jpg' : 'webp';
  const data = await encodeImage(bmp, { format, quality: settings?.imgQuality ?? 0.75 });
  const smaller = data.length < bytes.length;
  return {
    files: [out(withSuffix(name, '-compressed', smaller ? format : undefined), smaller ? data : bytes, smaller ? IMAGE_TYPES[format] : 'application/octet-stream')],
    notice: smaller ? `${MB(bytes.length)} → ${MB(data.length)}` : 'Already small — saved a copy unchanged.',
  };
}

async function imageResize({ bytes, name, args }) {
  const bmp = await decodeImage(bytes);
  const width = Math.max(1, Math.round(bmp.width * args.scale));
  const height = Math.max(1, Math.round(bmp.height * args.scale));
  const format = imageFormatOf(name) || 'png';
  const data = await encodeImage(bmp, { format, quality: 0.92, width, height });
  return { files: [out(withSuffix(name, `-${width}x${height}`, format), data, IMAGE_TYPES[format])] };
}

async function imageRotate({ bytes, name }) {
  const bmp = await decodeImage(bytes);
  const format = imageFormatOf(name) || 'png';
  const data = await encodeImage(bmp, { format, quality: 0.92, turns: 1 });
  return { files: [out(withSuffix(name, '-rotated', format), data, IMAGE_TYPES[format])] };
}

// --- JSON / CSV -----------------------------------------------------------------
function parseJson(bytes) {
  try {
    return JSON.parse(dec.decode(bytes));
  } catch (e) {
    throw new Error(`Invalid JSON: ${e.message}`);
  }
}

async function jsonFormat({ bytes, name, args }) {
  const text = JSON.stringify(parseJson(bytes), null, args.indent || 0);
  return { files: [out(withSuffix(name, args.indent ? '-formatted' : '-min'), enc.encode(text), 'application/json')] };
}

/** RFC 4180 CSV/TSV parser (quoted fields, escaped quotes, newlines in quotes). */
export function parseCsv(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

const csvCell = (v) => {
  const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Array of objects → CSV text (columns = union of keys, in first-seen order). */
export function toCsv(data) {
  if (!Array.isArray(data) || !data.length || data.some((r) => r === null || typeof r !== 'object' || Array.isArray(r))) {
    throw new Error('JSON must be a non-empty array of objects to become a CSV.');
  }
  const cols = [...new Set(data.flatMap((r) => Object.keys(r)))];
  return [cols.map(csvCell).join(','), ...data.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
}

async function jsonToCsv({ bytes, name }) {
  return { files: [out(withSuffix(name, '', 'csv'), enc.encode(toCsv(parseJson(bytes))), 'text/csv')] };
}

async function csvToJson({ bytes, name }) {
  const tsv = splitName(name).ext === 'tsv';
  const rows = parseCsv(dec.decode(bytes).replace(/^﻿/, ''), tsv ? '\t' : ',');
  if (rows.length < 1) throw new Error('This file is empty.');
  const [head, ...body] = rows;
  const data = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
  return { files: [out(withSuffix(name, '', 'json'), enc.encode(JSON.stringify(data, null, 2)), 'application/json')], notice: `${data.length} rows.` };
}

export const HANDLERS = {
  pdfInfo, pdfSplit, pdfRotate, pdfCompress, pdfStrip, pdfMerge,
  imageConvert, imageCompress, imageResize, imageRotate,
  jsonFormat, jsonToCsv, csvToJson,
};

/** Run an action (from filetypes.js) on a file's bytes. */
export async function runLocalAction(action, bytes, name, settings = {}, extraArgs = {}) {
  const handler = HANDLERS[action.run];
  if (!handler) throw new Error(`Unknown action: ${action.run}`);
  return handler({ bytes, name, settings, args: { ...(action.args || {}), ...extraArgs } });
}
