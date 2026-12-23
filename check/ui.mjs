// UI end to end, no AI: npm run ui. Switch keys, LINES (add, type, size, spacing, ink, copy, delete),
// HAND (draw a letter, it saves to Blackbird's own handwriting file).
import assert from 'node:assert';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), shots = process.argv[2] || tmpdir();
const dir = mkdtempSync(join(tmpdir(), 'bb-ui-'));
const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
for (let i = 0; i < 2; i++) doc.addPage([600, 800]).drawText(`Page ${i + 1}: question`, { x: 60, y: 700, size: 16, font });
const pdf = join(dir, 'two.pdf'); writeFileSync(pdf, await doc.save());

const app = await electron.launch({ args: [root], env: { ...process.env, BB_OPEN: pdf, BB_DATA: dir } });
const errs = [];
try {
  const w = await app.firstWindow();
  w.on('pageerror', e => errs.push(e.message)); w.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await w.waitForSelector('.page canvas', { timeout: 20000 });
  const lines = () => w.evaluate(() => window.__bb.cur().doc.lines);

  // LINES: add a line, type in it, the page redraws
  await w.click('.key[data-p="lines"]');
  assert.ok(await w.isVisible('#lines') && !(await w.isVisible('#chat')));
  await w.click('#addLine');
  await w.keyboard.type('x = 3');
  let L = await lines();
  assert.strictEqual(L.length, 1); assert.strictEqual(L[0].text, 'x = 3'); assert.strictEqual(L[0].by, 'you');
  assert.strictEqual(await w.$eval('.lrow textarea', t => document.activeElement === t), true, 'typing lost focus');
  assert.ok(await w.$(`.note[data-id="${L[0].id}"]`), 'line not on the page');
  await w.$eval('.lrow input[data-k="size"]', i => { i.value = 30; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await w.$eval('.lrow input[data-k="spacing"]', i => { i.value = 0.2; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await w.click('.lrow .ink[data-c="#234674"]');
  L = await lines();
  assert.deepStrictEqual([L[0].size, L[0].ls, L[0].color], [30, 0.2, '#234674']);
  assert.match(await w.textContent('.lrow .miss'), /Not drawn yet/); // no handwriting yet
  await w.click('.lrow [data-a="dup"]'); assert.strictEqual((await lines()).length, 2);
  await w.click('.lrow [data-a="del"]'); assert.strictEqual((await lines()).length, 1);
  await w.screenshot({ path: join(shots, 'blackbird-lines.png') });

  // any page: the row's page picker, then drag the line from page 2 back onto page 1
  await w.click('.lrow .dd'); await w.click('.ddmenu button:has-text("Page 2")');
  L = await lines(); assert.strictEqual(L[0].page, 2, 'page picker did not move the line');
  await w.evaluate(id => window.__bb.cur().doc.edit(id, { x: 100, y: 10 }), L[0].id);
  const note = w.locator(`.note[data-id="${L[0].id}"]`); await note.evaluate(n => n.scrollIntoView({ block: "center" })); await w.waitForTimeout(300);
  const nb = await note.boundingBox();
  await w.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2); await w.mouse.down();
  await w.mouse.move(nb.x + nb.width / 2, nb.y - 150, { steps: 8 }); await w.mouse.up();
  L = await lines(); assert.strictEqual(L[0].page, 1, 'drag did not move the line to page 1');
  assert.ok(L[0].y > 600 && L[0].y < 800, `dropped at y ${L[0].y}, expected near the bottom of page 1`);

  // HAND: draw "A" on its card; it saves into Blackbird's own handwriting file
  await w.click('.key[data-p="hand"]');
  assert.ok(await w.isVisible('#handMain'));
  await w.click('#hSets button:has-text("A–Z")');
  const cv = w.locator('.gcard[data-ch="A"] canvas'), r = await cv.boundingBox();
  await w.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.7); await w.mouse.down();
  await w.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.35, { steps: 6 }); await w.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.7, { steps: 6 }); await w.mouse.up();
  assert.match(await w.textContent('#hCount'), /^1 \//);
  assert.match(await w.textContent('#hwStat'), /1 letters/);
  assert.match(await w.textContent('#hSets button.on'), /1\/26/, 'set counter not updated');
  await w.waitForTimeout(900);
  const own = join(dir, 'handwriting.json');
  assert.ok(existsSync(own), 'own handwriting file not saved');
  assert.strictEqual(JSON.parse(readFileSync(own, 'utf8')).glyphs.A[0].s.length, 1);
  assert.strictEqual(await w.isDisabled('.seg [data-m="words"]'), true, 'Words open before every letter is drawn');
  await w.screenshot({ path: join(shots, 'blackbird-hand.png') });

  // back to CHAT
  await w.click('.key[data-p="chat"]');
  assert.ok(await w.isVisible('.box textarea') && !(await w.isVisible('#handMain')));
  assert.deepStrictEqual(errs, []);
  console.log('ui ok');
} finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
