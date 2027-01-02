// Blackbird page: the chat in Notebook with its PDFs and designs, the handwritten lines on the PDFs, the AI's tools, and Save.
// Lines change only through each tab's doc (src/doc.js), so the AI's writes and the user's drags never clash.
import { layout, sketch, pathD, readExport, fixThai, CELL, STYLE } from './hand.js';
import { createDoc } from '../src/doc.js';
import { onSet, permitNow, setEngines, setPlace } from './chat.js';
import { createHandEditor } from './hand-editor.js';
import { createMaker, DEFAULT_RULES } from './make.js';
import { createPlanner } from './calendar.js';
import { PLAN_KEY } from './plans.js';
import { createNotebook } from './notebook.js';
import { createBrainView } from './brain.js';
import { createExercises } from './exercises.js';
import { createTimer } from './timer.js';
import { createHelp } from './help.js';
import { createDeveloper } from './developer.js';
import { createHistory } from './history.js';
import { createNotes } from './notes.js';
import { ask, dropdown, exportPop, foldBtn, icon, keyOf, mentionIn, menu, popup, closeMenu, putIn, paintFolds, shapeLines, toast, toggleDir, treeHTML } from './ui.js';
import { pageList } from './make-layouts.js';
import { webText } from './page-text.js';

const PDFJS = '../node_modules/pdfjs-dist/';
const pdfjsLib = await import(PDFJS + 'build/pdf.mjs');
globalThis.pdfjsLib = pdfjsLib; // pdf_viewer.mjs reads the lib from here
pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.mjs';
const { PDFViewer, PDFLinkService, EventBus } = await import(PDFJS + 'web/pdf_viewer.mjs');
const LOAD = { cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' };

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---- handwriting: drawn in the HAND panel or imported from a pdf.html export. G is edited in place, never replaced.
const G = {};
let penR = 3.2 / 96, styleV = { ...STYLE };
const hwJSON = () => JSON.stringify({ v: 2, pen: penR, glyphs: G, style: styleV });
const joinV = () => localStorage.getItem('bb-join') || 'en';
const readFile = f => { try { return f && readExport(JSON.parse(f.text)); } catch { return null; } };
function hwStatus() {
  const keys = Object.keys(G);
  $('hwStat').textContent = 'No handwriting yet'; $('hwStat').hidden = !!keys.length; // only a warning, never a count
}
function useHandwriting(x) {
  if (x) { Object.assign(G, x.glyphs); if (x.pen) penR = x.pen; styleV = x.style; }
  hwStatus(); paintAll(); renderLines();
}
let hwT = 0;
const hwChanged = () => { // every stroke: redraw, and keep Blackbird's own copy (debounced)
  hwStatus(); paintAll(); renderLines();
  clearTimeout(hwT); hwT = setTimeout(() => bb.saveHandwriting(hwJSON()), 500);
};

// ---- viewer: one pdf.js viewer, the active tab's PDF in it
const bus = new EventBus(), link = new PDFLinkService({ eventBus: bus });
const vc = $('vc'), viewer = new PDFViewer({ container: vc, viewer: $('viewer'), eventBus: bus, linkService: link });
link.setViewer(viewer);
let goTo = 0; // a page to show once the PDF is on screen (a quiz's page link)
// each PDF keeps its place and zoom (t.at) while Blackbird is open. inPlace = the PDF on screen is back where it was, so scrolling counts from now on
let inPlace = false, backAt = null;
bus.on('pagesinit', () => { const at = drawn?.at; viewer.currentScaleValue = at?.scale ?? 'page-width'; backAt = null; if (goTo) { const p = goTo; goTo = 0; jump(p); } else if (at) { vc.scrollTop = at.top; vc.scrollLeft = at.left; backAt = { want: at.top, got: vc.scrollTop }; } inPlace = true; });
bus.on('pagesloaded', () => { if (backAt && Math.abs(vc.scrollTop - backAt.got) < 2) vc.scrollTop = backAt.want; backAt = null; }); // pages of other sizes are only right now; not if you scrolled meanwhile
bus.on('updateviewarea', () => { if (drawn && inPlace && vc.clientWidth) drawn.at = { scale: viewer.currentScaleValue, top: vc.scrollTop, left: vc.scrollLeft }; });
bus.on('pagerendered', e => paintLayer(e.pageNumber));
new ResizeObserver(() => { if (cur() && vc.clientWidth) viewer.currentScaleValue = viewer.currentScaleValue; }).observe(vc);
// zoom: - and + step 20%, the % button fits the width again, Ctrl+scroll zooms too
const zoomBy = f => { if (cur()) viewer.currentScale = Math.min(4, Math.max(0.25, viewer.currentScale * f)); };
$('zIn').onclick = () => zoomBy(1.2); $('zOut').onclick = () => zoomBy(1 / 1.2);
$('zFit').onclick = () => { if (cur()) viewer.currentScaleValue = 'page-width'; };
bus.on('scalechanging', e => { $('zPct').value = Math.round(e.scale * 100); });
// page jump: arrows, or type a page number and press Enter (past the end = the last page)
const pageUI = () => { $('pNum').value = cur() ? viewer.currentPageNumber : ''; $('pTot').textContent = '/ ' + (cur()?.pdf.numPages ?? 0); };
const jump = n => { if (cur() && Number.isFinite(n)) viewer.currentPageNumber = Math.min(Math.max(1, Math.round(n)), cur().pdf.numPages); pageUI(); };
bus.on('pagechanging', pageUI); bus.on('pagesloaded', pageUI);
$('pPrev').onclick = () => jump(viewer.currentPageNumber - 1); $('pNext').onclick = () => jump(viewer.currentPageNumber + 1);
// typed boxes act on Enter or leaving the box; Esc puts the current value back
const typed = (el, apply, undo) => {
  el.onkeydown = e => { if (e.key === 'Enter') el.blur(); if (e.key === 'Escape') { undo(); el.blur(); } };
  el.onchange = () => apply(parseFloat(el.value));
  el.onfocus = () => el.select();
};
typed($('pNum'), jump, pageUI);
typed($('zPct'), v => { if (cur() && v > 0) viewer.currentScale = Math.min(400, Math.max(25, v)) / 100; else $('zPct').value = Math.round(viewer.currentScale * 100); }, () => { $('zPct').value = Math.round(viewer.currentScale * 100); });
vc.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1); } }, { passive: false });

