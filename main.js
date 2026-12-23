// Blackbird main process: the window, files, saved state, one claude CLI turn at a time per tab,
// and the localhost MCP endpoint whose tool calls run in the renderer (which owns the open document).
import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './src/store.js';
import { runTurn, findClaude } from './src/agent.js';
import { startServer } from './src/server.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MODELS = new Set(['opus', 'sonnet', 'haiku']), EFFORTS = new Set(['low', 'medium', 'high']);
const PROMPT = "You fill the PDF that is open in Blackbird, in the user's handwriting. Use only the doc tools. " +
  'Find where answers go with page_text (or page_image if page_text is empty), write each answer with write_line under or beside its question, ' +
  'keep inside the page, and tell the user briefly what you placed. Coordinates are PDF points from the top-left of the page. ' +
  'If write_line reports missing characters, tell the user which ones they still need to draw. ' +
  'Math is written by hand from plain notation: x^2, x^{-1}, x_i, x_{max} draw as small raised or lowered letters. ' +
  'Every fraction is drawn stacked (top, a bar, bottom): write it whole in ONE write_line as {top}/{bottom}, e.g. d = {100×0.3}/{66.7}, {m v^2}/{2}; never a slash for division (units like N/m are fine). ' +
  'Never draw a fraction as separate lines (a top line, a line of ____ or ---, a bottom line), even if earlier pages or messages did; that old way is refused. ' +
  'Times is × (or no sign between letters), never * or ·. ' +
  'For any math, physics or chemistry answer use three parts, each its own write_line: 1) the given values, one per line (k = 500 N/m); ' +
  '2) the working, exactly one equation per line; 3) one short sentence that states the answer with its unit. ' +
  'Before writing, find the free space for the answer: from under the question to the next question or the page edge (page_text gives their positions). ' +
  'Every line must fit on one line inside that space: keep each equation short, and use the returned w and h to check. ' +
  'If the lines do not all fit going down, start a second column to the right of the first, back at the top of the space, and continue there.';

let win = null, server = null, store = null;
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
const readPdf = path => { const bytes = readFileSync(path); return { name: basename(path), bytes: new Uint8Array(bytes), key: keyOf(bytes) }; };

ipcMain.handle('bb:openPdf', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'PDF', extensions: ['pdf'] }], properties: ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths.map(readPdf);
});
// test hook: BB_OPEN=path opens that PDF at start
ipcMain.handle('bb:initialFiles', () => process.env.BB_OPEN ? [readPdf(process.env.BB_OPEN)] : []);
ipcMain.handle('bb:loadState', (e, key) => store.loadState(key));
ipcMain.handle('bb:saveState', (e, key, state) => store.saveState(key, state));
ipcMain.handle('bb:savePdf', async (e, name, bytes) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name.replace(/\.pdf$/i, '') + ' (handwritten).pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  writeFileSync(r.filePath, Buffer.from(bytes));
  return r.filePath;
});
ipcMain.handle('bb:findHandwriting', () => store.findHandwriting());
ipcMain.handle('bb:saveHandwriting', (e, text) => {
  if (typeof text !== 'string' || text.length > 50e6) throw new Error('bad handwriting');
  store.saveHandwriting(text);
});
ipcMain.handle('bb:exportHandwriting', async (e, text) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), 'my-handwriting.json'), filters: [{ name: 'Handwriting export', extensions: ['json'] }] });
  if (r.canceled) return null;
  writeFileSync(r.filePath, String(text));
  return r.filePath;
});
ipcMain.handle('bb:pickHandwriting', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Handwriting export', extensions: ['json'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  store.rememberHandwriting(r.filePaths[0]);
  return store.findHandwriting();
});

ipcMain.handle('bb:send', (e, key, text, { model, effort, session } = {}) => {
  const say = item => win?.webContents.send('bb:item', key, item);
  if (turns.has(key)) return say({ kind: 'done', ok: false, error: 'Claude is still working on the last message.' });
  const cmd = findClaude();
  if (!cmd) return say({ kind: 'done', ok: false, error: 'Claude Code is not installed. Install it, sign in once in a terminal with "claude", then try again.' });
  const mcp = { mcpServers: { doc: { type: 'http', url: `http://127.0.0.1:${server.port}/mcp/${key}`, headers: { Authorization: 'Bearer ' + token } } } };
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--mcp-config', JSON.stringify(mcp), '--allowedTools', 'mcp__doc',
    '--model', MODELS.has(model) ? model : 'sonnet', '--effort', EFFORTS.has(effort) ? effort : 'medium', '--append-system-prompt', PROMPT];
  if (typeof session === 'string' && /^[0-9a-f-]{36}$/.test(session)) args.push('--resume', session);
  // runs on the user's Claude login, never an API key (that would bill per use)
  const env = { ...process.env }; delete env.ANTHROPIC_API_KEY;
  const cwd = join(app.getPath('userData'), 'work'); mkdirSync(cwd, { recursive: true }); // same folder every turn so --resume finds the session
  turns.set(key, runTurn({ cmd, args, text: String(text), env, cwd, onItem: it => { if (it.kind === 'done') turns.delete(key); say(it); } }));
});
ipcMain.handle('bb:stop', (e, key) => turns.get(key)?.stop());

if (process.env.BB_DATA) app.setPath('userData', process.env.BB_DATA); // test hook: a throwaway data folder
app.whenReady().then(async () => {
  // with the BB_DATA test hook, Downloads is ignored too, so a test never picks up the user's real handwriting
  store = createStore({ dataDir: app.getPath('userData'), downloads: process.env.BB_DATA ? join(process.env.BB_DATA, 'downloads') : app.getPath('downloads') });
  server = await startServer({ token, call: toRenderer });
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 480, minHeight: 420, title: 'Blackbird', autoHideMenuBar: true, backgroundColor: '#080808',
    webPreferences: { preload: join(HERE, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadFile(join(HERE, 'renderer', 'index.html'));
});
app.on('window-all-closed', () => { for (const t of turns.values()) t.stop(); server?.close(); app.quit(); });
