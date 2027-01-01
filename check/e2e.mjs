// End to end: npm run e2e. Launches Blackbird with a sample PDF and a fake handwriting file, asks Claude (Haiku)
// to answer question 1, and checks a line lands under the question. Uses a real Claude turn on your login.
import assert from 'node:assert';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { ALL } from '../renderer/hand.js';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), shots = process.argv[2] || tmpdir();
const dir = mkdtempSync(join(tmpdir(), 'bb-e2e-'));
const doc = await PDFDocument.create(), page = doc.addPage([600, 800]), font = await doc.embedFont(StandardFonts.Helvetica);
page.drawText('1. What is 2+2?', { x: 60, y: 700, size: 16, font });
const pdf = join(dir, 'sample.pdf'); writeFileSync(pdf, await doc.save());
const hw = join(dir, 'hw.json');
writeFileSync(hw, JSON.stringify({ v: 2, pen: 0.03, glyphs: Object.fromEntries([...ALL].map(c => [c, [{ s: [[0.3, 0.6, 0.5, 0.6], [0.4, 0.4, 0.4, 0.7]] }]])) }));
writeFileSync(join(dir, 'settings.json'), JSON.stringify({ handwriting: hw }));

const app = await electron.launch({ args: [root], env: { ...process.env, BB_OPEN: pdf, BB_DATA: dir } });
const errs = [];
try {
  const w = await app.firstWindow();
  w.on('pageerror', e => errs.push(e.message)); w.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await w.waitForSelector('.page canvas', { timeout: 20000 });
  assert.ok(await w.$eval('#hwStat', e => e.hidden), 'handwriting file should load (no warning)');
  // the pickers are hidden <select>s behind the app's own dropdowns: set them the way a pick does
  const pick = (k, v) => w.waitForFunction(([k, v]) => { const s = document.querySelector(`[data-k="${k}"]`); if (![...s.options].some(o => o.value === v)) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [k, v], { timeout: 30000 });
  await pick('bb-ai', 'claude:haiku'); await pick('bb-effort', 'low');
  await w.fill('.box textarea:visible', 'Write the answer to question 1 just under it.');
  await w.press('.box textarea:visible', 'Enter');
  await w.waitForFunction(() => window.__bb.cur().doc.lines.length > 0 || document.querySelector('.err'), null, { timeout: 180000 });
  await w.waitForFunction(() => !document.querySelector('.busy'), null, { timeout: 120000 });
  await w.screenshot({ path: join(shots, 'blackbird-e2e.png') });
  const err = await w.$eval('.chatw:not([hidden]) .log', l => l.querySelector('.err')?.textContent || '');
  assert.strictEqual(err, '', 'chat error: ' + err);
  const lines = await w.evaluate(() => window.__bb.cur().doc.lines);
  console.log('lines', JSON.stringify(lines));
  assert.ok(lines.length >= 1 && lines[0].page === 1, 'no line on page 1');
  assert.ok(lines[0].y > 800 - 700 - 16 && lines[0].y < 400, 'line not under the question: y ' + lines[0].y);
  assert.ok(await w.$('.note'), 'line not drawn');
  console.log('reply:', (await w.$eval('.chatw:not([hidden]) .log', l => [...l.querySelectorAll('.ai')].map(a => a.textContent).join(' | '))).slice(0, 300));
  console.log('steps:', await w.$eval('.chatw:not([hidden]) .log', l => [...l.querySelectorAll('.steps li')].map(a => a.textContent).join(' / ')));
  // page_image (for scans): a PNG of the page; bad page numbers are refused
  const img = await w.evaluate(() => window.__bb.tool('page_image', { page: 1 }));
  assert.ok(Buffer.from(img.image, 'base64').subarray(1, 4).toString() === 'PNG', 'page_image is not a PNG');
  assert.match(await w.evaluate(() => window.__bb.tool('page_image', { page: 9 }).then(() => '', e => e.message)), /no page 9/);
  assert.strictEqual((await w.evaluate(() => window.__bb.tool('page_text', { page: 1 }))).items[0].str, '1. What is 2+2?');
  // Save: the PDF gets the handwriting as extra drawing on page 1
  const out = await PDFDocument.load(new Uint8Array(await w.evaluate(() => window.__bb.outBytes())));
  assert.strictEqual(out.getPageCount(), 1);
  const ops = c => c.getPages()[0].node.Contents() ? 1 : 0;
  assert.ok(ops(out), 'saved page has no content');
  assert.ok((await out.save()).length > (await doc.save()).length, 'saved PDF has no handwriting');
  // a second message resumes the same chat: Claude knows which line it wrote
  await w.fill('.box textarea:visible', 'Now delete the line you just wrote.');
  await w.press('.box textarea:visible', 'Enter');
  await w.waitForFunction(() => !document.querySelector('.busy') && document.querySelectorAll('.you').length === 2, null, { timeout: 180000 });
  assert.strictEqual(await w.$eval('.chatw:not([hidden]) .log', l => l.querySelector('.err')?.textContent || ''), '');
  assert.strictEqual((await w.evaluate(() => window.__bb.cur().doc.lines)).length, 0, 'second turn did not delete the line');
  assert.deepStrictEqual(errs, []);
  console.log('e2e ok');
} finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