// ---- the PDFs that are read in, for any chat; active = the one in the viewer. What a chat works with is its own list (notebook.js)
const tabs = []; let active = -1;
const cur = () => tabs[active];
const tabOf = key => tabs.find(t => t.key === key);
async function readIn(f) { // a PDF from disk -> its tab, with the lines kept for it
  const have = tabOf(f.key); if (have) return have;
  const pdf = await pdfjsLib.getDocument({ data: f.bytes.slice(), ...LOAD }).promise, pages = [];
  for (let i = 1; i <= pdf.numPages; i++) { const v = (await pdf.getPage(i)).getViewport({ scale: 1 }); pages.push({ w: v.width, h: v.height }); }
  const st = await bb.loadState(f.key); if (tabOf(f.key)) { pdf.destroy(); return tabOf(f.key); } // asked for twice at once
  const t = { ...f, pdf, fresh: new Set() };
  t.doc = createDoc({ pages, lines: st.lines, glyphs: G, layoutFn: (text, g, o) => layout(text, G, { ...o, join: joinV(), style: styleV }), sketchFn: strokesOf });
  t.doc.onChange(() => { save(t); if (t === cur()) { paintAll(); renderLines(); undoUI(); } });
  tabs.push(t); save(t); return t; // saved at once: its name and place are how a chat finds it again
}
// PDFs opened by you join the chat on screen. A lone one, opened from an empty start page, goes on with its last chat instead
async function openFiles(files) {
  if (!files.length) return;
  if (!['files', 'hand'].includes(view)) setView('files'); const c0 = NB.now, lone = files.length === 1 && blank(c0) && NB.about(files[0].key);
  for (const f of files) await readIn(f);
  if (lone && NB.now === c0) { await NB.pick(lone); if (NB.now.files.some(f => f.key === files[0].key)) return showFile(files[0].key); }
  const c = NB.now; for (const f of files) NB.link(c, { kind: 'pdf', key: f.key, name: f.name });
  return showFile(files.at(-1).key);
}
const blank = c => !c.log.length && !c.files.length && !c.ui.box.value.trim() && !c.ui.busy;
const openPdf = async () => openFiles(await bb.openPdf());
let saveT = new Map();
const save = t => { clearTimeout(saveT.get(t)); saveT.set(t, setTimeout(() => keep(t), 300)); };
const keep = t => { clearTimeout(saveT.get(t)); saveT.delete(t); return bb.saveState(t.key, { name: t.name, lines: t.doc.lines }); };
// the PDF or design a link of a chat stands for, read in when it is not yet; null = moved, deleted, or in a folder that is closed
async function load(f) {
  let x = null; try { x = f.kind === 'design' ? await maker.load(f.key) : tabOf(f.key) ?? await bb.openDoc(f.key).then(l => l.length ? readIn(l[0]) : null); } catch {}
  f.gone = !x; if (x) f.name = f.kind === 'design' ? x.design.data.name : x.name; return x;
}
// the file on screen: 'pdf', 'design' or null
const itemOf = c => c?.files.find(f => f.key === c.on) ?? null;
let guest = null; // a Brain chat shown in Notebook: its id. Opening anything of Notebook itself ends it
const kind = () => view === 'files' && !guest ? itemOf(NB.now)?.kind ?? null : null, onDesign = () => kind() === 'design';
// show one of the chat's files beside it; the PDF or design tools then work on it
async function showFile(key) {
  const c = NB.now, f = c.files.find(f => f.key === key); if (!f) return layoutNow();
  const x = await load(f); if (c !== NB.now || !c.files.includes(f)) return;
  if (!x) { toast(f.kind === 'pdf' ? `${f.name} was moved, changed or deleted.` : `${f.name} is not here: open its folder, or it was deleted.`, true); return renderTabs(); }
  guest = null; c.on = key; c[f.kind] = key; NB.save(c); f.kind === 'pdf' ? show(tabs.indexOf(x)) : maker.open(x); layoutNow();
}
// another chat came on screen: its files with it, the one it was on first
async function showChat(c) {
  const want = itemOf(c) ?? c.files[0], same = want?.kind === 'pdf' && drawn && tabOf(want.key) === drawn; // the PDF on screen goes on in the new chat: it is not loaded again
  guest = null; if (!same) show(-1); maker.open(null); layoutNow(); setPanel('chat');
  c.on = null; layoutNow();
  for (const f of want ? [want, ...c.files.filter(f => f !== want)] : []) { if (!await load(f)) continue; if (c === NB.now && !c.on) await showFile(f.key); break; }
  trim(); if (c === NB.now) renderTabs();
}
// PDFs no open chat shows or is being answered about are let go once there are many
const MOST = 12;
function trim() {
  if (tabs.length <= MOST) return; const used = new Set(NB.now.files.map(f => f.key)); NB.each(c => c.turn && c.files.forEach(f => used.add(f.key)));
  const t0 = cur(); for (const t of tabs.slice()) if (tabs.length > MOST && !used.has(t.key)) { keep(t); t.pdf.destroy(); tabs.splice(tabs.indexOf(t), 1); } active = t0 ? tabs.indexOf(t0) : -1;
}
let drawn = null; // the PDF in the viewer: shown again after a design, it stays where you were
function show(i) {
  active = i; select(null);
  const t = cur();
  $('save').disabled = !t; $('zoom').hidden = !t;
  if (drawn !== (t ?? null)) { drawn = t ?? null; inPlace = false; viewer.setDocument(t?.pdf ?? null); link.setDocument(t?.pdf ?? null, null); }
  if (panel === 'lines' && !t?.doc.lines.length) setPanel('chat');
  renderLines(); undoUI();
}
const layoutNow = () => { renderTabs(); rightPanel(); lineTools(); remember(); };
// undo / redo buttons on the page bar: the same steps as Ctrl+Z / Ctrl+Y
const undoUI = () => { const d = cur()?.doc; $('uUndo').disabled = !d?.canUndo; $('uRedo').disabled = !d?.canRedo; };
$('uUndo').onclick = () => { select(null); cur()?.doc.undo(); };
$('uRedo').onclick = () => { select(null); cur()?.doc.redo(); };
// the last layout (the chat, its files, view, right panel), reopened at the next start. A chat with no words yet is only its files
let restored = false;
const flushAll = () => Promise.all([maker.flush(), NB.flush(), BN.flush(), brain.flush(), ...tabs.map(keep)]);
addEventListener('pagehide', flushAll); // closing right after a change: what was still waiting to be written goes now
const remember = () => { if (!restored || !NB.now) return; const c = NB.now; localStorage.setItem('bb-last', JSON.stringify({ chat: c.id, files: c.files.map(({ kind, key, name }) => ({ kind, key, name })), on: c.on, view, panel })); };
async function restore() {
  let last = null; try { last = JSON.parse(localStorage.getItem('bb-last')); } catch {}
  if (last && !NB.now.files.length) {
    await NB.ready; if (Array.isArray(last.keys)) { last.files = last.keys.filter(k => typeof k === 'string').map(key => ({ kind: 'pdf', key, name: 'PDF' })); last.chat = last.on && NB.about(last.on); } // saved before chats had files
    const files = (Array.isArray(last.files) ? last.files : []).filter(f => f?.key && ['pdf', 'design'].includes(f.kind));
    // a chat with no files starts new; the old one is in History
    if (files.length && !(last.chat && await NB.pick(last.chat))) await NB.fresh(files, last.on);
    const lost = NB.now.files.filter(f => f.gone).map(f => f.name);
    if (['brain', 'hand', 'cal', 'ex', 'time', 'hist'].includes(last.view)) setView(last.view);
    if (last.panel === 'lines' && kind() === 'pdf' && cur()?.doc.lines.length) setPanel('lines');
    if (lost.length) toast(`Could not reopen ${lost.join(', ')}: moved or deleted.`, true);
  }
  restored = true; remember();
}
// anything that fails without its own message (opening, exporting, saving) shows here instead of failing quietly
const why = e => String(e?.message || e || 'Something went wrong.').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
addEventListener('unhandledrejection', e => toast(why(e.reason), true));
// a layout that settles one frame later is not an error (Chromium reports it as one)
addEventListener('error', e => /^ResizeObserver loop/.test(e.message) || toast(why(e.error || e.message), true));
// what goes with the chat on screen: its PDF with Lines, its design with Edit, or nothing
function rightPanel() {
  const cal = view === 'cal', des = onDesign(), br = view === 'brain', g = view === 'files' && !!guest;
  NB.hide(cal || br || g); BN.hide(!br && !g); planner.show(cal); brain.show(br); if (cal) setPanel('chat'); exercises.show(view === 'ex'); timer.show(view === 'time'); past.show(view === 'hist');
  $('makeMain').hidden = !des; $('mkTools').hidden = $('mkExport').hidden = !des; $('tabbar').hidden = !(view === 'files' && kind());
  document.querySelector('.key[data-p="lines"]').hidden = des || br; $('save').hidden = des; document.querySelector('.key[data-p="notes"]').hidden = !br;
  document.querySelector('.key[data-p="edit"]').hidden = !des;
  if (!(br ? ['chat', 'notes'] : des ? ['chat', 'edit'] : ['chat', 'lines']).includes(panel)) setPanel('chat'); keysUI();
  maker.show(des); shape();
}
// solo = the chat has the whole window (no file on screen, or a design with no pages yet); wide = a view with no chat
function shape() {
  const solo = view === 'files' && (!kind() || onDesign() && maker.solo); if (solo && panel !== 'chat') setPanel('chat');
  document.body.classList.toggle('solo', solo); document.body.classList.toggle('wide', ['hand', 'ex', 'time', 'hist'].includes(view) || view === 'brain' && brain.wide || view === 'cal' && planner.shut); keysUI();
}
// take a file out of the chat. The file itself, its lines and its other chats stay
function close(key) {
  const c = NB.now, i = c.files.findIndex(f => f.key === key), was = c.on === key; if (i < 0) return; NB.unlink(c, key);
  const t = tabOf(key); if (t) { keep(t); if (t === cur()) show(-1); } if (was && maker.state.cur?.id === key) maker.open(null);
  const next = c.files[Math.min(i, c.files.length - 1)]; was && next ? showFile(next.key) : layoutNow();
}
// the chat's files: a list in the sidebar, and on the left of the one bar over the document. Its buttons are on the right
const iconOf = f => f.kind === 'pdf' ? 'page' : 'f-' + (maker.get(f.key)?.design.data.format ?? 'slides');
let strip = ''; // what #items shows: redrawn only when it changes, so its buttons keep their focus and open menu
function renderTabs() {
  const c = NB.now; if (!c) return;
  $('openList').innerHTML = c.files.map((f, i) => `<div class="tab${f.key === c.on ? ' on' : ''}${f.gone ? ' gone' : ''}" data-i="${i}" data-key="${f.key}" title="${esc(f.name)}">${icon(iconOf(f))}<span>${esc(f.name)}</span><button title="Take out of this chat" aria-label="Take ${esc(f.name)} out of this chat">${icon('x')}</button></div>`).join('') || '<p class="none">No files yet</p>';
  const show = view === 'files' && !!kind(); $('items').hidden = !show; $('docName').hidden = show;
  if (!show) { strip = ''; $('docName').after($('fileBtns')); }
  else if (!$('items').querySelector('input')) {
    const html = c.files.map(f => { const ren = f.kind === 'design' && f.key === c.on; return `<button type="button" class="item${ren ? '' : ' pt'}${f.key === c.on ? ' on' : ''}" data-key="${f.key}" role="tab" aria-selected="${f.key === c.on}" title="${esc(f.name)}${ren ? ' · double-click to rename' : ''}">${icon(iconOf(f))}<span class="pt">${esc(f.name)}</span></button>`; }).join('');
    if (html !== strip) {
      strip = html; const btns = $('fileBtns'); $('docName').after(btns); $('items').innerHTML = html; // out first: innerHTML would drop them
      const on = $('items').querySelector('.on'); if (on) { on.after(btns); btns.scrollIntoView({ block: 'nearest', inline: 'nearest' }); on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
  }
  $('docName').textContent = $('docName').title = cur()?.name ?? ''; renderEarlier();
}
$('openList').onclick = e => { const tab = e.target.closest('.tab'); if (!tab) return; if (e.target.closest('button')) return close(tab.dataset.key); setView('files'); showFile(tab.dataset.key); };
$('items').onclick = e => { const b = e.target.closest('[data-key]'); if (b && b.dataset.key !== NB.now.on) showFile(b.dataset.key); };
// a design is renamed in its place
$('items').ondblclick = e => {
  const b = e.target.closest('.item'), o = b && maker.get(b.dataset.key); if (!o || e.target.matches('input')) return;
  const t = Object.assign(document.createElement('input'), { className: 'mname', value: o.design.data.name, spellcheck: false }); t.setAttribute('aria-label', 'Design name'); b.replaceWith(t); t.select();
  let back = false; t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') back = true; if (e.key === 'Enter' || e.key === 'Escape') t.blur(); };
  t.onblur = () => { const v = t.value.trim(); t.remove(); strip = ''; if (v && !back) try { o.design.set({ name: v }); } catch (err) { toast(why(err), true); } renderTabs(); };
};
// a design joins the chat on screen, or goes on with its last chat from an empty start page
async function openDesign(key, name) {
  setView('files'); const had = blank(NB.now) && NB.about(key); if (had) await NB.pick(had);
  NB.link(NB.now, { kind: 'design', key, name }); return showFile(key);
}
const byHand = b => maker.byHand(b, o => openDesign(o.id, o.design.data.name));
$('openDir').onclick = () => maker.folder(() => bb.pickWork()).then(renderTree);
// the work folder: a PDF or a design joins the chat, a picture goes on the open page, @ mentions a file in the chat
const wOpen = new Set();
async function renderTree() {
  brain.reload();
  const w = await bb.work([...wOpen]); setPlace(w?.name, v => v === 'open' ? $('openDir').click() : closeWork());
  $('wtree').innerHTML = w ? treeHTML(w, wOpen, { on: NB.now?.on }) : `<h2>${foldBtn('work')}<span>Work folder</span></h2><p class="none">Open a folder, like in VS Code, to see its files here. <button class="link" data-a="pick">Open folder</button></p>`;
}
const closeWork = () => maker.folder(async () => { await bb.closeWork(); return null; }).then(renderTree);
$('wtree').onclick = async e => {
  const a = e.target.closest('[data-a]')?.dataset.a, r = e.target.closest('.frow');
  if (a === 'pick') return $('openDir').click(); if (a === 'showdir') return bb.showFile();
  if (a === 'closedir') return closeWork();
  if (!r) return; const { rel, kind, id } = r.dataset;
  if (a === 'mention') { if (view === 'cal') planner.openChat(); if (document.body.classList.contains('wide')) setView('files'); setPanel('chat'); return mentionIn(view === 'cal' ? planner.chat.box : guest ? BN.now.ui.box : NB.now.ui.box, rel); }
  if (kind === 'dir') { toggleDir(wOpen, rel); return renderTree(); }
  const title = r.querySelector('span').textContent;
  if (kind === 'design') return a === 'del' ? maker.remove({ id, name: title, file: rel }) : openDesign(id, title);
  if (kind === 'rules') return openAiSettings('rules');
  if (kind === 'image' && !rel.startsWith('output/') && onDesign() && maker.place(rel)) return; // onto the open page
  try { if (kind === 'pdf') return openFiles(await bb.openWorkPdf(rel)); bb.openFile(rel); } catch (err) { toast(String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
};
bb.onWork(() => renderTree());
$('wtree').addEventListener('dragstart', e => { const r = e.target.closest?.('[data-kind="image"]'); if (r) e.dataTransfer.setData('application/x-bb-image', r.dataset.rel); });
// drop PDFs or folders anywhere on the window to open them; the start page's message box lights up while files are over the window
const isFiles = e => e.dataTransfer?.types.includes('Files');
const lit = on => document.body.classList.toggle('over', on);
addEventListener('dragover', e => { if (isFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; lit(true); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) lit(false); });
addEventListener('drop', async e => {
  if (!isFiles(e)) return;
  e.preventDefault(); lit(false);
  const paths = [...e.dataTransfer.files].map(f => bb.pathOf(f)).filter(Boolean);
  if (paths.length) openFiles(await bb.openPaths(paths));
});
// behind Recent files, so the list itself is only what this chat has open: everything else you worked on, newest first. PDFs opened before (a moved or deleted one says so) and designs kept in Blackbird; one in the work folder is in its tree
const FEW = 6; let allFiles = false, drawing = 0; const earlier = Object.assign(document.createElement('div'), { id: 'earlier' });
$('recent').onclick = async () => { const box = popup($('recent'), 'Recent files'); if (!box) return; box.el.append(earlier); await renderEarlier(); box.place(); };
async function renderEarlier() {
  const ago = at => new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), n = ++drawing, recent = await bb.recent(); if (n !== drawing) return;
  const has = k => NB.now.files.some(f => f.key === k), list = [...recent.filter(r => !has(r.key)).map(r => ({ ...r, pdf: true })), ...maker.list.filter(d => !has(d.id))].sort((a, b) => b.at - a.at), some = allFiles ? list : list.slice(0, FEW);
  earlier.innerHTML = some.map(r => r.pdf
    ? `<div class="tab rrow${r.gone ? ' gone' : ''}" data-path="${esc(r.path)}" title="${esc(r.path)}${r.gone ? '' : ` · ${r.lines} line${r.lines === 1 ? '' : 's'} · ${ago(r.at)}`}">${icon('page')}<span class="rname">${esc(r.name)}</span>${r.gone ? '<small>Not found</small>' : ''}<button data-a="forget" title="Remove from the list" aria-label="Remove ${esc(r.name)} from the list">${icon('x')}</button></div>`
    : `<div class="tab" data-id="${r.id}" title="${esc(r.name)}">${icon('f-' + r.format)}<span>${esc(r.name)}</span><button data-a="del" title="Delete" aria-label="Delete ${esc(r.name)}">${icon('trash')}</button></div>`).join('')
    + (list.length > FEW ? `<button type="button" class="link" data-a="all">${allFiles ? 'Show fewer' : `Show all ${list.length}`}</button>` : '') || '<p class="none">No files yet</p>';
}
earlier.onclick = async e => {
  const a = e.target.closest('[data-a]')?.dataset.a, row = e.target.closest('.tab'); if (a === 'all') { allFiles = !allFiles; return renderEarlier(); } if (!row) return;
  if (row.dataset.id) { const d = maker.list.find(d => d.id === row.dataset.id); return d && (a === 'del' ? maker.remove(d) : (closeMenu(), openDesign(d.id, d.name))); }
  if (a === 'forget') return bb.forgetRecent(row.dataset.path).then(renderEarlier);
  if (!row.classList.contains('gone')) closeMenu(), openFiles(await bb.openRecent(row.dataset.path));
};

// ---- lines on the pages (same drawing as pdf.html)
let sel = null, drag = null, band = null;
const picked = new Set(); // every selected line; sel = the one clicked last
const calc = v => `calc(var(--scale-factor)*${v}px)`;
const sfOf = div => parseFloat(getComputedStyle(div).getPropertyValue('--scale-factor')) || 1;
// a line's strokes in points from its box's top-left: written text, or a drawing (marks, graphs) seeded by its id
const strokesOf = n => n.kind === 'draw' ? sketch(n.shapes, n.w, n.h, G, { seed: n.id, size: n.size, join: joinV(), style: styleV })
  : layout(n.text, G, { size: n.size, width: n.w, spacing: n.ls || 0, join: joinV(), style: styleV });
const copyOf = (t, n, p = n.page) => { // duplicate: 14 points down and right, kept on the page
  const pg = t.doc.info().pages[p - 1], at = { page: p, x: Math.min(n.x + 14, pg.w - 10), y: Math.min(n.y + 14, pg.h - 10), size: n.size, color: n.color };
  return n.kind === 'draw' ? t.doc.draw({ ...at, w: n.w, h: n.h, shapes: n.shapes }) : t.doc.write({ ...at, text: n.text, width: n.w, spacing: n.ls || 0 });
};
function render(n) {
  const r = strokesOf(n);
  return { r, d: r.strokes.map(s => pathD(s)).join('') };
}
function paintNote(el, n) {
  const { r, d } = render(n);
  el.style.cssText = `left:${calc(n.x)};top:${calc(n.y)};width:${calc(n.w)};height:${calc(Math.max(r.height, 4))}`;
  el.innerHTML = `<svg viewBox="0 0 ${n.w} ${Math.max(r.height, 4)}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${n.color}" stroke-width="${n.size * penR * CELL}" stroke-linecap="round" stroke-linejoin="round"/></svg><i class="hr"></i><i class="hc"></i>`;
}
function paintLayer(num) {
  const t = cur(), pv = viewer.getPageView(num - 1);
  if (!t || !pv?.pdfPage || !pv.div.isConnected) return;
  let L = pv.div.querySelector(':scope>.hwl');
  if (!L) { L = Object.assign(document.createElement('div'), { className: 'hwl' }); pv.div.append(L); }
  const v = pv.pdfPage.getViewport({ scale: 1 });
  L.style.width = calc(v.width); L.style.height = calc(v.height);
  L.replaceChildren(...t.doc.lines.filter(n => n.page === num).map(n => {
    const el = document.createElement('div');
    el.className = 'note' + (picked.has(n.id) ? ' sel' : '') + (t.fresh.has(n.id) ? ' new' : ''); el.dataset.id = n.id;
    paintNote(el, n); return el;
  }));
  t.fresh.clear(); groupBox();
}
const paintAll = () => { if (cur()) for (let i = 1; i <= cur().pdf.numPages; i++) paintLayer(i); };
const lineOf = id => cur()?.doc.lines.find(l => l.id === id);
// add = Shift/Ctrl: toggle this line in the selection instead of selecting only it
function select(id, add = false) {
  if (!add) picked.clear();
  if (id) add && picked.has(id) ? picked.delete(id) : picked.add(id);
  sel = id && picked.has(id) ? id : [...picked].at(-1) ?? null;
  mark();
}
function mark() { // show the selection on the page and in Lines
  document.querySelectorAll('.note').forEach(x => x.classList.toggle('sel', picked.has(x.dataset.id)));
  document.querySelectorAll('.lrow').forEach(x => x.classList.toggle('on', picked.has(x.dataset.id)));
  if (sel) document.querySelector(`.lrow[data-id="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  groupBox(); lineTools();
}
// two or more picked: one box around them on each page (dragging inside it moves them all, its corner scales them all)
function groupBox() {
  document.querySelectorAll('.gbox').forEach(b => b.remove());
  document.body.classList.toggle('grp', picked.size > 1);
  if (picked.size < 2) return;
  for (const L of document.querySelectorAll('.hwl')) {
    const ns = [...L.querySelectorAll('.note')].filter(n => picked.has(n.dataset.id)); if (!ns.length) continue;
    const o = L.getBoundingClientRect(), sf = sfOf(L.closest('.page')), b = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
    for (const n of ns) { const r = n.getBoundingClientRect(); b.l = Math.min(b.l, r.left); b.t = Math.min(b.t, r.top); b.r = Math.max(b.r, r.right); b.b = Math.max(b.b, r.bottom); }
    const P = 6, g = Object.assign(document.createElement('div'), { className: 'gbox', innerHTML: `<i class="hc"></i><button class="gdel" title="Delete these ${picked.size} lines (Del)" aria-label="Delete selected lines">${icon('trash')}</button>` });
    g.style.cssText = `left:${calc((b.l - o.left) / sf - P)};top:${calc((b.t - o.top) / sf - P)};width:${calc((b.r - b.l) / sf + 2 * P)};height:${calc((b.b - b.t) / sf + 2 * P)}`;
    L.prepend(g); // behind the lines: a line inside still takes its own click
  }
}

// Shift/Ctrl+click or drag a box on the page to pick several lines. Dragging any picked line moves them all;
// the corner scales them all from the group's top-left; the right edge changes one line's width.
// The doc gets one edit per line when the drag ends.
const boxOf = (a, b) => ({ left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) });
vc.addEventListener('pointerdown', e => {
  if (document.activeElement?.closest('input,textarea')) document.activeElement.blur(); // drags preventDefault, so the page must take focus itself: Delete, Ctrl+A then work
  if (e.target.closest('.gdel')) { e.preventDefault(); return delPicked(); }
  const gb = e.target.closest('.gbox'), add = !gb && (e.shiftKey || e.ctrlKey || e.metaKey);
  const el = e.target.closest('.note') || gb && [...gb.parentElement.querySelectorAll('.note')].find(n => picked.has(n.dataset.id));
  if (!el) {
    if (!add) select(null);
    if (!e.target.closest('.page') || e.button) return;
    e.preventDefault();
    band = { x: e.clientX, y: e.clientY, add, el: Object.assign(document.createElement('div'), { className: 'band' }) };
    document.body.append(band.el); return;
  }
  e.preventDefault();
  if (add) return select(el.dataset.id, true);
  if (!picked.has(el.dataset.id)) select(el.dataset.id); else sel = el.dataset.id;
  const mode = e.target.classList.contains('hc') ? 'scale' : e.target.classList.contains('hr') ? 'width' : 'move', sf = sfOf(el.closest('.page'));
  const items = (mode === 'width' ? [sel] : [...picked]).map(id => {
    const ne = document.querySelector(`.note[data-id="${id}"]`), n = lineOf(id);
    return ne && n && { el: ne, s: { ...n, h: ne.offsetHeight / sf }, n: { ...n } };
  }).filter(Boolean);
  const anchor = {}; // the group's top-left on each page: scaling keeps it still
  for (const { s } of items) { const a = anchor[s.page] ||= { x: s.x, y: s.y }; a.x = Math.min(a.x, s.x); a.y = Math.min(a.y, s.y); }
  const main = items.find(it => it.s.id === sel), ext = { w: 0, h: 0 }; // the group's size on the dragged line's page
  for (const { s } of items) if (s.page === main?.s.page) { const a = anchor[s.page]; ext.w = Math.max(ext.w, s.x + s.w - a.x); ext.h = Math.max(ext.h, s.y + s.h - a.y); }
  items.forEach(it => { it.el.closest('.page').style.zIndex = 3; });
  drag = { id: el.dataset.id, mode, x: e.clientX, y: e.clientY, sf, items, anchor, main, ext, box: !!gb, moved: false };
});
addEventListener('pointermove', e => {
  if (band) { const r = boxOf(band, { x: e.clientX, y: e.clientY }); Object.assign(band.el.style, { left: r.left + 'px', top: r.top + 'px', width: r.right - r.left + 'px', height: r.bottom - r.top + 'px' }); return; }
  if (!drag?.main) return;
  const { mode, items, anchor, ext } = drag, dx = (e.clientX - drag.x) / drag.sf, dy = (e.clientY - drag.y) / drag.sf, ms = drag.main.s;
  drag.moved ||= Math.hypot(dx, dy) > 1;
  let k = 1;
  if (mode === 'scale') { k = 1 + (dx * ext.w + dy * ext.h) / (ext.w * ext.w + ext.h * ext.h); if (!Number.isFinite(k)) return; k = Math.min(120 / ms.size, Math.max(6 / ms.size, k)); }
  for (const { s, n, el } of items) {
    if (mode === 'move') { n.x = s.x + dx; n.y = s.y + dy; }
    else if (mode === 'width') n.w = Math.max(n.size * CELL * 0.4, s.w + dx);
    else { const a = anchor[s.page]; n.size = Math.min(200, Math.max(4, s.size * k)); n.w = Math.max(10, s.w * k); if (n.kind) n.h = Math.max(4, s.h * k); n.x = a.x + (s.x - a.x) * k; n.y = a.y + (s.y - a.y) * k; }
    paintNote(el, n);
  }
  groupBox();
});
addEventListener('pointerup', e => {
  if (band) { // pick every line the box touches
    const r = boxOf(band, { x: e.clientX, y: e.clientY }), add = band.add; band.el.remove(); band = null;
    if (r.right - r.left < 4 && r.bottom - r.top < 4) return;
    if (!add) select(null);
    for (const ne of document.querySelectorAll('.note')) { const b = ne.getBoundingClientRect(); if (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) picked.add(ne.dataset.id); }
    sel = [...picked].at(-1) ?? null; return mark();
  }
  if (!drag) return;
  const { mode, sf, items, moved, id, box } = drag; drag = null;
  items.forEach(it => { it.el.closest('.page').style.zIndex = ''; });
  if (!moved) { if (items.length > 1 && mode === 'move' && !box) select(id); return; } // a plain click on a picked line: just that one
  // one line dropped on another page moves there (ponytail: a group stays on its own pages)
  const to = mode === 'move' && items.length === 1 && document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList?.contains('page') && x.dataset.pageNumber);
  if (to && +to.dataset.pageNumber !== items[0].n.page) {
    const r = items[0].el.getBoundingClientRect(), pr = to.getBoundingClientRect(), n = items[0].n;
    n.page = +to.dataset.pageNumber; n.x = (r.left - pr.left) / sf; n.y = (r.top - pr.top) / sf;
  }
  cur().doc.batch(() => { for (const { n } of items) {
    const pg = cur().doc.info().pages[n.page - 1];
    try { cur().doc.edit(n.id, { page: n.page, x: Math.min(Math.max(0, n.x), pg.w - 10), y: Math.min(Math.max(0, n.y), pg.h - 10), w: n.w, size: n.size, ...(n.kind ? { h: n.h } : {}) }); } catch { paintAll(); }
  } });
});
vc.addEventListener('dblclick', e => { const el = e.target.closest('.note'); if (el) editLine(el.dataset.id); });
// with no PDF or design on screen, Ctrl + and - make everything bigger or smaller; it is kept
const zoomApp = d => { const z = d ? Math.min(1.6, Math.max(0.7, Math.round(((+localStorage.getItem('bb-zoom') || 1) + d * 0.1) * 10) / 10)) : 1; localStorage.setItem('bb-zoom', z); bb.zoom(z); };
bb.zoom(Math.min(1.6, Math.max(0.7, +localStorage.getItem('bb-zoom') || 1)));
// keyboard: the first group works anywhere, the rest only when you are not typing (README lists them all)
addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, k = keyOf(e), t = cur(), stop = () => e.preventDefault(), des = onDesign(), c = NB.now;
  if (mod && !e.altKey) {
    if (view === 'cal' && k === 'n') return stop(), planner.openChat(), planner.chat.el.querySelector('[data-a="new"]').click();
    if (view === 'brain' && k === 'n' && BN.now && !brain.wide) return stop(), BN.now.ui.el.querySelector('[data-a="new"]').click();
    if (k === 'k') return stop(), setView('hist'), past.find();
    if (k === 'n') return stop(), startChat();
    if (k === 'o') return stop(), openPdf();
    if (view === 'brain' && k === '2') return stop(), setPanel('notes');
    if (!kind() && ['=', '+', '-', '0'].includes(k)) return stop(), zoomApp(k === '0' ? 0 : k === '-' ? -1 : 1);
    if ((view === 'cal' || view === 'brain' || document.body.classList.contains('wide')) && ['s', 'f', 'w', 'tab', '2', '=', '+', '-', '0'].includes(k)) return stop(); // these act on the PDF behind the Calendar
    if (k === 's') return stop(), $(des ? 'mkExport' : 'save')?.click();
    if (des && '=+-0'.includes(k)) return stop(), maker.zoom(k === '0' ? 0 : k === '-' ? 1 / 1.2 : 1.2);
    if (['1', '2', '3'].includes(k)) return stop(), setPanel(['chat', 'lines', 'hand'][k - 1]);
    if (k === 'e') return stop(), setView('files');
    if (k === 'b') return stop(), toggleSide();
    if (k === 'f' && t && !des) return stop(), setPanel('lines'), $('lq').focus();
    if (k === 'tab' && c.files.length > 1) return stop(), showFile(c.files[(c.files.findIndex(f => f.key === c.on) + (e.shiftKey ? -1 : 1) + c.files.length) % c.files.length].key);
    if (k === 'w' && c.on) return stop(), close(c.on);
    if (k === '=' || k === '+') return stop(), zoomBy(1.2);
    if (k === '-') return stop(), zoomBy(1 / 1.2);
    if (k === '0') return stop(), $('zFit').click();
  }
  if (des) return maker.key(e); // a design has its own undo; the keys below are for PDF lines
  if (view === 'cal' || view === 'brain' || document.body.classList.contains('wide') || e.target.closest('textarea,input,dialog,select') || !t) return;
  if (k === 'escape') return select(null);
  if (mod && k === 'a') { stop(); picked.clear(); t.doc.lines.forEach(l => picked.add(l.id)); sel = [...picked].at(-1) ?? null; return mark(); }
  if (mod && view !== 'hand' && (k === 'z' || k === 'y')) { stop(); const redo = k === 'y' || e.shiftKey; select(null); return redo ? t.doc.redo() : t.doc.undo(); } // Hand has its own Ctrl+Z for strokes
  if (k === 'pagedown' || k === 'pageup') return stop(), jump(viewer.currentPageNumber + (k === 'pagedown' ? 1 : -1));
  if (k === 'home' || k === 'end') return stop(), jump(k === 'home' ? 1 : t.pdf.numPages);
  if (!picked.size) return;
  if (k === 'delete' || k === 'backspace') return stop(), delPicked();
  if (mod && k === 'd') return stop(), dupPicked();
  const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (arrow) { // nudge: 1 point, Shift = 10
    stop(); const s = e.shiftKey ? 10 : 1;
    t.doc.batch(() => [...picked].forEach(id => { const n = lineOf(id), pg = t.doc.info().pages[n.page - 1]; t.doc.edit(id, { x: Math.min(Math.max(0, n.x + arrow[0] * s), pg.w - 10), y: Math.min(Math.max(0, n.y + arrow[1] * s), pg.h - 10) }); }));
  }
});
function dupPicked() { const t = cur(), ids = t.doc.batch(() => [...picked].map(id => copyOf(t, lineOf(id)).id)); picked.clear(); ids.forEach(id => picked.add(id)); sel = ids.at(-1); mark(); }
function delPicked() { const ids = [...picked]; select(null); cur().doc.batch(() => ids.forEach(id => cur().doc.remove(id))); }
function editLine(id) {
  const n = lineOf(id); if (!n || n.kind) return; // a drawing has no text to type
  const d = $('ed'); $('edText').value = n.text; d.returnValue = ''; d.showModal(); $('edText').select();
  d.addEventListener('close', () => {
    if (d.returnValue === 'del') cur().doc.remove(id);
    else if (d.returnValue === 'ok' && $('edText').value.trim()) cur().doc.edit(id, { text: $('edText').value });
  }, { once: true });
}


// ---- LINES panel: every line on the PDF like the Desmos list. Type in a row and the page redraws as you type.
// pen inks: black, blue, red, green, grey (Windows / Edge Fluent tones), then soft pastels: pink, peach, butter, mint, sky, lavender
const INKS = ['#111111', '#0063b1', '#d13438', '#107c10', '#6b6b6b'], PASTELS = ['#e8a0bf', '#f0b27a', '#e3c565', '#7cc8a4', '#7fb8e6', '#b39ddb'];
const inkHTML = (c, n) => `<button class="ink${c === n.color ? ' on' : ''}" data-c="${c}" style="background:${c}" title="${c}" aria-label="Ink ${c}"></button>`;
const missTip = miss => `Not drawn yet: ${miss.join(' ')}`;
let linesSig = '';
const shapeName = n => [...new Set(n.shapes.map(s => s.mark ?? Object.keys(s)[0]))].join(', ');
// one short row: the words and the page they are on; everything else about a line is in the bar over the page
function rowHTML(n, i) {
  const miss = strokesOf(n).missing;
  return `<div class="lrow${picked.has(n.id) ? ' on' : ''}" data-id="${n.id}">${n.kind ? `<p class="dname">Drawing: ${esc(shapeName(n))}</p>` : `<textarea rows="1" spellcheck="false" aria-label="Line ${i + 1}">${esc(n.text)}</textarea>`}<span class="miss" title="${esc(missTip(miss))}"${miss.length ? '' : ' hidden'}>${icon('alert')}</span><span class="lp">Page ${n.page}</span></div>`;
}
// the bar over the page, in the same place as for a design: New line, then what is picked (one line or many, all change together)
function lineTools() {
  const t = cur(), box = $('lctx'); box.hidden = !t || kind() !== 'pdf'; if (box.hidden) return;
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && picked.size) return; // being typed in
  const n = lineOf(sel), ink = box.contains(document.activeElement) && document.activeElement.dataset.c;
  const val = (k, label, v, lo, hi, step) => `<label class="cxn" title="${label} (${lo} to ${hi})"><span>${label}</span><input class="val" type="number" data-k="${k}" min="${lo}" max="${hi}" step="${step}" value="${v}" aria-label="${label}"></label>`;
  box.innerHTML = `<button class="btn ghost" id="addLine" title="Adds it to the page in view; drag it to any page">${icon('plus')}New line</button>` + (!n ? '' : `<i class="zsep"></i>${val('page', 'Page', n.page, 1, t.pdf.numPages, 1)}${val('size', 'Size', fmtK('size', n.size), 6, 120, 1)}${n.kind ? '' : val('spacing', 'Spacing', fmtK('spacing', n.ls || 0), -0.2, 0.6, 0.02)}
    <i class="zsep"></i><span class="inks">${INKS.map(c => inkHTML(c, n)).join('')}<i class="isep"></i>${PASTELS.map(c => inkHTML(c, n)).join('')}</span>
    <span class="grow"></span><button class="btn ghost sq" data-a="dup" title="Duplicate (Ctrl+D)" aria-label="Duplicate">${icon('copy')}</button><button class="btn ghost sq" data-a="del" title="Delete (Del)" aria-label="Delete">${icon('trash')}</button>`);
  if (ink) box.querySelector(`[data-c="${ink}"]`)?.focus();
}
// one change to every picked line, as one undo step
const editPicked = f => { const t = cur(); t.doc.batch(() => [...picked].forEach(id => { const n = lineOf(id), c = n && f(n, t); if (c) t.doc.edit(id, c); })); };
$('lctx').addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k || k === 'page') return;
  const v = clampK(e.target); if (v !== null) editPicked(n => k === 'spacing' && n.kind ? null : { [k]: v });
});
$('lctx').addEventListener('change', e => {
  const k = e.target.dataset.k, t = cur(), n = lineOf(sel); if (!k || !t || !n) return;
  if (k === 'page') { const p = pageIn(e.target.value, t.pdf.numPages); if (p) movePicked(p); e.target.value = lineOf(sel).page; } // no such page: back to where it is
  else e.target.value = fmtK(k, (k === 'spacing' ? n.ls : n.size) || 0); // tidy what was typed
});
$('lctx').addEventListener('click', e => {
  if (e.target.closest('#addLine')) return addLine();
  const a = e.target.closest('[data-a]')?.dataset.a, c = e.target.closest('.ink')?.dataset.c;
  if (a === 'del') delPicked(); else if (a === 'dup') dupPicked(); else if (c) editPicked(() => ({ color: c }));
});
function movePicked(p) { // keep x/y, pulled inside the new page if it is smaller
  editPicked((n, t) => { const pg = t.doc.info().pages[p - 1]; return n.page === p ? null : { page: p, x: Math.min(n.x, pg.w - 10), y: Math.min(n.y, pg.h - 10) }; });
  viewer.currentPageNumber = p;
}
function addLine() {
  const t = cur(); if (!t) return;
  setPanel('lines'); lq = $('lq').value = ''; // a search could hide the new line
  const p = lpg || viewer.currentPageNumber || 1, pg = t.doc.info().pages[p - 1], div = viewer.getPageView(p - 1)?.div;
  let y = pg.h * 0.4;
  if (div) { const r = div.getBoundingClientRect(), v = vc.getBoundingClientRect(); y = (v.top + v.height / 2 - r.top) / sfOf(div); }
  const { id } = t.doc.write({ page: p, x: Math.round(pg.w * 0.1), y: Math.round(Math.min(Math.max(y, 0), pg.h - 20)), text: 'New line' });
  select(id); const ta = document.querySelector(`.lrow[data-id="${id}"] textarea`); ta?.focus(); ta?.select();
}
let lq = '', lpg = 0; // Lines search text and page filter (0 = all pages)
// Chat / Lines: no switch until this PDF has a line (it stays while you are in Lines, so there is a way back)
const keysUI = () => { document.querySelector('.keys').hidden = view === 'brain' ? !brain.topic : view === 'cal' || document.body.classList.contains('solo') || !onDesign() && panel === 'chat' && !cur()?.doc.lines.length; };
function renderLines() {
  const t = cur(), box = $('lineList'); keysUI(); lineTools();
  $('lines').querySelector('.lbar').hidden = !t;
  if (!t) { box.innerHTML = ''; linesSig = ''; return; }
  const np = t.pdf.numPages;
  $('lpgN').textContent = '/ ' + np; if (lpg > np) { lpg = 0; $('lpg').value = ''; } // another PDF may have fewer pages
  const sig = t.key + lq + '|' + lpg + t.doc.lines.map(l => l.id + l.page).join();
  // a row being typed in keeps its focus: only rebuild when lines were added, removed or moved to another page
  if (sig === linesSig && box.contains(document.activeElement)) {
    for (const n of t.doc.lines) {
      const r = box.querySelector(`.lrow[data-id="${n.id}"]`); if (!r || n.kind) continue;
      const ta = r.querySelector('textarea'); if (ta !== document.activeElement) ta.value = n.text;
      const miss = layout(n.text, G, { size: n.size, width: n.w, spacing: n.ls || 0 }).missing, m = r.querySelector('.miss');
      m.hidden = !miss.length; m.title = missTip(miss);
    }
    return;
  }
  linesSig = sig;
  const all = [...t.doc.lines].sort((a, b) => a.page - b.page), q = lq.trim().toLowerCase(); // numbers stay the same while filtering
  const rows = all.map((n, i) => [n, i]).filter(([n]) => (!lpg || n.page === lpg) && (!q || (n.kind ? 'drawing ' + shapeName(n) : n.text).toLowerCase().includes(q)));
  box.innerHTML = rows.map(([n, i]) => rowHTML(n, i)).join('')
    || `<div class="emptybox sm">${icon('search')}<p>${all.length ? `No line matches${q ? ` "${esc(lq.trim())}"` : ''}${lpg ? ` on page ${lpg}` : ''}.` : 'No lines yet.'}</p></div>`;
  box.querySelectorAll('textarea').forEach(grow);
}
$('lq').oninput = e => { lq = e.target.value; renderLines(); };
// typed page filter: a page number shows only that page, anything else (empty, 0, too big) shows all
const pageIn = (v, np) => { const p = /^\d+$/.test(v.trim()) ? +v : 0; return p >= 1 && p <= np ? p : 0; };
$('lpg').oninput = e => { const t = cur(); if (!t) return; lpg = pageIn(e.target.value, t.pdf.numPages); renderLines(); if (lpg) viewer.currentPageNumber = lpg; };
$('lpg').onchange = e => { e.target.value = lpg || ''; };
const fmtK = (k, v) => k === 'size' ? String(Math.round(v)) : (+v).toFixed(2);
const clampK = el => { const v = parseFloat(el.value); return Number.isFinite(v) ? Math.min(+el.max, Math.max(+el.min, v)) : null; }; // half-typed ("", "-") waits
const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
const rowId = e => e.target.closest('.lrow')?.dataset.id;
$('lines').addEventListener('input', e => {
  const id = rowId(e), t = cur(); if (!id || !t || e.target.tagName !== 'TEXTAREA') return;
  grow(e.target); if (e.target.value.trim()) t.doc.edit(id, { text: e.target.value });
});
$('lines').addEventListener('keyup', e => { const id = e.key === 'Tab' && rowId(e); if (id) select(id); }); // reached with the keyboard: picked too
let anchor = null; // the row a Shift+click range starts from
$('lines').addEventListener('mousedown', e => { if (e.shiftKey && !e.target.closest('textarea,input')) e.preventDefault(); }); // no text highlight on Shift+click
$('lines').addEventListener('click', e => {
  const id = rowId(e); if (!id) return;
  if (e.shiftKey && anchor) { // Shift: every row from the last one clicked to this one, as listed
    const ids = [...document.querySelectorAll('.lrow')].map(r => r.dataset.id), a = ids.indexOf(anchor), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) { if (!e.ctrlKey && !e.metaKey) picked.clear(); ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => picked.add(x)); sel = id; return mark(); }
  }
  anchor = id;
  if (e.shiftKey || e.ctrlKey || e.metaKey) return select(id, true);
  if (sel !== id || picked.size > 1) { select(id); const n = lineOf(id); viewer.currentPageNumber = n.page; setTimeout(() => document.querySelector(`.note[data-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200); }
});

// ---- the switches, laid out like Claude desktop: the sidebar picks the view (Notebook, Calendar...; My handwriting is in Settings, Start with and Ctrl+3), then chat, then the document
let view = 'files', panel = 'chat';
const START = ['files', 'hand', 'cal', 'ex', 'time', 'hist']; // the views with the files in the sidebar
function setView(v) {
  if (v === view) return;
  view = v;
  document.querySelectorAll('#act [data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-selected', b.dataset.v === v); });
  $('files').hidden = $('sideFold').hidden = $('recent').hidden = !START.includes(v); $('brainSide').hidden = $('brainMain').hidden = v !== 'brain'; $('handMain').hidden = v !== 'hand';
  $('calMain').hidden = v !== 'cal'; $('exMain').hidden = v !== 'ex'; $('timeMain').hidden = v !== 'time'; $('histMain').hidden = v !== 'hist';
  $('sideT').textContent = v === 'brain' ? 'Modules' : 'Notebook files';
  if (v === 'hand') editor.render(); if (v === 'files' && guest && BN.now?.id !== guest) BN.pick(guest);
  layoutNow();
}
function setPanel(p) {
  if (p === 'hand') return setView('hand');
  const des = onDesign(), br = view === 'brain'; if (br) p = p === 'chat' || !brain.topic ? 'chat' : 'notes'; else if (p !== 'chat') p = des ? 'edit' : 'lines'; // the second panel: Lines for a PDF, Edit for a design, your notes in the Brain
  if (p === 'lines' && (!cur() || view === 'files' && !kind()) || p === 'edit' && maker.solo) p = 'chat';
  panel = p;
  document.querySelectorAll('.key').forEach(k => { k.classList.toggle('on', k.dataset.p === p); k.setAttribute('aria-selected', k.dataset.p === p); });
  $('chat').hidden = p !== 'chat'; $('lines').hidden = p !== 'lines'; $('makeEdit').hidden = p !== 'edit'; $('brainNotes').hidden = p !== 'notes'; if (p === 'notes') $('brainNotes').querySelector('textarea').focus(); maker?.editing(p === 'edit');
  if (p === 'lines') renderLines(); keysUI();
  remember();
}
document.querySelector('.keys').onclick = e => { const k = e.target.closest('.key'); if (k) setPanel(k.dataset.p); };
// the sidebar folds to a strip of icons (its button, Ctrl+B) and stays that way; a click on the icon that is on opens it again
const foldSide = on => { $('side').hidden = on; $('fold').setAttribute('aria-expanded', !on); };
const toggleSide = () => { foldSide(!$('side').hidden); folded = false; localStorage.setItem('bb-fold', $('side').hidden ? '1' : ''); };
$('fold').onclick = toggleSide;
$('act').onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (!v) return; if (v === view && $('side').hidden) toggleSide(); else if (v === view && guest) { guest = null; layoutNow(); } else setView(v); };
// designs: slides, posters, posts and stories, edited beside the chat
const maker = createMaker({ main: $('makeMain'), panel: $('makeEdit'), exportBtn: $('mkExport'), bar: $('mkTools'), setPanel: p => setPanel(p),
  talk: { box: () => NB.now.ui.box, say: (text, note) => { NB.now.note = note; NB.now.ui.say(text); }, busy: id => { let b = false; NB.each(c => { if (c.turn && designOf(c)?.key === id) b = true; }); return b; }, picked: t => NB.now?.ui.picked(t) },
  onLayout: () => { if (view === 'files') shape(); }, onOpen: () => roomy(), onList: () => { renderTree(); renderTabs(); },
  onEdit: o => NB.each(c => { const f = c.files.find(f => f.key === o.id); if (f && f.name !== o.design.data.name) { f.name = o.design.data.name; NB.save(c); if (c === NB.now) renderTabs(); } }),
  onGone: id => { NB.each(c => { const f = c.files.find(f => f.key === id); if (f) f.gone = true; if (c.on === id) c.on = null; }); layoutNow(); } });
