// Blackbird main process: the window, files, saved state, one claude CLI turn at a time per tab,
// and the localhost MCP endpoint whose tool calls run in the renderer (which owns the open document).
import { app, BrowserWindow, ipcMain, dialog, safeStorage, Menu, shell } from 'electron';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, unlinkSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './src/store.js';
import { runTurn, findClaude, findCli } from './src/agent.js';
import { runApi, seed, GEMINI } from './src/api.js';
import { parseOc, ocError } from './src/parse.js';
import { createWork, fileName } from './src/work.js';
import { makeBackup, readBackup, writeBackup } from './src/backup.js';
import { startServer } from './src/server.js';
import { TOOLS, DESIGN_TOOLS, PLAN_TOOLS } from './src/mcp.js';
import { PLAN_KEY } from './renderer/plans.js';
import updater from 'electron-updater';

const HERE = dirname(fileURLToPath(import.meta.url));
const MODELS = new Set(['opus', 'sonnet', 'haiku']), EFFORTS = new Set(['low', 'medium', 'high']);
const API_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']);
// OpenCode's own tools (shell, files, web...) are all off: it may only use Blackbird's document tools (bb_*)
const OC_OFF = Object.fromEntries('bash edit write read grep glob list patch multiedit todowrite todoread webfetch websearch codesearch task skill lsp question'.split(' ').map(t => [t, false]));
const PROMPT = "You fill the PDF that is open in Blackbird, in the user's handwriting. Use only the doc tools. " +
  'Find where answers go with page_text (or page_image if page_text is empty), write each answer with write_line under or beside its question, ' +
  'keep inside the page, and tell the user briefly what you placed. Coordinates are PDF points from the top-left of the page. ' +
  'When the user mentions a file with @path or @"path", or pastes a path, read it with read_file (find_files finds one by part of its name); both reach only the work folder. ' +
  'If write_line reports missing characters, tell the user which ones they still need to draw. ' +
  'Math is written by hand from plain notation: x^2, x^{-1}, x_i, x_{max} draw as small raised or lowered letters. ' +
  'Every fraction is drawn stacked (top, a bar, bottom): write it whole in ONE write_line as {top}/{bottom}, e.g. d = {100×0.3}/{66.7}, {m v^2}/{2}; never a slash for division (units like N/m are fine). ' +
  'Never draw a fraction as separate lines (a top line, a line of ____ or ---, a bottom line), even if earlier pages or messages did; that old way is refused. ' +
  'Times is × (or no sign between letters), never * or · or the letter x. ' +
  'For any math, physics or chemistry answer use three parts, each its own write_line: 1) the given values, one per line (k = 500 N/m); ' +
  '2) the working, exactly one equation per line; 3) one short sentence that states the answer with its unit. ' +
  'Before writing, find the free space for the answer: from under the question to the next question or the page edge (page_text gives their positions). ' +
  'Every line must fit on one line inside that space: keep each equation short, and use the returned w and h to check. ' +
  'If the lines do not all fit going down, start a second column to the right of the first, back at the top of the space, and continue there. ' +
  'Multiple choice (ก ข ค ง, A B C D) and tick boxes are answered with draw, not words: a circle mark around the chosen letter or choice, a tick in the box. ' +
  'Graphs, number lines and simple diagrams are drawn with draw in free space: arrow lines as axes, each labelled with its unit, dots for points, a poly for a curve. ' +
  'After drawing, look with page_image and fix anything that covers printed text.';

