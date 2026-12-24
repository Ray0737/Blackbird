#!/usr/bin/env node
// blackbird-cli: Blackbird's handwriting as a command line tool and an MCP server, without the app window.
// Uses the handwriting you drew in Blackbird (Hand) or exported from learnc0de.vercel.app/solution/blackbird#hand,
// through the same engine as the app (../renderer/hand.js), so the strokes match what Blackbird writes.
//
//   node blackbird-cli.mjs status
//   node blackbird-cli.mjs svg "สวัสดีครับ" -o hello.svg [--size 16] [--width 240] [--spacing 0] [--color #111111] [--join en]
//   node blackbird-cli.mjs info  homework.pdf
//   node blackbird-cli.mjs text  homework.pdf [--page 1]
//   node blackbird-cli.mjs image homework.pdf -o page1.png [--page 1]
//   node blackbird-cli.mjs pdf   homework.pdf -o done.pdf --page 1 --x 72 --y 200 "คำตอบ"
//   node blackbird-cli.mjs pdf   homework.pdf -o done.pdf --notes notes.json      (notes = [{ page, x, y, text, size?, width?, spacing?, color?, join? }]
//                                                                                  or drawings [{ page, x, y, w, h, shapes, size?, color? }])
//   node blackbird-cli.mjs list  folder          (the PDFs in a folder: pages, and whether page 1 has text)
//   node blackbird-cli.mjs mcp   (MCP server on stdio, for Claude Code, Claude Desktop and other AI tools)
//
// Handwriting file: --glyphs path, else $HW_GLYPHS, else Blackbird's own (%APPDATA%/blackbird/handwriting.json),
// else ./my-handwriting.json next to this script, else the newest Downloads/my-handwriting*.json.
// Page coordinates are PDF points (1/72 inch) from the page's top-left corner, as the page is shown.
// --join = letter connectors: none, en (English, the default) or all (English + Thai). Slant, messiness and
// word gap come from the handwriting file.

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { layout, sketch, checkShapes, pathD, CELL, ALL, CORE, fixThai, readExport } from '../renderer/hand.js';
import { DRAW } from '../src/mcp.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PEN = 3.2 / 96;                     // pen width as a share of the cell, the web app's default
const DEF = { size: 16, width: 240, spacing: 0, color: '#111111' };

