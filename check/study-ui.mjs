// The chat-first pages, the tutor, a PDF and a design in one chat, Exercises, Timer, History, notes and Delete my data, in the real app: npm run ui:study -- <shots dir> [th].
// Claude is played by check/fake-claude.mjs through Blackbird's real MCP server, so no login is needed. Linux and macOS only: Windows cannot run a script named claude.exe.
import assert from 'node:assert';
import { _electron as electron } from 'playwright-core';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') { console.log('study ui: skipped on Windows'); process.exit(0); }
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), shots = process.argv[2] || tmpdir(), dir = mkdtempSync(join(tmpdir(), 'bb-study-')), bin = join(dir, 'bin'), data = join(dir, 'data'), log = join(dir, 'log');
mkdirSync(bin); mkdirSync(data); writeFileSync(join(bin, 'claude.exe'), `#!/bin/sh\nexec "${process.execPath}" "${join(root, 'check', 'fake-claude.mjs')}" "$@"\n`); chmodSync(join(bin, 'claude.exe'), 0o755); writeFileSync(log, '');
const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica); for (const t of ['Photosynthesis', 'The light reactions']) doc.addPage([600, 800]).drawText(t, { x: 60, y: 700, size: 24, font });
const pdf = join(dir, 'Biology chapter 4.pdf'); writeFileSync(pdf, await doc.save());
const sent = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)), errs = [];
const launch = async (open = '') => {
  const app = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), root], env: { ...process.env, PATH: bin + delimiter + process.env.PATH, FAKE_LOG: log, BB_OPEN: open, BB_DATA: data } });
  const w = await app.firstWindow(); w.setDefaultTimeout(10000); w.on('pageerror', e => errs.push(e.message)); w.on('console', m => m.type() === 'error' && errs.push(m.text())); await w.waitForFunction(() => window.__bb); return [app, w];
};
let [app, w] = await launch();
try {
  const shot = n => w.screenshot({ path: join(shots, `study-${n}.png`) }), chat = () => w.locator('.chatw:visible');
  const send = async t => { await chat().locator('textarea').fill(t); await chat().locator('textarea').press('Enter'); await w.waitForFunction(() => !document.querySelector('.busy')); };
  const idle = () => w.waitForFunction(() => { const c = [...document.querySelectorAll('.chatw')].find(e => e.offsetParent); return c && !c.querySelector('.busy'); });

  // Notebook opens as a chat with the whole window
  assert.ok(await w.evaluate(() => document.body.classList.contains('solo'))); assert.strictEqual(await w.locator('.ask:visible').textContent(), 'What are we working on?'); assert.ok(!await w.locator('#docPane').isVisible()); await shot('files');
  await chat().locator('.begin + .dd').click(); assert.strictEqual(await w.locator('.ddmenu button').count(), 5); await shot('start-with'); await w.click('.ddmenu button >> nth=0'); await w.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA'); assert.strictEqual(await chat().locator('textarea').inputValue(), 'Teach me about ');
  // the tutor explains, then offers what is next
  await send('Teach me about photosynthesis'); assert.ok(!await chat().locator('.begin + .dd').isVisible(), 'Start with is only on the start page'); assert.strictEqual(await w.locator('.ask:visible').count(), 0); await w.waitForSelector('.next button'); assert.strictEqual(await w.locator('.next button').count(), 4); await shot('tutor');
  assert.match(sent()[0].prompt, /patient tutor/); assert.match(sent()[0].prompt, /<notes_about_the_user>\nnone yet/);
  await w.click('.next button'); await w.waitForSelector('.scard'); await idle(); await shot('quiz-card'); assert.strictEqual(await chat().locator('.err,.steps .bad').count(), 0);
  // the quiz, in the chat: one wrong, one typed right, one right
  await w.click('.scard .btn'); await w.waitForSelector('.exam'); assert.strictEqual(await w.locator('.q').count(), 1, 'more than one question at a time'); await w.click('.opt >> nth=1'); await w.click('.opt >> nth=0'); assert.strictEqual(await w.locator('.opt input:checked').count(), 1, 'an answer can not be changed'); assert.strictEqual(await w.locator('.opt.good,.opt.bad').count(), 0, 'it is marked before Submit'); await w.click('[data-p="next"]'); await w.fill('.sin', 'Chlorophyll.'); await w.keyboard.press('Enter');
  // the page to check your work shows the blank one; the keys answer it
  await w.keyboard.press('Enter'); assert.match(await w.textContent('.pfoot'), /2 of 3 answered/); await shot('quiz-check'); await w.click('.qg:not(.on)'); await w.keyboard.press('a'); await shot('quiz'); await w.keyboard.press('Enter'); assert.match(await w.textContent('.pfoot'), /3 of 3 answered/); await w.click('[data-p="submit"]'); await w.waitForSelector('.sin.good');
  assert.match(await w.textContent('.xr'), /2 of 3 right/); assert.deepStrictEqual([await w.locator('.opt.bad').textContent(), await w.locator('.opt.good').count(), await w.locator('.sin.good').count()], ['AOxygen', 2, 1]); assert.match(await w.locator('.pwhy >> nth=0').textContent(), /carbon dioxide/i); await shot('quiz-end'); await w.click('.pfoot [data-p="close"]'); assert.match(await w.locator('.scard').textContent(), /best 2 of 3/);
  // the next message tells the AI how it went, unseen; its notes are in the prompt now
  await send('Make flashcards from that'); const last = sent().at(-1); assert.match(last.text, /2 of 3 right.*missed: What do plants take in/s); assert.match(last.prompt, /Studies biology, M\.5/); assert.match(last.prompt, /Weak topics\n- Photosynthesis: What do plants/);
  assert.ok(!(await chat().locator('.you').last().textContent()).includes('2 of 3')); await w.click('.scard >> nth=1 >> .btn'); await w.keyboard.press(' '); await w.waitForSelector('.fcard.back'); await shot('cards'); await w.click('[data-p="yes"]'); await w.click('.play [data-p="close"]');

  // Exercises keeps both, and the missed question as a card
  await w.click('#act [data-v="ex"]'); assert.ok(await w.evaluate(() => document.body.classList.contains('wide'))); assert.strictEqual(await w.locator('.exrow').count(), 3); assert.match(await w.locator('.exdue').textContent(), /2 cards to review/); assert.deepStrictEqual(await w.locator('.exlist h2').allTextContents(), ['To do', 'Done']); await shot('exercises');
  await w.click('.exs [data-v="quiz"]'); assert.strictEqual(await w.locator('.exrow').count(), 1); assert.match(await w.locator('.exrow').textContent(), /last 2 of 3/); await w.click('.exs [data-v="all"]'); await w.click('.exrow:has-text("Photosynthesis") .exgo'); await w.waitForSelector('.opt'); await shot('exam'); await w.click('#exMain .bcr'); assert.strictEqual(await w.locator('.exrow').count(), 3);
  await w.click('.exs [data-x="due"]'); await w.keyboard.press(' '); await w.keyboard.press('1'); await shot('review'); await w.click('.play [data-p="close"]');
  await w.click('.exrow >> nth=2 >> [data-x="del"]'); await w.click('dialog.pop[open] .danger'); await w.waitForFunction(() => document.querySelectorAll('.exrow').length === 2);

  // Timer: runs on in the sidebar; a part that ends goes on to the break; lengths are kept
  await w.click('#act [data-v="time"]'); assert.strictEqual(await w.locator('.tim h1').textContent(), '25:00'); await w.fill('[data-k="study"]', '30'); await w.press('[data-k="study"]', 'Enter'); assert.strictEqual(await w.locator('.tim h1').textContent(), '30:00');
  await w.click('[data-t="go"]'); await w.waitForFunction(() => /^29:/.test(document.getElementById('tmLeft').textContent)); await shot('timer');
  await w.click('[data-t="skip"]'); await w.waitForFunction(() => /^04:5/.test(document.getElementById('tmLeft').textContent)); assert.strictEqual(await w.locator('.tim .seg .on').textContent(), 'Short break'); await w.click('[data-t="reset"]');
  await w.evaluate(() => new Promise(r => { bb.onAlarm(r); bb.alarm({ at: Date.now() + 50 }); })); await w.evaluate(() => bb.alarm(null));

  // History: the chat is there and opens where it belongs
  await w.click('#act [data-v="hist"]'); await w.waitForSelector('.hrow'); assert.strictEqual(await w.locator('.hrow').count(), 1); await shot('history'); await w.fill('.hist input', 'zzz'); await w.waitForSelector('.hfound .none'); await w.fill('.hist input', 'photo'); await w.click('.hfound .hrow');
  assert.strictEqual(await w.locator('.ctitle:visible').textContent(), 'Teach me about photosynthesis');
  // New chat is the start page again; the notes can be read and changed
  await w.click('#newChat'); assert.strictEqual(await w.locator('.ask:visible').count(), 1);
  await w.click('#aiBtn'); await w.waitForSelector('#aiSet[open]'); await w.click('[data-set="notes"]'); assert.match(await w.inputValue('#notesSet [data-k="about"]'), /Likes short examples/); await shot('notes');
  // the notes on each file are in the Brain
  await w.click('#toBrain'); await w.waitForSelector('#hf-next'); await w.click('[data-b="tab"][data-v="files"]'); await w.click('.kxi:has-text("Chats without a file")'); assert.match(await w.inputValue('#cxText'), /light reactions/); await w.fill('#cxText', 'My own note'); await w.click('#newChat'); await w.waitForTimeout(400); assert.strictEqual((await w.evaluate(() => bb.notes('f11e5c4a'))).here, 'My own note');
  // sections fold, and stay folded
  await w.click('#sideFold'); assert.ok(!await w.locator('#openList').isVisible() || await w.locator('#openList .none').count() === 1 && !await w.locator('#openList .none').isVisible()); await w.click('#sideFold');

  // one message makes a design in the same kind of chat: its size, its look, and the editor comes up with the first page
  const state = () => w.evaluate(() => { const c = window.__bb.nb.now; return { on: c.files.find(f => f.key === c.on)?.kind ?? null, files: c.files.map(f => `${f.kind}:${f.name}`), log: c.log.length }; });
  assert.strictEqual(await w.locator('#act [data-v="make"]').count(), 0); await send('Make a poster about plastic in the sea'); await w.waitForSelector('.pframe'); await idle(); assert.ok(!await w.evaluate(() => document.body.classList.contains('solo'))); const d = await w.evaluate(() => { const { name, format, theme, pages } = window.__bb.maker.state.cur.design.data; return { name, format, paper: theme.paper, n: pages.length }; });
  assert.deepStrictEqual(d, { name: 'Plastic in the sea', format: 'poster', paper: '#f6f1e7', n: 2 }); assert.ok(!/FAILED/.test(await chat().locator('.log').textContent())); assert.strictEqual(await chat().locator('.err,.steps .bad').count(), 0); assert.ok(!/# Designing/.test(sent().at(-1).prompt)); await shot('make-done');
  assert.strictEqual(await w.locator('#openList .tab span').textContent(), 'Plastic in the sea'); await send('Change the title'); assert.match(sent().at(-1).prompt, /# Designing/); assert.match(sent().at(-1).text, /design "Plastic in the sea" \(poster, 2 pages, the user is on page/);
  // one bar over the page, with the buttons right after the open file's name. A double click renames the design, Esc leaves it
  assert.strictEqual(await w.locator('#docPane :is(#tabbar,.mbar):visible').count(), 1); assert.ok(await w.isVisible('#tabbar #mkExport') && await w.isVisible('#tabbar [data-a="present"]') && !await w.isVisible('#save'));
  const box = async s => { const b = await w.locator(s).first().boundingBox(); return [b.x, b.width].map(Math.round); }; assert.deepStrictEqual(await box('.thadd .btn'), await box('.th .tbox'));
  const beside = () => w.evaluate(() => document.querySelector('#items .item.on').nextElementSibling?.id === 'fileBtns'); assert.ok(await beside());
  for (const [v, k, name] of [['Sea poster', 'Enter', 'Sea poster'], ['No', 'Escape', 'Sea poster'], ['Plastic in the sea', 'Enter', 'Plastic in the sea']]) { await w.dblclick('#items .item.on'); await w.fill('#items input', v); await w.keyboard.press(k); await w.waitForSelector('#items .item.on'); assert.ok(await beside()); assert.strictEqual(await w.textContent('#items .item.on'), name); assert.strictEqual(await w.evaluate(() => window.__bb.maker.state.cur.design.data.name), name); }
  // by hand: the size, then the layouts; it joins the chat, and the row over the document goes between the two
  await w.evaluate(() => window.__bb.byHand(document.getElementById('newChat'))); await w.click('.ddmenu [data-v="story"]'); await w.waitForSelector('.mpick'); await shot('make-hand'); assert.strictEqual(await w.evaluate(() => window.__bb.maker.state.cur.design.data.format), 'story');
  assert.strictEqual(await w.locator('#items .item').count(), 2); await w.click('#items .item >> nth=0'); await w.waitForFunction(() => window.__bb.maker.state.cur.design.data.format === 'poster');
  await app.close();

  // a PDF and a design in one chat: the tutor with the page on each question, slides from the PDF, writing on it, and both tools in one place
  [app, w] = await launch(pdf); await w.waitForSelector('.page canvas'); assert.ok(!await w.evaluate(() => document.body.classList.contains('solo')));
  await send('Quiz me on page 1'); await w.waitForSelector('.scard'); assert.match(sent().at(-1).prompt, /tutor for this PDF/); assert.match((await w.evaluate(() => bb.notes())).about, /Weak topics\n- Photosynthesis/, 'rewriting the notes lost the weak topics'); await w.click('.scard .btn'); const next = () => w.click('[data-p="next"]'); await w.click('.opt >> nth=1'); await next(); await w.fill('.sin', 'the green stuff'); await next(); await w.click('.opt:has-text("Oxygen") >> nth=-1'); await shot('pdf-quiz'); await next(); await w.click('[data-p="submit"]'); await w.waitForSelector('[data-p="count"]'); await w.click('[data-p="src"] >> nth=0');
  // a typed answer in other words can be counted by hand, and only then the result is saved
  const runs = () => w.evaluate(() => window.__bb.exercises.sets.filter(s => s.type === 'quiz').at(-1).runs.map(r => r.right)); assert.match(await w.textContent('.xr'), /2 of 3/); assert.deepStrictEqual(await runs(), [2]); await w.click('[data-p="count"]'); assert.match(await w.textContent('.xr'), /3 of 3/); assert.deepStrictEqual(await runs(), [3]);
  await w.click('.pfoot [data-p="close"]'); assert.match((await w.evaluate(() => bb.notes(window.__bb.cur().key))).here, /light reactions/, 'the notes did not go to the PDF');
  await send('Make 2 slides from this PDF'); await w.waitForSelector('.pframe'); assert.deepStrictEqual(await state(), { on: 'design', files: ['pdf:Biology chapter 4.pdf', 'design:Plastic in the sea'], log: (await state()).log }); assert.ok(!/FAILED/.test(await chat().locator('.log').textContent())); assert.ok(!await w.isVisible('#save') && await w.evaluate(() => document.querySelector('#makeMain').clientWidth === document.querySelector('#docPane').clientWidth), 'both files are on screen'); await shot('both');
  await send('Write the answer on the PDF'); assert.strictEqual((await state()).on, 'pdf', 'the PDF did not come up'); assert.strictEqual(await w.evaluate(() => window.__bb.cur().doc.lines.length), 1); assert.match(sent().at(-1).text, /On screen: "Plastic in the sea"/); assert.match(sent().at(-1).prompt, /# Writing on a PDF[\s\S]*# Designing/); await shot('both-pdf');
  assert.ok(sent().at(-1).prompt.length < 24000, 'the prompt may not fit on a Windows command line'); await w.keyboard.press('Control+Tab'); await w.waitForFunction(() => window.__bb.nb.now.on === window.__bb.maker.state.cur?.id);
  // one at a time: Ctrl+Tab goes between them, and the keys work only on the one on screen. The same keys with a Thai keyboard on
  const th = (code, key) => w.evaluate(([code, key]) => document.body.dispatchEvent(new KeyboardEvent('keydown', { code, key, ctrlKey: true, bubbles: true, cancelable: true })), [code, key]), nLines = () => w.evaluate(() => window.__bb.cur().doc.lines.length), pages = () => w.evaluate(() => window.__bb.maker.state.cur.design.data.pages.length);
  await w.click('.pframe >> nth=0'); await w.waitForSelector('.frame.free'); await w.keyboard.press('Control+z'); assert.strictEqual(await pages(), 1); await w.keyboard.press('Control+y'); assert.strictEqual(await pages(), 2); assert.strictEqual(await nLines(), 1, 'undo in the design changed the PDF');
  await w.keyboard.press('Control+Tab'); await w.waitForSelector('.page canvas'); assert.ok(!await w.isVisible('#makeMain')); await th('KeyZ', 'ผ'); assert.strictEqual(await nLines(), 0); await th('KeyY', 'ั'); assert.strictEqual(await nLines(), 1); assert.strictEqual(await pages(), 2); await w.keyboard.press('Control+Tab'); await w.waitForSelector('#makeMain .pframe, #makeMain .frame');
  // + over the chat: a new chat with the same files. New chat: nothing
  await chat().locator('[data-a="new"]').click(); await w.waitForFunction(() => !window.__bb.nb.now.log.length && window.__bb.nb.now.on); assert.strictEqual((await state()).files.length, 2); await w.click('#newChat'); assert.strictEqual(await w.locator('.ask:visible').count(), 1); assert.strictEqual((await state()).files.length, 0);
  // the Brain lists the notes of every file, newest first
  await w.click('#act [data-v="brain"]'); await w.click('[data-b="tab"][data-v="files"]'); await w.waitForSelector('.kxi >> nth=1'); assert.deepStrictEqual(await w.locator('.kxi span').allTextContents(), ['Biology chapter 4.pdf', 'Chats without a file']); await w.click('#act [data-v="files"]');
  // one history: the chat comes back with both files, and the one that was on
  await w.click('#act [data-v="hist"]'); await w.waitForFunction(() => document.querySelectorAll('.hrow').length === 3); assert.match(await w.locator('.hrow >> nth=0').textContent(), /Quiz me on page 1.*Biology chapter 4\.pdf, Plastic in the sea/); await shot('history'); await w.click('.hrow >> nth=0'); await w.waitForSelector('.pframe'); assert.strictEqual(await w.locator('.ctitle:visible').textContent(), 'Quiz me on page 1');
  await w.click('#items .item >> nth=0'); await w.waitForSelector('.page canvas'); await w.waitForTimeout(500); await app.close();
  // the next start brings the chat back. Its PDF is gone: the chat still opens and goes on, with the design
  rmSync(pdf); [app, w] = await launch(); await w.waitForSelector('.pframe'); assert.strictEqual(await w.locator('.ctitle:visible').textContent(), 'Quiz me on page 1'); await w.waitForSelector('#openList .tab.gone'); await send('Change the title'); assert.ok(!/PDF "/.test(sent().at(-1).text)); await shot('gone');

  // Delete my data: the chats stay, everything else goes
  await w.click('#aiBtn'); await w.click('[data-set="move"]'); await shot('delete'); await w.click('#wipe'); await w.click('dialog.pop[open]:not(#aiSet) .danger'); await w.waitForFunction(() => window.__bb?.exercises.sets.length === 0 && !document.querySelector('dialog[open]'));
  assert.deepStrictEqual(readdirSync(data).filter(f => ['exercises.json', 'notes', 'plans.json', 'recent.json', 'ai.json', 'handwriting.json'].includes(f)), []); const h = await w.evaluate(() => bb.history()); assert.ok(h.length >= 3, 'the chats are gone too'); assert.ok(existsSync(join(data, 'chats')) && !readdirSync(join(data, 'designs')).length);
  assert.deepStrictEqual(errs, []); console.log('study ui ok');
} catch (e) { await w.screenshot({ path: join(shots, 'study-FAILED.png') }).catch(() => {}); console.log('page errors', errs); throw e; } finally { await app.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
