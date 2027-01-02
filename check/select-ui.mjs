// Select in the Calendar, Exercises, History and on the Brain map: several rows at once, one action, and what was not chosen stays. Runs on Windows too: node check/select-ui.mjs <shots dir>
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron } from 'playwright-core';

const dir = mkdtempSync(join(tmpdir(), 'bb-sel-')), out = process.argv[2] || tmpdir(), school = join(dir, 'School'), data = join(dir, 'data'), errs = []; mkdirSync(school); mkdirSync(out, { recursive: true });
const app = await electron.launch({ args: [process.cwd(), '--force-device-scale-factor=1.25'], env: { ...process.env, BB_DATA: data, BB_OPEN: '', BB_WORK: school } });
try {
  const w = await app.firstWindow(); w.setDefaultTimeout(8000); w.on('console', m => m.type() === 'error' && errs.push(m.text())); w.on('pageerror', e => errs.push(e.message)); await w.waitForFunction(() => window.__bb);
  await app.evaluate(({ shell, BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1500, 850); shell.trashItem = async p => process.getBuiltinModule('node:fs').rmSync(p, { recursive: true }); }); // the real recycle bin stays clean
  const until = async f => { for (let i = 0; i < 80; i++) { if (await w.evaluate(f)) return; await w.waitForTimeout(100); } throw new Error('waited too long: ' + f); }; // waitForFunction does not wait for an async function
  const shot = n => w.waitForTimeout(300).then(() => w.screenshot({ path: join(out, `select-${n}.png`) })), view = v => w.click(`#act [data-v="${v}"]`), start = () => w.click('[data-select]:visible'), pick = s => w.click(`[data-sel]:visible:has-text("${s}")`), bar = s => w.click(`.selbar:visible button:has-text("${s}")`), n = () => w.textContent('.selbar:visible p span'), yes = () => w.click('dialog.pop[open] .danger'), rows = () => w.locator('[data-sel]:visible').count();
  await w.evaluate(async () => {
    for (const [title, date] of [['Exam', '2099-01-01'], ['Camp', '2099-02-01'], ['Trip', '2099-03-01'], ['Old', '2020-01-01']]) await __bb.planner.tool('add_plan', { title, date });
    for (const t of ['Waves', 'Heat', 'Light']) await __bb.exercises.make('cards', { title: t, cards: [{ front: 'a', back: 'b' }] }, 'x', null);
    for (const [i, t] of ['One', 'Two', 'Three'].entries()) await bb.saveChat(String(i).repeat(32), { title: t, at: i + 1, engine: 'claude', sid: null, files: [], on: null, log: [{ kind: 'you', text: t }] });
    await bb.saveState('ca1e0da5', { lines: [], chats: [{ cid: 'c1', title: 'Plan talk', at: 9, log: [{ kind: 'you', text: 'hi' }] }], cid: null });
    await bb.brainUse(); for (const [name, l] of [['Python', ['Variables', 'Loops', 'Files']], ['UX', ['Research']]]) { const id = await bb.brainNew({ name, src: null, lang: 'en', topics: [] }), ids = await bb.brainAdd(id, l.map(title => ({ title }))); if (name === 'Python') await bb.brainAdd(id, [{ title: 'Names' }], ids[0]); }
  });
  await w.reload(); await w.waitForFunction(() => window.__bb);

  // Calendar: a click chooses instead of opening; Select all leaves out what is folded away; the type of several, then delete
  await view('cal'); await start(); await bar('Select all'); assert.strictEqual(await n(), '3'); await bar('Select all'); assert.strictEqual(await n(), '0'); assert.ok(await w.isDisabled('.selbar:visible .danger'));
  await pick('Exam'); await pick('Camp'); assert.strictEqual(await w.locator('.planpop').count(), 0); await shot('cal'); await bar('Change type'); await w.click('.ddmenu [data-v="school"]');
  const plans = () => w.evaluate(async () => (await bb.plans()).map(p => `${p.title} ${p.kind}`)); await until(async () => (await bb.plans()).filter(p => p.kind === 'school').length === 2); assert.deepStrictEqual(await plans(), ['Exam school', 'Camp school', 'Trip other', 'Old other']);
  assert.strictEqual(await n(), '2'); await bar('Delete'); await w.click('dialog.pop[open] .btn >> nth=0'); assert.strictEqual((await plans()).length, 4, 'Cancel deleted something'); await bar('Delete'); await yes(); await until(async () => (await bb.plans()).length === 2);
  await w.keyboard.press('Escape'); assert.strictEqual(await w.locator('.selbar:visible').count(), 0); await pick('Trip'); await w.waitForSelector('.planpop'); await w.click('.planpop [data-a="no"]');

  // the keys: Ctrl+click starts it, Shift+click takes the range both ways and shrinks again, arrows, all, X, and Ctrl+S ends it or saves the popup
  { const is = async (...l) => assert.deepStrictEqual(await w.locator('.sel').allTextContents().then(x => x.map(s => s.match(/P\d/)[0])), l), P = (s, o) => w.click(`.plan:has-text("${s}")`, o), S = { modifiers: ['Shift'] }, C = { modifiers: ['Control'] }, press = k => w.keyboard.press(k);
    await w.evaluate(async () => { for (let i = 1; i < 6; i++) await __bb.planner.tool('add_plan', { title: 'P' + i, date: '2050-01-0' + i }); await __bb.planner.tool('delete_plan', { id: (await bb.plans()).find(p => p.title === 'Trip').id }); });
    await P('P3', C); await is('P3'); await P('P5', S); await is('P3', 'P4', 'P5'); await P('P2', S); await is('P2', 'P3'); await P('P5', C); await is('P2', 'P3', 'P5'); await P('P1', C); await press('Shift+ArrowDown'); await press('Shift+ArrowDown'); await is('P1', 'P2', 'P3'); await press('Shift+ArrowUp'); await is('P1', 'P2');
    await press('x'); await yes(); await w.waitForFunction(() => document.querySelectorAll('.plan:not(details .plan)').length === 3); await press('Control+s'); assert.strictEqual(await w.locator('.selbar:visible').count(), 0); await w.click('.chd h1'); await press('Control+a'); await is('P3', 'P4', 'P5'); await press('Delete'); await press('Escape'); await is('P3', 'P4', 'P5'); await press('Escape'); await is();
    await w.locator('.chatw:visible textarea').fill('xx'); await press('Control+a'); await is(); await w.locator('.chatw:visible textarea').fill('');
    await P('P4'); await w.fill('.planpop [name="title"]', 'P9'); await press('Control+s'); await w.waitForSelector('.plan:has-text("P9")');
    const wide = () => w.evaluate(() => innerWidth), w0 = await wide(); await press('Control+-'); await w.waitForFunction(x => innerWidth > x, w0); await press('Control+='); await press('Control+='); await w.waitForFunction(x => innerWidth < x, w0); await shot('zoom'); await press('Control+0'); await w.waitForFunction(x => Math.abs(innerWidth - x) < 3, w0); }

  await view('ex'); await start(); await pick('Waves'); await pick('Light'); await shot('ex'); await bar('Delete'); await yes(); await until(async () => (await bb.sets()).length === 1); assert.strictEqual((await w.evaluate(() => bb.sets()))[0].title, 'Heat');

  // History: the files go, a Calendar chat too, and a chat that is open in Notebook does not come back
  await view('hist'); await pick('Three'); await w.waitForSelector('.you:visible'); await view('hist'); await start(); await pick('Three'); await pick('One'); await pick('Plan talk'); await shot('hist'); await bar('Delete'); await yes(); await w.waitForFunction(() => document.querySelectorAll('.hrows .hrow').length === 1);
  await w.evaluate(() => __bb.nb.flush()); await w.waitForTimeout(500); assert.deepStrictEqual((await w.evaluate(() => bb.history())).map(h => h.title), ['Two']); assert.ok(!existsSync(join(data, 'chats', '2'.repeat(32) + '.json')));

  // the map: topics and a module together; one that goes with the topic above it is no error; leaving the page ends Select
  await view('brain'); await w.waitForSelector('.bhead');
  // a title picked in the sidebar lets go again: a second click, Esc, or a click beside it
  { const on = () => w.locator('.bnode.on').count(), side = '#act ~ * .tab:has-text("Python"), .tab[data-b="at"]:has-text("Python")', shut = () => w.waitForFunction(() => !document.querySelector('.ddmenu') && !document.querySelector('.bnode.on')); await w.click(side); await w.waitForSelector('.ddmenu'); assert.strictEqual(await on(), 1); await w.keyboard.press('Escape'); await shut(); await w.click('.bhead:has-text("Python")'); await w.waitForSelector('.ddmenu'); await w.click('.bhead:has-text("Python")'); await shut(); await w.click(side); await w.waitForSelector('.ddmenu'); await w.click('.bstats', { position: { x: 300, y: 10 } }); await shut(); const gap = await w.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return r('.bstats [data-b=big]').left - r('.bstats .selb').right; }); assert.ok(Math.abs(gap - 8) < 1, 'gap ' + gap); }
  await start(); await pick('Loops'); await bar('Mark as known'); await w.waitForSelector('.bnode:has-text("Loops") .known'); await pick('Variables'); await pick('Names'); await pick('UX'); assert.strictEqual(await w.locator('.ddmenu').count(), 0); assert.strictEqual(await n(), '4'); await pick('Loops'); await shot('map'); await bar('Remove'); await yes();
  await w.waitForFunction(() => document.querySelectorAll('.bcol:not(.bfiles) .bnode').length === 3); assert.deepStrictEqual((await w.evaluate(() => bb.brain())).map(m => [m.name, m.topics.map(t => t.title)]), [['Python', ['Loops', 'Files']]]);
  await view('cal'); await view('brain'); await w.waitForSelector('.bhead'); assert.strictEqual(await w.locator('.selbar:visible').count(), 0); await pick('Loops'); await w.waitForSelector('.ddmenu');
  assert.strictEqual(await w.locator('.toast.bad').count(), 0); assert.deepStrictEqual(errs, []); console.log('select ui ok');
} finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