// a design in a narrow window: the file list folds away so the page has room (its icon brings it back)
const NARROW = 1000, roomy = () => { if (!onDesign() || maker.solo || innerWidth > NARROW || innerWidth <= 760 || $('side').hidden) return; foldSide(folded = true); };
if (localStorage.getItem('bb-fold')) foldSide(true);
let folded = false; // by us, not by you: a wide window opens it again
let wasWide = innerWidth > NARROW; addEventListener('resize', () => { const wide = innerWidth > NARROW; if (wasWide && !wide) roomy(); if (wide && !wasWide && folded && onDesign()) foldSide(false); if (wide) folded = false; wasWide = wide; });
// Calendar: the year, a countdown and the plans, with its own chat; the sidebar keeps the files
const planner = createPlanner({ main: $('calMain'), chatBox: $('chat'), settings: () => openAiSettings('ai'), onChat: () => layoutNow(), more: () => adds(() => planner.chat.box), files: { ...Object.fromEntries(['find_files', 'read_file', 'list_folder', 'open_page'].map(n => [n, a => FILES[n](null, a)])), brain_info: () => brain.info(), add_to_brain: a => brain.addTo(a), make_quiz: a => planSet('quiz', a), make_cards: a => planSet('cards', a) } });
// the chats. One with no file on screen has the whole window, and an empty one is the start page
const begin = (en, th) => () => { const b = NB.now.ui.box; b.value = bbPrefs.now.lang === 'th' ? th : en; b.focus(); b.selectionStart = b.value.length; };
// + Add a file: any file moves into the work folder. A PDF or a design opens in the chat, anything else is mentioned in the message. With no folder open, that is asked first
// In the Brain and the Calendar every file is mentioned, so you stay where you are
async function addFile(box) {
  let w = await bb.work();
  if (!w) { if (!await ask({ title: 'Open a work folder first', text: 'The file is moved into that folder, so your work stays in one place.', ok: 'Open folder' })) return; w = await maker.folder(() => bb.pickWork()) ?? await bb.work(); await renderTree(); if (!w) return; }
  const { added, failed } = await bb.addFiles(); if (failed.length) toast(failed.join(' '), true); if (!added.length) return; await renderTree();
  const done = added.filter(a => a.moved); if (done.length && !failed.length) toast(`Moved ${done.length === 1 ? done[0].rel : `${done.length} files`} to ${w.name}.`);
  for (const a of added) { if (box) mentionIn(box, a.rel); else if (a.kind === 'pdf') await openFiles(await bb.openWorkPdf(a.rel)); else if (a.kind === 'design') await openDesign(a.id, a.title); else mentionIn(NB.now.ui.box, a.rel); }
}
// what + offers in every chat, in Notebook, the Brain and the Calendar alike. box() = where you type there; here = this is Notebook
const named = s => `<span class="pt">${s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)}</span>`, quoted = s => `"${s.replace(/"/g, "'")}"`;
// every part of Blackbird can be linked: [icon, name, the word after @, () => its titles, newest or nearest first]
const LINKS = [
  ['cal', 'Calendar plan', 'plan', () => planner.coming.map(x => [x.p.title, new Date(x.day + 'T00:00:00')])],
  ['brain', 'Brain topic', 'topic', async () => (await bb.brain() ?? []).flatMap(m => [[m.name], ...m.topics.map(t => [`${m.name} > ${t.title}`])])],
  ['exam', 'Exercise', 'exercise', async () => { await exercises.ready; return exercises.sets.toReversed().map(s => [s.title, new Date(s.at)]); }],
  ['hist', 'Past chat', 'chat', async () => { await saveChats(); return (await bb.history()).slice(0, 100).map(h => [h.title, new Date(h.at)]); }],
];
const saveChats = () => Promise.all([NB.flush(), BN.flush()]);
function linkTo(btn, box) {
  menu(btn, LINKS.map(([ico, name], v) => ({ v, name, icon: ico })), async v => {
    const [ico, , word, titles] = LINKS[v], l = await titles(); if (!l.length) return toast('Nothing there yet', 'warn');
    const day = d => d.toLocaleDateString(bbPrefs.now.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
    menu(btn, l.map(([t, d], i) => ({ v: i, name: named(d ? `${t}, ${day(d)}` : t), icon: ico })), i => putIn(box, `@${word} ${quoted(l[i][0])}`));
  });
}
// what the AI of every chat can read, besides plans and the map
const SPACE = {
  ask_where: () => ({ shown: true, note: 'The buttons show under your reply when it ends: Calendar, Brain, both or not now. Ask in one short line, add nothing yet, and stop.' }), // chat.js draws them
  edit_brain: a => brain.edit(a),
  async exercises({ title }) {
    await exercises.ready; const w = String(title ?? '').trim().toLowerCase(), sum = s => ({ title: s.title, type: s.type, items: s.items.length, made: new Date(s.at).toLocaleDateString('en-CA'), ...(s.type === 'quiz' ? { results: s.runs.slice(-3).map(r => `${r.right} of ${r.total}`) } : { due: s.items.filter(c => c.due <= Date.now()).length }) });
    if (!w) return exercises.sets.slice(-40).reverse().map(sum); const s = exercises.sets.findLast(s => s.title.toLowerCase() === w) ?? exercises.sets.findLast(s => s.title.toLowerCase().includes(w)); if (!s) throw new Error(`No exercise called ${title}: call exercises with no title for the list`);
    return { ...sum(s), content: s.items.slice(0, 60).map(x => s.type === 'quiz' ? { q: x.q, choices: x.choices, answer: x.answer, why: x.why } : { front: x.front, back: x.back }) };
  },
  async past_chats({ title, id }) {
    await saveChats(); const w = String(title ?? '').trim().toLowerCase(), all = await bb.history(), idOf = h => h.plan ? h.cid : h.id, hit = id ? all.filter(h => idOf(h) === String(id)) : all.filter(h => h.title.toLowerCase().includes(w));
    if (!hit.length) throw new Error('No such chat: call past_chats with no title for the list'); const one = id || w && hit.length === 1 || w && hit.filter(h => h.title.toLowerCase() === w).length === 1 ? hit.find(h => h.title.toLowerCase() === w) ?? hit[0] : null;
    if (!one) return hit.slice(0, 40).map(h => ({ id: idOf(h), title: h.title, where: h.plan ? 'Calendar' : h.brain ? 'Brain' : 'Notebook', day: new Date(h.at).toLocaleDateString('en-CA'), files: h.files.map(f => f.name) }));
    const log = one.plan ? (await bb.loadState(PLAN_KEY)).chats.find(c => c.cid === one.cid)?.log : (await bb.loadChat(one.id))?.log, text = (log ?? []).filter(x => x.kind === 'you' || x.kind === 'text').map(x => `${x.kind === 'you' ? 'User' : 'AI'}: ${x.text}`).join('\n\n');
    return { title: one.title, text: text.length > 16000 ? '(the start is left out) ' + text.slice(-16000) : text }; // ponytail: only the end of a long chat; add a page number when that is not enough
  },
};
function adds(box, here) { return [['Add a file', () => addFile(here ? null : box())], ['Link something', b => linkTo(b, box())], ['New plan', () => planner.add()], ['New topic', () => brain.newTopic()], ['New design', byHand], ['My handwriting', () => setView('hand')]]; }
function openFolder() { $('openDir').click(); }
const pdfOf = c => c.files.find(f => f.kind === 'pdf' && f.key === c.pdf && !f.gone) ?? c.files.find(f => f.kind === 'pdf' && !f.gone), designOf = c => c.files.find(f => f.kind === 'design' && f.key === c.design && !f.gone) ?? c.files.find(f => f.kind === 'design' && !f.gone);
const NB = createNotebook({ chatBox: $('chat'), settings: () => openAiSettings('ai'), context, onShow: showChat,
  more: c => { const k = c === NB?.now ? itemOf(c)?.kind : null; return [...(k === 'pdf' ? [['Add a line by hand', () => addLine()]] : k === 'design' ? [['Add a page', () => maker.addPage()], ['Change colours and text', () => setPanel('edit')]] : []), ...adds(() => c.ui.box, true)]; },
  home: { title: 'What are we working on?', ask: 'Ask anything, or drop a PDF or a folder here',
    note: [['Open any PDF', () => openPdf()], 'to start working,', ['make a new design', b => byHand(b)], 'or go to', ['My handwriting', () => setView('hand')], 'to draw your letters'],
    menu: 'Start with', chips: [['learn', 'Teach me something', begin('Teach me about ', 'สอนเรื่อง ')], ['exam', 'Quiz me', begin('Quiz me on ', 'ออกข้อสอบเรื่อง ')], ['cards', 'Make flashcards', begin('Make flashcards on ', 'ทำแฟลชการ์ดเรื่อง ')], ['make', 'Make slides or a poster', begin('Make slides about ', 'ทำสไลด์เรื่อง ')], ['pen', 'Draw my handwriting', () => setView('hand')]] } });
// what goes with a message, for the AI only: the chat's files, and the one its notes are for
const noteKey = c => itemOf(c)?.key ?? designOf(c)?.key ?? pdfOf(c)?.key ?? null;
async function context(c) {
  for (const f of c.files) if (f.gone) await load(f); // it may be back: its folder was opened again
  for (let f; (f = pdfOf(c)) && !await load(f);); for (let f; (f = designOf(c)) && !await load(f);); // a file that is gone is passed over
  const P = pdfOf(c), D = designOf(c), many = k => c.files.filter(f => f.kind === k && !f.gone).length > 1, on = itemOf(c), q = f => `"${f.name.replace(/"/g, "'")}"`;
  const says = c.files.filter(f => !f.gone).slice(0, 20).map(f => f.kind === 'pdf'
    ? `PDF ${q(f)}${f === P ? ` (${tabOf(f.key).pdf.numPages} pages${f === on && c === NB.now && cur() ? `, the user is on page ${viewer.currentPageNumber}` : ''}${many('pdf') ? '; the PDF tools work on this one' : ''})` : ''}`
    : `design ${q(f)}${f === D ? ` (${maker.where(maker.get(f.key))}${many('design') ? '; the design tools work on this one' : ''})` : ''}`);
  return { files: c.files.filter(f => !f.gone).map(({ kind, key, name }) => ({ kind, key, name })), note: noteKey(c), line: says.length ? `In this chat: ${says.join(', ')}.${on && says.length > 1 ? ` On screen: ${q(on)}.` : ''}` : '' };
}
// the Brain: its own chats, one for each module and topic, beside the lessons. Everything else about it is in brain.js
const BN = createNotebook({ chatBox: $('chat'), brain: true, settings: () => openAiSettings('ai'), context: c => brain.context(c), onShow: c => { if (guest && view === 'files') guest = c.id; }, more: c => adds(() => c.ui.box),
  home: { title: 'What are we working on?', ask: 'Ask anything about this' }, hint: 'Ask about this topic, or ask for other topics in the module.' });
const brain = createBrainView({ main: $('brainMain'), side: $('brainSide'), notesBox: $('brainNotes'), chats: BN, onTalk: () => { guest = BN.now.id; if (view === 'files') layoutNow(); else setView('files'); setPanel('chat'); }, onLayout: () => { if (view !== 'brain') return; if (panel === 'notes' && !brain.topic) setPanel('chat'); shape(); },
  pickFolder: () => maker.folder(() => bb.brainPick()).then(renderTree),
  openFile: async x => { if (x.kind === 'file') return bb.showFile(x.file).catch(e => toast(String(e?.message || e), true)); setView('files'); if (!NB.now?.files.some(f => f.key === x.key)) { const id = NB.about(x.key); if (id) await NB.pick(id); else await NB.fresh([{ kind: x.kind, key: x.key, name: x.name }], x.key); } return showFile(x.key); },
  pickPdf: async () => { const [f] = await bb.openPdf(); if (!f) return null; await readIn(f); return { key: f.key, name: f.name }; } });
async function brainTool(c, name, a) {
  if (name === 'brain_info') return brain.info(c);
  if (study[name]) { const f = c.files.find(f => f.kind === 'pdf'), s = await exercises.make(study[name], a, c.id, f ? { key: f.key, name: f.name } : null, c.brain.t ? c.brain : undefined); BN.push(c, { kind: 'set', id: s.id, type: study[name], title: s.title, n: s.items.length }); return { made: s.items.length, note: 'It is in the chat now, with a Start button.' }; }
  if (FILES[name]) return FILES[name](null, a);
  if (name === 'design_info' || name === 'see_page') return chatTool(c, name, a);
  if (Object.hasOwn(TOOLS, name)) { const f = c.files.find(f => f.kind === 'pdf'), t = f && await load(f); if (!t) throw new Error('The PDF of this module was moved, changed or deleted: work without it and say so'); return TOOLS[name](t, a); }
  return brain.tool(c, name, a);
}
function startChat() { setView('files'); return NB.fresh(); }
$('newChat').onclick = startChat;
// quizzes and flashcards: in the chat that made them, and kept in Exercises
const developer = createDeveloper($('aiSet').querySelector('[data-sec="dev"]'));
const exercises = createExercises({ main: $('exMain'), openSource, onExport: developer.exportSet, onDone: (set, text, how) => { NB.tell(String(set.from), text); BN.tell(String(set.from), text); if (set.topic) brain.scored(set.topic, how); } });
onSet(exercises.draw);
async function openSource(src, page) { // the PDF a question came from, at its page; none = a chat to make one in
  if (!src) return startChat();
  setView('files'); const was = kind() === 'pdf' ? cur() : null; goTo = 0;
  if (!NB.now.files.some(f => f.key === src.key)) { const id = NB.about(src.key); if (id) await NB.pick(id); else await NB.fresh([{ kind: 'pdf', key: src.key, name: src.name }], src.key); }
  if (page && tabOf(src.key) !== was && drawn?.key !== src.key) goTo = page; await showFile(src.key);
  if (NB.now.on !== src.key) { goTo = 0; return; } if (page && !goTo) jump(page);
}
async function makeSetIn(id, type, args) { // the AI's make_quiz and make_cards
  const c = NB.get(id), f = pdfOf(c), s = await exercises.make(type, args, id, f ? { key: f.key, name: f.name } : null);
  NB.push(c, { kind: 'set', id: s.id, type, title: s.title, n: s.items.length });
  return { made: s.items.length, note: 'It is in the chat now, with a Start button.' };
}
const timer = createTimer({ main: $('timeMain'), badge: $('tmLeft') });
// a past chat, opened with its files
const past = createHistory({ flush: () => Promise.all([NB.flush(), BN.flush()]), main: $('histMain'), drop: async l => {
  const ids = l.filter(h => !h.plan && (h.brain ? BN : NB).forget(h.id)).map(h => h.id), cal = l.filter(h => h.plan).map(h => h.cid); if (ids.includes(guest)) guest = null;
  await bb.dropChats(ids); const n = ids.length + (cal.length ? await planner.dropChats(cal) : 0); if (n < l.length) toast('A chat the AI is still answering was kept.', 'warn');
}, open: async h => {
  if (h.plan) { if (!await planner.pick(h.cid)) return toast('The AI is still answering there. Try again when it is done.', 'warn'); planner.openChat(); return setView('cal'); }
  if (h.brain) { if (await brain.openChat(h)) return setPanel('chat'); toast('Its module is not in the open folder, so the chat opens by itself.', 'warn'); }
  setView('files'); if (!await NB.pick(h.id)) toast('That chat is not here any more.', 'warn'); setPanel('chat');
}, go: async x => { // something the search found
  if (x.kind === 'plan') { setView('cal'); return planner.openPlan(x.id); } if (x.kind === 'set') { setView('ex'); return exercises.open(x.id); }
  if (x.kind === 'topic') { setView('brain'); return x.t ? brain.openTopic(x.m, x.t) : brain.focus(x.m); } if (x.kind === 'design') { setView('files'); return openDesign(x.id, x.title); }
  try { if (x.kind === 'pdf') { setView('files'); return await openFiles(await bb.openWorkPdf(x.rel)); } await bb.openFile(x.rel); } catch (e) { toast(why(e), true); }
}, putBack: async ({ id }) => { // out of the recycle bin; it leaves the bin only when it is back
  const { kind, data } = await bb.binBack(id);
  if (kind === 'plan') await planner.putBack(data); else if (kind === 'calchat') await planner.putBackChat(data); else if (kind === 'set') await exercises.putBack(data); else if (kind === 'run') await exercises.putBackRun(data); else if (kind === 'chat') await Promise.all([NB.relist(), BN.relist()]); else if (kind === 'design') await maker.refresh();
  await bb.binDrop([id]);
} });
const editor = createHandEditor($('handMain'), {
  G, pen: () => penR, setPen: r => { penR = r; }, changed: hwChanged, join: joinV, setJoin: v => { localStorage.setItem('bb-join', v); paintAll(); renderLines(); },
  style: () => styleV, setStyle: s => { styleV = s; hwChanged(); },
  importFile: async () => {
    const f = await bb.pickHandwriting(), x = readFile(f);
    if (!x) { if (f) toast('That file is not a handwriting export', true); return false; }
    useHandwriting(x); hwChanged(); return true;
  },
  exportFile: () => bb.exportHandwriting(hwJSON()),
  fontFile: async () => { const { fontFile } = await import('./hand-font.js'); bb.exportFont(fontFile(G, penR)); },
});

// ---- the AI's tools: run on the files of the chat the turn belongs to, even when another chat is on screen
async function pageText(t, page) {
  if (!Number.isInteger(page) || page < 1 || page > t.pdf.numPages) throw new Error(`There is no page ${page}: the PDF has ${t.pdf.numPages} pages`);
  const p = await t.pdf.getPage(page), v = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
  const r = x => Math.round(x * 10) / 10;
  return { page, w: r(v.width), h: r(v.height), items: tc.items.filter(it => it.str?.trim()).map(it => {
    const m = pdfjsLib.Util.transform(v.transform, it.transform), h = Math.hypot(m[2], m[3]);
    return { str: fixThai(it.str), x: r(m[4]), y: r(m[5] - h), w: r(it.width), h: r(h) };
  }) };
}
async function pageImage(t, page) {
  if (!Number.isInteger(page) || page < 1 || page > t.pdf.numPages) throw new Error(`There is no page ${page}: the PDF has ${t.pdf.numPages} pages`);
  const K = 1.5, p = await t.pdf.getPage(page), v = p.getViewport({ scale: K });
  const cv = Object.assign(document.createElement('canvas'), { width: Math.ceil(v.width), height: Math.ceil(v.height) }), x = cv.getContext('2d');
  await p.render({ canvasContext: x, viewport: v }).promise;
  x.lineCap = x.lineJoin = 'round'; // the handwriting on top, so the AI sees what it wrote
  for (const n of t.doc.lines.filter(l => l.page === page)) {
    x.setTransform(K, 0, 0, K, n.x * K, n.y * K); x.strokeStyle = n.color; x.lineWidth = n.size * penR * CELL;
    x.stroke(new Path2D(render(n).d));
  }
  return { image: cv.toDataURL('image/png').split(',')[1] };
}
const shown = (t, page, r) => { t.fresh.add(r.id); if (t === cur()) { viewer.currentPageNumber = page; paintLayer(page); } return r; }; // what the AI just put down, flashed on screen
const fileErr = e => { throw new Error(/No folder is open/.test(e?.message) ? 'No work folder is open: ask the user to open the folder that holds the file (the folder button in Notebook)' : String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); };
const TOOLS = {
  doc_info: t => t.doc.info(),
  page_text: (t, a) => pageText(t, a.page),
  page_image: (t, a) => pageImage(t, a.page),
  write_line: (t, a) => shown(t, a.page, t.doc.write(a, 'ai')),
  draw: (t, a) => shown(t, a.page, t.doc.draw(a, 'ai')),
  edit_line: (t, a) => { const { id, ...c } = a; return t.doc.edit(id, c, 'ai'); },
  delete_line: (t, a) => t.doc.remove(a.id),
};
bb.reachMode(permitNow());
// what the AI reads outside the work folder and on the web: main answers { need } until the user says yes for that folder or site. One question at a time
let asking = Promise.resolve();
function reach(get) {
  const run = async () => {
    for (let i = 0; i < 6; i++) {
      const r = await get().catch(fileErr); if (!r?.need) return readable(r);
      const { id, kind, name, what, wide, kept } = r.need, site = kind === 'site';
      const yes = await ask({ title: site ? 'The AI wants to open a website' : 'The AI wants to look in a folder', ok: 'Allow', cancel: 'Not now', wait: 50000, // the AI waits a minute at most
        text: `<b class="pt where">${esc(name)}</b>${what ? `<span class="pt where">${esc(what.slice(0, 300))}</span>` : ''}<span>${kept ? (site ? 'It can read pages on this site from now on. Settings, AI engines lists what you allowed.' : wide ? 'It sees the names in this folder from now on. Folders inside ask again.' : 'It can read everything in this folder from now on. Settings, AI engines lists what you allowed.') : site ? 'It can read pages on this site until you close Blackbird.' : wide ? 'It sees the names in this folder until you close Blackbird. Folders inside ask again.' : 'It can read everything in this folder until you close Blackbird. It changes nothing.'}</span>` });
      if (!yes) throw new Error(`The user did not allow ${name}. Do not ask again in this turn: go on without it, and say in one line what you could not read`);
      await bb.reachAllow(id);
    }
    throw new Error('That address keeps pointing to other sites');
  };
  const p = asking.then(run); asking = p.catch(() => {}); return p;
}
// pictures as a PNG at most 1600 px wide or tall, a PDF as its words, a web page as text
async function readable(r) {
  if (r.html !== undefined) return webText(r.html, r.url); if (!r.bytes) return r; const { bytes, type, ...at } = r;
  if (type === 'image') { let im; try { im = await createImageBitmap(new Blob([bytes])); } catch { throw new Error('That picture cannot be read'); } const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, im.width * k | 0), height: Math.max(1, im.height * k | 0) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return { image: c.toDataURL('image/png').split(',')[1] }; }
  let pdf; try { pdf = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), ...LOAD }).promise; } catch { throw new Error('That PDF cannot be read: it may be locked or broken'); }
  try { let text = '', n = 0; while (n < pdf.numPages && text.length < 200000) { const c = await (await pdf.getPage(++n)).getTextContent(); text += `\n--- page ${n} ---\n${c.items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('')}`; }
    return { ...at, pages: pdf.numPages, text, ...(n < pdf.numPages ? { note: `Only the first ${n} pages` } : text.replace(/--- page \d+ ---|\s/g, '') ? {} : { note: 'This PDF has no text, only pictures: ask the user to open it in the chat with the + button, where you can see its pages' }) }; } finally { pdf.destroy(); }
}
const FILES = {
  find_files: async (t, a) => { if (a.folder) return reach(() => bb.findAway(String(a.folder), String(a.match ?? ''))); const files = await bb.findFiles(String(a.match ?? '')).catch(fileErr); return files.length ? { files } : { files, note: 'Nothing in the work folder matches; ask the user for the path' }; },
  read_file: (t, a) => reach(() => bb.readFile(String(a.path ?? ''))),
  list_folder: (t, a) => reach(() => bb.listFolder(String(a.path ?? ''))),
  open_page: (t, a) => reach(() => bb.openPage(String(a.url ?? ''))),
};
async function planSet(type, a) { const s = await exercises.make(type, a, PLAN_KEY, null); planner.item({ kind: 'set', id: s.id, type, title: s.title, n: s.items.length }); return { made: s.items.length, note: 'It is in the chat now, with a Start button.' }; } // a quiz or cards in the Calendar's chat
const study = { make_quiz: 'quiz', make_cards: 'cards' };
const WRITES = new Set(['write_line', 'draw', 'edit_line', 'delete_line']), DRAWS = new Set(['add_page', 'edit_page', 'delete_page', 'move_page', 'set_design']);
// the first time in a turn that the AI changes a file of the chat on screen, that file comes up; flip back and it leaves you there
const reveal = async (c, key) => { if (c !== NB.now || view !== 'files' || c.seen.has(key)) return; c.seen.add(key); if (c.on !== key) await showFile(key); };
async function chatTool(c, name, a) {
  if (study[name]) return makeSetIn(c.id, study[name], a);
  if (name === 'brain_info') return brain.info(); if (name === 'add_to_brain') return brain.addTo(a);
  if (FILES[name]) return FILES[name](null, a);
  const tell = () => bb.context(c.id, c.files.filter(f => !f.gone).map(({ kind, key, name }) => ({ kind, key, name })), noteKey(c)); // the notes follow the file it works on
  if (name === 'new_design') {
    const o = await maker.create(String(a.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'New design', a.format); if (!o) throw new Error('The design could not be made');
    NB.link(c, { kind: 'design', key: o.id, name: o.design.data.name }); c.design = o.id; if (c === NB.now) renderTabs(); await tell(); return { started: o.design.data.name, format: o.design.data.format, next: 'Call design_info, then set_design for its look, then add_page for each page.' };
  }
  if (name === 'use_file') {
    const w = String(a.name ?? '').trim().toLowerCase(), f = c.files.find(f => f.name.toLowerCase() === w) ?? c.files.find(f => w && f.name.toLowerCase().includes(w)); if (!f || !await load(f)) throw new Error(`This chat has no file called ${a.name}: it has ${c.files.filter(f => !f.gone).map(f => f.name).join(', ') || 'none'}`);
    c[f.kind] = f.key; if (c === NB.now && view === 'files') await showFile(f.key); await tell(); return { using: f.name, kind: f.kind };
  }
  if (Object.hasOwn(TOOLS, name)) { const f = pdfOf(c), t = f && await load(f); if (!t) throw new Error('There is no PDF in this chat: ask the user to open one'); if (WRITES.has(name)) await reveal(c, f.key); return TOOLS[name](t, a); }
  const f = designOf(c); if (!f || !await load(f)) throw new Error('There is no design in this chat yet: new_design starts one');
  const r = await maker.tool(f.key, name, a); if (DRAWS.has(name) && maker.get(f.key)?.design.data.pages.length) await reveal(c, f.key); return r;
}
bb.onTool(async (id, key, name, args) => {
  try {
    const b = BN.get(key), c = b ?? NB.get(key); if (key !== PLAN_KEY && !c) throw new Error('That chat is no longer open');
    bb.toolReply(id, { result: await (Object.hasOwn(SPACE, name) ? SPACE[name](args ?? {}) : /_plans?$/.test(name) ? planner.tool(name, args) : b ? brainTool(b, name, args ?? {}) : c ? chatTool(c, name, args ?? {}) : planner.tool(name, args)) });
  } catch (e) { bb.toolReply(id, { error: e.message || String(e) }); }
});
bb.onItem((key, item) => { if (key === PLAN_KEY) return planner.item(item); if (!BN.get(key)) return NB.item(key, item); BN.item(key, item); if (item.kind === 'done') brain.turned(key); });

// ---- save: the original PDF plus every line drawn in as vector strokes (same as pdf.html)
// nums = the pages to keep (all when left out), in order
async function outBytes(t, nums) {
  const { PDFDocument, rgb, LineCapStyle } = await import('../node_modules/pdf-lib/dist/pdf-lib.esm.min.js');
  const out = await PDFDocument.load(t.bytes, { ignoreEncryption: true }), pages = out.getPages();
  for (const n of t.doc.lines) {
    const { strokes } = strokesOf(n);
    if (!strokes.length) continue;
    const vp = (await t.pdf.getPage(n.page)).getViewport({ scale: 1 });
    const d = strokes.map(s => pathD(s, (x, y) => { const [px, py] = vp.convertToPdfPoint(n.x + x, n.y + y); return [px, -py]; })).join('');
    const [r, g, b] = [1, 3, 5].map(i => parseInt(n.color.slice(i, i + 2), 16) / 255);
    pages[n.page - 1].drawSvgPath(d, { x: 0, y: 0, borderColor: rgb(r, g, b), borderWidth: n.size * penR * CELL, borderLineCap: LineCapStyle.Round });
  }
  if (!nums || nums.length === pages.length) return out.save();
  const part = await PDFDocument.create(); for (const p of await part.copyPages(out, nums.map(n => n - 1))) part.addPage(p);
  return part.save();
}
$('save2').onclick = () => $('save').click(); // the same button again in the page bar
$('save').onclick = async () => {
  const t = cur(); if (!t) return; const w = await bb.work();
  const how = await exportPop({ title: `Export ${esc(t.name)}`, n: t.pdf.numPages, at: viewer.currentPageNumber, folder: w ? esc(w.name) : null, pageList });
  if (!how) return;
  try { const at = await bb.savePdf(t.name, await outBytes(t, how.pages), !how.ask); if (at) toast(`Saved ${how.ask ? at.split(/[\\/]/).pop() : at}.`); } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
};

// the chat's width: drag the grip, remembered
$('grip').onpointerdown = e => {
  $('grip').setPointerCapture(e.pointerId);
  const move = ev => { const w = Math.min(Math.max(ev.clientX - $('right').getBoundingClientRect().left, 300), innerWidth * 0.5); document.body.style.setProperty('--chat', w + 'px'); localStorage.setItem('bb-chat', w); };
  $('grip').onpointermove = move; $('grip').onpointerup = () => { $('grip').onpointermove = null; };
};
if (localStorage.getItem('bb-chat')) document.body.style.setProperty('--chat', localStorage.getItem('bb-chat') + 'px');

// ---- AI engines: Claude Code, OpenCode, a Claude API key, a Gemini key, an OpenAI-style key. The picker lists what can run here.
let ocList = [];
async function refreshAI() {
  const a = await bb.ai(), L = []; // [value, what the button says, provider, name, a few words about it, the company]
  const add = (id, group, from, list, beta = ' (beta)') => L.push(...list.map(([m, n, about = '']) => [`${id}:${m}`, `${group} · ${n}${beta}`, (id === 'openai' ? 'Your own API' : group) + beta, n, about, from]));
  const OPUS = 'For complex work and everyday tasks', SONNET = 'Most efficient for simpler tasks', HAIKU = 'Fastest for quick answers';
  if (a.claude) add('claude', 'Claude Code', 'Anthropic, with your Claude plan', [['opus', 'Opus', OPUS], ['sonnet', 'Sonnet', SONNET], ['haiku', 'Haiku', HAIKU]], '');
  if (a.anthropic) add('anthropic', 'Claude API', 'Anthropic, with your API key', [['claude-opus-5-5', 'Opus 5.5', OPUS], ['claude-sonnet-5-5', 'Sonnet 5.5', SONNET], ['claude-haiku-5-5', 'Haiku 5.5', HAIKU]]);
  if (a.gemini) add('gemini', 'Gemini API', 'Google, with your API key', a.geminiModels);
  add('openai', 'API', 'The address you set in Settings', a.openaiModels.map(m => [m, m]));
  if (a.opencode) add('opencode', 'OpenCode', 'Models from many companies', [...ocList].sort().map(m => [m, m.split('/').pop(), m.includes('/') ? m.split('/')[0] : ''])); // its own providers, kept together
  setEngines(L); return a;
}
$('aiBtn').onclick = () => openAiSettings();
const sec = k => $('aiSet').querySelector(`[data-sec="${k}"]`), help = createHelp({ go: v => setView(v), settings: k => $('aiSet').open ? showSet(k) : openAiSettings(k), man: sec('help'), mcp: sec('mcp') });
$('helpBtn').onclick = () => help.quick();
// Settings: its sections on the left, one of them on the right
function showSet(k) {
  const man = k.startsWith('m-'); if (man) help.paint(k.slice(2)); if (k === 'mcp') help.paintMcp(); if (k === 'dev') developer.paint(); // m-... = a topic of the manual
  for (const b of $('aiSet').querySelectorAll('[data-set]')) { b.classList.toggle('on', b.dataset.set === k); b.toggleAttribute('aria-current', b.dataset.set === k); }
  for (const s of $('aiSet').querySelectorAll('[data-sec]')) s.hidden = s.dataset.sec !== (man ? 'help' : k); $('aiSet').querySelector('.setmain').scrollTop = 0; shapeSet();
}
$('aiSet').querySelector('.setnav').onclick = e => { const b = e.target.closest('[data-set]'); if (b) showSet(b.dataset.set); };
function paintPrefs() {
  const { lang } = bbPrefs.now;
  $('langSel').value = lang; dropdown($('langSel'), 'globe').paint(); $('fontSel').value = document.documentElement.dataset.font || 'seed'; dropdown($('fontSel'), 'font').paint();
}
$('langSel').onchange = () => { bbPrefs.lang($('langSel').value); planner.paint(); paintPrefs(); requestAnimationFrame(shapeSet); };
const shapeSet = () => shapeLines($('aiSet').querySelectorAll('.lead,.rnote,.sr .st p'));
// what the AI knows about you; what it knows about each file is in the Brain
const notesSet = createNotes($('notesSet'));
$('toHand').onclick = () => { $('aiSet').close(); setView('hand'); };
// Anthropic Sans is not free to give away, so it is not in the app: the one installed on this PC, your own copy in renderer/fonts/local (never in git or the installer), or a font file you pick once (kept here)
const FONT = 'Anthropic Sans', LOCAL = 'local("Anthropic Sans"),local("AnthropicSans-Regular"),local("Anthropic Sans Regular"),local("Anthropic Sans Variable")';
async function loadFont(src) { const f = await new FontFace(FONT, src, { weight: '100 900' }).load(); document.fonts.add(f); return true; }
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const haveFont = async () => [...document.fonts].some(f => f.family.includes(FONT)) || await loadFont(LOCAL + ',url(fonts/local/AnthropicSans.woff2)').catch(() => false) || await (async () => loadFont(unb64(localStorage.getItem('bb-font-file') ?? '')))().catch(() => false);
async function setFont(v) { const on = v === 'anthropic' && await haveFont(); document.documentElement.dataset.font = on ? v : 'seed'; return on; }
setFont(localStorage.getItem('bb-font'));
const pickFont = () => new Promise(res => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.ttf,.otf,.woff,.woff2' }); i.onchange = () => res(i.files[0]); i.oncancel = () => res(); i.click(); });
$('fontSel').onchange = async () => {
  const v = $('fontSel').value;
  if (v === 'anthropic' && !await haveFont() && await ask({ title: 'Anthropic Sans is not on this PC', text: 'It belongs to Anthropic, so Blackbird cannot include it. If you have the font file, pick it once and Blackbird keeps it.', ok: 'Choose the file' })) {
    const f = await pickFont();
    if (f) try { if (f.size > 2e6) throw 0; const b = await f.arrayBuffer(); await loadFont(b.slice(0)); let s = ''; for (const c of new Uint8Array(b)) s += String.fromCharCode(c); localStorage.setItem('bb-font-file', btoa(s)); } catch { toast('That font file cannot be used', true); }
  }
  localStorage.setItem('bb-font', await setFont(v) ? v : 'seed'); paintPrefs();
};
$('toBrain').onclick = () => { $('aiSet').close(); setView('brain'); brain.openContext(); };
// what you allowed for good (Permission: Remember), each with a button that takes it back
async function paintReached() {
  const l = await bb.reached(); $('reached').hidden = !l.length;
  $('reached').querySelector('.setlist').innerHTML = l.map(id => `<div class="sr"><div class="st"><b class="pt">${esc(id.replace(/^(dir|site):/, ''))}</b></div><div class="sc"><button class="btn soft danger sq" type="button" data-un="${esc(id)}" title="Remove" aria-label="Remove">${icon('trash')}</button></div></div>`).join('');
}
$('reached').onclick = async e => { const b = e.target.closest('[data-un]'); if (b) { await bb.reachForget(b.dataset.un); paintReached(); } };
// to = the section to show
async function openAiSettings(to = 'gen') {
  paintPrefs(); loadRules(); paintReached();
  const [a] = await Promise.all([refreshAI(), notesSet.show()]), d = $('aiSet');
  $('kA').value = $('kG').value = $('kO').value = ''; delete $('kA').dataset.rm; delete $('kG').dataset.rm; delete $('kO').dataset.rm;
  $('kA').placeholder = a.anthropic ? 'Saved: type a new key to replace it' : 'sk-ant-…';
  $('kG').placeholder = a.gemini ? 'Saved: type a new key to replace it' : 'AIza…';
  $('kO').placeholder = a.openai ? 'Saved: type a new key to replace it' : 'sk-…, blank for Ollama';
  $('kBase').value = a.openaiBase; $('kM').value = a.openaiModels.join(', ');
  // ready = bright, not set up = grey
  const state = (id, ok, yes, no) => { $(id).textContent = ok ? yes : no; $(id).classList.toggle('ready', !!ok); };
  state('kCC', a.claude, 'Found on this PC', 'Not installed'); state('kOC', a.opencode, 'Found on this PC' + (ocList.length ? ` · ${ocList.length} models` : ''), 'Not installed');
  state('vA', a.anthropic, 'Key saved', 'No key yet'); state('vG', a.gemini, 'Key saved', 'No key yet'); state('vO', a.openaiModels.length, `${a.openaiModels.length} model${a.openaiModels.length > 1 ? 's' : ''}`, 'No models yet');

  $('kErr').hidden = true; if (!d.open) d.showModal();
  showSet(to === 'rules' ? 'notes' : to); if (to === 'rules') $('rulesT').focus(); // the design rules are under the notes
}
// design rules: rules.md in the work folder, or Blackbird's own; saved a moment after you stop typing
let rulesT = 0;
async function loadRules() {
  const w = await bb.work(); $('rulesT').value = await bb.rules() ?? DEFAULT_RULES; $('rulesSaved').textContent = '';
  $('rulesAt').textContent = w ? `Saved as rules.md in ${w.name}.` : 'Used for every design that is not in a folder.';
}
const saveRules = async () => { clearTimeout(rulesT); rulesT = 0; try { await bb.setRules($('rulesT').value); $('rulesSaved').textContent = 'Saved'; } catch (e) { $('rulesSaved').textContent = ''; toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); } };
$('rulesT').oninput = () => { $('rulesSaved').textContent = ''; clearTimeout(rulesT); rulesT = setTimeout(saveRules, 600); };
$('rulesT').onblur = () => rulesT && saveRules();
$('rulesReset').onclick = () => { $('rulesT').value = DEFAULT_RULES; saveRules(); };
$('aiSet').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { const i = $(b.dataset.rm); i.value = ''; i.dataset.rm = '1'; i.placeholder = 'Will be removed when you save'; } });
$('kGget').onclick = () => bb.geminiKeyPage();
$('kSave').onclick = async () => {
  const key = i => i.dataset.rm ? '' : i.value.trim() || undefined; // blank = keep the saved one
  try {
    await bb.setAi({ anthropicKey: key($('kA')), geminiKey: key($('kG')), openaiKey: key($('kO')), openaiBase: $('kBase').value.trim(), openaiModels: $('kM').value.split(',') });
    $('aiSet').close(); refreshAI();
  } catch (e) { $('kErr').textContent = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); $('kErr').hidden = false; }
};
// everything in one file for another PC, and back in; the page's own settings (bb-*) travel with it
const prefsNow = () => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('bb-')));
$('bkOut').onclick = async () => { try { const at = await bb.exportAll(prefsNow()); if (at) toast(`Saved ${at.split(/[\\/]/).pop()}.`); } catch (e) { toast(why(e), true); } };
$('bkIn').onclick = async () => {
  try {
    const c = await bb.pickBackup(); if (!c) return;
    const th = bbPrefs.now.lang === 'th', day = new Date(c.at).toLocaleDateString(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const text = th ? `จาก ${day}: บรรทัดใน ${c.docs} PDF, ${c.plans} แผน, ${c.designs} งานออกแบบ${c.handwriting ? ' และลายมือของคุณ' : ''} จะแทนที่ข้อมูลในเครื่องนี้ แล้ว Blackbird จะโหลดใหม่`
      : `From ${day}: lines on ${c.docs} PDFs, ${c.plans} plans, ${c.designs} designs${c.handwriting ? ' and your handwriting' : ''}. They replace what is here (your chats stay), then Blackbird reloads.`;
    if (!await ask({ title: 'Import this backup', text, ok: 'Import' })) return;
    for (const [k, v] of Object.entries(await bb.importAll(prefsNow()))) localStorage.setItem(k, v);
    await bb.reload();
  } catch (e) { toast(why(e), true); }
};
// Delete my data: everything but the chats, then start again. The language stays, so the app is still readable
$('wipe').onclick = async () => {
  if (!await ask({ title: 'Delete my data', text: 'This deletes your lines, handwriting, calendar, designs kept in Blackbird, quizzes, flashcards, AI notes, rules, settings and API keys. Your chats, your PDFs and the files in your work folder stay. Export first if you may want any of it back: this can\'t be undone.', ok: 'Delete my data', danger: true })) return;
  try {
    await flushAll(); await bb.wipe(); restored = false;
    for (const k of Object.keys(localStorage)) if (k.startsWith('bb-') && k !== 'bb-lang') localStorage.removeItem(k);
    await bb.reload();
  } catch (e) { toast(why(e), true); }
};
// a new version finished downloading: restart now, or it installs by itself when Blackbird closes
bb.onUpdate(v => { $('updT').textContent = `Blackbird ${v} is ready`; $('upd').hidden = false; });
$('updGo').onclick = () => bb.installUpdate();
$('updLater').onclick = () => { $('upd').hidden = true; };
refreshAI(); bb.ocModels().then(l => { ocList = l; if (l.length) $('kOC').textContent = `Found on this PC · ${l.length} models`; refreshAI(); });

paintFolds(); await startChat(); useHandwriting(readFile(await bb.findHandwriting())); await maker.refresh();
await openFiles(await bb.initialFiles()); await restore();
if (!localStorage.getItem('bb-help') && await bb.welcome()) { localStorage.setItem('bb-help', '1'); help.quick(); } // the first start only
window.__bb = { tabs, cur, planner, outBytes: async () => [...await outBytes(cur())], tool: (name, args) => ({ ...FILES, ...TOOLS })[name](cur(), args), maker, nb: NB, exercises, timer, brain, chatTool, showFile, byHand, SPACE }; // for the end-to-end checks