// ---- glyphs
function glyphPath(given) {
  // Blackbird keeps its copy in its data folder (BB_DATA when set, as in its own checks)
  const app = process.env.BB_DATA || join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'blackbird');
  const list = [given, process.env.HW_GLYPHS, join(app, 'handwriting.json'), join(HERE, 'my-handwriting.json')].filter(Boolean);
  for (const p of list) if (existsSync(p)) return resolve(p);
  const dl = join(homedir(), 'Downloads');
  if (existsSync(dl)) {
    const f = readdirSync(dl).filter(n => /^my-handwriting.*\.json$/i.test(n))
      .map(n => join(dl, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
    if (f) return f;
  }
  if (given) throw new Error(`Glyph file not found: ${given}`);
  throw new Error('No handwriting file found. Draw your letters in Blackbird (Hand), or on learnc0de.vercel.app/solution/blackbird#hand press Export, then pass --glyphs path or set HW_GLYPHS.');
}
function loadGlyphs(given) {
  const path = glyphPath(given);
  let o; try { o = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { throw new Error(`${path} is not JSON: ${e.message}`); }
  const x = readExport(o);
  if (!x) throw new Error(`${path} is not a handwriting export`);
  return { path, glyphs: x.glyphs, pen: x.pen || PEN, style: x.style };
}

// ---- checks on what callers pass in (the MCP side gets these from an AI)
const num = (v, name, lo, hi, def) => {
  if (v === undefined || v === null || v === '') return def;
  const n = +v;
  if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${name} must be a number from ${lo} to ${hi}`);
  return n;
};
const color = v => {
  if (v === undefined) return DEF.color;
  if (!/^#[0-9a-f]{6}$/i.test(v)) throw new Error('color must look like #112233');
  return v;
};
const style = o => ({
  size: num(o.size, 'size', 4, 200, DEF.size),
  width: num(o.width, 'width', 10, 5000, DEF.width),
  spacing: num(o.spacing, 'spacing', -0.5, 2, DEF.spacing),
  color: color(o.color),
  join: o.join === undefined ? 'en' : ['none', 'en', 'all'].includes(o.join) ? o.join : (() => { throw new Error('join must be none, en or all'); })(),
});

// ---- SVG
export function toSvg(text, opts, hw) {
  const st = style(opts), r = layout(text, hw.glyphs, { size: st.size, width: st.width, spacing: st.spacing, join: st.join, style: hw.style });
  const pw = st.size * hw.pen * CELL, pad = pw, w = r.width + 2 * pad, h = r.height + 2 * pad;
  const d = r.strokes.map(s => pathD(s, (x, y) => [x + pad, y + pad])).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}">`
    + `<path d="${d}" fill="none" stroke="${st.color}" stroke-width="${pw.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`;
  return { svg, width: +w.toFixed(1), height: +h.toFixed(1), missing: r.missing };
}

// ---- PDF
const readPdf = p => { const f = resolve(p); if (!existsSync(f)) throw new Error(`PDF not found: ${f}`); return f; };
// page as shown (its /Rotate applied), top-left origin -> PDF user space
export function pageMap(page) {
  const rot = ((page.getRotation().angle % 360) + 360) % 360, b = page.getCropBox();
  const x0 = b.x, y0 = b.y, x1 = b.x + b.width, y1 = b.y + b.height;
  const map = { 0: (x, y) => [x0 + x, y1 - y], 90: (x, y) => [x0 + y, y0 + x], 180: (x, y) => [x1 - x, y0 + y], 270: (x, y) => [x1 - y, y1 - x] }[rot];
  const [W, H] = rot % 180 ? [b.height, b.width] : [b.width, b.height];
  return { map, W, H };
}

export async function pdfInfo(file) {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(readFileSync(readPdf(file)), { ignoreEncryption: true });
  return { pdf: resolve(file), pages: doc.getPages().map((p, i) => { const { W, H } = pageMap(p); return { page: i + 1, width: +W.toFixed(1), height: +H.toFixed(1) }; }) };
}

export async function writePdf(file, out, notes, hw, { overwrite = false } = {}) {
  const src = readPdf(file), dst = resolve(out);
  if (dst === src && !overwrite) throw new Error('out is the same file as the input PDF; pick another name (or pass overwrite)');
  if (!Array.isArray(notes) || !notes.length) throw new Error('notes must be a non-empty list');
  const { PDFDocument, rgb, LineCapStyle } = await import('pdf-lib');
  const doc = await PDFDocument.load(readFileSync(src), { ignoreEncryption: true }), pages = doc.getPages();
  const placed = [], missing = new Set();
  for (const [i, n] of notes.entries()) {
    const drawing = n?.shapes !== undefined;
    if (!drawing && (typeof n?.text !== 'string' || !n.text.trim())) throw new Error(`note ${i + 1}: text is empty`);
    const pg = num(n.page, `note ${i + 1} page`, 1, pages.length, NaN);
    if (!Number.isInteger(pg)) throw new Error(`note ${i + 1}: page is required (1 to ${pages.length})`);
    const page = pages[pg - 1], { map, W, H } = pageMap(page), st = style(n);
    const x = num(n.x, `note ${i + 1} x`, 0, W, NaN), y = num(n.y, `note ${i + 1} y`, 0, H, NaN);
    if (Number.isNaN(x) || Number.isNaN(y)) throw new Error(`note ${i + 1}: x and y are required (page is ${W.toFixed(0)} x ${H.toFixed(0)} pt)`);
    let r;
    if (drawing) {
      const w = num(n.w, `note ${i + 1} w`, 10, 5000, NaN), h = num(n.h, `note ${i + 1} h`, 4, 5000, NaN);
      if (Number.isNaN(w) || Number.isNaN(h)) throw new Error(`note ${i + 1}: a drawing needs w and h (its box, in points)`);
      let shapes; try { shapes = checkShapes(n.shapes); } catch (e) { throw new Error(`note ${i + 1}: ${e.message}`); }
      r = sketch(shapes, w, h, hw.glyphs, { seed: `${pg}:${x}:${y}`, size: st.size, join: st.join, style: hw.style });
    } else r = layout(fixThai(n.text), hw.glyphs, { size: st.size, width: st.width, spacing: st.spacing, join: st.join, style: hw.style });
    r.missing.forEach(c => missing.add(c));
    if (r.strokes.length) {
      // drawSvgPath flips y, so hand it -y to land on the real point (same as blackbird.html)
      const d = r.strokes.map(s => pathD(s, (sx, sy) => { const [px, py] = map(x + sx, y + sy); return [px, -py]; })).join('');
      const [cr, cg, cb] = [1, 3, 5].map(k => parseInt(st.color.slice(k, k + 2), 16) / 255);
      page.drawSvgPath(d, { x: 0, y: 0, borderColor: rgb(cr, cg, cb), borderWidth: st.size * hw.pen * CELL, borderLineCap: LineCapStyle.Round });
    }
    placed.push({ page: pg, x, y, width: +r.width.toFixed(1), height: +r.height.toFixed(1), overflowsPage: x + r.width > W || y + r.height > H });
  }
  writeFileSync(dst, await doc.save());
  return { out: dst, notes: placed, missing: [...missing] };
}

// a page as a PNG, so an AI can see a scanned page (no text) or check the handwriting it wrote into an output PDF
export async function pdfImage(file, only, scale = 1.5) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'), { createCanvas } = await import('@napi-rs/canvas');
  const fonts = join(dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json'))), 'standard_fonts') + '/'; // PDFs that name Helvetica & co. without embedding it
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(readPdf(file))), verbosity: 0, isEvalSupported: false, standardFontDataUrl: fonts }).promise;
  try {
    const page = await doc.getPage(num(only, 'page', 1, doc.numPages, 1)), vp = page.getViewport({ scale: num(scale, 'scale', 0.5, 4, 1.5) });
    const cv = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height)), cx = cv.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); // PDFs draw on white paper; a PNG would be see-through
    await page.render({ canvasContext: cx, viewport: vp }).promise;
    return cv.toBuffer('image/png');
  } finally { await doc.destroy(); }
}

