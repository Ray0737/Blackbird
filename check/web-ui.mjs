// Export as web page and Settings, Developer, in the real app, then the exported pages in a real browser. GitHub is played by this file, so nothing goes online: node check/web-ui.mjs <shots dir>
import assert from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { _electron as electron, chromium } from 'playwright-core';
const dir = mkdtempSync(join(tmpdir(), 'bb-web-')), out = process.argv[2] || tmpdir(), errs = []; mkdirSync(out, { recursive: true });
const app = await electron.launch({ args: [process.cwd(), '--force-device-scale-factor=1.25'], env: { ...process.env, BB_DATA: join(dir, 'data'), BB_OPEN: '' } }); let b;
try {
  const w = await app.firstWindow(); w.setDefaultTimeout(8000); w.on('console', m => m.type() === 'error' && errs.push(m.text())); w.on('pageerror', e => errs.push(e.message)); await w.waitForFunction(() => window.__bb);
  await app.evaluate(({ ipcMain, dialog, BrowserWindow, clipboard }, dir) => {
    BrowserWindow.getAllWindows()[0].setSize(1500, 850); let n = 0; dialog.showSaveDialog = async () => ({ filePath: `${dir}/out${++n}.html` }); globalThis.did = []; let on = null, up = [];
    const say = (k, f) => { ipcMain.removeHandler('bb:' + k); ipcMain.handle('bb:' + k, async (e, ...a) => { did.push(k); return f(...a); }); };
    say('gitStatus', () => ({ git: '2.53.0', name: 'Sam', email: 'sam@example.com', helper: 'manager', login: on, works: !!on, repo: on && { url: 'https://github.com/sam/blackbird-quizzes', private: false }, pages: on && { status: 'built', url: 'https://sam.github.io/blackbird-quizzes/' }, list: up }));
    say('gitNow', () => ({ login: on, repo: 'blackbird-quizzes', pages: up })); say('gitSignIn', () => on = 'sam'); say('gitSignOut', () => { on = null; });
    say('gitPublish', id => { const url = `https://sam.github.io/blackbird-quizzes/waves-${id}.html`; up = [{ path: `waves-${id}.html`, title: 'Waves', set: id, url }]; return { url, off: null }; }); say('gitDown', () => { up = []; });
  }, dir);
  const shot = n => w.waitForTimeout(300).then(() => w.screenshot({ path: join(out, `web-${n}.png`) })), did = () => app.evaluate(() => globalThis.did);
  await w.evaluate(async () => {
    const q = (q, choices, answer, why) => ({ q, choices, answer, why }), { exercises: x } = window.__bb;
    await x.make('quiz', { title: 'Waves', questions: [q('Which wave needs a medium?', ['Light', 'Sound', 'Radio', 'X-ray'], 'Sound', 'Sound is a push passed from particle to particle.'), q('The frequency doubles in the same medium. The wavelength becomes', ['half', 'the same', 'double'], 'half', 'The speed stays the same.'), { q: 'Name the unit of frequency', answer: 'hertz' }] }, 'x', null);
    await x.make('quiz', { title: 'Essay', questions: [{ q: 'Why?', answer: 'so' }] }, 'x', null); await x.make('cards', { title: 'Wave words', cards: [{ front: 'Amplitude', back: 'How far a wave moves from rest' }, { front: 'Period', back: 'The time of one wave' }] }, 'x', null);
  });
  const row = t => w.locator(`.exrow:has-text("${t}")`), press = async t => { await row(t).hover(); await row(t).locator('[data-x="web"]').click(); }, toast = t => w.waitForSelector(`.toast:has-text("${t}")`);
  await w.click('#act [data-v="ex"]'); await press('Waves'); await toast('Saved as a web page. 1 written question left out.'); await shot('exercises'); await press('Essay'); await toast('this quiz has none'); await press('Wave words'); await toast('Saved as a web page.'); // not signed in: straight to a file, nothing of GitHub shows
  assert.ok(!(await did()).includes('gitPublish')); await w.click('#aiBtn'); await w.click('[data-set="dev"]'); await w.waitForSelector('[data-d="in"]'); await shot('dev-out'); await w.click('[data-d="in"]'); await w.waitForSelector('[data-d="out"]'); await shot('dev-in'); await w.keyboard.press('Escape');
  await press('Waves'); await shot('menu'); await w.click('.ddmenu [data-v="web"]'); await shot('ask'); await w.click('dialog.pop[open] .btn >> nth=0'); assert.ok(!(await did()).includes('gitPublish'), 'it was published without a yes');
  await press('Waves'); await w.click('.ddmenu [data-v="web"]'); await w.click('dialog.pop[open] .primary'); await toast('The link is copied'); await press('Waves'); assert.strictEqual(await w.locator('.ddmenu button').count(), 3); await w.keyboard.press('Escape');
  await w.click('#aiBtn'); await w.click('[data-set="dev"]'); await w.click('[data-d="down"]'); await w.click('dialog.pop[open] .danger.solid'); await w.waitForSelector('text=Nothing yet'); await w.evaluate(() => bbPrefs.lang('th')); await shot('dev-th'); await w.evaluate(() => bbPrefs.lang('en')); await w.click('[data-d="out"]'); await w.waitForSelector('[data-d="in"]');
  // ---- the pages, in a browser with no internet
  b = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch()); const c = await b.newContext({ viewport: { width: 1200, height: 800 }, offline: true }), p = await c.newPage(); p.setDefaultTimeout(5000); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(e.message));
  const see = n => p.waitForTimeout(200).then(() => p.screenshot({ path: join(out, `web-${n}.png`) }));
  await p.goto(pathToFileURL(join(dir, 'out1.html')).href); await p.click('text=Start'); await p.waitForSelector('.exam'); assert.match(await p.textContent('.qat'), /Question 1 of 2/); await p.click('.opt >> nth=1'); await see('quiz'); await p.keyboard.press('Enter'); await p.click('.opt >> nth=2'); await p.click('[data-p="next"]'); await p.click('[data-p="submit"]'); assert.match(await p.textContent('.xr'), /1 of 2 right/); await see('marked'); await p.click('.pfoot [data-p="close"]'); await see('home');
  await p.reload(); await p.waitForSelector('text=best 1 of 2'); await p.setViewportSize({ width: 390, height: 780 }); await p.click('text=Again'); await see('phone'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.goto(pathToFileURL(join(dir, 'out2.html')).href); await p.click('text=Start'); await p.click('.fcard'); await see('cards'); await p.click('[data-p="no"]'); await p.click('.fcard'); await p.click('[data-p="yes"]'); await p.click('.fcard'); await p.click('[data-p="yes"]'); await p.waitForSelector('text=All done'); assert.match(await p.textContent('.pend'), /1 forgotten\./); await see('cards-end');
  assert.deepStrictEqual(errs, []); console.log('web ui ok');
} finally { await b?.close(); await app.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