// Make (slides, posters, posts, stories): the AI designs on free pages, by the user's rules, with only the design tools
const MAKE_PROMPT = 'You are the designer in Blackbird\'s Make view: you make slides, posters, social posts and stories with only the design tools, and the user touches them up by hand. ' +
  'Call design_info first, every time you are asked for something: it gives the user\'s rules, the page size, colours, text sizes, opening layouts and every element on every page. The user\'s rules come before anything below. ' +
  'A page is a set of elements placed in px from its top-left corner: text, rect, oval, line, image and draw. Use colour names (paper, ink, accent, dot1, tint, soft, line; and back1-5, ink2-5, accent2-5 when the design has them) and text styles (big, title, heading, sub, body, caption), not hex colours or sizes, so the user can restyle everything at once. ' +
  'To make a page, call add_page with the opening layout that fits (start) and fill it in the same call: change gives the real words by id, add and remove adapt it. Start from blank when no layout fits. Sample words left with ph: true never show in the export, so replace or remove all of them. ' +
  'Compose like a designer: one idea per page, one clear focal point, big differences in size, edges that line up, even gaps, a margin of about 7% of the short side, short words. Work on a grid of 3 or 4 columns: photos and text start on the same few lines, and big areas stay empty. ' +
  'Give a deck a rhythm: plain pages with columns, broken up by a page with one word or number on a full colour (start word, stat or icon) and a darkened photo with a centred title (start hero). Open a talk with the problem in one word or number per page, then show how it works, then the numbers. Use the same one or two full colours for every such page: ink, or accent for a problem or a warning. Big words on a full colour or a photo are light, not bold; bold is for names, headings and numbers on plain pages. Set a line right under its title, small and quiet, and leave a clear gap before the next group. Show a product as a dimmed screenshot with one numbered card on it (start badge), one page per point. Filled boxes have square corners, and split rows with thin lines, not boxes (start rows). Small captions belong at the edges. Vary the pages and keep them one family. Text under images or on a dark fill must be readable: paper on ink or accent. ' +
  'Give the elements of one card or block the same g, so they move together. ' +
  'Illustrate: use draw for icons and simple pictures that explain the point, built from several clean filled paths in theme colours. For photos, call list_images and use what fits (see_image shows one); if none does, set src "slot" and tell the user what picture to drop there. adj touches up a photo. ' +
  'When the user names or pastes a file to work from (notes, a page of their site, a brief), read it with read_file before you design, and find_files finds one by part of its name; both only reach the work folder. @path or @"path" in a message names a file or folder there: read it. ' +
  'add_page and edit_page answer with the real height of each text and a list of problems: fix them. Then look at every page you changed with page_image and fix what is crowded, cut off, overlapping or uneven before you finish. ' +
  'The user edits by hand too: change only what they ask for and keep their other changes. "This" or "it" means what they have selected, which their message names. An older page may use a fixed layout; edit it with layout, fields and look. ' +
  'Mark one or two key words *like this* for the accent colour. Times is ×, never the letter x. Write in the language the user writes in. ' +
  'Call export_design only when asked for files. When done, say in two lines what you made and what the user still has to add.';
const kinds = new Map(); // chat key -> 'design' for a Make chat; anything else is a PDF tab
// the Calendar's chat: only the plan tools
const PLAN_PROMPT = "You keep the user's calendar in Blackbird. Use only the plan tools. Call list_plans first in every turn: it gives today's date and every plan, and you never guess the date. " +
  'Add one plan for each thing the user names, with a short title in their own language; a day without a year is the next one to come. Thai years are 543 ahead (2570 is 2027). If a day or a time could mean two things, ask before you add it. ' +
  'Give every plan the kind that fits. ' +
  'A plan can carry a checklist (tasks): use it for the steps to get ready for that day, and keep the ticks that are there when you change it. ' +
  'Change a plan with edit_plan rather than adding it again. Delete only when the user asks for it. ' +
  'When the user mentions a file with @path or @"path" (a timetable, notes), read it with read_file; it reaches only the work folder. ' +
  'When the user sends a picture (a timetable, a poster, a screenshot of a message), read every date in it and add each as a plan; ask only about what you cannot read. ' +
  "Reply in the user's language in a line or two: what you added or changed, with the weekday and date. Never use dashes as punctuation.";
const promptOf = key => key === PLAN_KEY ? PLAN_PROMPT : kinds.get(key) === 'design' ? MAKE_PROMPT : PROMPT;
const toolsOf = key => key === PLAN_KEY ? PLAN_TOOLS : kinds.get(key) === 'design' ? DESIGN_TOOLS : TOOLS;

let win = null, server = null, store = null, work = null;
const token = randomBytes(24).toString('hex');
const turns = new Map();   // tab key -> running turn
const pending = new Map(); // tool call id -> { res, rej }
let callN = 0;