// text lines with positions, so a caller can find where to write (blanks, questions, boxes)
export async function pdfText(file, only) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(readPdf(file))), verbosity: 0, isEvalSupported: false }).promise;
  const pages = [];
  try {
    const want = only ? [num(only, 'page', 1, doc.numPages, 1)] : Array.from({ length: doc.numPages }, (_, i) => i + 1);
    for (const p of want) {
      const page = await doc.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      const items = tc.items.filter(t => t.str?.trim()).map(t => {
        const [x, y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]), h = Math.hypot(t.transform[2], t.transform[3]);
        return { str: fixThai(t.str.replace(/\0/g, '')), x, y: y - h, w: t.width, h }; // \0 = glyph with no Unicode
      }).sort((a, b) => a.y - b.y || a.x - b.x);
      const lines = []; // ponytail: groups by top edge within half a line; two-column pages come out as merged lines
      for (const it of items) {
        const l = lines.find(l => Math.abs(l.y - it.y) < Math.max(l.h, it.h) / 2);
        if (l) l.parts.push(it); else lines.push({ y: it.y, h: it.h, parts: [it] });
      }
      pages.push({
        page: p, width: +vp.width.toFixed(1), height: +vp.height.toFixed(1),
        lines: lines.map(l => {
          l.parts.sort((a, b) => a.x - b.x);
          const x0 = l.parts[0].x, x1 = Math.max(...l.parts.map(t => t.x + t.w));
          // pieces of one word touch; add a space only where there is a visible gap
          const text = l.parts.map((t, i) => (i && t.x - (l.parts[i - 1].x + l.parts[i - 1].w) > t.h * 0.2 ? ' ' : '') + t.str).join('');
          return { text: text.replace(/\s+/g, ' ').trim(), x: +x0.toFixed(1), y: +l.y.toFixed(1), width: +(x1 - x0).toFixed(1), height: +l.h.toFixed(1) };
        }).sort((a, b) => a.y - b.y),
      });
    }
  } finally { await doc.destroy(); }
  return { pdf: resolve(file), pages };
}

// the PDFs directly in a folder (not subfolders), by name, so an AI can work through a whole folder of homework.
// ponytail: the first 200, and text is checked on page 1 only; upgrade = a cursor for more, a per-page text flag
export async function pdfList(folder) {
  const dir = resolve(String(folder ?? ''));
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`Folder not found: ${dir}`);
  const names = readdirSync(dir).filter(n => /\.pdf$/i.test(n) && statSync(join(dir, n)).isFile()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'), pdfs = [];
  for (const name of names.slice(0, 200)) {
    const path = join(dir, name);
    try {
      const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0, isEvalSupported: false }).promise;
      try { pdfs.push({ name, path, pages: doc.numPages, hasText: (await (await doc.getPage(1)).getTextContent()).items.some(t => t.str?.trim()) }); }
      finally { await doc.destroy(); }
    } catch (e) { pdfs.push({ name, path, error: `cannot open it: ${e.message}` }); }
  }
  return { folder: dir, pdfs, ...(names.length > 200 ? { notListed: names.length - 200 } : {}) };
}

