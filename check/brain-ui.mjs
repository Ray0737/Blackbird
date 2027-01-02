// The Brain in the real app: a module from a name and from a PDF, the lesson, your notes, a quiz that makes a topic Known, Coder chapters, History and the next start.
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
  // no folder: it asks for one, and the progress notes are still there
  await w.click('#act [data-v="brain"]'); await w.waitForSelector('.cdown'); assert.match(await w.textContent('.bpage h1'), /lives in your work folder/); assert.ok(await w.isVisible('.prog')); await shot('no-folder'); await app.close(); [app, w] = await launch();

  // a module from a name: the AI suggests, you choose, and only then is anything written
  await w.click('#act [data-v="brain"]'); await w.waitForSelector('.badd input'); assert.ok(await w.evaluate(() => document.body.classList.contains('wide'))); await shot('start');
  await w.fill('.badd input', 'Physics M.5'); await w.keyboard.press('Enter'); await w.waitForSelector('.bpick'); await idle(); assert.strictEqual(await chat().locator('.err,.steps .bad').count(), 0); assert.ok(!existsSync(box), 'written before you chose');
  await w.click('.bpick >> nth=5'); assert.match(await w.textContent('.bfoot .pn'), /5 of 6/); await w.fill('.bown input', 'Exam practice'); await w.keyboard.press('Enter'); await shot('pick'); await act('keep'); await w.waitForSelector('.blist');
  assert.deepStrictEqual(meta().topics.map(t => t.title), ['Simple harmonic motion', 'Springs and pendulums', 'Wave speed', 'Standing waves', 'Sound level', 'Exam practice']); assert.strictEqual(readdirSync(box).length, 1); await shot('module');
  // asking for more leaves out what it has
  await act('more'); await w.waitForSelector('.bpick'); await idle(); assert.strictEqual(await w.locator('.bpick').count(), 1); await act('nokeep'); await w.waitForSelector('.blist');

  // opening a topic writes its lesson, once
  await w.click('.brow >> nth=0'); await w.waitForSelector('.lesson'); await idle(); const file = join(box, '01 Simple harmonic motion.md'); assert.match(readFileSync(file, 'utf8'), /^---\ntitle: Simple harmonic motion\nsummary: Why a swing/); assert.match(await state(), /^Exploring/);
  const s = sent().at(-1); assert.match(s.prompt, /Brain tab/); assert.match(s.text, /Module "Physics M\.5", topic "Simple harmonic motion" \(Exploring; it covers: Why a swing/); assert.match(s.text, /Write in English/); assert.ok(s.prompt.length < 24000, 'the prompt may not fit on a Windows command line'); await shot('lesson');
  assert.ok(!await w.isVisible('.lesson .more ol')); await w.click('.lesson .more summary'); await w.waitForSelector('.lesson .more ol'); await w.locator('.lesson .more').scrollIntoViewIfNeeded(); await shot('lesson-end');
  // your notes: beside it, in a file, and the tutor can read them
  await w.click('.key[data-p="notes"]'); await w.fill('.bnotes', 'Period T has no A in it!\n\nAsk: what about a pendulum?'); await w.waitForFunction(() => document.querySelector('#brainNotes .nsaved').textContent === 'Saved'); assert.match(readFileSync(join(box, '01 Simple harmonic motion.notes.md'), 'utf8'), /^Period T/); await shot('my-notes'); await w.click('.key[data-p="chat"]');
  assert.match((await w.evaluate(() => window.__bb.brain.tool(window.__bb.brain.chats.now, 'read_topic', {}))).userNotes, /Period T/);
  // a failed quiz keeps it Exploring, with what was missed; a passed one makes it Known
  await w.click('.bbar [data-b="quiz"]'); await w.waitForSelector('.scard'); await idle(); await w.click('.scard .btn'); await shot('quiz'); await answer(['It halves', 'At the ends', 'back to the middle', 'stays the same', 'N/m']); await w.waitForSelector('.pend'); await w.waitForSelector('.bagain'); assert.match(await state(), /Exploring.*3 of 5/); assert.strictEqual(meta().topics[0].known, null); await shot('missed');
  await w.click('.pend [data-p="again"]'); await answer(['It doubles', 'In the middle', 'back to the middle', 'stays the same', 'N/m']); await w.waitForFunction(() => /^Known.*5 of 5.*Review on/.test(document.querySelector('.bstate').textContent)); assert.strictEqual(await w.locator('.bagain').count(), 0); assert.ok(meta().topics[0].known); await w.click('.pend [data-p="close"]'); await shot('known');
  // edited in another program: the lesson on screen follows
  writeFileSync(file, readFileSync(file, 'utf8').replace('## Something that keeps coming back', '## Edited outside')); await w.waitForSelector('.lesson h2:has-text("Edited outside")');

  // home: where to go on, the map, and the AI's progress notes
  await act('home'); await w.waitForSelector('.bgo'); assert.match(await w.textContent('.bgo'), /Springs and pendulums/); assert.match(await w.textContent('.bmod'), /1 of 6 known/); await w.waitForSelector('.pn1'); assert.match(await w.textContent('.pn1 summary'), /Physics M\.5.*Next: springs/); await w.click('.pn1 summary');
  // the Coder chapters come ready: no AI needed
  await act('coder'); await w.waitForSelector('.bcoder [data-c]'); await w.click('.bcoder [data-c]'); await w.waitForSelector('.bcoder .btn:has-text("Added")'); await w.click('dialog[open] .row.end .btn'); await shot('home'); const n = sent().length;
  await w.click('.bmod >> nth=1'); await w.click('.brow >> nth=0'); await w.waitForSelector('.lesson .wnote a'); assert.strictEqual(await w.locator('.brow,.bwait').count(), 0); assert.strictEqual(sent().length, n); await w.click('.bbar [data-b="home"]');
  // a module from a PDF: the tutor gets its tools, and the module keeps which PDF it is
  await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, pdf); await act('pdf'); await w.waitForSelector('.bpick'); await idle(); await act('keep'); await w.waitForSelector('.blist'); assert.match(sent().at(-1).text, /Its PDF is "Waves handout\.pdf"/); assert.ok((await w.evaluate(async () => { const c = window.__bb.brain.chats.now; return c.files; })).length === 1);
  // the tutor in Notebook knows what you know
  await w.click('#newChat'); await chat().locator('textarea').fill('What do I know?'); await w.keyboard.press('Enter'); await w.waitForSelector('.ai:has-text("INFO")'); assert.match(await chat().locator('.ai').last().textContent(), /Simple harmonic motion.*Known/);
  // History opens a topic's chat beside its lesson
  await w.click('#act [data-v="hist"]'); await w.click('.hrow:has-text("Write the lesson: Simple harmonic motion")'); await w.waitForSelector('.lesson'); assert.ok(await chat().locator('.scard').count()); await w.waitForTimeout(500); await app.close();

  // the next start is where you were; in another folder there is no module, and its chat still opens
  [app, w] = await launch(); await w.waitForSelector('#brainMain:not([hidden]) .bgo'); await w.click('.bmod >> nth=0'); await w.waitForSelector('.blist');
  // in Thai, and in a small window
  await w.evaluate(() => bbPrefs.lang('th')); await shot('module-th'); await w.click('#brainMain [data-b="home"]'); await w.waitForSelector('.bgo'); await shot('home-th'); await w.evaluate(() => bbPrefs.lang('en')); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(720, 800)); await w.click('.bmod >> nth=0'); await w.click('.brow >> nth=0'); await w.waitForSelector('.lesson'); await w.waitForTimeout(300); await shot('small');
  // start over
  await w.click('.bbar [data-b="menu"]'); await w.click('.ddmenu [data-v="over"]'); await w.click('dialog.pop[open] .primary'); await w.waitForSelector('.blist'); assert.strictEqual(meta().topics[0].seen, null); await app.close();
  const other = join(dir, 'Other'); mkdirSync(other); [app, w] = await launch(other); await w.click('#act [data-v="hist"]'); await w.click('.hrow:has-text("Write the lesson")'); await w.waitForSelector('.chatw:visible .scard'); assert.strictEqual(await w.evaluate(() => document.querySelector('#act .on').dataset.v), 'files');
  assert.deepStrictEqual(errs, []); console.log('brain ui ok');
} catch (e) { await w.screenshot({ path: join(shots, 'brain-FAILED.png') }).catch(() => {}); console.log('page errors', errs); throw e; } finally { await app.close().catch(() => {}); srv.close(); rmSync(dir, { recursive: true, force: true }); }