// a tool call from the CLI: the renderer runs it on the tab's document and answers through bb:toolReply
function toRenderer(key, name, args) {
  return new Promise((res, rej) => {
    if (!win) return rej(new Error('Blackbird is closing'));
    const id = ++callN;
    pending.set(id, { res, rej });
    win.webContents.send('bb:tool', id, key, name, args);
    setTimeout(() => { if (pending.delete(id)) rej(new Error('The document did not answer in time')); }, 60000);
  });
}
ipcMain.on('bb:toolReply', (e, id, r) => {
  const p = pending.get(id); if (!p) return;
  pending.delete(id);
  r?.error ? p.rej(new Error(r.error)) : p.res(r?.result);
});

const keyOf = bytes => createHash('sha256').update(bytes).digest('hex');
const readPdf = path => { const bytes = readFileSync(path), key = keyOf(bytes); store.addRecent(path, key); return { name: basename(path), bytes: new Uint8Array(bytes), key }; };

ipcMain.handle('bb:openPdf', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'PDF', extensions: ['pdf'] }], properties: ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths.map(readPdf);
});
// a folder: the PDFs directly in it (not subfolders), by name.
// ponytail: only the first 50, so a huge folder cannot freeze the app; upgrade = say how many were left out, or ask first
const pdfsIn = dir => readdirSync(dir).filter(n => /\.pdf$/i.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map(n => join(dir, n)).filter(p => statSync(p).isFile()).slice(0, 50);
ipcMain.handle('bb:openWorkPdf', (e, rel) => { const p = work.pathOf(rel); if (!/\.pdf$/i.test(p) || !existsSync(p)) throw new Error('That PDF is not in the folder'); return [readPdf(p)]; });
// dropped on the window: PDFs and folders (each folder = its PDFs); anything else is skipped. 50 at most, as for a folder
ipcMain.handle('bb:openPaths', (e, paths) => (Array.isArray(paths) ? paths : []).filter(p => typeof p === 'string' && existsSync(p))
  .flatMap(p => statSync(p).isDirectory() ? pdfsIn(p) : /\.pdf$/i.test(p) && statSync(p).isFile() ? [p] : []).slice(0, 50).map(readPdf));
ipcMain.handle('bb:recent', () => store.recent());
ipcMain.handle('bb:openRecent', (e, path) => {
  if (!store.isRecent(path)) throw new Error('That file is not in the recent list');
  return [readPdf(path)];
});
ipcMain.handle('bb:forgetRecent', (e, path) => store.forgetRecent(path));
// test hook: BB_OPEN=path opens that PDF (or every PDF in that folder) at start
ipcMain.handle('bb:initialFiles', () => { const p = process.env.BB_OPEN; return !p ? [] : statSync(p).isDirectory() ? pdfsIn(p).map(readPdf) : [readPdf(p)]; });
ipcMain.handle('bb:loadState', (e, key) => store.loadState(key));
ipcMain.handle('bb:saveState', (e, key, state) => moving || store.saveState(key, state));
ipcMain.handle('bb:plans', () => store.plans());
ipcMain.handle('bb:savePlans', (e, list) => moving || store.savePlans(list));
// out = into the work folder's output folder; otherwise the user picks the place
ipcMain.handle('bb:savePdf', async (e, name, bytes, out) => {
  const file = fileName(String(name).replace(/\.pdf$/i, ''), 'document') + ' (handwritten).pdf';
  if (out && work.root) return work.output(file, Buffer.from(bytes));
  const r = await dialog.showSaveDialog(win, { defaultPath: file, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  writeFileSync(r.filePath, Buffer.from(bytes));
  return r.filePath;
});
ipcMain.handle('bb:findHandwriting', () => store.findHandwriting());
ipcMain.handle('bb:saveHandwriting', (e, text) => {
  if (typeof text !== 'string' || text.length > 50e6) throw new Error('bad handwriting');
  if (!moving) store.saveHandwriting(text);
});
ipcMain.handle('bb:exportHandwriting', async (e, text) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), 'my-handwriting.json'), filters: [{ name: 'Handwriting export', extensions: ['json'] }] });
  if (r.canceled) return null;
  writeFileSync(r.filePath, String(text));
  return r.filePath;
});
ipcMain.handle('bb:exportFont', async (e, bytes) => {
  if (!(bytes instanceof Uint8Array) || bytes.length > 50e6 || bytes[0] !== 0 || bytes[1] !== 1) throw new Error('bad font'); // TrueType starts 00 01 00 00
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), 'my-handwriting.ttf'), filters: [{ name: 'TrueType font', extensions: ['ttf'] }] });
  if (r.canceled) return null;
  writeFileSync(r.filePath, bytes);
  return r.filePath;
});
ipcMain.handle('bb:pickHandwriting', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Handwriting export', extensions: ['json'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  const path = r.filePaths[0];
  store.rememberHandwriting(path);
  return { path, text: readFileSync(path, 'utf8') }; // the picked file itself: findHandwriting() would prefer Blackbird's own copy
});

