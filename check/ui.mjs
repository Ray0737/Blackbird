// UI end to end, no AI: npm run ui. Switch keys, LINES (add, type, size, spacing, ink, copy, delete),
// HAND (draw a letter, it saves to Blackbird's own handwriting file).
import assert from 'node:assert';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), shots = process.argv[2] || tmpdir();
const dir = mkdtempSync(join(tmpdir(), 'bb-ui-'));
const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
for (let i = 0; i < 2; i++) doc.addPage([600, 800]).drawText(`Page ${i + 1}: question`, { x: 60, y: 700, size: 16, font });
const pdf = join(dir, 'two.pdf'); writeFileSync(pdf, await doc.save());
const wk = join(dir, 'work'); mkdirSync(join(wk, 'forms'), { recursive: true }); doc.addPage([600, 800]); writeFileSync(join(wk, 'forms', 'two copy.pdf'), await doc.save()); // one page more: a PDF of its own, not the same one again

let app = await electron.launch({ args: [root], env: { ...process.env, BB_OPEN: pdf, BB_DATA: dir, BB_WORK: wk } });
const errs = [];
try {
  const w = await app.firstWindow();
  w.on('pageerror', e => errs.push(e.message)); w.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await w.waitForSelector('.page canvas', { timeout: 20000 });
  const lines = () => w.evaluate(() => window.__bb.cur().doc.lines);

  // FILES: the work folder as a tree like Make's, folders folded; @ mentions a file in this PDF's chat; a PDF in it opens as a tab
  await w.waitForSelector('#wtree .frow[data-rel="forms"]'); assert.strictEqual(await w.locator('#wtree [data-kind="pdf"]').count(), 0, 'folders start folded');
  await w.click('#wtree [data-rel="forms"]'); await w.hover('#wtree [data-kind="pdf"]'); await w.click('#wtree [data-kind="pdf"] [data-a="mention"]');
  assert.match(await w.evaluate(() => { const t = window.__bb.cur().chat.el.querySelector('textarea'), v = t.value; t.value = ''; return v; }), /^@"forms\/two copy\.pdf" $/);
  await w.click('#wtree [data-kind="pdf"]'); await w.waitForFunction(() => document.querySelectorAll('#tabs .tab').length === 2); await w.click('#tabs .tab[data-i="0"]');
  // EXPORT: the popup picks the pages and the place; into the folder's output, page 2 only
  await w.click('#save'); await w.waitForSelector('.xpop'); await w.click('.xpop .dd >> nth=0'); await w.click('.ddmenu [data-v="some"]'); await w.fill('.xsome', '2'); await w.click('.xpop [value="ok"]'); await w.waitForSelector('.toast >> text=output/');
  assert.strictEqual((await PDFDocument.load(readFileSync(join(wk, 'output', 'two (handwritten).pdf')))).getPageCount(), 1);
  await w.click('#tabs .tab[data-i="1"] button'); await w.waitForFunction(() => document.querySelectorAll('#tabs .tab').length === 1);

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
  await w.click('.lrow .ink[data-c="#0063b1"]');
  L = await lines();
  assert.deepStrictEqual([L[0].size, L[0].ls, L[0].color], [30, 0.2, '#0063b1']);
  // the numbers beside the sliders can be typed in; out of range is pulled back to the slider's ends
  await w.fill('.lrow input.val[data-k="size"]', '42'); await w.press('.lrow input.val[data-k="size"]', 'Enter');
  assert.strictEqual((await lines())[0].size, 42); assert.strictEqual(await w.inputValue('.lrow input[type=range][data-k="size"]'), '42');
  await w.fill('.lrow input.val[data-k="size"]', '999'); await w.press('.lrow input.val[data-k="size"]', 'Enter');
  assert.strictEqual((await lines())[0].size, 120); assert.strictEqual(await w.inputValue('.lrow input.val[data-k="size"]'), '120');
  await w.fill('.lrow input.val[data-k="spacing"]', '0.3'); await w.press('.lrow input.val[data-k="spacing"]', 'Tab');
  assert.strictEqual((await lines())[0].ls, 0.3);
  await w.fill('.lrow input.val[data-k="size"]', '30'); await w.press('.lrow input.val[data-k="size"]', 'Enter');
  assert.match(await w.textContent('.lrow .miss'), /Not drawn yet/); // no handwriting yet
  await w.click('.lrow [data-a="dup"]'); assert.strictEqual((await lines()).length, 2);
  await w.click('.lrow [data-a="del"]'); assert.strictEqual((await lines()).length, 1);
  await w.screenshot({ path: join(shots, 'blackbird-lines.png') });

  // any page: the row's page picker, then drag the line from page 2 back onto page 1
  await w.fill('.lrow input[data-k="page"]', '9'); await w.press('.lrow input[data-k="page"]', 'Enter'); // no page 9: stays put
  assert.strictEqual((await lines())[0].page, 1); assert.strictEqual(await w.inputValue('.lrow input[data-k="page"]'), '1');
  await w.fill('.lrow input[data-k="page"]', '2'); await w.press('.lrow input[data-k="page"]', 'Enter');
  L = await lines(); assert.strictEqual(L[0].page, 2, 'typed page did not move the line');
  await w.fill('#lpg', '1'); assert.strictEqual(await w.locator('.lrow').count(), 0, 'page filter 1 should hide the page 2 line');
  await w.fill('#lpg', ''); assert.strictEqual(await w.locator('.lrow').count(), 1, 'empty filter = all pages');
  await w.evaluate(id => window.__bb.cur().doc.edit(id, { x: 100, y: 10 }), L[0].id);
  const note = w.locator(`.note[data-id="${L[0].id}"]`); await note.evaluate(n => n.scrollIntoView({ block: "center" })); await w.waitForTimeout(300);
  const nb = await note.boundingBox();
  await w.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2); await w.mouse.down();
  await w.mouse.move(nb.x + nb.width / 2, nb.y - 150, { steps: 8 }); await w.mouse.up();
  L = await lines(); assert.strictEqual(L[0].page, 1, 'drag did not move the line to page 1');
  assert.ok(L[0].y > 600 && L[0].y < 800, `dropped at y ${L[0].y}, expected near the bottom of page 1`);

  // several at once: Ctrl+click two lines, drag one (both move), drag the corner (both grow), box-select, Delete
  const [p, q] = await w.evaluate(() => { const d = window.__bb.cur().doc; return [d.write({ page: 1, x: 100, y: 100, text: 'aa' }).id, d.write({ page: 1, x: 100, y: 160, text: 'bb' }).id]; });
  await w.locator(`.note[data-id="${p}"]`).evaluate(n => n.scrollIntoView({ block: 'center' })); await w.waitForTimeout(300);
  const box = id => w.locator(`.note[data-id="${id}"]`).boundingBox(), byId = async id => (await lines()).find(l => l.id === id);
  let pb = await box(p), qb = await box(q);
  await w.mouse.click(pb.x + 5, pb.y + 5); await w.keyboard.down('Control'); await w.mouse.click(qb.x + 5, qb.y + 5); await w.keyboard.up('Control');
  assert.strictEqual(await w.locator('.note.sel').count(), 2, 'Ctrl+click did not add to the selection');
  await w.mouse.move(pb.x + 5, pb.y + 5); await w.mouse.down(); await w.mouse.move(pb.x + 65, pb.y + 5, { steps: 5 }); await w.mouse.up();
  const [p1, q1] = [await byId(p), await byId(q)];
  assert.ok(p1.x > 110 && Math.abs((p1.x - 100) - (q1.x - 100)) < 0.01, `group move off: ${p1.x} ${q1.x}`);
  assert.strictEqual(await w.locator('.note.sel').count(), 2, 'selection lost after the move');
  assert.strictEqual(await w.locator('.gbox').count(), 1, 'no group box around the picked lines');
  // drag the box itself, in a gap between the lines. hover first: it waits until the box is steady, so a late scroll can't make the press miss
  const gbl = w.locator('.gbox'); let gb = await gbl.boundingBox(); await gbl.hover({ position: { x: gb.width - 4, y: gb.height / 2 } });
  gb = await gbl.boundingBox(); await w.mouse.move(gb.x + gb.width - 4, gb.y + gb.height / 2); await w.mouse.down(); await w.mouse.move(gb.x + gb.width + 16, gb.y + gb.height / 2, { steps: 4 }); await w.mouse.up();
  const [p1b, q1b] = [await byId(p), await byId(q)];
  assert.ok(p1b.x > p1.x + 10 && Math.abs((p1b.x - p1.x) - (q1b.x - q1.x)) < 0.01, `box drag off: ${p1b.x} ${q1b.x}`);
  await w.waitForTimeout(200); // the box is redrawn after the drag lands
  pb = await box(p); await w.locator('.gbox .hc').hover(); const hc = await w.locator('.gbox .hc').boundingBox();
  await w.mouse.move(hc.x + 3, hc.y + 3); await w.mouse.down(); await w.mouse.move(hc.x + 80, hc.y + 30, { steps: 5 }); await w.mouse.up();
  const [p2, q2] = [await byId(p), await byId(q)];
  assert.ok(p2.size > 16 && Math.abs(p2.size - q2.size) < 0.01, `group scale off: ${p2.size} ${q2.size}`);
  assert.ok(q2.y > q1.y, 'the lower line should move down as the group grows');
  await w.mouse.click(pb.x - 30, pb.y - 30); assert.strictEqual(await w.locator('.note.sel').count(), 0, 'click on the page should clear');
  pb = await box(p); qb = await box(q);
  await w.mouse.move(pb.x - 20, pb.y - 20); await w.mouse.down(); await w.mouse.move(qb.x + qb.width + 10, qb.y + qb.height + 10, { steps: 6 }); await w.mouse.up();
  assert.strictEqual(await w.locator('.note.sel').count(), 2, 'box select missed');
  await w.keyboard.press('Escape'); await w.keyboard.press('Control+a');
  assert.strictEqual(await w.locator('.note.sel').count(), (await lines()).length, 'Ctrl+A should pick every line');

  // Lines: search and page filter
  await w.evaluate(id => window.__bb.cur().doc.edit(id, { text: 'zebra' }), q);
  await w.fill('#lq', 'zeb'); assert.strictEqual(await w.locator('.lrow').count(), 1, 'search should leave one row');
  await w.fill('#lq', 'nothing like it'); assert.match(await w.textContent('#lineList'), /No line matches/);
  await w.fill('#lq', ''); await w.fill('#lpg', '2');
  assert.strictEqual(await w.locator('.lrow').count(), 0, 'page 2 has no lines');
  await w.fill('#lpg', '');
  assert.strictEqual(await w.locator('.lrow').count(), 3);

  // box-select while a text box has focus: Delete still removes the picked lines, not text
  await w.focus('#lq'); pb = await box(p); qb = await box(q);
  await w.mouse.move(pb.x - 20, pb.y - 20); await w.mouse.down(); await w.mouse.move(Math.max(pb.x + pb.width, qb.x + qb.width) + 10, qb.y + qb.height + 10, { steps: 6 }); await w.mouse.up();
  await w.keyboard.press('Delete');
  assert.ok(!(await byId(p)) && !(await byId(q)), 'Delete should remove every picked line');
  // Lines: click a row, Shift+click another = the range between; arrows nudge, Ctrl+D duplicates, Ctrl+2 / Ctrl+1 switch panels
  const four = await w.evaluate(() => { const d = window.__bb.cur().doc; return [1, 2, 3, 4].map(i => d.write({ page: 1, x: 100, y: 100 + i * 50, text: 'r' + i }).id); });
  await w.keyboard.press('Control+2'); assert.ok(await w.isVisible('#lines'), 'Ctrl+2 should open Lines');
  const num = i => w.locator(`.lrow[data-id="${four[i]}"] .num`);
  await num(0).click(); await num(2).click({ modifiers: ['Shift'] });
  assert.deepStrictEqual(await w.$$eval('.lrow.on', rs => rs.map(r => r.dataset.id)), four.slice(0, 3), 'Shift+click should pick the range');
  await w.keyboard.press('ArrowRight'); await w.keyboard.press('Shift+ArrowDown');
  assert.deepStrictEqual((await lines()).filter(l => four.slice(0, 3).includes(l.id)).map(l => [l.x, l.y]), [[101, 160], [101, 210], [101, 260]], 'arrow nudge');
  const before = (await lines()).length; await w.keyboard.press('Control+d'); assert.strictEqual((await lines()).length, before + 3, 'Ctrl+D duplicates the picked lines');
  await w.keyboard.press('Control+z'); assert.strictEqual((await lines()).length, before, 'Ctrl+Z undoes the duplicate in one step');
  await w.keyboard.press('Control+y'); assert.strictEqual((await lines()).length, before + 3, 'Ctrl+Y redoes it');
  await w.click('#uUndo'); assert.strictEqual((await lines()).length, before, 'the undo button undoes');
  await w.click('#uRedo'); assert.strictEqual((await lines()).length, before + 3, 'the redo button redoes');
  assert.ok(await w.isDisabled('#uRedo'), 'nothing left to redo');
  await w.keyboard.press('Control+a'); await w.keyboard.press('Delete'); assert.strictEqual((await lines()).length, 0);
  await w.keyboard.press('Control+1'); assert.ok(await w.isVisible('#chat'));

  // the group box's own delete button
  await w.evaluate(() => { const d = window.__bb.cur().doc; d.write({ page: 1, x: 100, y: 100, text: 'aa' }); d.write({ page: 1, x: 100, y: 160, text: 'bb' }); });
  await w.keyboard.press('Control+a'); await w.click('.gbox .gdel');
  assert.strictEqual((await lines()).length, 0, 'the group delete button should remove them all');

  // zoom
  const pct = async () => parseInt(await w.inputValue('#zPct'));
  const z0 = await pct(); await w.click('#zIn'); assert.ok(await pct() > z0, 'zoom in'); await w.click('#zOut'); await w.click('#zOut'); assert.ok(await pct() < z0, 'zoom out');
  await w.click('#zFit'); assert.strictEqual(await pct(), z0, 'fit width');
  await w.fill('#zPct', '150'); await w.press('#zPct', 'Enter'); assert.strictEqual(await pct(), 150, 'typed zoom');
  await w.click('#zFit');
  // page jump: type a number, or the arrows
  const p2top = () => w.evaluate(() => document.querySelector('.page[data-page-number="2"]').getBoundingClientRect().top - document.getElementById('vc').getBoundingClientRect().top);
  assert.strictEqual(await w.textContent('#pTot'), '/ 2');
  await w.fill('#pNum', '2'); await w.press('#pNum', 'Enter'); await w.waitForTimeout(200);
  assert.ok(Math.abs(await p2top()) < 40, `page 2 not at the top: ${await p2top()}`);
  await w.click('#pPrev'); await w.waitForTimeout(200); assert.strictEqual(await w.inputValue('#pNum'), '1');
  await w.click('#pNext'); await w.waitForTimeout(200); assert.strictEqual(await w.inputValue('#pNum'), '2');
  await w.fill('#pNum', '99'); await w.press('#pNum', 'Enter'); assert.strictEqual(await w.inputValue('#pNum'), '2', 'a page past the end goes to the last');

  // HAND: draw "A" on its card; it saves into Blackbird's own handwriting file
  await w.click('#act [data-v="hand"]'); // the sidebar swaps Files for the hand sets, the middle shows the cards
  assert.ok(await w.isVisible('#handMain') && await w.isVisible('#hSets') && !(await w.isVisible('#openList')));
  await w.click('#hSets button:has-text("A–Z")');
  const cv = w.locator('.gcard[data-ch="A"] canvas'), r = await cv.boundingBox();
  await w.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.7); await w.mouse.down();
  await w.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.35, { steps: 6 }); await w.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.7, { steps: 6 }); await w.mouse.up();
  await w.fill('#hPenV', '5'); await w.press('#hPenV', 'Enter'); assert.strictEqual(await w.inputValue('#hPen'), '5', 'typed pen width');
  assert.strictEqual(await w.isHidden('#hwStat'), true, 'the header warning should go once a letter is drawn');
  assert.match(await w.textContent('#hSets button.on'), /1\/26/, 'set counter not updated');
  await w.waitForTimeout(900);
  const own = join(dir, 'handwriting.json');
  assert.ok(existsSync(own), 'own handwriting file not saved');
  assert.strictEqual(JSON.parse(readFileSync(own, 'utf8')).glyphs.A[0].s.length, 1);
  // Slant is saved in the same file; a set with nothing left to draw says so
  await w.click('#hSets [data-i="4"]'); await w.click('#hFilt [data-f="done"]');
  assert.strictEqual(await w.locator('#hGrid .gcard').count(), 1, 'Drawn should show A only');
  await w.click('#hSets [data-i="5"]'); await w.click('#hFilt [data-f="done"]');
  assert.strictEqual(await w.textContent('.hdone'), 'Nothing drawn yet', 'empty filter message missing');
  await w.click('#hSets [data-i="4"]');
  await w.locator('[data-st="slant"]').fill('12'); await w.waitForTimeout(900);
  assert.strictEqual(JSON.parse(readFileSync(own, 'utf8')).style.slant, 12, 'slant not saved');
  assert.strictEqual(await w.isDisabled('#hTtf'), false, 'font button off with a letter drawn');
  await w.screenshot({ path: join(shots, 'blackbird-hand.png') });
  // Import: the picked file is loaded (not Blackbird's own copy), with its style
  const imp = join(dir, 'import-test.json');
  writeFileSync(imp, JSON.stringify({ v: 2, pen: 0.03, glyphs: { B: [{ s: [[0.3, 0.35, 0.3, 0.7]] }] }, style: { slant: -7 } }));
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, imp);
  await w.click('#hImp'); await w.waitForTimeout(900);
  assert.strictEqual(await w.inputValue('[data-st="slant"]'), '-7', 'import ignored the picked file');
  const mine = JSON.parse(readFileSync(own, 'utf8'));
  assert.ok(mine.glyphs.A && mine.glyphs.B, 'import should add B and keep A');

  assert.ok(await w.$eval('#hSets button.on', b => { b.classList.add('done'); const c = getComputedStyle(b); return c.color !== c.backgroundColor; }), 'a done set is unreadable when active');

  // back to CHAT: an earlier chat comes back from the history list, New chat empties it, both are saved
  await w.click('#act [data-v="files"]'); await w.click('.key[data-p="chat"]');
  assert.ok(await w.isVisible('.box textarea') && !(await w.isVisible('#handMain')) && await w.isVisible('#openList .tab'));
  await w.evaluate(() => { const t = window.__bb.cur(); t.chats.push({ cid: 'x', sid: null, title: 'Old one', at: 1, log: [{ kind: 'you', text: 'hello' }, { kind: 'text', text: 'hi **back**' }, { kind: 'tool', id: 't1', name: 'write_line', input: { page: 1, text: 'x = 3' } }, { kind: 'text', text: 'Wrote `x = 3` on page 1.' }, { kind: 'done', ok: true }] }); t.chat.setHist(t.chats, null); });
  await w.click('.chead [data-a="hist"]'); await w.fill('.hpop input', 'zzz'); assert.match(await w.textContent('.hpop'), /No chat matches/);
  await w.fill('.hpop input', ''); await w.screenshot({ path: join(shots, 'blackbird-history.png') });
  await w.fill('.hpop input', 'old'); await w.click('.hpop button:has-text("Old one")');
  assert.ok(await w.isHidden('.hpop'), 'history should close after a pick'); assert.strictEqual(await w.textContent('.chead .ctitle'), 'Old one');
  await w.screenshot({ path: join(shots, 'blackbird-chat.png') });
  // tooltip bubble: shows the title, hides the native one, puts the title back on leave
  await w.hover('#save'); await w.waitForSelector('.tip:not([hidden])'); assert.match(await w.textContent('.tip'), /^Export the PDF/);
  assert.strictEqual(await w.getAttribute('#save', 'title'), null, 'native tooltip should be off while the bubble shows');
  await w.screenshot({ path: join(shots, 'blackbird-tip.png') });
  await w.mouse.move(5, 500); assert.ok(await w.isHidden('.tip')); assert.match(await w.getAttribute('#save', 'title'), /^Export the PDF/);
  assert.strictEqual(await w.textContent('#chat .you'), 'hello'); assert.match(await w.innerHTML('#chat .ai'), /<b>back<\/b>|<strong>back<\/strong>/);
  await w.click('.chead [data-a="new"]'); assert.strictEqual(await w.locator('#chat .you').count(), 0, 'New chat should be empty');
  await w.waitForTimeout(500);
  const saved = JSON.parse(readFileSync(join(dir, 'docs', readdirSync(join(dir, 'docs'))[0]), 'utf8'));
  assert.strictEqual(saved.chats[0].title, 'Old one'); assert.strictEqual(saved.cid, null);

  // AI settings: a Claude key and an OpenAI-style model show up in the picker; the key is stored encrypted
  await w.click('.chead [data-a="ai"]'); assert.ok(await w.isVisible('#aiSet')); await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-ai.png') });
  await w.fill('#kA', 'sk-ant-PLAINTEXT-TEST'); await w.fill('#kG', 'AIzaPLAINTEXT'); await w.fill('#kM', 'llama3.2, qwen3'); await w.fill('#kBase', 'http://127.0.0.1:9/v1'); await w.click('#kSave');
  await w.waitForFunction(() => !document.getElementById('aiSet').open);
  await w.click('#chat .row .dd'); const opts = await w.locator('.ddmenu button').allTextContents();
  assert.ok(opts.some(o => /Claude API · Sonnet 5\.5/.test(o)) && opts.some(o => /Gemini API · 3\.5 Flash-Lite/.test(o)) && opts.some(o => /API · qwen3/.test(o)), 'picker: ' + opts.join(' | '));
  await w.click('.ddmenu button:has-text("API · qwen3")');
  assert.strictEqual(await w.locator('#chat [data-k="bb-effort"] + .dd').isHidden(), true, 'effort is a Claude Code setting only');
  const aiFile = readFileSync(join(dir, 'ai.json'), 'utf8');
  assert.ok(!aiFile.includes('PLAINTEXT') && JSON.parse(aiFile).anthropic && JSON.parse(aiFile).gemini, 'key not encrypted on disk');
  await w.click('.chead [data-a="ai"]'); await w.click('[data-rm="kA"]'); await w.click('#kSave');
  await w.waitForFunction(() => !document.getElementById('aiSet').open);
  assert.ok(!JSON.parse(readFileSync(join(dir, 'ai.json'), 'utf8')).anthropic, 'Remove did not remove the key');
  // Settings: TH translates the app and EN puts the English back
  await w.click('#aiBtn'); assert.ok(await w.isVisible('#langSel + .dd'));
  // plain: text in Settings does not light up on hover; two-line notes keep line 2 shorter than line 1
  await w.hover('#aiSet .sr .st b'); assert.strictEqual(await w.evaluate(() => getComputedStyle(document.querySelector('#aiSet .sr .st')).backgroundColor), 'rgba(0, 0, 0, 0)');
  for (const ls of await w.evaluate(() => [...document.querySelectorAll('#aiSet .sr .st p')].map(e => { const r = document.createRange(); r.selectNodeContents(e); const m = new Map(); for (const q of r.getClientRects()) m.set(Math.round(q.top), (m.get(Math.round(q.top)) ?? 0) + q.width); return [...m.values()]; })))
    if (ls.length === 2) assert.ok(ls[1] <= ls[0] * 0.85, `line 2 is not shorter: ${ls}`); await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-settings.png') });
  await w.locator('#set-mcp').scrollIntoViewIfNeeded(); await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-mcp.png') });
  await w.locator('.setmain h1').scrollIntoViewIfNeeded();
  await w.click('#langSel + .dd'); await w.click('.ddmenu [data-v="th"]'); await w.waitForTimeout(50);
  assert.strictEqual(await w.textContent('.setmain h1'), 'การตั้งค่า'); assert.strictEqual(await w.getAttribute('#save', 'title'), 'ส่งออก PDF พร้อมลายมือของคุณ (Ctrl+S)');
  await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-settings-th.png') });
  await w.click('#langSel + .dd'); await w.click('.ddmenu [data-v="en"]');
  assert.strictEqual(await w.textContent('.setmain h1'), 'Settings'); assert.strictEqual(await w.getAttribute('#save', 'title'), 'Export the PDF with your handwriting (Ctrl+S)');
  await w.click('#langSel + .dd'); await w.click('.ddmenu [data-v="th"]'); await w.keyboard.press('Escape'); await w.screenshot({ path: join(shots, 'blackbird-th.png') });
  await w.evaluate(() => bbPrefs.lang('en'));
  await w.fill('.box textarea', 'hi'); await w.press('.box textarea', 'Enter'); // a local model that is not running: a clear error, no crash
  await w.waitForSelector('#chat .err', { timeout: 20000 });
  assert.match(await w.textContent('#chat .err span'), /cannot reach your AI server/, 'the error is in plain words');
  assert.match(await w.textContent('#chat .err small'), /127\.0\.0\.1:9/, 'the raw error is kept underneath');
  await w.locator('#chat .log').screenshot({ path: join(shots, 'blackbird-error.png') });
  await w.click('#chat .err .btn'); assert.ok(await w.isVisible('#aiSet'), 'the fix button opens AI settings'); await w.keyboard.press('Escape');
  // a failure with no message of its own shows as a red note at the bottom
  await w.evaluate(() => { Promise.reject(new Error('Disk full')); }); await w.waitForSelector('.toast.bad');
  assert.strictEqual(await w.textContent('.toast'), 'Disk full'); await w.click('.toast'); errs.length = 0;
  // start page: closing the last PDF shows it under Recent, and a click opens it again
  await w.keyboard.press('Control+w'); await w.waitForSelector('#recent .rrow');
  assert.match(await w.textContent('#chatNone'), /Drop PDFs or a folder here/, 'empty chat panel says what to do');
  await w.click('#act [data-v="hand"]'); await w.hover('#chatNone .link'); await w.locator('#right').screenshot({ path: join(shots, 'blackbird-nodoc.png') });
  const yChat = (await w.locator('#chatNone .link').first().boundingBox()).y; await w.click('.keys [data-p="lines"]');
  assert.strictEqual((await w.locator('#lineList .link').first().boundingBox()).y, yChat, 'Chat and Lines say "Open a PDF first" at the same height');
  await w.locator('#right').screenshot({ path: join(shots, 'blackbird-nodoc-lines.png') }); await w.click('.keys [data-p="chat"]'); await w.click('#act [data-v="files"]');
  assert.match(await w.textContent('#recent .rrow'), /\.pdf/);
  await w.click('#recent .rrow .rname'); await w.waitForFunction(() => window.__bb.cur());
  assert.match(await w.evaluate(() => bb.openRecent('C:/Windows/win.ini').then(() => '', e => e.message)), /not in the recent list/);
  assert.deepStrictEqual(errs, []);
  // the next start opens the same layout again: the PDF and the Lines panel
  await w.click('.keys [data-p="lines"]'); await app.close();
  app = await electron.launch({ args: [root], env: { ...process.env, BB_OPEN: '', BB_DATA: dir } });
  const w2 = await app.firstWindow(); await w2.waitForSelector('.page canvas', { timeout: 20000 });
  assert.strictEqual(await w2.evaluate(() => window.__bb.tabs.length), 1, 'the last PDF reopens');
  assert.ok(await w2.isVisible('#lines'), 'the Lines panel is on again');
  console.log('ui ok');
} finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