export function status(hw) {
  const has = c => hw.glyphs[c]?.length;
  return { glyphs: hw.path, drawn: [...CORE].filter(has).length, total: CORE.length, notDrawn: [...CORE].filter(c => !has(c)).join(''),
    optionalDrawn: [...ALL].filter(c => !CORE.includes(c) && has(c)).join(''), pen: hw.pen }; // Greek/Math/x² are optional
}

// ---- MCP server: JSON-RPC 2.0, one message per line on stdin/stdout
const STYLE = {
  size: { type: 'number', description: 'Writing size in points, like a font size. Default 16.' },
  width: { type: 'number', description: 'Box width in points; text wraps inside it. Default 240.' },
  spacing: { type: 'number', description: 'Extra letter spacing in font sizes, -0.5 to 2. Default 0.' },
  color: { type: 'string', description: 'Ink colour as #rrggbb. Default #111111.' },
  join: { type: 'string', enum: ['none', 'en', 'all'], description: 'Letter connectors: none, en (English, default) or all (English + Thai).' },
};
const TOOLS = [
  { name: 'handwriting_status', description: "Which handwriting file is used and how many of the user's letters are drawn. Letters not drawn are skipped when writing.",
    inputSchema: { type: 'object', properties: {} } },
  { name: 'pdf_info', description: 'Page count and page sizes (points, as shown, rotation applied) of a PDF.',
    inputSchema: { type: 'object', properties: { pdf: { type: 'string', description: 'Path to the PDF.' } }, required: ['pdf'] } },
  { name: 'pdf_text', description: 'Text lines of a PDF with positions (points from the page top-left), to find where answers go. Thai text is repaired.',
    inputSchema: { type: 'object', properties: { pdf: { type: 'string' }, page: { type: 'number', description: 'Only this page (1-based).' } }, required: ['pdf'] } },
  { name: 'pdf_image', description: "A picture (PNG) of one PDF page. Use it to see a scanned page whose pdf_text is empty, and after pdf_write to check the handwriting in the output PDF: placement, overlaps, size. Pixels = points x 1.5.",
    inputSchema: { type: 'object', properties: { pdf: { type: 'string', description: 'Path to the PDF (the input or an output of pdf_write).' }, page: { type: 'number', description: 'Page (1-based). Default 1.' } }, required: ['pdf'] } },
  { name: 'pdf_list', description: 'The PDFs directly in a folder, by name: path, page count, and whether page 1 has text (false = a scan: use pdf_image). Use it to work through a whole folder: one pdf_write per PDF.',
    inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Path to the folder.' } }, required: ['folder'] } },
  { name: 'pdf_write', description: "Write text onto PDF pages in the user's own handwriting, or draw by hand, and save a new PDF. A text note: x, y = top-left of the writing box in points from the page's top-left corner. A drawing note has w, h and shapes instead of text: " + DRAW.replace(/delete_line removes it\.|Returns the id; /g, ''),
    inputSchema: { type: 'object', properties: {
      pdf: { type: 'string', description: 'Input PDF path.' },
      out: { type: 'string', description: 'Output PDF path (must differ from the input).' },
      notes: { type: 'array', items: { type: 'object', properties: { page: { type: 'number' }, x: { type: 'number' }, y: { type: 'number' }, text: { type: 'string', description: 'Text to write; \\n starts a new line. Times is ×, never the letter x; powers as x^2, fractions as {top}/{bottom}.' },
        w: { type: 'number', description: 'Drawing only: box width, points.' }, h: { type: 'number', description: 'Drawing only: box height, points.' }, shapes: { type: 'array', items: { type: 'object' }, description: 'Drawing only: the shapes, in shares of the box.' }, ...STYLE }, required: ['page', 'x', 'y'] } },
    }, required: ['pdf', 'out', 'notes'] } },
  { name: 'handwriting_svg', description: "Write text in the user's handwriting to an SVG file.",
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, out: { type: 'string', description: 'SVG file path.' }, ...STYLE }, required: ['text', 'out'] } },
];
async function callTool(name, a = {}, glyphArg) {
  if (name === 'pdf_info') return pdfInfo(a.pdf);
  if (name === 'pdf_text') return pdfText(a.pdf, a.page);
  if (name === 'pdf_list') return pdfList(a.folder);
  const hw = loadGlyphs(glyphArg); // re-read each time: the user may export again while the server runs
  if (name === 'handwriting_status') return status(hw);
  if (name === 'pdf_write') return writePdf(a.pdf, a.out, a.notes, hw);
  if (name === 'handwriting_svg') {
    if (typeof a.text !== 'string' || typeof a.out !== 'string') throw new Error('text and out are required');
    const r = toSvg(a.text, a, hw); writeFileSync(resolve(a.out), r.svg);
    return { out: resolve(a.out), width: r.width, height: r.height, missing: r.missing };
  }
  throw new Error(`Unknown tool: ${name}`);
}
function mcp(glyphArg) {
  console.log = console.info = console.warn = console.error; // stdout carries protocol messages only
  const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  createInterface({ input: process.stdin }).on('line', async line => {
    if (!line.trim()) return;
    let msg; try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }); }
    const { id, method, params } = msg;
    if (id === undefined) return; // notifications need no answer
    try {
      if (method === 'initialize') return send({ id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'blackbird', version: '1.0.0' } } });
      if (method === 'ping') return send({ id, result: {} });
      if (method === 'tools/list') return send({ id, result: { tools: TOOLS } });
      if (method === 'tools/call') {
        try {
          if (params?.name === 'pdf_image') { const png = await pdfImage(params.arguments?.pdf, params.arguments?.page); return send({ id, result: { content: [{ type: 'image', data: png.toString('base64'), mimeType: 'image/png' }] } }); }
          send({ id, result: { content: [{ type: 'text', text: JSON.stringify(await callTool(params?.name, params?.arguments, glyphArg), null, 2) }] } });
        }
        catch (e) { send({ id, result: { content: [{ type: 'text', text: e.message }], isError: true } }); }
        return;
      }
      send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
    } catch (e) { send({ id, error: { code: -32603, message: e.message } }); }
  });
}