// ---- Make: designs are JSON files in the data folder, one per design (images inside as data URLs)
// ponytail: the list reads every file in full; fine for dozens of designs, upgrade = a small index file
const designDir = () => { const d = join(app.getPath('userData'), 'designs'); mkdirSync(d, { recursive: true }); return d; };
const designFile = id => { if (!/^[0-9a-f]{32}$/.test(String(id))) throw new Error('bad design id'); return join(designDir(), id + '.json'); };
ipcMain.handle('bb:designs', () => readdirSync(designDir()).filter(n => /^[0-9a-f]{32}\.json$/.test(n)).flatMap(n => {
  try { const d = JSON.parse(readFileSync(join(designDir(), n), 'utf8')); return [{ id: n.slice(0, 32), name: String(d.name ?? 'Untitled'), format: d.format, pages: d.pages?.length ?? 0, at: d.at ?? 0 }]; } catch { return []; }
}).sort((a, b) => b.at - a.at));
// a design in the work folder is a file there; its chats stay in the data folder, so sharing the folder never shares them
const chatFile = id => { if (!/^[0-9a-f]{32}$/.test(String(id))) throw new Error('bad design id'); const d = join(app.getPath('userData'), 'design-chats'); mkdirSync(d, { recursive: true }); return join(d, id + '.json'); };
ipcMain.handle('bb:loadDesign', (e, id) => {
  if (!work.has(id)) return JSON.parse(readFileSync(designFile(id), 'utf8'));
  let talk = {}; try { talk = JSON.parse(readFileSync(chatFile(id), 'utf8')); } catch {}
  return { ...work.load(id), chats: talk.chats ?? [], cid: talk.cid ?? null };
});
ipcMain.handle('bb:saveDesign', (e, id, d) => {
  if (moving) return;
  if (d.folder && !work.has(id)) throw new Error('The folder of this design is closed, so it was not saved');
  if (work.has(id)) { work.save(id, d); writeFileSync(chatFile(id), JSON.stringify({ chats: d.chats ?? [], cid: d.cid ?? null })); return; }
  const s = JSON.stringify(d); if (s.length > 200e6) throw new Error('design too big'); writeFileSync(designFile(id), s);
});
ipcMain.handle('bb:deleteDesign', async (e, id) => {
  if (work.has(id)) { await shell.trashItem(work.drop(id)); try { unlinkSync(chatFile(id)); } catch {} return; } // the user's own file: to the recycle bin
  try { unlinkSync(designFile(id)); } catch {}
});
// ---- moving to another PC (src/backup.js): everything into one file, and back
let incoming = null, moving = false; // moving = a backup was just written: the page may not save its old copy over it before it reloads
const backupOf = prefs => makeBackup(app.getPath('userData'), { prefs, ai: store.aiSettings(), handwriting: store.findHandwriting()?.text, version: app.getVersion() });
ipcMain.handle('bb:exportAll', async (e, prefs) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), `Blackbird backup ${new Date().toLocaleDateString('sv')}.json`), filters: [{ name: 'Blackbird backup', extensions: ['json'] }] });
  if (r.canceled) return null;
  writeFileSync(r.filePath, backupOf(prefs)); return r.filePath;
});
ipcMain.handle('bb:pickBackup', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Blackbird backup', extensions: ['json'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  if (statSync(r.filePaths[0]).size > 500e6) throw new Error('That file is too big to be a Blackbird backup');
  incoming = readBackup(readFileSync(r.filePaths[0], 'utf8')); return incoming.count;
});
// what is here now is kept first as before-import.json, itself a backup that can be imported
ipcMain.handle('bb:importAll', (e, prefs) => {
  const b = incoming; if (!b) throw new Error('Pick a backup first');
  const dir = app.getPath('userData'); writeFileSync(join(dir, 'before-import.json'), backupOf(prefs));
  for (const t of turns.values()) t.stop();
  moving = true; win.webContents.once('did-navigate', () => { moving = false; });
  try { writeBackup(dir, b); } catch (err) { moving = false; throw err; }
  // the address of an AI server is taken over only where no key is saved: a file must never point a saved key somewhere else
  if (!store.aiSettings().openai) try { store.setAi({ openaiBase: b.ai?.openaiBase, openaiModels: b.ai?.openaiModels }); } catch {}
  incoming = null; return b.prefs;
});
ipcMain.handle('bb:reload', () => win.webContents.reload());
// ---- the work folder (src/work.js)
ipcMain.handle('bb:work', (e, open) => work.list(open));
ipcMain.handle('bb:pickWork', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  if (!r.canceled) work.open(r.filePaths[0]);
  return work.list();
});
ipcMain.handle('bb:closeWork', () => work.forget());
ipcMain.handle('bb:createDesign', (e, name, d) => work.create(name, d));
ipcMain.handle('bb:workImages', () => work.root ? work.images() : []);
ipcMain.handle('bb:workImage', (e, rel) => work.image(rel));
ipcMain.handle('bb:findFiles', (e, match) => work.find(match));
ipcMain.handle('bb:readFile', (e, path) => work.read(path));
ipcMain.handle('bb:addImage', (e, name, bytes) => { if (!(bytes instanceof Uint8Array) || bytes.length > 40e6) throw new Error('That image is over 40 MB'); return work.addImage(name, bytes); });
// only pictures, PDFs and plain text open from the list: never a program that happens to sit in the folder
ipcMain.handle('bb:openFile', (e, rel) => { const p = work.pathOf(rel); return /\.(png|jpe?g|webp|gif|pdf|md|txt)$/i.test(p) ? shell.openPath(p) : shell.showItemInFolder(p); });
ipcMain.handle('bb:showFile', (e, rel) => shell.showItemInFolder(rel ? work.pathOf(rel) : work.root));
// the user's rules: rules.md in the work folder, or one for the app when no folder is open
const ownRules = () => join(app.getPath('userData'), 'rules.md');
ipcMain.handle('bb:rules', () => work.root ? work.rules() : existsSync(ownRules()) ? readFileSync(ownRules(), 'utf8') : null);
ipcMain.handle('bb:setRules', (e, t) => { if (typeof t !== 'string' || t.length > 20000) throw new Error('Rules can be at most 20,000 characters'); if (moving) return; work.root ? work.setRules(t) : writeFileSync(ownRules(), t); });
// pages drawn off screen at their real size by the same CSS: the PDF and PNG export and the AI's page_image all use it.
// The HTML comes from make-layouts.js (text escaped, images as data URLs); the window has no preload and cannot navigate.
const SIZES = new Set(['1920x1080', '1240x1754', '1080x1080', '1080x1920']);
async function drawPages(pages, w, h) {
  if (!SIZES.has(`${w}x${h}`) || !Array.isArray(pages) || !pages.length || pages.length > 200 || !pages.every(p => typeof p === 'string' && p.length < 100e6)) throw new Error('bad pages');
  const r = new BrowserWindow({ show: false, width: w, height: h, useContentSize: true, enableLargerThanScreen: true, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true } });
  r.webContents.on('will-navigate', e => e.preventDefault()); r.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await r.loadFile(join(HERE, 'renderer', 'make-print.html'));
  // display scaling (125% and so on) and a screen shorter than a tall page both make the view smaller than the page:
  // zoom so the whole page fits, then shot() captures just the page's rectangle
  const [iw, ih] = await r.webContents.executeJavaScript('[innerWidth, innerHeight]'); const z = Math.min(iw / w, ih / h); if (z !== 1) r.webContents.setZoomFactor(z);
  const show = async list => r.webContents.executeJavaScript(`document.getElementById('size').textContent = '@page{size:${w}px ${h}px;margin:0}';
    document.body.innerHTML = ${JSON.stringify(list.join(''))};
    Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]).then(() => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))))`);
  return { r, show, z };
}
const shot = async (d, page, w, h) => { await d.show([page]); return (await d.r.webContents.capturePage({ x: 0, y: 0, width: Math.floor(w * d.z), height: Math.floor(h * d.z) })).resize({ width: w, height: h, quality: 'best' }); };
ipcMain.handle('bb:designImage', async (e, page, w, h) => {
  const d = await drawPages([page], w, h);
  try { const img = await shot(d, page, w, h); return img.resize({ width: Math.round(w / 2) }).toPNG().toString('base64'); } finally { d.r.destroy(); }
});
// a design in the work folder goes straight to its output/ folder; any other one asks where to save
ipcMain.handle('bb:exportDesign', async (e, name, pages, w, h, type, id, nums) => {
  const png = type === 'png', base = fileName(name);
  if (!Array.isArray(nums) || nums.length !== pages?.length || !nums.every(Number.isInteger)) nums = (pages ?? []).map((_, i) => i + 1); // PNGs are named by their page number
  if (id && work.has(id)) {
    const d = await drawPages(pages, w, h);
    try {
      if (!png) { await d.show(pages); return [work.output(base + '.pdf', await d.r.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }))]; }
      const out = []; for (const [i, p] of pages.entries()) out.push(work.output(pages.length === 1 ? base + '.png' : `${base}-${nums[i]}.png`, (await shot(d, p, w, h)).toPNG()));
      return out;
    } finally { d.r.destroy(); }
  }
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), base + (png ? '.png' : '.pdf')), filters: png ? [{ name: 'PNG image', extensions: ['png'] }] : [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  const d = await drawPages(pages, w, h);
  try {
    if (!png) { await d.show(pages); writeFileSync(r.filePath, await d.r.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true })); return [r.filePath]; }
    const out = pages.length === 1 ? [r.filePath] : pages.map((_, i) => r.filePath.replace(/(\.png)?$/i, `-${nums[i]}.png`)); // several pages: name-1.png, name-2.png...
    for (const [i, p] of pages.entries()) writeFileSync(out[i], (await shot(d, p, w, h)).toPNG());
    return out;
  } finally { d.r.destroy(); }
});

