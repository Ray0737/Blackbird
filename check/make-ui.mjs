// Make end to end in the real app, no AI: npm run ui:make -- <shots dir>. A new design in a work folder, touching it up by hand,
// the AI's tools, rules, exports into output/, and a change made by another program.
import assert from 'node:assert';
import { _electron as electron } from 'playwright-core';
import { createCanvas } from '@napi-rs/canvas';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), shots = process.argv[2] || tmpdir(), dir = mkdtempSync(join(tmpdir(), 'bb-make-')), wk = join(dir, 'Science fair'); mkdirSync(join(wk, 'images'), { recursive: true });
const c = createCanvas(900, 600), g = c.getContext('2d'); g.fillStyle = '#2277cc'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#e8a040'; g.fillRect(500, 0, 400, 600); writeFileSync(join(wk, 'images', 'sea.png'), c.toBuffer('image/png'));
const app = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), root], env: { ...process.env, BB_OPEN: '', BB_DATA: join(dir, 'data'), BB_WORK: wk } }), errs = [];
try {
  const w = await app.firstWindow(); w.setDefaultTimeout(10000); w.on('pageerror', e => errs.push(e.message)); w.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const shot = n => w.screenshot({ path: join(shots, `blackbird-make-${n}.png`) }), data = () => w.evaluate(() => { const d = window.__bb.maker.state.cur.design.data; return JSON.parse(JSON.stringify({ ...d, assets: Object.keys(d.assets) })); });
  const el = async (id, p = 0) => (await data()).pages[p].els.find(e => e.id === id), tool = (n, a = {}) => w.evaluate(([n, a]) => { const c = window.__bb.nb.now; return window.__bb.chatTool(c, n, a); }, [n, a]);
  const mid = async s => { const b = await w.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };

  // the start page is a chat; Make a new design, under the chat box, picks the size, then the look and the first page's layout
  await w.waitForFunction(() => window.__bb); await w.waitForSelector('.ask:visible'); assert.ok(!await w.locator('#docPane').isVisible()); await shot('home');
  const hand = async v => { await w.click('button:has-text("make a new design"):visible'); await w.click(`.ddmenu [data-v="${v}"]`); };
  await hand('slides'); await w.waitForSelector('.mpick'); await w.click('.key[data-p="edit"]'); await w.waitForSelector('#makeEdit .ball');
  // the look starts plain with no preset picked; add a second background and colour it
  assert.strictEqual(await w.locator('#makeEdit .pal.on').count(), 0, 'a preset was picked before the user picked one');
  // colours: a circle opens our own popup; a typed hex, a swatch and a drag on the square all change it
  await w.click('[data-a="back+"]'); await w.click('.ball[data-c="back0"]'); await w.waitForSelector('.cpick'); await w.fill('.cphex', 'ffb162');
  await w.click('.ball[data-c="ink"]'); await w.click('.cpick [data-pc="#5271ff"]');
  const sq = await w.locator('.cpsv').boundingBox(); await w.mouse.move(sq.x + sq.width * 0.9, sq.y + sq.height * 0.6); await w.mouse.down(); await w.mouse.move(sq.x + sq.width * 0.5, sq.y + sq.height * 0.2, { steps: 4 }); await w.mouse.up();
  await shot('colour'); await w.fill('.cphex', '#292d7a'); await w.press('.cphex', 'Enter'); assert.strictEqual(await w.locator('.cpick').count(), 0, 'Enter closes the popup');
  await w.click('[data-a="inkx+"]'); await w.click('[data-a="accx+"]'); await w.click('[data-a="accx+"]'); await w.click('[data-a="uncolour"]'); assert.strictEqual(await w.locator('.ball[data-c^="accx"]').count(), 1, 'the picked colour was not removed');
  await w.click('.ball[data-c="accx0"]'); await w.keyboard.press('Escape'); await w.fill('.lv .hex', '#eb6132'); await w.press('.lv .hex', 'Enter'); await w.click('.ball[data-c="ink"]'); await w.keyboard.press('Escape');
  await w.fill('.lv .hex', '#111111'); await w.press('.lv .hex', 'Enter'); await w.click('.ball[data-c="ink"]'); await w.keyboard.press('Escape'); assert.strictEqual(await w.locator('.cpick').count(), 0, 'Escape closes it');
  await w.fill('[data-ty="title"]', '96'); await w.press('[data-ty="title"]', 'Enter'); await w.fill('#mkBrief', 'Plastic in the sea'); await w.click('[data-start="cards"]');
  await w.fill('[data-ty="body"]', '50'); await w.press('[data-ty="body"]', 'Enter'); await w.click('[data-r="type:body"]'); assert.strictEqual(await w.inputValue('[data-ty="body"]'), '30', 'a size does not reset');
  assert.strictEqual(await w.inputValue('#mkBrief'), 'Plastic in the sea', 'picking a layout lost the words'); await shot('setup');
  await w.click('[data-a="addempty"]'); await w.click('.key[data-p="chat"]');
  await w.waitForSelector('.frame.free [data-el="card2"]'); assert.strictEqual(await w.locator('#makeMain .ctx').count(), 1); assert.strictEqual((await data()).theme.type.title, 96); assert.deepStrictEqual([(await data()).theme.backs, (await data()).theme.ink, (await data()).theme.accents], [['#ffb162'], '#111111', ['#eb6132']]); assert.strictEqual((await data()).theme.inks.length, 1); assert.ok(readdirSync(wk).includes('New slides.blackbird.json'));

  // Edit sits beside the chat, never over the page; removing a colour keeps what used the others right, and undo brings it back
  const wide = (await w.locator('.frame').boundingBox()).width; await w.click('.key[data-p="edit"]'); await w.waitForSelector('#makeEdit .ball'); await shot('edit'); assert.strictEqual((await w.locator('.frame').boundingBox()).width, wide, 'Edit moved the page');
  await tool('edit_page', { page: 1, change: [{ id: 'card1-title', color: 'accent2' }] }); await w.click('#makeEdit .ball[data-c="accent"]'); await w.click('.cpick [data-pa="remove"]');
  assert.deepStrictEqual([(await data()).theme.accent, (await data()).theme.accents, (await el('card1-title')).color], ['#eb6132', undefined, 'accent']); await w.click('#mzoom [data-a="undo"]'); await w.click('#mzoom [data-a="undo"]'); assert.strictEqual((await data()).theme.accents.length, 1);
  await w.click('#mzoom [data-a="zin"]'); assert.ok((await w.locator('.frame').boundingBox()).width > wide * 1.15, 'zoom does nothing'); await w.click('#mzoom [data-a="zfit"]'); await w.click('.key[data-p="chat"]');

  // drag: a card moves as one; undo puts it back
  const x0 = (await el('card2')).x, t0 = (await el('card2-title')).x, [cx, , b] = await mid('[data-el="card2"]'), cy = b.y + b.height * 0.8;
  await w.mouse.move(cx, cy); await w.mouse.down(); await w.mouse.move(cx + 30, cy + 40, { steps: 5 }); await w.mouse.up();
  const dx = (await el('card2')).x - x0; assert.ok(dx > 20, 'the card did not move'); assert.strictEqual((await el('card2-title')).x - t0, dx, 'the card and its words moved apart');
  await w.keyboard.press('Control+z'); assert.strictEqual((await el('card2')).x, x0);
  // a group gets one box; its corner scales the card and its words together
  await w.mouse.click(cx, cy); const g0 = await el('card2'), s0 = await w.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.frame.free [data-el="card2-title"]')).fontSize));
  let [gx, gy] = await mid('.grp .hd[data-h="se"]'); await w.keyboard.down('Control'); await w.mouse.move(gx, gy); await w.mouse.down(); await w.mouse.move(gx + 40, gy + 40, { steps: 4 }); await w.mouse.up(); await w.keyboard.up('Control');
  const g1 = await el('card2'), t1 = await el('card2-title'); assert.ok(g1.w > g0.w + 20 && g1.x === g0.x && t1.size > s0, 'the group did not scale as one'); await w.keyboard.press('Control+z');
  // line up, space out, lock
  const low = async id => { const [x, , bb] = await mid(`[data-el="${id}"]`); return [x, bb.y + bb.height * 0.8]; };
  await tool('edit_page', { page: 1, change: [{ id: 'card2', y: (await el('card2')).y + 40 }] }); await w.waitForTimeout(200);
  await w.mouse.click(...await low('card1')); for (const c of ['card2', 'card3']) { await w.keyboard.down('Shift'); await w.mouse.click(...await low(c)); await w.keyboard.up('Shift'); }
  await w.click('#makeMain .ctx [data-v="pos"]'); await w.click('.cxpop [data-cx="al"][data-v="top"]'); const ys = await Promise.all(['card1', 'card2', 'card3'].map(async c => (await el(c)).y)); assert.ok(ys.every(y => y === ys[0]), 'Top did not line them up: ' + ys);
  await w.click('.cxpop [data-cx="spread"][data-v="x"]'); const [a1, a2, a3] = await Promise.all(['card1', 'card2', 'card3'].map(c => el(c))); assert.ok(Math.abs((a2.x - a1.x - a1.w) - (a3.x - a2.x - a2.w)) <= 2, 'the gaps are not even');
  await w.keyboard.press('Escape'); await w.mouse.click(...await low('card2')); await w.click('#makeMain .ctx [data-cx="lock"]'); assert.strictEqual((await el('card2')).lock, true); const lx = (await el('card2')).x;
  await w.keyboard.press('ArrowRight'); const [qx, qy] = await low('card2'); await w.mouse.move(qx, qy); await w.mouse.down(); await w.mouse.move(qx + 50, qy, { steps: 4 }); await w.mouse.up(); assert.strictEqual((await el('card2')).x, lx, 'a locked card moved');
  await w.click('#makeMain .ctx [data-cx="lock"]'); assert.ok(!(await el('card2')).lock); await w.keyboard.press('Escape');
  // type, the bar, resize, turn
  await w.dblclick('[data-el="card1-title"]'); await w.keyboard.type('Clean *water*'); await w.keyboard.press('Escape'); assert.strictEqual((await el('card1-title')).text, 'Clean *water*'); assert.ok(!(await el('card1-title')).ph);
  await w.click('#makeMain .ctx [data-cx="bold"]'); assert.strictEqual((await el('card1-title')).bold, false);
  await w.click('#makeMain .ctx [data-v="color"]'); await w.click('.cxs [data-v="accent"]'); assert.strictEqual((await el('card1-title')).color, 'accent'); await w.keyboard.press('Escape'); await w.keyboard.press('Escape');
  await w.click('#makeMain .ctx [data-v="rect"]'); const r0 = await el('rect1'); let [hx, hy] = await mid('.hd[data-h="se"]'); await w.mouse.move(hx, hy); await w.mouse.down(); await w.mouse.move(hx + 40, hy + 20, { steps: 4 }); await w.mouse.up();
  const r1 = await el('rect1'); assert.ok(r1.w > r0.w + 20 && r1.h > r0.h + 10 && r1.x === r0.x && r1.y === r0.y, 'resizing moved the other corner');
  [hx, hy] = await mid('.hd.rot'); await w.mouse.move(hx, hy); await w.mouse.down(); await w.mouse.move(hx + 80, hy + 60, { steps: 4 }); await w.mouse.up(); assert.ok((await el('rect1')).rot > 10); await w.keyboard.press('Delete'); assert.ok(!(await el('rect1')));
  // a picture from the folder, touched up
  assert.strictEqual(await w.locator('#wtree .frow[data-kind="image"]').count(), 0, 'folders start folded'); await w.click('#wtree .frow[data-rel="images"]');
  await w.hover('#wtree .frow[data-kind="image"]'); await w.click('#wtree .frow[data-kind="image"] [data-a="mention"]'); const said = () => w.evaluate(() => { const t = document.querySelector('#chat .chatw:not([hidden]) textarea'), v = t.value; t.value = ''; return v; }); assert.match(await said(), /^@images\/sea\.png $/);
  await w.click('#wtree .frow[data-kind="image"]'); await w.waitForSelector('[data-el="image1"] img'); const im = await el('image1'); assert.strictEqual(Math.round(im.w / im.h * 100), 150, 'the picture lost its shape');
  // Ask AI floats on the page next to what is picked, and goes to the chat without dropping the pick
  assert.strictEqual(await w.locator('#makeMain .ctx [data-cx="ask"]').count(), 0); await w.click('.frame .askai'); assert.ok(await w.evaluate(() => document.activeElement.matches('#chat textarea')), 'Ask AI goes to the chat'); assert.ok(await w.isVisible('.frame .ov .sb'));
  await w.click('#makeMain .ctx [data-v="adj"]'); await shot('touchup'); await w.click('[data-cx="look"][data-v="warm"]'); assert.strictEqual((await el('image1')).adj.warm, 28); await w.keyboard.press('Escape'); await w.keyboard.press('Control+d'); assert.ok(await el('image2')); await w.keyboard.press('Delete');

  // the AI's tools: small answers, what is wrong is said, the picture comes from the folder
  const info = await tool('design_info'); assert.ok(JSON.stringify(info).length < 20000); assert.deepStrictEqual(info.images, ['images/sea.png']); assert.match(info.rules, /Design rules/);
  const a = await tool('add_page', { start: 'cover', change: [{ id: 'title', text: 'Our sea' }, { id: 'photo', src: 'images/sea.png' }], add: [{ id: 'low', t: 'text', x: 80, y: 1060, w: 600, text: 'Too low' }] });
  assert.strictEqual(a.page, 2); assert.ok(a.els.find(e => e.id === 'title').h > 50); assert.ok(a.problems.some(p => /low runs off/.test(p)) && a.problems.some(p => /sample words left in subtitle, footer/.test(p)), a.problems.join('; '));
  assert.ok(!(await tool('edit_page', { page: 2, remove: ['low', 'subtitle', 'footer'] })).problems); assert.ok((await tool('see_page', { page: 2 })).image.length > 5000); assert.ok((await tool('see_image', { src: 'images/sea.png' })).image.length > 500);
  await assert.rejects(tool('see_image', { src: '../../secret.png' }));
  // every page shows, one under another; clicking another page makes it the one you edit
  const at = () => w.evaluate(() => window.__bb.maker.state.cur.sel); assert.ok(await w.locator('.pframe').count() >= 1, 'only one page shows'); const other = +(await w.locator(".pframe").first().getAttribute("data-i")), back = await at();
  await w.click(`.pframe[data-i="${other}"]`); await w.waitForTimeout(300); assert.strictEqual(await at(), other); await w.click(`.pframe[data-i="${back}"]`); await w.waitForTimeout(300); assert.strictEqual(await at(), back);
  await w.locator('.stage').click({ position: { x: 6, y: 6 } }); await w.waitForTimeout(200); assert.strictEqual(await w.locator('#makeMain .ctx').count(), 0, 'the space around the pages keeps the tools'); assert.strictEqual(await w.locator('.frame').count(), 0);
  await w.click(`.pframe[data-i="${back}"]`); await w.waitForSelector('#makeMain .ctx');
  // present: full screen, arrows move, Esc leaves on the page it got to
  await w.click('[data-a="present"]'); await w.waitForSelector('.show .sbox [data-w]'); const sn = () => w.textContent('.show .sn'), p0 = +(await sn()).split(' / ')[0];
  await w.keyboard.press('Home'); assert.match(await sn(), /^1 \/ \d/); await w.keyboard.press('ArrowRight'); assert.match(await sn(), /^2 \//); await w.click('.show [data-s="prev"]'); assert.match(await sn(), /^1 \//);
  await w.keyboard.press('ArrowRight'); await w.keyboard.press('Escape'); await w.waitForSelector('.show', { state: 'detached' }); assert.strictEqual(await at(), 1, 'Esc did not leave on the page shown'); assert.ok(p0 >= 1);
  if (back !== await at()) await w.click(`.pframe[data-i="${back}"]`); await w.waitForSelector('#makeMain .ctx');
  writeFileSync(join(wk, 'brief.md'), 'Plastic facts'); assert.deepStrictEqual((await tool('find_files', { match: 'BRIEF' })).files, ['brief.md']); assert.strictEqual((await tool('read_file', { path: join(wk, 'brief.md') })).text, 'Plastic facts');
  await assert.rejects(tool('read_file', { path: join(dir, 'data', 'work.json') }), /keeps that place closed/); await w.waitForSelector('.frame.free [data-el="title"]'); await shot('page');
  // + Page: say what it is for, pick a layout
  await w.click('[data-a="add"]'); assert.ok(await w.locator('.st').count() >= 12); await shot('add'); await w.click('[data-start="steps"]'); await w.click('[data-a="addempty"]'); await w.waitForSelector('[data-el="step1-title"]'); assert.strictEqual((await data()).pages.length, 3);
  // Thai menus never change the words on the page
  await tool('edit_page', { page: 3, change: [{ id: 'title', text: 'Page' }] }); await w.evaluate(() => bbPrefs.lang('th')); assert.strictEqual(await w.textContent('.frame [data-el="title"]'), 'Page'); await w.evaluate(() => bbPrefs.lang('en'));

  // the AI changes the design while you are in another tab: no crash from the hidden page (was "reading 'F'" of null)
  await w.click('#act [data-v="time"]'); await tool('edit_page', { page: 3, change: [{ id: 'title', text: 'Away' }] }); await w.click('#act [data-v="files"]'); await w.waitForSelector('.frame');
  // rules, exports, a change made outside
  // the rules live in Settings: one box like Claude's Instructions, saved as you type
  assert.strictEqual(await w.locator('#wtree .mfoot').count(), 0, 'Your rules is back in the side bar'); await w.click('#aiBtn'); await w.waitForSelector('#aiSet[open]'); await w.click('[data-set="notes"]');
  await w.fill('#rulesT', '# Mine\n- Always blue'); await w.waitForSelector('#rulesSaved >> text=Saved'); await shot('rules'); await w.keyboard.press('Escape');
  assert.match(readFileSync(join(wk, 'rules.md'), 'utf8'), /Always blue/); assert.match((await tool('design_info')).rules, /Always blue/);
  assert.strictEqual((await tool('export_design', { type: 'png' })).files.length, 3); await w.click('#mzoom [data-a="export"]');
  // the export popup: type, which pages, where; a page that is not there is refused in the popup
  await w.waitForSelector('.xpop'); await shot('export'); await w.click('.xpop .dd >> nth=-2'); await w.click('.ddmenu [data-v="some"]'); await w.fill('.xsome', '9'); await w.click('.xpop [value="ok"]'); assert.ok(await w.isVisible('.xerr'), 'page 9 of 3 was taken');
  await w.fill('.xsome', '1, 3'); await w.click('.xpop [value="ok"]'); await w.waitForSelector('.toast >> text=output/');
  assert.strictEqual((readFileSync(join(wk, 'output', 'New slides.pdf'), 'latin1').match(/\/Type\s*\/Page\b/g) ?? []).length, 2, 'pages 1 and 3 only');
  const out = readdirSync(join(wk, 'output')).sort(); assert.deepStrictEqual(out, ['New slides-1.png', 'New slides-2.png', 'New slides-3.png', 'New slides.pdf']); assert.strictEqual(readFileSync(join(wk, 'output', out[0])).readUInt32BE(16), 1920, 'the PNG is not at full size');
  await w.waitForTimeout(500); const f = join(wk, 'New slides.blackbird.json'), j = JSON.parse(readFileSync(f, 'utf8')); assert.ok(!j.chats && !JSON.stringify(j).includes('base64')); j.pages[1].els.find(e => e.id === 'title').text = 'From VS Code'; writeFileSync(f, JSON.stringify(j, null, 2));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].emit('focus')); await w.waitForFunction(() => window.__bb.maker.state.cur.design.data.pages[1].els.some(e => e.text === 'From VS Code'));
  // a small window: the file list folds away, the page keeps its room and nothing is cut off
  const size = (x, y) => app.evaluate(({ BrowserWindow }, [x, y]) => BrowserWindow.getAllWindows()[0].setContentSize(x, y), [x, y]), was = await w.evaluate(() => [innerWidth, innerHeight]);
  await size(1200, 760); await w.waitForTimeout(300); await size(820, 620); await w.waitForSelector('#side', { state: 'hidden' }); await w.waitForTimeout(300); await shot('small');
  assert.ok((await w.locator('.frame').boundingBox()).width > 250, 'no room for the page'); assert.strictEqual(await w.evaluate(() => { const m = document.querySelector('#makeMain'); return m.scrollWidth - m.clientWidth; }), 0, 'the bar runs off');
  await size(...was); await w.waitForSelector('#side', { state: 'visible' });
  // without a folder a design stays inside the app, pictures too
  await w.click('#wtree [data-a="closedir"]'); await w.waitForSelector('#openList .tab.gone'); await w.click('#newChat'); await w.waitForSelector('.ask:visible'); await hand('story'); await w.click('[data-start="blank"]'); await w.click('[data-a="addempty"]'); await w.waitForSelector('.frame.free'); assert.strictEqual((await data()).format, 'story'); await w.waitForSelector('#openList .tab.on'); await w.click('#newChat'); await w.click('#recent'); await w.waitForSelector('#earlier .tab[data-id]'); await w.click('#earlier .tab[data-id]'); await w.waitForSelector('.frame.free');
  assert.deepStrictEqual(errs, []); console.log('make ui ok');
} catch (e) { await (await app.firstWindow()).screenshot({ path: join(shots, 'blackbird-make-failed.png') }); throw e;
} finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
