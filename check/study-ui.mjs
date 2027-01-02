// The chat-first pages, the tutor, Exercises, Timer, History, notes and Delete my data, in the real app: npm run ui:study -- <shots dir> [th].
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

  // Files opens as a chat with the whole window
  assert.ok(await w.evaluate(() => document.body.classList.contains('solo'))); assert.strictEqual(await w.locator('.ask:visible').textContent(), 'What are we working on?'); assert.ok(!await w.locator('#docPane').isVisible()); await shot('files');
  await chat().locator('.begin + .dd').click(); assert.strictEqual(await w.locator('.ddmenu button').count(), 5); await shot('start-with'); await w.click('.ddmenu button >> nth=0'); await w.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA'); assert.strictEqual(await chat().locator('textarea').inputValue(), 'Teach me about ');
  // the tutor explains, then offers what is next
  await send('Teach me about photosynthesis'); assert.ok(!await chat().locator('.begin + .dd').isVisible(), 'Start with is only on the start page'); assert.strictEqual(await w.locator('.ask:visible').count(), 0); await w.waitForSelector('.next button'); assert.strictEqual(await w.locator('.next button').count(), 4); await shot('tutor');
  assert.match(sent()[0].prompt, /patient tutor/); assert.match(sent()[0].prompt, /<notes_about_the_user>\nnone yet/);
  await w.click('.next button'); await w.waitForSelector('.scard'); await idle(); await shot('quiz-card'); assert.strictEqual(await chat().locator('.err,.steps .bad').count(), 0);
  // the quiz, in the chat: one wrong, one typed right, one right
  await w.click('.scard .btn'); await w.click('.opt >> nth=0'); await w.waitForSelector('.opt.bad'); assert.match(await w.locator('.pwhy').textContent(), /carbon dioxide/i); await shot('quiz');
  await w.click('[data-p="next"]'); await w.fill('.sin', 'Chlorophyll.'); await w.press('.sin', 'Enter'); await w.waitForSelector('.pwhy .good'); await w.keyboard.press('Enter'); await w.keyboard.press('a'); await w.keyboard.press('Enter');
  assert.match(await w.locator('.pend').textContent(), /2 of 3 right/); await shot('quiz-end'); await w.click('.pend [data-p="close"]'); assert.match(await w.locator('.scard').textContent(), /best 2 of 3/);
  // the next message tells the AI how it went, unseen; its notes are in the prompt now
  await send('Make flashcards from that'); const last = sent().at(-1); assert.match(last.text, /2 of 3 right.*missed: What do plants take in/s); assert.match(last.prompt, /Studies biology, M\.5/); assert.match(last.prompt, /Weak topics\n- Photosynthesis: What do plants/);
  assert.ok(!(await chat().locator('.you').last().textContent()).includes('2 of 3')); await w.click('.scard >> nth=1 >> .btn'); await w.keyboard.press(' '); await w.waitForSelector('.fcard.back'); await shot('cards'); await w.click('[data-p="yes"]'); await w.click('.play [data-p="close"]');

  // Exercises keeps both, and the missed question as a card
  await w.click('#act [data-v="ex"]'); assert.ok(await w.evaluate(() => document.body.classList.contains('wide'))); assert.strictEqual(await w.locator('.exrow').count(), 3); assert.match(await w.locator('.exs h1').textContent(), /2 cards to review/); await shot('exercises');
  await w.click('.exs [data-x="due"]'); await w.keyboard.press(' '); await w.keyboard.press('1'); await shot('review'); await w.click('.play [data-p="close"]');
  await w.click('.exrow >> nth=2 >> [data-x="del"]'); await w.click('dialog.pop[open] .danger'); await w.waitForFunction(() => document.querySelectorAll('.exrow').length === 2);

  // Timer: runs on in the sidebar; a part that ends goes on to the break; lengths are kept
  await w.click('#act [data-v="time"]'); assert.strictEqual(await w.locator('.tim h1').textContent(), '25:00'); await w.fill('[data-k="study"]', '30'); await w.press('[data-k="study"]', 'Enter'); assert.strictEqual(await w.locator('.tim h1').textContent(), '30:00');
  await w.click('[data-t="go"]'); await w.waitForFunction(() => /^29:/.test(document.getElementById('tmLeft').textContent)); await shot('timer');
  await w.click('[data-t="skip"]'); await w.waitForFunction(() => /^04:5/.test(document.getElementById('tmLeft').textContent)); assert.strictEqual(await w.locator('.tim .seg .on').textContent(), 'Short break'); await w.click('[data-t="reset"]');
  await w.evaluate(() => new Promise(r => { bb.onAlarm(r); bb.alarm({ at: Date.now() + 50 }); })); await w.evaluate(() => bb.alarm(null));

  // History: the chat is there and opens where it belongs
  await w.click('#act [data-v="hist"]'); await w.waitForSelector('.hrow'); assert.strictEqual(await w.locator('.hrow').count(), 1); await shot('history'); await w.fill('.hist input', 'zzz'); assert.strictEqual(await w.locator('.hrow').count(), 0); await w.fill('.hist input', 'photo'); await w.click('.hrow');
  assert.strictEqual(await w.locator('.ctitle:visible').textContent(), 'Teach me about photosynthesis');
  // New chat is the start page again; the notes can be read and changed
  await w.click('#newChat'); assert.strictEqual(await w.locator('.ask:visible').count(), 1);
  await w.click('#aiBtn'); await w.waitForSelector('#aiSet[open]'); await w.locator('#set-notes').evaluate(e => e.scrollIntoView()); assert.match(await w.inputValue('#notesSet [data-k="about"]'), /Likes short examples/); assert.match(await w.inputValue('#notesSet [data-k="here"]'), /light reactions/); await shot('notes');
  await w.fill('#notesSet [data-k="here"]', 'My own note'); await w.keyboard.press('Escape'); await w.waitForTimeout(400); assert.strictEqual((await w.evaluate(() => bb.notes('f11e5c4a'))).here, 'My own note');
  // sections fold, and stay folded
  await w.click('#sideFold'); assert.ok(!await w.locator('#openList').isVisible() || await w.locator('#openList .none').count() === 1 && !await w.locator('#openList .none').isVisible());

  // Make: one message makes the design, its size and its look; the editor opens with the first page
  await w.click('#act [data-v="make"]'); assert.strictEqual(await w.locator('.ask:visible').textContent(), 'What are we making?'); await shot('make');
  await send('Make a poster about plastic in the sea'); await w.waitForSelector('.pframe'); await idle(); assert.ok(!await w.evaluate(() => document.body.classList.contains('solo'))); const d = await w.evaluate(() => { const { name, format, theme, pages } = window.__bb.maker.state.cur.design.data; return { name, format, paper: theme.paper, n: pages.length }; });
  assert.deepStrictEqual(d, { name: 'Plastic in the sea', format: 'poster', paper: '#f6f1e7', n: 2 }); assert.strictEqual(await chat().locator('.err,.steps .bad').count(), 0); await shot('make-done');
  // by hand: the size, then the layouts
  await w.click('#makeTools [data-a="new"]'); await chat().locator('[data-hb="0"]').click(); await w.click('.ddmenu [data-v="story"]'); await w.waitForSelector('.mpick'); await shot('make-hand'); assert.strictEqual(await w.evaluate(() => window.__bb.maker.state.cur.design.data.format), 'story');
  await app.close();

  // a PDF: the same tutor, with the page on each question; History finds the PDF again
  [app, w] = await launch(pdf); await w.waitForSelector('.page canvas'); assert.ok(!await w.evaluate(() => document.body.classList.contains('solo')));
  await send('Quiz me on page 1'); await w.waitForSelector('.scard'); assert.match(sent().at(-1).prompt, /tutor for this PDF/); assert.match((await w.evaluate(() => bb.notes())).about, /Weak topics\n- Photosynthesis/, 'rewriting the notes lost the weak topics'); await w.click('.scard .btn'); await w.click('.opt >> nth=1'); await shot('pdf-quiz'); await w.click('[data-p="src"]');
  await w.click('.play [data-p="close"]');
  // Settings lists the open PDF's notes first, then the others
  await w.click('#aiBtn'); await w.waitForSelector('#aiSet[open]'); assert.deepStrictEqual(await w.locator('#notesSet option').allTextContents(), ['Biology chapter 4.pdf', 'Chats without a PDF']); await w.click('#notesSet .dd'); await w.click('.ddmenu button >> nth=1'); await w.waitForFunction(() => document.querySelector('#notesSet [data-k="here"]').value === 'My own note'); await w.keyboard.press('Escape');
  await w.evaluate(() => { const b = document.querySelector('#openList .tab button'); b.click(); }); assert.strictEqual(await w.locator('.ask:visible').count(), 1, 'closing the PDF does not show the start page');
  await w.click('#act [data-v="hist"]'); await w.waitForFunction(() => document.querySelectorAll('.hrow').length === 3); await w.click('.hrow >> nth=0'); await w.waitForSelector('.page canvas'); assert.strictEqual(await w.locator('.ctitle:visible').textContent(), 'Quiz me on page 1');
  // its file is gone: the chat can still be read
  rmSync(pdf); await w.evaluate(() => document.querySelector('#openList .tab button').click()); await w.click('#act [data-v="hist"]'); await w.waitForSelector('.hrow'); await w.click('.hrow >> nth=0'); await w.waitForSelector('.hread .gone'); assert.match(await w.locator('.hread').textContent(), /Quiz me on page 1/); await shot('history-read');

  // Delete my data: the chats stay, everything else goes
  await w.click('#aiBtn'); await w.locator('#wipe').scrollIntoViewIfNeeded(); await shot('delete'); await w.click('#wipe'); await w.click('dialog.pop[open]:not(#aiSet) .danger'); await w.waitForFunction(() => window.__bb?.exercises.sets.length === 0 && !document.querySelector('dialog[open]'));
  assert.deepStrictEqual(readdirSync(data).filter(f => ['exercises.json', 'notes', 'plans.json', 'recent.json', 'ai.json', 'handwriting.json'].includes(f)), []); const h = await w.evaluate(() => bb.history()); assert.ok(h.length >= 3, 'the chats are gone too'); assert.ok(existsSync(join(data, 'docs')));
  assert.deepStrictEqual(errs, []); console.log('study ui ok');
} catch (e) { await w.screenshot({ path: join(shots, 'study-FAILED.png') }).catch(() => {}); console.log('page errors', errs); throw e; } finally { await app.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