// which engines can run here, and the settings the page may see (never a key)
ipcMain.handle('bb:ai', () => ({ ...store.aiSettings(), geminiModels: GEMINI.models, claude: !!findClaude(), opencode: !!findCli('opencode') }));
ipcMain.handle('bb:setAi', (e, v = {}) => { const { anthropicKey, openaiKey, geminiKey, openaiBase, openaiModels } = v; store.setAi({ anthropicKey, openaiKey, geminiKey, openaiBase, openaiModels }); });
ipcMain.handle('bb:geminiKeyPage', () => shell.openExternal('https://aistudio.google.com/apikey'));
// a link clicked in a reply: web addresses only, never a file or a program
ipcMain.handle('bb:openLink', (e, url) => { let u; try { u = new URL(url); } catch {} if (!u || !/^https?:$/.test(u.protocol)) throw new Error('Only web addresses can be opened'); return shell.openExternal(u.href); });
// one line that adds the bundled cli/ to Claude Code as an MCP server; Electron's own Node runs it, so no Node install is needed
ipcMain.handle('bb:mcpCommand', () => `claude mcp add blackbird -s user -e ELECTRON_RUN_AS_NODE=1 -- "${process.execPath}" "${join(app.getAppPath(), 'cli', 'blackbird-cli.mjs')}" mcp`);
let ocModels = null; // `opencode models` once per run: it is slow
ipcMain.handle('bb:ocModels', () => ocModels ??= new Promise(res => {
  const cmd = findCli('opencode'); if (!cmd) return res([]);
  execFile(cmd, ['models'], { timeout: 60000, windowsHide: true }, (err, out) => res(String(out || '').split(/\r?\n/).map(l => l.trim()).filter(l => /^[\w.-]+\/[\w.:\/@+-]+$/.test(l)).slice(0, 200)));
}));