// ---- command line
async function main() {
  const { values: o, positionals: [cmd, ...rest] } = parseArgs({
    allowPositionals: true,
    options: { glyphs: { type: 'string' }, out: { type: 'string', short: 'o' }, page: { type: 'string' }, x: { type: 'string' }, y: { type: 'string' },
      size: { type: 'string' }, width: { type: 'string' }, spacing: { type: 'string' }, color: { type: 'string' }, join: { type: 'string' }, notes: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  const head = readFileSync(fileURLToPath(import.meta.url), 'utf8').split(/\r?\n/).slice(1);
  const usage = head.slice(0, head.findIndex(l => !l.startsWith('//'))).map(l => l.replace(/^\/\/ ?/, '')).join('\n'); // the comment block at the top
  const print = v => process.stdout.write(JSON.stringify(v, null, 2) + '\n');
  if (!cmd || o.help) return process.stdout.write(usage + '\n');
  if (cmd === 'mcp') return mcp(o.glyphs);
  if (cmd === 'info') return print(await pdfInfo(rest[0] ?? ''));
  if (cmd === 'text') return print(await pdfText(rest[0] ?? '', o.page));
  if (cmd === 'list') return print(await pdfList(rest[0] ?? '.'));
  if (cmd === 'image') { if (!o.out) throw new Error('image needs -o file.png'); writeFileSync(resolve(o.out), await pdfImage(rest[0] ?? '', o.page)); return print({ out: resolve(o.out) }); }
  const hw = loadGlyphs(o.glyphs);
  if (cmd === 'status') return print(status(hw));
  if (cmd === 'svg') {
    if (!rest[0] || !o.out) throw new Error('usage: svg "text" -o out.svg');
    const r = toSvg(rest.join(' '), o, hw); writeFileSync(resolve(o.out), r.svg);
    return print({ out: resolve(o.out), width: r.width, height: r.height, missing: r.missing });
  }
  if (cmd === 'pdf') {
    if (!rest[0] || !o.out) throw new Error('usage: pdf in.pdf -o out.pdf (--notes notes.json | --page N --x X --y Y "text")');
    const notes = o.notes ? JSON.parse(readFileSync(o.notes, 'utf8')) : [{ page: o.page, x: o.x, y: o.y, text: rest.slice(1).join(' '), size: o.size, width: o.width, spacing: o.spacing, color: o.color, join: o.join }];
    return print(await writePdf(rest[0], o.out, notes, hw));
  }
  throw new Error(`Unknown command: ${cmd}. Run with --help.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { process.stderr.write(`blackbird-cli: ${e.message}\n`); process.exit(1); });
}
