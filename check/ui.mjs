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
  assert.match(await w.evaluate(() => { const t = document.querySelector('#chat .chatw:not([hidden]) textarea'), v = t.value; t.value = ''; return v; }), /^@"forms\/two copy\.pdf" $/);
  await w.click('#wtree [data-kind="pdf"]'); await w.waitForFunction(() => document.querySelectorAll('#openList .tab').length === 2); await w.click('#openList .tab[data-i="0"]');
  // EXPORT: the popup picks the pages and the place; into the folder's output, page 2 only
  await w.click('#save2'); await w.waitForSelector('.xpop'); await w.click('.xpop .dd >> nth=0'); await w.click('.ddmenu [data-v="some"]'); await w.fill('.xsome', '2'); await w.click('.xpop [value="ok"]'); await w.waitForSelector('.toast >> text=output/');
  assert.strictEqual((await PDFDocument.load(readFileSync(join(wk, 'output', 'two (handwritten).pdf')))).getPageCount(), 1);
  await w.click('#openList .tab[data-i="1"] button'); await w.waitForFunction(() => document.querySelectorAll('#openList .tab').length === 1);

  // ADD A FILE: it moves into the work folder; a PDF opens, anything else is mentioned in the message
  const from = join(dir, 'mine'); mkdirSync(from); writeFileSync(join(from, 'my notes.txt'), 'hi'); doc.addPage([600, 800]); writeFileSync(join(from, 'extra.pdf'), await doc.save());
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: f }); }, [join(from, 'my notes.txt'), join(from, 'extra.pdf')]); await w.click('.more + .dd:visible'); await w.click('.ddmenu button:has-text("Add a file")');
  await w.waitForSelector('.toast >> text=Moved 2 files to work'); await w.waitForFunction(() => window.__bb.cur()?.name === 'extra.pdf'); assert.ok(existsSync(join(wk, 'my notes.txt')) && existsSync(join(wk, 'extra.pdf')) && !readdirSync(from).length);
  assert.strictEqual(await w.evaluate(() => { const t = document.querySelector('#chat .chatw:not([hidden]) textarea'), v = t.value; t.value = ''; return v; }), '@"my notes.txt" '); await w.screenshot({ path: join(shots, 'blackbird-added.png') });
  await w.click('#openList .tab[data-i="1"] button'); await w.waitForFunction(() => document.querySelectorAll('#openList .tab').length === 1);

  // LINES: add a line, type in it, the page redraws
  // Windows drags the window instead of clicking when a drag strip comes later in the page than the button on it
  assert.ok(await w.evaluate(() => [...document.querySelectorAll('.key')].every(k => [...document.querySelectorAll('#chat .chead')].every(c => c.compareDocumentPosition(k) & 4))), 'Chat / Lines must come after .chead');
  assert.ok(await w.isVisible('#chat .chatw:not([hidden]) .hint .bird canvas'), 'the mascot is in an empty chat');
  // no line yet: only the chat, no switch; + adds the first line by hand and the switch comes with it
  assert.ok(!(await w.isVisible('.keys')), 'no Chat / Lines switch before the first line');
  await w.click('.more + .dd:visible'); await w.click('.ddmenu button >> text=Add a line by hand'); await w.waitForSelector('.lrow textarea:focus');
  assert.ok(await w.isVisible('#lines') && await w.isVisible('.keys') && !(await w.isVisible('#chat')));
  await w.keyboard.type('x = 3');
  let L = await lines();
  assert.strictEqual(L.length, 1); assert.strictEqual(L[0].text, 'x = 3'); assert.strictEqual(L[0].by, 'you');
  assert.strictEqual(await w.$eval('.lrow textarea', t => document.activeElement === t), true, 'typing lost focus');
  assert.ok(await w.$(`.note[data-id="${L[0].id}"]`), 'line not on the page');
  assert.ok(await w.isVisible('#lctx') && (await w.$('.lrow.on')), 'a picked line has its tools over the page');
  assert.match(await w.textContent('.lrow .lp'), /^Page 1$/); assert.strictEqual(await w.locator('.lrow :is(button,input)').count(), 0, 'a row is only the words and the page');
  await w.$eval('#lctx input[data-k="size"]', i => { i.value = 30; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await w.$eval('#lctx input[data-k="spacing"]', i => { i.value = 0.2; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await w.click('#lctx .ink[data-c="#0063b1"]');
  L = await lines();
  assert.deepStrictEqual([L[0].size, L[0].ls, L[0].color], [30, 0.2, '#0063b1']);
  // out of range is pulled back to the ends
  await w.fill('#lctx input[data-k="size"]', '42'); await w.press('#lctx input[data-k="size"]', 'Enter');
  assert.strictEqual((await lines())[0].size, 42);
  await w.fill('#lctx input[data-k="size"]', '999'); await w.press('#lctx input[data-k="size"]', 'Enter');
  assert.strictEqual((await lines())[0].size, 120); assert.strictEqual(await w.inputValue('#lctx input[data-k="size"]'), '120');
  await w.fill('#lctx input[data-k="spacing"]', '0.3'); await w.press('#lctx input[data-k="spacing"]', 'Tab');
  assert.strictEqual((await lines())[0].ls, 0.3);
  await w.fill('#lctx input[data-k="size"]', '30'); await w.press('#lctx input[data-k="size"]', 'Enter');
  assert.match(await w.getAttribute('.lrow .miss', 'title'), /Not drawn yet/); // no handwriting yet
  await w.click('#lctx [data-a="dup"]'); assert.strictEqual((await lines()).length, 2);
  await w.click('#lctx [data-a="del"]'); assert.strictEqual((await lines()).length, 1);
  await w.screenshot({ path: join(shots, 'blackbird-lines.png') });

  // any page: the Page box in the bar, then drag the line from page 2 back onto page 1
  await w.click('.lrow .lp'); await w.fill('#lctx input[data-k="page"]', '9'); await w.press('#lctx input[data-k="page"]', 'Enter'); // no page 9: stays put
  assert.strictEqual((await lines())[0].page, 1); assert.strictEqual(await w.inputValue('#lctx input[data-k="page"]'), '1');
  await w.fill('#lctx input[data-k="page"]', '2'); await w.press('#lctx input[data-k="page"]', 'Enter');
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
  const num = i => w.locator(`.lrow[data-id="${four[i]}"] .lp`);
  await num(0).click(); await num(2).click({ modifiers: ['Shift'] });
  assert.deepStrictEqual(await w.$$eval('.lrow.on', rs => rs.map(r => r.dataset.id)), four.slice(0, 3), 'Shift+click should pick the range');
  await w.keyboard.press('ArrowRight'); await w.keyboard.press('Shift+ArrowDown');
  assert.deepStrictEqual((await lines()).filter(l => four.slice(0, 3).includes(l.id)).map(l => [l.x, l.y]), [[101, 160], [101, 210], [101, 260]], 'arrow nudge');
  // the bar changes every picked line in one undo step
  const sizes = async () => (await lines()).filter(l => four.slice(0, 3).includes(l.id)).map(l => l.size), was = await sizes();
  await w.click('#lctx .ink[data-c="#d13438"]'); await w.fill('#lctx input[data-k="size"]', '24'); await w.press('#lctx input[data-k="size"]', 'Enter');
  assert.deepStrictEqual(await sizes(), [24, 24, 24], 'the size box changes all picked lines');
  await w.click('#uUndo'); assert.deepStrictEqual(await sizes(), was, 'one undo takes the size back'); await w.click('#uUndo');
  await num(0).click(); await num(2).click({ modifiers: ['Shift'] });
  const before = (await lines()).length; await w.keyboard.press('Control+d'); assert.strictEqual((await lines()).length, before + 3, 'Ctrl+D duplicates the picked lines');
  await w.keyboard.press('Control+z'); assert.strictEqual((await lines()).length, before, 'Ctrl+Z undoes the duplicate in one step');
  await w.keyboard.press('Control+y'); assert.strictEqual((await lines()).length, before + 3, 'Ctrl+Y redoes it');
  await w.click('#uUndo'); assert.strictEqual((await lines()).length, before, 'the undo button undoes');
  await w.click('#uRedo'); assert.strictEqual((await lines()).length, before + 3, 'the redo button redoes');
  assert.ok(await w.isDisabled('#uRedo'), 'nothing left to redo');
  await w.keyboard.press('Control+a'); await w.keyboard.press('Delete'); assert.strictEqual((await lines()).length, 0);
  await w.keyboard.press('Control+1'); assert.ok(await w.isVisible('#chat'));

  // CALENDAR: its own chat beside it, a plan from the popup and from the AI, the squares, the countdown, and back to the PDF
  await w.click('#act [data-v="cal"]');
  assert.ok(await w.isVisible('#calMain .year') && await w.isVisible('#chat textarea >> visible=true') && !(await w.isVisible('.keys')) && !(await w.isVisible('#tabbar')) && await w.isVisible('#openList'));
  assert.strictEqual(await w.locator('#chat .chead:visible').count(), 1, 'only the calendar chat shows');
  assert.strictEqual(await w.locator('.year button').count(), 371); assert.match(await w.textContent('.cdown h1'), /Nothing planned/);
  const inDays = n => w.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); }, n);
  const d3 = await inDays(3), d1 = await inDays(1);
  await w.click(`.year [data-day="${d3}"]`); assert.strictEqual(await w.getAttribute('.planpop [data-a=date]', 'data-v'), d3, 'a click on a day fills its date');
  // our own day and time popups: a day, back again with the keyboard, an hour then a minute; Esc closes only the popup
  await w.click('.planpop [data-a=date]'); await w.click(`.dgrid [data-d="${d1}"]`); assert.strictEqual(await w.getAttribute('.planpop [data-a=date]', 'data-v'), d1);
  await w.click('.planpop [data-a=date]'); await w.keyboard.press('ArrowRight'); await w.keyboard.press('ArrowRight'); await w.keyboard.press('Enter'); assert.strictEqual(await w.getAttribute('.planpop [data-a=date]', 'data-v'), d3);
  await w.click('.planpop [data-a=date]'); await w.keyboard.press('Escape'); assert.ok(!(await w.$('.dpop')) && await w.isVisible('.planpop')); assert.ok(await w.isDisabled('.planpop [value=ok]'), 'no name yet');
  await w.fill('.planpop [name=title]', 'Physics exam'); await w.click('.planpop [data-a=time]'); await w.click('.tgrid [data-h="09"]'); await w.click('.tgrid [data-n="00"]'); await w.press('.planpop [name=title]', 'Enter');
  await w.waitForSelector('.plan'); assert.match(await w.textContent('.plan'), /Physics exam.*09:00.*in 3 days/); assert.match(await w.textContent('.cdown'), /^[23] days \d\d:\d\d:\d\d.*until Physics exam/);
  assert.ok(await w.$(`.year .has[data-day="${d3}"]`), 'the day is coloured');
  const plan = (n, a) => w.evaluate(([n, a]) => window.__bb.planner.tool(n, a), [n, a]), added = await plan('add_plan', { title: 'Lab report', date: d1 });
  const listed = await plan('list_plans'); assert.deepStrictEqual(listed.plans.map(p => [p.title, p.in_days]), [['Physics exam', 3], ['Lab report', 1]]);
  assert.match(await w.textContent('.cdown'), /until Lab report/); assert.match(await w.locator('.plan').first().textContent(), /Tomorrow/);
  await assert.rejects(plan('add_plan', { title: 'x', date: '2570-01-01' }), /2570 = 2027/); await assert.rejects(plan('write_line', {}), /not a calendar tool/);
  await plan('delete_plan', { id: added.id }); assert.strictEqual(await w.locator('.plan').count(), 1);
  await w.hover(`.year [data-day="${d3}"]`); await w.waitForSelector('.tip.day:not([hidden])'); assert.match(await w.textContent('.tip'), /\d{4}\n09:00 Physics exam$/, 'hover = the date, then the plans');
  await w.screenshot({ path: join(shots, 'blackbird-calendar.png') });
  // a pasted screenshot waits over the message box, goes with the message and can be taken away
  const paste = () => w.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 3000, height: 1000 }); const b = await new Promise(r => c.toBlob(r)), dt = new DataTransfer(); dt.items.add(new File([b], 'image.png', { type: 'image/png' })); window.__bb.planner.chat.el.querySelector('textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await paste(); await w.waitForSelector('.tray .pic img'); await paste(); await w.waitForSelector('.tray .pic:nth-child(2)'); await w.click('.tray [data-pic="1"]'); assert.strictEqual(await w.locator('.tray .pic').count(), 1);
  await w.click('.tray [data-pic="0"]'); assert.strictEqual(await w.locator('.tray .pic').count(), 0);
  // the checklist: Enter goes to the next line, an empty last line is not saved; ticked in the list, kept by another change, fold kept
  await w.click('.plan'); await w.fill('.tedit .tt', 'Book a seat'); await w.press('.tedit .tt', 'Enter'); await w.keyboard.type('Past papers'); await w.click('.planpop [value=ok]');
  await w.waitForSelector('.tasks[open]'); assert.match(await w.textContent('.tasks summary'), /0 of 2 done/); await w.click('.tasks .task >> nth=1'); await w.waitForSelector('.tasks :text("1 of 2 done")');
  assert.deepStrictEqual((await w.evaluate(() => bb.plans()))[0].tasks, [{ text: 'Book a seat', done: false }, { text: 'Past papers', done: true }]);
  await w.click('.tasks summary'); await w.evaluate(() => window.__bb.planner.paint()); assert.ok(!(await w.$('.tasks[open]')), 'stays folded');
  await w.click('.plan'); await w.fill('.planpop [name=title]', 'Maths exam'); await w.click('.kinds label:has([value=competition])'); await w.mouse.click(5, 400); assert.ok(await w.isVisible('.planpop'), 'a click outside never throws work away'); await w.click('.planpop [value=ok]'); await w.waitForSelector('.plan :text("Maths exam")');
  assert.deepStrictEqual((await w.evaluate(() => bb.plans())).map(p => [p.title, p.time, p.tasks.length, p.kind]), [['Maths exam', '09:00', 2, 'competition']], 'saved to disk');
  assert.match(await w.textContent('.kfil'), /^All.*Competition/); await w.click('.plan'); await w.mouse.click(5, 400); assert.ok(!(await w.$('.planpop')), 'a click outside closes it when nothing changed');
  await w.click('.plan'); await w.click('.planpop [data-a=del]'); await w.click('dialog .danger.solid'); await w.waitForSelector('.plan', { state: 'detached' });
  await w.keyboard.press('Control+2'); assert.ok(!(await w.isVisible('#lines')), 'Ctrl+2 does nothing here');
  await w.click('#openList .tab'); assert.ok(!(await w.isVisible('#calMain')) && await w.isVisible('#tabbar') && await w.isVisible('#lctx'));
  assert.strictEqual(await w.locator('#chat .chead:visible').count(), 1, 'only the chat of the PDF shows');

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
    await w.click('#aiBtn'); await w.click('#toHand'); // from Settings: a page of its own, no chat and no row in the sidebar
  assert.ok(await w.isVisible('#handMain #hTabs') && await w.isVisible('#openList') && !(await w.isVisible('#right')) && !(await w.locator('#nav [data-v="hand"]').count()));
  await w.click('#hTabs button:has-text("English")');
  const cv = w.locator('.gcard[data-ch="A"] canvas'), r = await cv.boundingBox();
  await w.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.7); await w.mouse.down();
  await w.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.35, { steps: 6 }); await w.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.7, { steps: 6 }); await w.mouse.up();
  assert.strictEqual(await w.isHidden('#hwStat'), true, 'the header warning should go once a letter is drawn');
  await w.waitForTimeout(900);
  const own = join(dir, 'handwriting.json');
  assert.ok(existsSync(own), 'own handwriting file not saved');
  assert.strictEqual(JSON.parse(readFileSync(own, 'utf8')).glyphs.A[0].s.length, 1);
  // VERSIONS: + draws a second one; a cleared one leaves its place open, and the next stroke goes there, not into another version
  { const card = w.locator('.gcard[data-ch="A"]'), G = async () => { await w.waitForTimeout(700); return JSON.parse(readFileSync(own, 'utf8')).glyphs.A.map(v => v.s.length); }, nums = () => card.locator('.vars').textContent();
    const stroke = async () => { const b = await card.locator('canvas').boundingBox(); await w.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.4); await w.mouse.down(); await w.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.6, { steps: 4 }); await w.mouse.up(); };
    await card.locator('[data-v="1"]').click(); await stroke(); await stroke(); assert.deepStrictEqual(await G(), [1, 2]); assert.strictEqual(await nums(), '12+');
    await card.locator('[data-v="0"]').click(); await card.locator('.hclr').click(); assert.deepStrictEqual(await G(), [2]); assert.strictEqual(await nums(), '12'); assert.ok(await card.locator('.hclr').isDisabled());
    await stroke(); assert.deepStrictEqual(await G(), [1, 2], 'the stroke went into another version');
    await card.locator('[data-v="1"]').click(); await card.locator('.hclr').click(); await card.locator('[data-v="0"]').click(); assert.strictEqual(await nums(), '1+'); assert.deepStrictEqual(await G(), [1]);
    const [a, b] = await card.evaluate(c => [c.querySelector('.vars'), c.querySelector('.hclr')].map(e => { const r = e.getBoundingClientRect(); return { y: r.top + r.height / 2, right: r.right }; })), edge = await card.evaluate(c => c.getBoundingClientRect().right);
    assert.ok(Math.abs(a.y - b.y) < 2 && edge - b.right < 12, 'clear is not at the right end of its row'); }
  // Slant is saved in the same file; a set with nothing left to draw says so
  await w.click('#hTabs [data-i="1"]'); await w.click('#hFilt [data-f="done"]');
  assert.strictEqual(await w.locator('#hGrid .gcard').count(), 1, 'Drawn should show A only');
  await w.click('#hTabs [data-i="2"]'); await w.click('#hFilt [data-f="done"]');
  assert.strictEqual(await w.textContent('.hdone'), 'Nothing drawn yet', 'empty filter message missing');
  // PEN: its settings, over a sample in your own letters that follows them
  await w.click('#hTabs [data-i="4"]'); const look = () => w.$eval('#hSample path', p => p.getAttribute('d') + p.getAttribute('stroke-width')), look0 = await look();
  await w.fill('#hPenV', '5'); await w.press('#hPenV', 'Enter'); assert.strictEqual(await w.inputValue('#hPen'), '5', 'typed pen width');
  assert.notStrictEqual(await look(), look0, 'the sample follows the pen');
  // join points are switched on here and dragged on the letters, where a link switches them off; only then can you draw there again
  await w.click('#hPts'); await w.click('#hTabs [data-i="1"]'); await w.click('#hFilt [data-f="all"]'); assert.ok(await w.isVisible('#hPtsOff')); await w.locator('.gcard[data-ch="A"] canvas').click(); await w.waitForTimeout(700); assert.strictEqual(JSON.parse(readFileSync(own, 'utf8')).glyphs.A[0].s.length, 1, 'drew over a letter while editing its join points');
  await w.click('#hPtsOff'); assert.ok(await w.isHidden('#hPtsOff')); await w.click('#hTabs [data-i="4"]');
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

  // back to CHAT: an earlier chat comes back from the history list, New chat empties it, both are saved
  await w.click('#act [data-v="files"]'); await w.keyboard.press('Control+1');
  assert.ok(await w.isVisible('#chat .box textarea:visible') && !(await w.isVisible('#handMain')) && await w.isVisible('#openList .tab'));
  await w.evaluate(() => { const t = window.__bb.cur(); return bb.saveChat('a'.repeat(32), { title: 'Old one', at: 1, files: [{ kind: 'pdf', key: t.key, name: t.name }], on: t.key, log: [{ kind: 'you', text: 'hello' }, { kind: 'text', text: 'hi **back**' }, { kind: 'tool', id: 't1', name: 'write_line', input: { page: 1, text: 'x = 3' } }, { kind: 'text', text: 'Wrote `x = 3` on page 1.' }, { kind: 'done', ok: true }] }); }); await w.reload(); await w.waitForFunction(() => window.__bb?.cur()); await w.waitForSelector('.page canvas');
  await w.click('#chat .chead [data-a="hist"]:visible'); await w.fill('#chat .hpop input:visible', 'zzz'); assert.match(await w.textContent('#chat .chatw:not([hidden]) .hpop'), /No chat matches/);
  await w.fill('#chat .hpop input:visible', ''); await w.screenshot({ path: join(shots, 'blackbird-history.png') });
  await w.click('#chat .bhist:visible'); { const p = await w.locator('#chat .hpop:visible').boundingBox(), b = await w.locator('#chat .box:visible').boundingBox(); assert.ok(p.y > 0 && p.y + p.height <= b.y, 'from the message box it opens over the box'); }
  await w.fill('#chat .hpop input:visible', 'old'); await w.click('.hpop button:has-text("Old one")');
  assert.ok(await w.isHidden('#chat .chatw:not([hidden]) .hpop'), 'history should close after a pick'); assert.strictEqual(await w.textContent('#chat .chatw:not([hidden]) .ctitle'), 'Old one');
  await w.screenshot({ path: join(shots, 'blackbird-chat.png') });
  // tooltip bubble: shows the title, hides the native one, puts the title back on leave
  // (your own mouse passing over the test window can take the bubble: then hover again)
  for (let n = 0; n < 4; n++) { await w.mouse.move(600, 300); await w.hover('#save'); await w.waitForTimeout(450); if ((await w.textContent('.tip')).startsWith('Export the PDF') && await w.isVisible('.tip')) break; }
  assert.match(await w.textContent('.tip'), /^Export the PDF/);
  assert.strictEqual(await w.getAttribute('#save', 'title'), null, 'native tooltip should be off while the bubble shows');
  await w.screenshot({ path: join(shots, 'blackbird-tip.png') });
  await w.mouse.move(5, 500); assert.ok(await w.isHidden('.tip')); assert.match(await w.getAttribute('#save', 'title'), /^Export the PDF/);
  assert.strictEqual(await w.textContent('#chat .chatw:not([hidden]) .you'), 'hello'); assert.match(await w.innerHTML('#chat .chatw:not([hidden]) .ai'), /<b>back<\/b>|<strong>back<\/strong>/);
  await w.click('#chat .chatw:not([hidden]) .ai .copy'); await w.waitForSelector('#chat .chatw:not([hidden]) .ai .copy [href="#i-check"]'); assert.match(await w.evaluate(() => navigator.clipboard.readText()), /\*\*back\*\*/, 'Copy takes the reply as written');
  // a new chat leaves the PDF where it is; so does going to a chat without it and back
  const place = () => w.evaluate(() => [document.getElementById('vc').scrollTop, __bb.nb.now.on]), key = (await place())[1]; await w.evaluate(() => { const v = document.getElementById('vc'); v.scrollTop = v.scrollHeight * .6; }); await w.waitForTimeout(300); const [top0] = await place(); assert.ok(top0 > 100, 'the PDF does not scroll');
  await w.click('#chat .chead [data-a="new"]:visible'); await w.waitForTimeout(600); assert.deepStrictEqual(await place(), [top0, key], 'a new chat moved the PDF'); assert.strictEqual(await w.locator('#chat .chatw:not([hidden]) .you').count(), 0, 'New chat should be empty');
  { const id = await w.evaluate(() => { __bb.nb.now.ui.box.value = 'x'; return __bb.nb.now.files.map(f => ({ ...f })); }); await w.evaluate(() => __bb.nb.fresh()); await w.waitForTimeout(300); await w.evaluate(f => __bb.nb.fresh(f, f[0].key), [id.find(f => f.key === key)]); await w.waitForSelector('.page canvas'); await w.waitForTimeout(600); const [top1] = await place(); assert.ok(Math.abs(top1 - top0) < 3, `back at ${top1}, not ${top0}`);
    await w.evaluate(f => __bb.nb.fresh(f, f[0].key), id); await w.waitForTimeout(300); }
  await w.waitForTimeout(500);
  const saved = JSON.parse(readFileSync(join(dir, 'chats', 'a'.repeat(32) + '.json'), 'utf8'));
  assert.strictEqual(saved.title, 'Old one'); assert.ok(await w.evaluate(() => window.__bb.cur() && window.__bb.nb.now.files.length === 1 && !window.__bb.nb.now.log.length), 'a new chat keeps the files');

  // AI settings: a Claude key and an OpenAI-style model show up in the picker; the key is stored encrypted
  await w.click('#chat .chead [data-a="ai"]:visible'); assert.ok(await w.isVisible('#aiSet')); await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-ai.png') });
  const keys = await app.evaluate(({ safeStorage }) => safeStorage.isEncryptionAvailable()); if (!keys) console.log('no key storage here (Linux): saving keys is not checked');
  if (keys) { await w.fill('#kA', 'sk-ant-PLAINTEXT-TEST'); await w.fill('#kG', 'AIzaPLAINTEXT'); } await w.fill('#kM', 'llama3.2, qwen3'); await w.fill('#kBase', 'http://127.0.0.1:9/v1'); await w.click('#kSave');
  await w.waitForFunction(() => !document.getElementById('aiSet').open);
  await w.click('#chat .chatw:not([hidden]) [data-k="bb-ai"] + .dd:visible'); const opts = () => w.locator('.ddmenu button').allTextContents(), into = s => w.click(`.ddmenu button:has-text("${s}")`), press = k => w.keyboard.press(k);
  const makers = await opts(); await w.screenshot({ path: join(shots, 'blackbird-providers.png') }); assert.ok((!keys || makers.includes('Claude API (beta)Anthropic, with your API key') && makers.includes('Gemini API (beta)Google, with your API key')) && makers.includes('Your own API (beta)The address you set in Settings'), 'providers: ' + makers.join(' | '));
  assert.ok(makers.at(-1).startsWith('Permission'), 'permission is not in the menu'); if (keys) { await into('Gemini API'); assert.strictEqual((await opts())[1], '3.5 Flash-LiteLight, most free use per day'); await w.screenshot({ path: join(shots, 'blackbird-models.png') }); await press('ArrowLeft'); assert.deepStrictEqual(await opts(), makers); await press('ArrowRight'); assert.strictEqual((await opts())[0], 'Gemini API (beta)', 'the keys do not go back in'); await w.click('.ddb'); }
  await into('Your own API'); assert.deepStrictEqual(await opts(), ['Your own API (beta)', 'llama3.2', 'qwen3']); await into('qwen3'); assert.match(await w.textContent('#chat .chatw:not([hidden]) [data-k="bb-ai"] + .dd'), /API · qwen3/);
  { const face = () => w.locator('#chat .chatw:not([hidden]) [data-k="bb-ai"] + .dd .als').allTextContents(); assert.deepStrictEqual(await face(), ['Auto'], 'effort is a Claude Code setting only');
    await w.click('#chat .chatw:not([hidden]) [data-k="bb-ai"] + .dd'); await into('Permission'); assert.strictEqual((await opts()).length, 4); await w.screenshot({ path: join(shots, 'blackbird-permit.png') }); await into('Remember'); assert.deepStrictEqual(await face(), ['Remember']); await w.click('#chat .chatw:not([hidden]) [data-k="bb-ai"] + .dd'); await into('Permission'); await w.click('.ddmenu [data-v="auto"]');
    const open = () => w.click('#chat .chatw:not([hidden]) [data-k="bb-ai"] + .dd'); if (makers.some(m => m.startsWith('Claude Code'))) { await open(); await into('Claude Code'); await into('Sonnet'); assert.deepStrictEqual(await face(), ['Medium', 'Auto']); await open(); await w.screenshot({ path: join(shots, 'blackbird-one-menu.png') }); await into('Effort'); await w.hover('.ddmenu [data-v="low"]'); await w.waitForTimeout(150); await w.screenshot({ path: join(shots, 'blackbird-effort.png') }); assert.ok(await w.evaluate(() => { const b = document.querySelector('.ddmenu [data-v="low"]'); return b.offsetHeight === 30 && b === document.activeElement; }), 'the rows are too tall, or two are lit'); await into('High'); assert.deepStrictEqual(await face(), ['High', 'Auto']); await open(); await into('Your own API'); await into('qwen3'); } }
  if (keys) {
    const aiFile = readFileSync(join(dir, 'ai.json'), 'utf8');
    assert.ok(!aiFile.includes('PLAINTEXT') && JSON.parse(aiFile).anthropic && JSON.parse(aiFile).gemini, 'key not encrypted on disk');
    await w.click('#chat .chead [data-a="ai"]:visible'); await w.click('[data-rm="kA"]'); await w.click('#kSave');
    await w.waitForFunction(() => !document.getElementById('aiSet').open);
    assert.ok(!JSON.parse(readFileSync(join(dir, 'ai.json'), 'utf8')).anthropic, 'Remove did not remove the key');
  }
  // Settings: TH translates the app and EN puts the English back
  await w.click('#aiBtn'); assert.ok(await w.isVisible('#langSel + .dd'));
  // plain: text in Settings does not light up on hover; two-line notes keep line 2 shorter than line 1
  await w.hover('#aiSet .sr .st b'); assert.strictEqual(await w.evaluate(() => getComputedStyle(document.querySelector('#aiSet .sr .st')).backgroundColor), 'rgba(0, 0, 0, 0)');
  for (const ls of await w.evaluate(() => [...document.querySelectorAll('#aiSet .sr .st p')].map(e => { const r = document.createRange(); r.selectNodeContents(e); const m = new Map(); for (const q of r.getClientRects()) m.set(Math.round(q.top), (m.get(Math.round(q.top)) ?? 0) + q.width); return [...m.values()]; })))
    if (ls.length === 2) assert.ok(ls[1] <= ls[0] * 0.85, `line 2 is not shorter: ${ls}`); await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-settings.png') });
  await w.click('[data-set="mcp"]'); await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-mcp.png') });
  await w.click('[data-set="gen"]');
  await w.click('#langSel + .dd'); await w.click('.ddmenu [data-v="th"]'); await w.waitForTimeout(50);
  assert.strictEqual(await w.textContent('#aiSet h1'), 'การตั้งค่า'); assert.strictEqual(await w.getAttribute('#save', 'title'), 'ส่งออก PDF พร้อมลายมือของคุณ (Ctrl+S)');
  await w.locator('#aiSet').screenshot({ path: join(shots, 'blackbird-settings-th.png') });
  await w.click('#langSel + .dd'); await w.click('.ddmenu [data-v="en"]');
  assert.strictEqual(await w.textContent('#aiSet h1'), 'Settings'); assert.strictEqual(await w.getAttribute('#save', 'title'), 'Export the PDF with your handwriting (Ctrl+S)');
  await w.click('#langSel + .dd'); await w.click('.ddmenu [data-v="th"]'); await w.keyboard.press('Escape'); await w.screenshot({ path: join(shots, 'blackbird-th.png') });
  await w.evaluate(() => bbPrefs.lang('en'));
  await w.fill('#chat .box textarea:visible', 'hi'); await w.press('#chat .box textarea:visible', 'Enter'); // a local model that is not running: a clear error, no crash
  await w.waitForSelector('#chat .chatw:not([hidden]) .err', { timeout: 20000 });
  assert.match(await w.textContent('#chat .chatw:not([hidden]) .err span'), /cannot reach your AI server/, 'the error is in plain words');
  assert.match(await w.textContent('#chat .chatw:not([hidden]) .err small'), /127\.0\.0\.1:9/, 'the raw error is kept underneath');
  await w.locator('#chat .chatw:not([hidden]) .log').screenshot({ path: join(shots, 'blackbird-error.png') });
  await w.click('#chat .chatw:not([hidden]) .err .btn'); assert.ok(await w.isVisible('#aiSet'), 'the fix button opens AI settings'); await w.keyboard.press('Escape');
  // a failure with no message of its own shows as a red note at the bottom
  await w.evaluate(() => { Promise.reject(new Error('Disk full')); }); await w.waitForSelector('.toast.bad');
  assert.strictEqual(await w.textContent('.toast'), 'Error: Disk full'); await w.click('.toast'); errs.length = 0;
  // start page: closing the last PDF shows it under Recent, and a click opens it again
  await w.keyboard.press('Control+w'); await w.click('#newChat'); assert.strictEqual(await w.locator('#openList .tab').count(), 0);
  assert.strictEqual(await w.textContent('.ask:visible'), 'What are we working on?', 'no PDF: the start page is a chat'); await w.screenshot({ path: join(shots, 'blackbird-nodoc.png') });
  await w.click('#recent'); await w.waitForSelector('#earlier .rrow'); await w.screenshot({ path: join(shots, 'blackbird-recent.png') }); assert.match(await w.textContent('#earlier .rrow'), /\.pdf/); await w.keyboard.press('Escape');
  // the mascot: a click makes it hop, then it lands again
  const birdUp = () => w.evaluate(() => +(/translateY\((-?\d+)px/.exec(document.querySelector('#chat .chatw:not([hidden]) .hbird canvas').style.transform)?.[1] ?? 0));
  await w.click('.hbird:visible'); await w.waitForFunction(() => /translateY\(-[1-9]/.test(document.querySelector('#chat .chatw:not([hidden]) .hbird canvas').style.transform)); await w.waitForTimeout(900); assert.ok(await birdUp() === 0, 'the bird lands');
  if (!await w.locator('#earlier').isVisible()) await w.click('#recent'); await w.click('#earlier .rrow .rname'); await w.waitForFunction(() => window.__bb.cur());
  assert.match(await w.evaluate(() => bb.openRecent('C:/Windows/win.ini').then(() => '', e => e.message)), /not in the recent list/);
  assert.deepStrictEqual(errs, []);
  // moving to another PC: export everything, change things, import: all back, and what was there is kept
  const bk = join(dir, 'moved backup.json'); await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, bk);
  await w.evaluate(() => window.__bb.planner.tool('add_plan', { title: 'Packed', date: '2030-01-01' })); const had = await w.evaluate(() => window.__bb.cur().doc.lines.length);
  await w.evaluate(() => localStorage.setItem('bb-join', 'th')); await w.click('#aiBtn'); await w.click('[data-set="move"]'); await w.click('#bkOut'); await w.waitForSelector('.toast :text("moved backup.json"), .toast:has-text("moved backup.json")'); assert.ok(!/"anthropic"|encrypted/.test(readFileSync(bk, 'utf8')));
  await w.evaluate(async () => { localStorage.setItem('bb-join', 'en'); const P = window.__bb.planner, l = (await P.tool('list_plans')).plans; for (const p of l) await P.tool('delete_plan', { id: p.id }); });
  await w.click('#bkIn'); await w.waitForSelector('dialog:has-text("Import this backup")'); await w.locator('dialog:has-text("Import this backup") .btn.primary').last().click();
  await w.waitForFunction(() => window.__bb?.cur() && !document.querySelector('#aiSet').open, null, { timeout: 20000 });
  assert.ok((await w.evaluate(() => bb.plans())).some(p => p.title === 'Packed'), 'the plans are back'); assert.strictEqual(await w.evaluate(() => localStorage.getItem('bb-join')), 'th'); assert.strictEqual(await w.evaluate(() => window.__bb.cur().doc.lines.length), had);
  assert.ok(existsSync(join(dir, 'before-import.json'))); await w.evaluate(() => localStorage.setItem('bb-join', 'en')); assert.deepStrictEqual(errs, []);
  // the next start opens the same layout again: the PDF and the Lines panel
  if (!(await w.evaluate(() => window.__bb.cur().doc.lines.length))) { await w.click('.more + .dd:visible'); await w.click('.ddmenu button >> text=Add a line by hand'); await w.waitForTimeout(500); } else await w.click('.keys [data-p="lines"]');
  await app.close();
  app = await electron.launch({ args: [root], env: { ...process.env, BB_OPEN: '', BB_DATA: dir } });
  const w2 = await app.firstWindow(); await w2.waitForSelector('.page canvas', { timeout: 20000 });
  assert.strictEqual(await w2.evaluate(() => window.__bb.tabs.length), 1, 'the last PDF reopens');
  assert.ok(await w2.isVisible('#lines'), 'the Lines panel is on again');
  console.log('ui ok');
} finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