const apiChats = new Map(); // ponytail: API-key chats live in memory (with their page images); after a restart only their words come back via seed()
ipcMain.handle('bb:send', (e, key, text, { engine = 'claude', model, effort, session, past, kind, images } = {}) => {
  if (kind === 'design' && /^[0-9a-f]{32}$/.test(key)) kinds.set(key, 'design');
  const say = item => win?.webContents.send('bb:item', key, item);
  if (turns.has(key)) return say({ kind: 'done', ok: false, error: 'The AI is still working on the last message.' });
  const pics = [].concat(images ?? []).filter(d => typeof d === 'string' && d.length < 7e6 && /^[A-Za-z0-9+/]+=*$/.test(d)).slice(0, 5); // JPEGs in base64
  if (engine === 'opencode') return sendOpenCode(key, String(text), pics, model, session, say);
  if (['anthropic', 'openai', 'gemini'].includes(engine)) return sendApi(key, String(text), pics, engine, model, session, past, say);
  const cmd = findClaude();
  if (!cmd) return say({ kind: 'done', ok: false, error: 'Claude Code is not installed. Install it, sign in once in a terminal with "claude", then try again.' });
  const mcp = { mcpServers: { doc: { type: 'http', url: `http://127.0.0.1:${server.port}/mcp/${key}`, headers: { Authorization: 'Bearer ' + token } } } };
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--mcp-config', JSON.stringify(mcp), '--allowedTools', 'mcp__doc',
    '--model', MODELS.has(model) ? model : 'sonnet', '--effort', EFFORTS.has(effort) ? effort : 'medium', '--append-system-prompt', promptOf(key)];
  if (typeof session === 'string' && /^[0-9a-f-]{36}$/.test(session)) args.push('--resume', session);
  // runs on the user's Claude login, never an API key (that would bill per use)
  const env = { ...process.env }; delete env.ANTHROPIC_API_KEY;
  const cwd = join(app.getPath('userData'), 'work'); mkdirSync(cwd, { recursive: true }); // same folder every turn so --resume finds the session
  const content = pics.length ? [...pics.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: String(text) }] : String(text);
  turns.set(key, runTurn({ cmd, args, text: content, env, cwd, onItem: it => { if (it.kind === 'done') turns.delete(key); say(it); } }));
});
ipcMain.handle('bb:stop', (e, key) => turns.get(key)?.stop());

