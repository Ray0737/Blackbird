// Self-check for blackbird-cli: node check-cli.mjs (from this folder)
import assert from 'assert';
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, degrees } from 'pdf-lib';
import { pageMap, toSvg, writePdf, pdfText, pdfImage } from './blackbird-cli.mjs';
import { ALL } from '../renderer/hand.js';

const dir = mkdtempSync(join(tmpdir(), 'blackbird-cli-'));
try {
  // glyphs: every letter is one short stroke, so nothing is missing
  const glyphs = Object.fromEntries([...ALL].map(c => [c, [{ s: [[0.3, 0.5, 0.5, 0.7]], r: 0.6 }]]));
  const gfile = join(dir, 'g.json');
  writeFileSync(gfile, JSON.stringify({ v: 1, pen: 0.03, glyphs }));
  const hw = { path: gfile, glyphs, pen: 0.03 };

  // page corners: the shown top-left lands on the right PDF corner for every /Rotate
  const doc = await PDFDocument.create();
  for (const r of [0, 90, 180, 270]) { const p = doc.addPage([600, 800]); p.setRotation(degrees(r)); }
  const want = { 0: [0, 800], 90: [0, 0], 180: [600, 0], 270: [600, 800] };
  doc.getPages().forEach((p, i) => {
    const r = [0, 90, 180, 270][i], m = pageMap(p);
    assert.deepStrictEqual(m.map(0, 0), want[r], `top-left at /Rotate ${r}`);
    assert.deepStrictEqual([m.W, m.H], r % 180 ? [800, 600] : [600, 800], `shown size at /Rotate ${r}`);
  });
  const font = await doc.embedFont('Helvetica');
  doc.getPages()[0].drawText('Question 1: what is 2+2?', { x: 50, y: 700, size: 14, font });
  const pdf = join(dir, 'in.pdf'); writeFileSync(pdf, await doc.save());

  // svg has a path and the right size
  const s = toSvg('ab', { size: 10 }, hw);
  assert.match(s.svg, /^<svg [^>]*><path d="M/); assert.ok(s.width > 0 && s.missing.length === 0);
  // the file's slant reaches the strokes, and a bad join is refused
  assert.notStrictEqual(toSvg('ab', { size: 10 }, { ...hw, style: { slant: 15, messy: 0, word: 1 } }).svg, toSvg('ab', { size: 10 }, { ...hw, style: { slant: 0, messy: 0, word: 1 } }).svg, 'slant ignored');
  assert.throws(() => toSvg('ab', { join: 'x' }, hw), /join/);

  // text positions: top-left based, near where it was drawn (y 800-700-14 = 86)
  const t = await pdfText(pdf, 1), line = t.pages[0].lines[0];
  assert.strictEqual(line.text, 'Question 1: what is 2+2?');
  assert.ok(Math.abs(line.x - 50) < 1 && Math.abs(line.y - 86) < 4, `text at ${line.x},${line.y}`);

  // refuses to overwrite the input, and checks pages
  await assert.rejects(writePdf(pdf, pdf, [{ page: 1, x: 1, y: 1, text: 'a' }], hw), /same file/);
  await assert.rejects(writePdf(pdf, join(dir, 'o.pdf'), [{ page: 9, x: 1, y: 1, text: 'a' }], hw), /page/);

  // MCP: initialize, list tools, write onto the PDF, file grows
  const srv = spawn(process.execPath, ['blackbird-cli.mjs', 'mcp', '--glyphs', gfile], { stdio: ['pipe', 'pipe', 'inherit'] });
  let buf = ''; const waiting = {};
  srv.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waiting[m.id]?.(m); } });
  let id = 0; const rpc = (method, params) => new Promise(r => { waiting[++id] = r; srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.strictEqual(init.result.serverInfo.name, 'blackbird');
  srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const names = (await rpc('tools/list')).result.tools.map(t => t.name);
  assert.deepStrictEqual(names.sort(), ['handwriting_status', 'handwriting_svg', 'pdf_image', 'pdf_info', 'pdf_text', 'pdf_write']);
  const out = join(dir, 'out.pdf');
  const w = await rpc('tools/call', { name: 'pdf_write', arguments: { pdf, out, notes: [{ page: 1, x: 50, y: 110, text: 'คำตอบ 4' }, { page: 2, x: 20, y: 20, text: 'rotated' }] } });
  assert.ok(!w.result.isError, w.result.content[0].text);
  assert.ok(readFileSync(out).length > readFileSync(pdf).length, 'nothing written');
  assert.strictEqual((await PDFDocument.load(readFileSync(out))).getPageCount(), 4);
  const bad = await rpc('tools/call', { name: 'pdf_write', arguments: { pdf, out, notes: [{ page: 1, x: 50, y: 110, text: 'a', color: 'red' }] } });
  assert.ok(bad.result.isError && /color/.test(bad.result.content[0].text));
  // pdf_image: a PNG of the output page, and the handwriting shows up as dark ink that the input page lacks
  const img = await rpc('tools/call', { name: 'pdf_image', arguments: { pdf: out, page: 1 } }), c0 = img.result.content[0];
  assert.ok(!img.result.isError && c0.type === 'image' && c0.mimeType === 'image/png', JSON.stringify(c0).slice(0, 200));
  const { loadImage, createCanvas } = await import('@napi-rs/canvas');
  const dark = async png => { const im = await loadImage(png), cv = createCanvas(im.width, im.height), cx = cv.getContext('2d'); cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, im.width, im.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] < 128; return n; };
  assert.ok(await dark(Buffer.from(c0.data, 'base64')) > await dark(await pdfImage(pdf, 1)), 'no handwriting in the picture');
  assert.ok((await rpc('tools/call', { name: 'pdf_image', arguments: { pdf, page: 99 } })).result.isError);
  srv.kill();
  // with no --glyphs it finds Blackbird's own copy in the app's data folder
  writeFileSync(join(dir, 'handwriting.json'), JSON.stringify({ v: 2, pen: 0.03, glyphs: { A: glyphs.A } }));
  const st = await new Promise(r => { const c = spawn(process.execPath, ['blackbird-cli.mjs', 'status'], { env: { ...process.env, HW_GLYPHS: '', BB_DATA: dir } }); let o = ''; c.stdout.on('data', d => o += d); c.on('close', () => r(JSON.parse(o))); });
  assert.strictEqual(st.glyphs, join(dir, 'handwriting.json')); assert.strictEqual(st.drawn, 1);
  console.log('blackbird-cli ok');
} finally { rmSync(dir, { recursive: true, force: true }); }
