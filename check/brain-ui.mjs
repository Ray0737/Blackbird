// The Brain in the real app: choosing its folder, a title on the map, its drop down (talk with the AI, explore more), a lesson when asked, your notes, a quiz that makes a topic Known, Coder chapters, History and the next start.
// npm run ui:brain -- <shots dir>. Claude is played by check/fake-claude.mjs and the Coder site by a small local server. Linux and macOS only, as in study-ui.mjs.
import assert from 'node:assert';
import http from 'node:http';
import { _electron as electron } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') { console.log('brain ui: skipped on Windows'); process.exit(0); }
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), shots = process.argv[2] || tmpdir(), dir = mkdtempSync(join(tmpdir(), 'bb-brainui-')), bin = join(dir, 'bin'), data = join(dir, 'data'), log = join(dir, 'log'), school = join(dir, 'School');
for (const d of [bin, data, school]) mkdirSync(d); writeFileSync(join(bin, 'claude.exe'), `#!/bin/sh\nexec "${process.execPath}" "${join(root, 'check', 'fake-claude.mjs')}" "$@"\n`); chmodSync(join(bin, 'claude.exe'), 0o755); writeFileSync(log, '');
const doc = await PDFDocument.create(); doc.addPage([600, 800]).drawText('Waves', { x: 60, y: 700 }); const pdf = join(school, 'Waves handout.pdf'); writeFileSync(pdf, await doc.save());
const site = { '/shell.js': "const notes = [\n  ['Chemistry','flask','teal',['# Moles','The mole','Not written'],'M.5'],\n];", '/content/chemistry/the-mole.md': '---\ntitle: The mole\nsummary: A counting bundle.\n---\n\n> [!aha] A mole is just a number, like a dozen.\n\n## The map\n\n```widget\nmolemap\n```\n' };
const srv = http.createServer((q, r) => { const t = site[q.url]; r.writeHead(t ? 200 : 404); r.end(t ?? ''); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const sent = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)), errs = [];
const launch = async (folder = school) => {
  const app = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...(process.env.SHOT_SCALE ? [`--force-device-scale-factor=${process.env.SHOT_SCALE}`] : []), root], env: { ...process.env, PATH: bin + delimiter + process.env.PATH, FAKE_LOG: log, BB_DATA: data, BB_WORK: folder, BB_CODER: `http://127.0.0.1:${srv.address().port}/` } });
  const w = await app.firstWindow(); w.setDefaultTimeout(10000); w.on('pageerror', e => errs.push(e.message)); w.on('console', m => m.type() === 'error' && errs.push(m.text())); await w.waitForFunction(() => window.__bb); return [app, w];
};
let [app, w] = await launch('');
try {
  const shot = n => w.screenshot({ path: join(shots, `brain-${n}.png`) }), chat = () => w.locator('.chatw:visible'), act = b => w.click(`#brainMain [data-b="${b}"]:visible`), box = join(school, 'brain', 'Physics M.5');
  const idle = () => w.waitForFunction(() => { const c = window.__bb.brain.chats.now; return c && !c.turn && !c.ui.busy; }), meta = () => JSON.parse(readFileSync(join(box, 'module.json'), 'utf8')), state = () => w.locator('.bstate').textContent();
  const answer = async right => { for (const a of right) { await w.click(`.opt:has-text("${a}")`); await w.click('[data-p="next"]'); } };
  const drop = async (n, v) => { await w.click(`.bnode[data-n="${n}"]`); await w.click(`.ddmenu [data-v="${v}"]`); }, names = () => w.locator('.bcol >> nth=0 >> .bnode:not(.bhead)').evaluateAll(l => l.map(b => b.dataset.n)), pickDir = p => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: !p, filePaths: p ? [p] : [] }); }, p);
  // it asks for a folder first, and the progress notes are still there. A folder that is open already is offered, and nothing is written in it before you choose
  await w.click('#act [data-v="brain"]'); await w.waitForSelector('.bplace'); assert.match(await w.textContent('.bpage h1'), /Where should your Brain be saved/); assert.ok(await w.isVisible('.prog')); assert.strictEqual(await w.locator('.badd,[data-b="use"]').count(), 0); await pickDir(null); await w.click('.bplace [data-b="folder"]'); await w.waitForTimeout(300); assert.ok(await w.isVisible('.bplace')); await app.close();
  const mine = join(dir, 'My Brain'); mkdirSync(mine); [app, w] = await launch(); await w.click('#act [data-v="brain"]'); await w.waitForSelector('[data-b="use"]'); await shot('folder'); assert.ok(!existsSync(join(school, 'brain'))); await pickDir(mine); await w.click('.bplace [data-b="folder"]'); await w.waitForSelector('.badd'); assert.match(await w.textContent('.bsaved'), /My Brain\/brain/); await app.close();
  [app, w] = await launch(); await w.click('#act [data-v="brain"]'); await w.click('[data-b="use"]'); await w.waitForSelector('.badd input'); assert.ok(await w.evaluate(() => document.body.classList.contains('wide'))); await shot('start');

  // typing a title puts it on the map with its drop down open; no AI, no questions
  await w.fill('.badd input', 'Physics M.5'); await w.keyboard.press('Enter'); await w.waitForSelector('.ddmenu'); assert.deepStrictEqual((await w.locator('.ddmenu button').allTextContents()).slice(0, 2), ['Talk with AI', 'Explore more']); assert.strictEqual(sent().length, 0); assert.deepStrictEqual(meta().topics, []); await shot('title');
  // explore more: topics grow on the map, with no chat in the way
  await w.click('.ddmenu [data-v="explore"]'); await w.waitForSelector('.bcol .busy'); await w.waitForSelector('.bnode[data-n="Doppler effect"]'); await w.waitForSelector('.bcol .busy', { state: 'detached' }); assert.ok(await w.evaluate(() => document.body.classList.contains('wide'))); assert.match(sent().at(-1).text, /Module "Physics M\.5", new/); assert.ok(sent().at(-1).prompt.length < 24000, 'the prompt may not fit on a Windows command line');
  // and again under a topic; one that is there already is left out. No lesson was written
  await drop('Simple harmonic motion', 'explore'); await w.waitForSelector('.bnode[data-n="Energy in a swing"]'); await w.waitForSelector('.bcol .busy', { state: 'detached' }); assert.deepStrictEqual(await names(), ['Simple harmonic motion', 'Hooke’s law', 'Period and amplitude', 'Energy in a swing', 'Springs and pendulums', 'Wave speed', 'Standing waves', 'Sound level', 'Doppler effect']); assert.deepStrictEqual(readdirSync(box), ['module.json']); await w.mouse.move(5, 5); await shot('map');
  await w.click('.bfold'); assert.strictEqual((await names()).length, 6); await w.click('.bfold'); assert.strictEqual((await names()).length, 9);
  // when the AI adds nothing, its chat opens to say why
  await w.fill('.badd input', 'Nothing'); await w.keyboard.press('Enter'); await w.click('.ddmenu [data-v="explore"]'); await w.waitForSelector('.ai:has-text("first")'); assert.ok(!await w.evaluate(() => document.body.classList.contains('wide'))); await w.click('.bbar .btn:has-text("Close the chat")'); await drop('Nothing', 'drop'); await w.click('dialog.pop[open] .danger, dialog.pop[open] .primary'); await w.waitForSelector('.bnode[data-n="Nothing"]', { state: 'detached' });
  // talk with AI: the chat beside the map
  await drop('Simple harmonic motion', 'talk'); await chat().waitFor(); assert.ok(await w.isVisible('.bmap')); await chat().locator('textarea').fill('Why does a swing come back?'); await w.keyboard.press('Enter'); await idle(); assert.match(sent().at(-1).text, /topic "Simple harmonic motion" \(Exploring\)/); assert.match(sent().at(-1).text, /Write in English/); assert.deepStrictEqual(readdirSync(box), ['module.json']); await shot('talk');
  await drop('Hooke’s law', 'known'); await w.waitForSelector('.bnode[data-n="Hooke’s law"] .known'); await drop('Hooke’s law', 'known'); await w.waitForSelector('.bnode[data-n="Hooke’s law"] .new, .bnode[data-n="Hooke’s law"] .exploring');

  // a lesson is written only when you ask for it
  await drop('Simple harmonic motion', 'page'); await w.waitForSelector('.bwait'); const file = join(box, '01 Simple harmonic motion.md'); assert.ok(!existsSync(file)); await w.click('.bwait [data-b="write"]'); await w.waitForSelector('.lesson'); await idle(); assert.match(readFileSync(file, 'utf8'), /^---\ntitle: Simple harmonic motion\nsummary: Why a swing/); assert.match(await state(), /^Exploring/); await shot('lesson');
  await w.click('.lesson .more summary'); await w.waitForSelector('.lesson .more ol');
  // your notes: beside it, in a file, and the tutor can read them
  await w.click('.key[data-p="notes"]'); await w.fill('.bnotes', 'Period T has no A in it!\n\nAsk: what about a pendulum?'); await w.waitForFunction(() => document.querySelector('#brainNotes .nsaved').textContent === 'Saved'); assert.match(readFileSync(join(box, '01 Simple harmonic motion.notes.md'), 'utf8'), /^Period T/); await shot('my-notes'); await w.click('.key[data-p="chat"]');
  assert.match((await w.evaluate(() => window.__bb.brain.tool(window.__bb.brain.chats.now, 'read_topic', {}))).userNotes, /Period T/);
  // a failed quiz keeps it Exploring, with what was missed; a passed one makes it Known
  await w.click('.bbar [data-b="quiz"]'); await w.waitForSelector('.scard'); await idle(); await w.click('.scard .btn'); await shot('quiz'); await answer(['It halves', 'At the ends', 'back to the middle', 'stays the same', 'N/m']); await w.waitForSelector('.pend'); await w.waitForSelector('.bagain'); assert.match(await state(), /Exploring.*3 of 5/); assert.strictEqual(meta().topics[0].known, null); await shot('missed');
  await w.click('.pend [data-p="again"]'); await answer(['It doubles', 'In the middle', 'back to the middle', 'stays the same', 'N/m']); await w.waitForFunction(() => /^Known.*5 of 5.*Review on/.test(document.querySelector('.bstate').textContent)); assert.strictEqual(await w.locator('.bagain').count(), 0); assert.ok(meta().topics[0].known); await w.click('.pend [data-p="close"]'); await shot('known');
  // edited in another program: the lesson on screen follows
  writeFileSync(file, readFileSync(file, 'utf8').replace('## Something that keeps coming back', '## Edited outside')); await w.waitForSelector('.lesson h2:has-text("Edited outside")');

  // the map again: how far you are, where to go on, and the AI's progress notes
  await w.click('.bbar .bcr >> nth=0'); await w.waitForSelector('.bmap'); await w.click('.bbar .btn:has-text("Close the chat")'); assert.strictEqual(await w.textContent('.bring'), '1/9'); await w.click('.bstats .btn'); await w.waitForSelector('.ddmenu'); await w.keyboard.press('Escape'); await w.waitForSelector('.pn1'); assert.match(await w.textContent('.pn1 summary'), /Physics M\.5.*Next: springs/);
  // the Coder chapters come ready: no AI needed
  const n = sent().length; await w.click('[data-b="coder"]'); await w.click('.bcoder [data-c]'); await w.waitForSelector('.bcoder .btn:has-text("Added")'); await w.click('dialog[open] .row.end .btn'); await drop('The mole', 'page'); await w.waitForSelector('.lesson .wnote a'); assert.strictEqual(sent().length, n); await w.click('.bbar .bcr >> nth=0'); await w.click('.bbar .btn:has-text("Close the chat")');
  // a PDF goes on the map and explores by itself: the tutor gets its tools, and the module keeps which PDF it is
  await pickDir(pdf); await act('pdf'); await w.waitForSelector('.bcol >> nth=2 >> .bnode[data-n="Doppler effect"]'); await idle(); assert.match(sent().at(-1).text, /Its PDF is "Waves handout\.pdf"/); assert.strictEqual(await w.evaluate(() => window.__bb.brain.chats.now.files.length), 1); await w.waitForTimeout(400); await shot('home');
  // the tutor in Notebook knows what you know
  await w.click('#newChat'); await chat().locator('textarea').fill('What do I know?'); await w.keyboard.press('Enter'); await w.waitForSelector('.ai:has-text("INFO")'); assert.match(await chat().locator('.ai').last().textContent(), /Simple harmonic motion.*Known/);
  // History opens a topic's chat beside its lesson
  await w.click('#act [data-v="hist"]'); await w.click('.hrow:has-text("Explore more: Simple harmonic motion")'); await w.waitForSelector('.bnode.on[data-n="Simple harmonic motion"]'); assert.ok(await chat().locator('.ai').count()); await w.waitForTimeout(500); await app.close();

  // the next start has the same map, and asks nothing again. In Thai, and in a small window
  [app, w] = await launch(); await w.waitForSelector('#brainMain:not([hidden]) .bmap'); await w.evaluate(() => bbPrefs.lang('th')); await w.waitForTimeout(200); await w.click('.bnode[data-n="Springs and pendulums"]'); await shot('map-th'); await w.keyboard.press('Escape'); await w.evaluate(() => bbPrefs.lang('en'));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(720, 800)); await drop('Simple harmonic motion', 'talk'); await w.waitForTimeout(300); await shot('small'); await drop('Simple harmonic motion', 'page'); await w.waitForSelector('.lesson');
  // start over, then removing a topic takes the ones under it
  await w.click('.bbar [data-b="menu"]'); await w.click('.ddmenu [data-v="over"]'); await w.click('dialog.pop[open] .primary'); await w.waitForSelector('.bmap'); assert.strictEqual(meta().topics[0].seen, null);
  await app.evaluate(({ shell }) => { shell.trashItem = async p => process.getBuiltinModule('node:fs').rmSync(p, { recursive: true }); }); await drop('Simple harmonic motion', 'drop'); await w.click('dialog.pop[open] .danger, dialog.pop[open] .primary'); await w.waitForFunction(() => document.querySelectorAll('.bcol:first-child .bnode:not(.bhead)').length === 5); assert.strictEqual(meta().topics.length, 5); await app.close();
  // in another folder there is no module, and its chat still opens
  const other = join(dir, 'Other'); mkdirSync(other); [app, w] = await launch(other); await w.click('#act [data-v="hist"]'); await w.click('.hrow:has-text("Explore more: Simple harmonic motion")'); await w.waitForSelector('.chatw:visible .scard'); assert.strictEqual(await w.evaluate(() => document.querySelector('#act .on').dataset.v), 'files');
  assert.deepStrictEqual(errs, []); console.log('brain ui ok');
} catch (e) { await w.screenshot({ path: join(shots, 'brain-FAILED.png') }).catch(() => {}); console.log('page errors', errs); throw e; } finally { await app.close().catch(() => {}); srv.close(); rmSync(dir, { recursive: true, force: true }); }