function sendOpenCode(key, text, pics, model, session, say) {
  const cmd = findCli('opencode');
  if (!cmd) return say({ kind: 'done', ok: false, error: 'OpenCode is not installed.' });
  if (typeof model !== 'string' || !/^[\w.-]+\/[\w.:\/@+-]+$/.test(model)) return say({ kind: 'done', ok: false, error: 'Pick an OpenCode model first.' });
  const config = { mcp: { bb: { type: 'remote', url: `http://127.0.0.1:${server.port}/mcp/${key}`, headers: { Authorization: 'Bearer ' + token }, oauth: false } },
    tools: OC_OFF, agent: { blackbird: { mode: 'primary', prompt: promptOf(key), tools: OC_OFF } } };
  // its errors only reach its log, so the log is on (errors only) and read; 2 min of silence also ends the turn
  const args = ['run', '--pure', '--print-logs', '--log-level', 'ERROR', '--format', 'json', '-m', model, '--agent', 'blackbird'];
  if (typeof session === 'string' && /^ses_\w{8,64}$/.test(session)) args.push('--session', session);
  const cwd = join(app.getPath('userData'), 'work'); mkdirSync(cwd, { recursive: true });
  const files = pics.map(d => { const f = join(cwd, randomUUID() + '.jpg'); writeFileSync(f, Buffer.from(d, 'base64')); args.push('--file', f); return f; }); // it takes pictures as files; gone after the turn
  args.push('--', text); // after --, a message starting with - is still the message
  turns.set(key, runTurn({ cmd, args, text: null, parse: parseOc, label: 'OpenCode', errLine: ocError, idle: 120000, cwd, env: { ...process.env, OPENCODE_CONFIG_CONTENT: JSON.stringify(config) },
    onItem: it => { if (it.kind === 'done') { turns.delete(key); for (const f of files) try { unlinkSync(f); } catch {} } say(it); } }));
}

function sendApi(key, text, pics, engine, model, session, past, say) {
  const A = engine === 'anthropic', G = engine === 'gemini', set = store.aiSettings();
  const secret = store.secret(engine) || (engine === 'openai' ? 'none' : null); // a local server needs no key
  if (!secret) return say({ kind: 'done', ok: false, error: `Add your ${A ? 'Claude' : 'Gemini'} API key in AI settings first.` });
  if (A ? !API_MODELS.has(model) : G ? !GEMINI.models.some(([m]) => m === model) : !set.openaiModels.includes(model)) return say({ kind: 'done', ok: false, error: 'Pick a model from the list.' });
  const sid = typeof session === 'string' && apiChats.has(session) ? session : randomUUID();
  if (!apiChats.has(sid)) apiChats.set(sid, seed(engine, Array.isArray(past) ? past.filter(i => (i?.kind === 'you' || i?.kind === 'text') && typeof i.text === 'string').slice(-200) : []));
  say({ kind: 'init', session: sid });
  const ac = new AbortController();
  turns.set(key, { stop: () => ac.abort() });
  runApi({ kind: A ? 'anthropic' : 'openai', base: G ? GEMINI.base : set.openaiBase, key: secret, model, system: promptOf(key), tools: toolsOf(key), messages: apiChats.get(sid), text, images: pics, signal: ac.signal,
    call: (name, args) => toRenderer(key, name, args), onItem: it => { if (it.kind === 'done') turns.delete(key); say(it); } });
}

if (process.env.BB_DATA) app.setPath('userData', process.env.BB_DATA); // test hook: a throwaway data folder
app.whenReady().then(async () => {
  // with the BB_DATA test hook, Downloads is ignored too, so a test never picks up the user's real handwriting
  const cipher = { available: () => safeStorage.isEncryptionAvailable(), encrypt: t => safeStorage.encryptString(t), decrypt: b => safeStorage.decryptString(b) };
  store = createStore({ cipher, dataDir: app.getPath('userData'), downloads: process.env.BB_DATA ? join(process.env.BB_DATA, 'downloads') : app.getPath('downloads') });
  work = createWork({ file: join(app.getPath('userData'), 'work.json'), onChange: ids => win?.webContents.send('bb:workChanged', ids) });
  if (process.env.BB_WORK) work.open(process.env.BB_WORK); else work.resume(); // BB_WORK = test hook: open this folder at start
  server = await startServer({ token, call: toRenderer, toolsFor: toolsOf });
  // no app menu: its Select All grabbed all PDF text on Ctrl+A (slow), and the page has its own shortcuts.
  // Copy, paste and undo in text boxes are Chromium's own on Windows. ponytail: a Mac build needs an Edit menu back
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 480, minHeight: 420, title: 'Blackbird', icon: join(HERE, 'renderer', 'icon.png'), autoHideMenuBar: true, backgroundColor: '#191918',
    // no title bar, like Claude desktop: the page reaches the top and Windows draws its three buttons over it. 42 = the top bars in style.css
    ...(process.platform === 'win32' && { titleBarStyle: 'hidden', titleBarOverlay: { color: '#191918', symbolColor: '#a09e96', height: 41 } }),
    webPreferences: { preload: join(HERE, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('focus', () => work.check()); // back from another program: its changes show even where watching the folder missed them
  win.on('closed', () => { win = null; });
  win.loadFile(join(HERE, 'renderer', 'index.html'));
  // updates: GitHub releases (latest.yml + the setup exe). It downloads in the background, then installs when the app quits,
  // or at once from the page's Restart button. BB_UPDATE_URL = test hook: a folder served over http with its own latest.yml
  const up = updater.autoUpdater;
  if (process.env.BB_UPDATE_URL) up.setFeedURL({ provider: 'generic', url: process.env.BB_UPDATE_URL });
  up.on('error', () => {}); // offline, or no release yet: try again next start
  up.on('update-downloaded', i => win?.webContents.send('bb:update', i.version));
  if (app.isPackaged) up.checkForUpdates().catch(() => {});
});
ipcMain.handle('bb:installUpdate', () => updater.autoUpdater.quitAndInstall());
app.on('window-all-closed', () => { for (const t of turns.values()) t.stop(); server?.close(); work?.stop(); app.quit(); });
