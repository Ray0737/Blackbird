// Blackbird page: PDF tabs, the handwritten lines on them, the AI's document tools, and Save.
// Lines change only through each tab's doc (src/doc.js), so the AI's writes and the user's drags never clash.
import { layout, sketch, pathD, readExport, fixThai, CELL, STYLE } from './hand.js';
import { createDoc } from '../src/doc.js';
import { createChat, setEngines } from './chat.js';
import { createHandEditor } from './hand-editor.js';
import { createMaker, DEFAULT_RULES } from './make.js';
import { dropdown, exportPop, icon, mentionIn, shapeLines, toast, toggleDir, treeHTML } from './ui.js';
import { pageList } from './make-layouts.js';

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
  $('hwStat').textContent = 'No handwriting yet: draw it in Hand'; $('hwStat').hidden = !!keys.length; // only a warning, never a count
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
bus.on('pagesinit', () => { viewer.currentScaleValue = 'page-width'; });
bus.on('pagerendered', e => paintLayer(e.pageNumber));
new ResizeObserver(() => { if (cur()) viewer.currentScaleValue = viewer.currentScaleValue; }).observe(vc);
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

// ---- tabs
const tabs = []; let active = -1;
const cur = () => tabs[active];
const tabOf = key => tabs.find(t => t.key === key);
async function openFiles(files) {
  for (const f of files) {
    const have = tabOf(f.key); if (have) { show(tabs.indexOf(have)); continue; }
    const pdf = await pdfjsLib.getDocument({ data: f.bytes.slice(), ...LOAD }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) { const v = (await pdf.getPage(i)).getViewport({ scale: 1 }); pages.push({ w: v.width, h: v.height }); }
    const st = await bb.loadState(f.key);
    // chats: every conversation on this PDF, { cid, sid (the CLI session to resume), title, at, log: chat items }
    const chats = st.chats?.length ? st.chats : st.session ? [{ cid: 'c0', sid: st.session, title: 'Earlier chat', at: Date.now(), log: [] }] : [];
    const t = { ...f, pdf, chats, cid: chats.some(c => c.cid === st.cid) ? st.cid : chats.at(-1)?.cid ?? null, fresh: new Set() };
    t.doc = createDoc({ pages, lines: st.lines, glyphs: G, layoutFn: (text, g, o) => layout(text, G, { ...o, join: joinV(), style: styleV }), sketchFn: strokesOf });
    t.doc.onChange(() => { save(t); if (t === cur()) { paintAll(); renderLines(); undoUI(); } });
    t.chat = createChat($('chat'), {
      send: (text, opts) => {
        let c = chatOf(t);
        if (!c) { c = { cid: Date.now().toString(36), sid: null, title: text.replace(/\s+/g, ' ').slice(0, 48), at: Date.now(), log: [] }; t.chats.push(c); t.cid = c.cid; }
        const past = c.log.slice(); // the words so far, for an API engine that has not seen this chat yet
        c.log.push({ kind: 'you', text }); c.at = Date.now(); t.turn = c; t.turnEngine = opts.engine; save(t); t.chat.setHist(t.chats, t.cid);
        // a session belongs to one engine: switching engines mid-chat starts a new session that is given the words so far
        return bb.send(t.key, text, { ...opts, session: (c.engine ?? 'claude') === opts.engine ? c.sid : null, past });
      },
      stop: () => bb.stop(t.key),
      pick: cid => { t.cid = cid; t.chat.load(chatOf(t)?.log ?? []); t.chat.setHist(t.chats, t.cid); save(t); },
      settings: () => openAiSettings(),
      fresh: () => { t.cid = null; t.chat.load([]); t.chat.setHist(t.chats, null); save(t); },
    });
    t.chat.load(chatOf(t)?.log ?? []); t.chat.setHist(t.chats, t.cid);
    tabs.push(t); if (view === 'make') setView('files'); show(tabs.length - 1);
  }
}
let saveT = new Map();
const save = t => { clearTimeout(saveT.get(t)); saveT.set(t, setTimeout(() => bb.saveState(t.key, { lines: t.doc.lines, chats: t.chats, cid: t.cid }), 300)); };
const chatOf = t => t.chats.find(c => c.cid === t.cid);
function show(i) {
  active = i; select(null);
  const t = cur();
  $('empty').hidden = !!t; $('save').disabled = !t; $('zoom').hidden = !t; renderRecent(); home();
  viewer.setDocument(t?.pdf ?? null); link.setDocument(t?.pdf ?? null, null);
  renderTabs(); renderLines(); rightPanel(); undoUI(); remember();
}
// undo / redo buttons on the page bar: the same steps as Ctrl+Z / Ctrl+Y
const undoUI = () => { const d = cur()?.doc; $('uUndo').disabled = !d?.canUndo; $('uRedo').disabled = !d?.canRedo; };
$('uUndo').onclick = () => { select(null); cur()?.doc.undo(); };
$('uRedo').onclick = () => { select(null); cur()?.doc.redo(); };
// the last layout (open PDFs, which one is on, view, right panel), reopened at the next start.
// ponytail: PDFs are found again through the recent list (12 kept), so only the 12 newest come back
let restored = false;
const remember = () => { if (restored) localStorage.setItem('bb-last', JSON.stringify({ keys: tabs.map(t => t.key), on: cur()?.key ?? null, view, panel })); };
async function restore() {
  let last = null; try { last = JSON.parse(localStorage.getItem('bb-last')); } catch {}
  if (last && !tabs.length) {
    const rec = await bb.recent(), lost = [];
    for (const k of Array.isArray(last.keys) ? last.keys : []) {
      const r = rec.find(x => x.key === k); if (!r) continue;
      if (r.gone) { lost.push(r.name); continue; }
      try { await openFiles(await bb.openRecent(r.path)); } catch { lost.push(r.name); }
    }
    const on = tabs.findIndex(t => t.key === last.on); if (on >= 0) show(on);
    if (['files', 'hand', 'make'].includes(last.view)) setView(last.view);
    if (['chat', 'lines'].includes(last.panel)) setPanel(last.panel);
    if (lost.length) toast(`Could not reopen ${lost.join(', ')}: moved or deleted.`, true);
  }
  restored = true; remember();
}
// anything that fails without its own message (opening, exporting, saving) shows here instead of failing quietly
const why = e => String(e?.message || e || 'Something went wrong.').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
addEventListener('unhandledrejection', e => toast(why(e.reason), true));
// a layout that settles one frame later is not an error (Chromium reports it as one)
addEventListener('error', e => /^ResizeObserver loop/.test(e.message) || toast(why(e.error || e.message), true));
// the right panel: the open PDF's chat and Lines, or in Make the open design's chat and Edit
function rightPanel() {
  const mk = view === 'make';
  for (const x of tabs) x.chat.el.hidden = mk || x !== cur();
  $('chatNone').hidden = mk || !!cur(); if (!mk && !cur()) $('chatNone').innerHTML = noDocHTML();
  document.querySelector('.key[data-p="lines"]').hidden = $('save').hidden = mk;
  document.querySelector('.key[data-p="edit"]').hidden = $('mkExport').hidden = !mk;
  if (panel === (mk ? 'lines' : 'edit')) setPanel('chat');
  maker.show(mk); if (!mk) document.body.classList.remove('making');
}
function close(i) {
  const t = tabs[i]; bb.stop(t.key); t.chat.el.remove(); t.pdf.destroy();
  tabs.splice(i, 1);
  show(Math.min(active === i ? i : active > i ? active - 1 : active, tabs.length - 1));
}
// the open PDFs twice, like VS Code: tabs over the page and the Open list in Files
function renderTabs() {
  const html = tabs.map((t, i) => `<div class="tab${i === active ? ' on' : ''}" data-i="${i}" title="${esc(t.name)}">${icon('page')}<span>${esc(t.name)}</span><button aria-label="Close ${esc(t.name)}">${icon('x')}</button></div>`).join('');
  $('tabs').innerHTML = html; $('openList').innerHTML = html || '<p class="none">Nothing open</p>';
}
$('tabs').onclick = $('openList').onclick = e => { const tab = e.target.closest('.tab'); if (!tab) return; if (e.target.closest('button')) return close(+tab.dataset.i); setView('files'); show(+tab.dataset.i); };
$('open').onclick = $('open2').onclick = async () => openFiles(await bb.openPdf());
$('openDir').onclick = $('openDir2').onclick = () => maker.folder(() => bb.pickWork()).then(renderTree);
// the work folder, the same tree as in Make (one folder for both): a PDF opens here, a design in Make, @ mentions a file in this PDF's chat
const wOpen = new Set(); let hasWork = false;
async function renderTree() {
  const w = await bb.work([...wOpen]); hasWork = !!w; home();
  $('wtree').innerHTML = w ? treeHTML(w, wOpen, { del: false }) : `<h2>Folder</h2><p class="none">Open a folder, like in VS Code, to see its files here. <button class="link" data-a="pick">Open folder</button></p>`;
}
$('wtree').onclick = async e => {
  const a = e.target.closest('[data-a]')?.dataset.a, r = e.target.closest('.frow');
  if (a === 'pick') return $('openDir').click(); if (a === 'showdir') return bb.showFile();
  if (a === 'closedir') return maker.folder(async () => { await bb.closeWork(); return null; }).then(renderTree);
  if (!r) return; const { rel, kind, id } = r.dataset;
  if (a === 'mention') { const t = cur(); if (!t) return toast('Open a PDF first, then mention files in its chat'); setPanel('chat'); return mentionIn(t.chat.el.querySelector('textarea'), rel); }
  if (kind === 'dir') { toggleDir(wOpen, rel); return renderTree(); }
  if (kind === 'design') { setView('make'); return maker.open(id); }
  try { if (kind === 'pdf') return openFiles(await bb.openWorkPdf(rel)); bb.openFile(rel); } catch (err) { toast(String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
};
bb.onWork(() => renderTree());
// drop PDFs or folders anywhere on the window to open them; the start page's box lights up while files are over the window
const isFiles = e => e.dataTransfer?.types.includes('Files');
const lit = on => document.querySelectorAll('.drop').forEach(d => d.classList.toggle('over', on));
addEventListener('dragover', e => { if (isFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; lit(true); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) lit(false); });
addEventListener('drop', async e => {
  if (!isFiles(e)) return;
  e.preventDefault(); lit(false);
  const paths = [...e.dataTransfer.files].map(f => bb.pathOf(f)).filter(Boolean);
  if (paths.length) openFiles(await bb.openPaths(paths));
});
// start page: the PDFs opened before, newest first; a moved or deleted one says so and can be removed
async function renderRecent() {
  const list = await bb.recent(), ago = at => new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  $('recent').innerHTML = list.map(r => `<div class="rrow${r.gone ? ' gone' : ''}" data-path="${esc(r.path)}" title="${esc(r.path)}">
    <span class="rname"><b>${esc(r.name)}</b><span class="rmeta">${r.gone ? 'Not found' : `${r.lines} line${r.lines === 1 ? '' : 's'} · ${ago(r.at)}`}</span></span>
    <button class="btn ghost sm sq" data-a="forget" title="Remove from Recent" aria-label="Remove ${esc(r.name)} from Recent">${icon('x')}</button></div>`).join('') || '<p class="none">No PDFs yet</p>';
  $('recent').insertAdjacentHTML('afterbegin', list.length ? '<h2>Recent</h2>' : '');
}
$('recent').onclick = async e => {
  const row = e.target.closest('.rrow'); if (!row) return;
  if (e.target.closest('[data-a="forget"]')) return bb.forgetRecent(row.dataset.path).then(renderRecent);
  if (!row.classList.contains('gone')) openFiles(await bb.openRecent(row.dataset.path));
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
  groupBox();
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
// keyboard: the first group works anywhere, the rest only when you are not typing (README lists them all)
addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), t = cur(), stop = () => e.preventDefault();
  if (mod && !e.altKey) {
    if (k === 'o') return stop(), $('open').click();
    if (k === 's') return stop(), $(view === 'make' ? 'mkExport' : 'save').click();
    if (view === 'make' && '=+-0'.includes(k)) return stop(), maker.zoom(k === '0' ? 0 : k === '-' ? 1 / 1.2 : 1.2);
    if (['1', '2', '3'].includes(k)) return stop(), setPanel(['chat', 'lines', 'hand'][k - 1]);
    if (k === 'e') return stop(), setView('files');
    if (k === 'f' && t) return stop(), setPanel('lines'), $('lq').focus();
    if (k === 'tab' && tabs.length > 1) return stop(), show((active + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length);
    if (k === 'w' && t) return stop(), close(active);
    if (k === 'n' && t) return stop(), setPanel('chat'), t.chat.el.querySelector('[data-a="new"]').click();
    if (k === '=' || k === '+') return stop(), zoomBy(1.2);
    if (k === '-') return stop(), zoomBy(1 / 1.2);
    if (k === '0') return stop(), $('zFit').click();
  }
  if (view === 'make') return maker.key(e); // Make has its own undo; the keys below are for PDF lines
  if (e.target.closest('textarea,input,dialog,select') || !t) return;
  if (k === 'escape') return select(null);
  if (mod && k === 'a') { stop(); picked.clear(); t.doc.lines.forEach(l => picked.add(l.id)); sel = [...picked].at(-1) ?? null; return mark(); }
  if (mod && view !== 'hand' && (k === 'z' || k === 'y')) { stop(); const redo = k === 'y' || e.shiftKey; select(null); return redo ? t.doc.redo() : t.doc.undo(); } // Hand has its own Ctrl+Z for strokes
  if (k === 'pagedown' || k === 'pageup') return stop(), jump(viewer.currentPageNumber + (k === 'pagedown' ? 1 : -1));
  if (k === 'home' || k === 'end') return stop(), jump(k === 'home' ? 1 : t.pdf.numPages);
  if (!picked.size) return;
  if (k === 'delete' || k === 'backspace') return stop(), delPicked();
  if (mod && k === 'd') { stop(); const ids = t.doc.batch(() => [...picked].map(id => copyOf(t, lineOf(id)).id)); picked.clear(); ids.forEach(id => picked.add(id)); sel = ids.at(-1); return mark(); }
  const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (arrow) { // nudge: 1 point, Shift = 10
    stop(); const s = e.shiftKey ? 10 : 1;
    t.doc.batch(() => [...picked].forEach(id => { const n = lineOf(id), pg = t.doc.info().pages[n.page - 1]; t.doc.edit(id, { x: Math.min(Math.max(0, n.x + arrow[0] * s), pg.w - 10), y: Math.min(Math.max(0, n.y + arrow[1] * s), pg.h - 10) }); }));
  }
});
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
const missHTML = miss => `${icon('alert')}<span>Not drawn yet: ${esc(miss.join(' '))}</span>`;
let linesSig = '';
const shapeName = n => [...new Set(n.shapes.map(s => s.mark ?? Object.keys(s)[0]))].join(', ');
function rowHTML(n, i, np) {
  const miss = strokesOf(n).missing;
  return `<div class="lrow${picked.has(n.id) ? ' on' : ''}" data-id="${n.id}">
    <div class="lhead"><span class="num">${String(i + 1).padStart(2, '0')}</span><span class="tag">${n.by === 'ai' ? 'AI' : 'You'}</span><span class="grow"></span>${np > 1 ? `<label class="pg" title="Type a page to move this line there">p.<input data-k="page" inputmode="numeric" value="${n.page}" aria-label="Page (1 to ${np})"></label>` : ''}
      <button class="btn ghost sm sq" data-a="dup" title="Duplicate" aria-label="Duplicate">${icon('copy')}</button><button class="btn ghost sm sq danger" data-a="del" title="Delete" aria-label="Delete">${icon('trash')}</button></div>
    ${n.kind ? `<p class="dname">Drawing: ${esc(shapeName(n))}</p>` : `<textarea rows="1" spellcheck="false" aria-label="Line ${i + 1}">${esc(n.text)}</textarea>`}
    <p class="miss"${miss.length ? '' : ' hidden'}>${missHTML(miss)}</p>
    <div class="lctl"><span class="lbl">Size</span><input type="range" data-k="size" min="6" max="120" step="1" value="${n.size}" aria-label="Size"><input class="val" type="number" data-k="size" min="6" max="120" step="1" value="${fmtK('size', n.size)}" aria-label="Size value">
      ${n.kind ? '' : `<span class="lbl">Spacing</span><input type="range" data-k="spacing" min="-0.2" max="0.6" step="0.02" value="${n.ls || 0}" aria-label="Spacing"><input class="val" type="number" data-k="spacing" min="-0.2" max="0.6" step="0.02" value="${fmtK('spacing', n.ls || 0)}" aria-label="Spacing value">`}
      <span class="lbl">Ink</span><span class="inks">${INKS.map(c => inkHTML(c, n)).join('')}<i class="isep"></i>${PASTELS.map(c => inkHTML(c, n)).join('')}</span></div></div>`;
}
// an empty side panel says what to do first: open a PDF, and draw handwriting if there is none yet
// the start page's drop box, smaller
const noDocHTML = () => `<div class="nodoc"><div class="drop sm"><svg class="i"><use href="#i-page"/></svg><b>Drop PDFs or a folder here</b><p>Or <button class="link" data-go="open">choose a PDF</button> or <button class="link" data-go="dir">open a folder</button></p></div>${Object.keys(G).length ? '' : '<button class="link warn" data-go="hand">No handwriting yet: draw it in Hand</button>'}</div>`;
document.addEventListener('click', e => { const g = e.target.closest('[data-go]')?.dataset.go; if (g === 'open') $('open').click(); else if (g === 'dir') $('openDir').click(); else if (g === 'hand') setPanel('hand'); });
let lq = '', lpg = 0; // Lines search text and page filter (0 = all pages)
function renderLines() {
  const t = cur(), box = $('lineList');
  $('lines').querySelector('.lbar').hidden = !t;
  $('chatNone').hidden = !!t || view === 'make'; $('lines').querySelector('.lbar').hidden = !t;
  if (!t) { $('chatNone').innerHTML = box.innerHTML = noDocHTML(); linesSig = ''; return; }
  const np = t.pdf.numPages;
  $('lpgN').textContent = '/ ' + np; if (lpg > np) { lpg = 0; $('lpg').value = ''; } // another PDF may have fewer pages
  const sig = t.key + lq + '|' + lpg + t.doc.lines.map(l => l.id + l.page).join();
  // a row being typed in keeps its focus: only rebuild when lines were added, removed or moved to another page
  if (sig === linesSig && box.contains(document.activeElement)) {
    for (const n of t.doc.lines) {
      const r = box.querySelector(`.lrow[data-id="${n.id}"]`); if (!r || n.kind) continue;
      const ta = r.querySelector('textarea'); if (ta !== document.activeElement) ta.value = n.text;
      const miss = layout(n.text, G, { size: n.size, width: n.w, spacing: n.ls || 0 }).missing, m = r.querySelector('.miss');
      m.hidden = !miss.length; m.innerHTML = missHTML(miss);
    }
    return;
  }
  linesSig = sig;
  const all = [...t.doc.lines].sort((a, b) => a.page - b.page), q = lq.trim().toLowerCase(); // numbers stay the same while filtering
  const byPage = new Map();
  all.forEach((n, i) => { if ((!lpg || n.page === lpg) && (!q || (n.kind ? 'drawing ' + shapeName(n) : n.text).toLowerCase().includes(q))) byPage.set(n.page, [...(byPage.get(n.page) || []), [n, i]]); });
  box.innerHTML = `<button class="btn" id="addLine" title="Adds it to the page in view; drag it to any page">${icon('plus')}New line</button>`
    + (all.length && !byPage.size ? `<div class="emptybox sm">${icon('search')}<p>No line matches${q ? ` "${esc(lq.trim())}"` : ''}${lpg ? ` on page ${lpg}` : ''}.</p></div>` : '')
    + [...byPage.keys()].sort((a, b) => a - b).map(p => `<div class="sec"><span class="lbl">Page ${p}</span><span class="n">${byPage.get(p).length}</span></div>` + byPage.get(p).map(([n, i]) => rowHTML(n, i, np)).join('')).join('');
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
  const id = rowId(e), t = cur(); if (!id || !t) return;
  if (e.target.tagName === 'TEXTAREA') { grow(e.target); if (e.target.value.trim()) t.doc.edit(id, { text: e.target.value }); }
  else if (e.target.dataset.k && e.target.dataset.k !== 'page') { // a slider or the number typed beside it: each keeps the other in step
    const el = e.target, k = el.dataset.k, v = clampK(el); if (v === null) return;
    t.doc.edit(id, { [k]: v });
    const twin = el.closest('.lctl').querySelector(`input[data-k="${k}"]:not([type="${el.type}"])`);
    if (twin) twin.value = el.type === 'range' ? fmtK(k, v) : v;
  }
});
$('lines').addEventListener('change', e => {
  const id = rowId(e), t = cur(); if (!id || !t) return;
  if (e.target.dataset.k === 'page') { const p = pageIn(e.target.value, t.pdf.numPages); if (p) movePage(t, id, p); e.target.value = lineOf(id)?.page ?? ''; } // no such page: back to where it is
  else if (e.target.classList.contains('val')) e.target.value = fmtK(e.target.dataset.k, lineOf(id)?.[e.target.dataset.k === 'spacing' ? 'ls' : 'size'] ?? 0); // tidy what was typed
});
function movePage(t, id, p) { // keep x/y, pulled inside the new page if it is smaller
  const n = lineOf(id), pg = t.doc.info().pages[p - 1]; if (!n || n.page === p) return;
  t.doc.edit(id, { page: p, x: Math.min(n.x, pg.w - 10), y: Math.min(n.y, pg.h - 10) });
  viewer.currentPageNumber = p;
}
let anchor = null; // the row a Shift+click range starts from
$('lines').addEventListener('mousedown', e => { if (e.shiftKey && !e.target.closest('textarea,input')) e.preventDefault(); }); // no text highlight on Shift+click
$('lines').addEventListener('click', e => {
  const t = cur(); if (!t) return;
  if (e.target.closest('#addLine')) {
    lq = $('lq').value = ''; // a search could hide the new line
    const p = lpg || viewer.currentPageNumber || 1, pg = t.doc.info().pages[p - 1], div = viewer.getPageView(p - 1)?.div;
    let y = pg.h * 0.4;
    if (div) { const r = div.getBoundingClientRect(), v = vc.getBoundingClientRect(); y = (v.top + v.height / 2 - r.top) / sfOf(div); }
    const { id } = t.doc.write({ page: p, x: Math.round(pg.w * 0.1), y: Math.round(Math.min(Math.max(y, 0), pg.h - 20)), text: 'New line' });
    select(id); const ta = document.querySelector(`.lrow[data-id="${id}"] textarea`); ta?.focus(); ta?.select(); return;
  }
  const id = rowId(e); if (!id) return;
  const a = e.target.closest('[data-a]')?.dataset.a, c = e.target.closest('.ink')?.dataset.c;
  if (a === 'del') { picked.delete(id); if (sel === id) sel = null; return t.doc.remove(id); }
  if (a === 'dup') return select(copyOf(t, lineOf(id)).id);
  if (c) return t.doc.edit(id, { color: c }), renderLines();
  if (e.shiftKey && anchor) { // Shift: every row from the last one clicked to this one, as listed
    const ids = [...document.querySelectorAll('.lrow')].map(r => r.dataset.id), a = ids.indexOf(anchor), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) { if (!e.ctrlKey && !e.metaKey) picked.clear(); ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => picked.add(x)); sel = id; return mark(); }
  }
  anchor = id;
  if (e.shiftKey || e.ctrlKey || e.metaKey) return select(id, true);
  if (sel !== id || picked.size > 1) { select(id); const n = lineOf(id); viewer.currentPageNumber = n.page; setTimeout(() => document.querySelector(`.note[data-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200); }
});

// ---- the switches, VS Code style: the activity bar picks the view (FILES · HAND: sidebar + middle), the right panel is CHAT · LINES
let view = 'files', panel = 'chat';
// start page: nothing open in Files, so only the middle shows (open a PDF + Recent)
const home = () => document.body.classList.toggle('home', !tabs.length && view === 'files' && !hasWork); // nothing open and no folder: only the start page
function setView(v) {
  if (v === view && !$('side').hidden) return;
  view = v; $('side').hidden = false;
  document.querySelectorAll('#act [data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-selected', b.dataset.v === v); });
  $('files').hidden = $('open').hidden = $('openDir').hidden = v !== 'files'; $('handTools').hidden = v !== 'hand'; $('handSide').hidden = $('handMain').hidden = v !== 'hand';
  $('makeTools').hidden = $('makeSide').hidden = $('makeMain').hidden = v !== 'make'; $('tabbar').hidden = v === 'make';
  $('sideT').textContent = v === 'hand' ? 'My handwriting' : v === 'make' ? 'Make' : 'Files';
  if (v === 'hand') editor.render();
  home(); rightPanel(); remember();
}
function setPanel(p) {
  if (p === 'hand') return setView('hand');
  if (view === 'make' ? p === 'lines' : p === 'edit') p = view === 'make' ? 'edit' : 'lines'; // the second panel: Lines, or Edit in Make
  panel = p;
  document.querySelectorAll('.key').forEach(k => { k.classList.toggle('on', k.dataset.p === p); k.setAttribute('aria-selected', k.dataset.p === p); });
  $('chat').hidden = p !== 'chat'; $('lines').hidden = p !== 'lines'; $('makeEdit').hidden = p !== 'edit'; maker?.editing(p === 'edit');
  if (p === 'lines') renderLines();
  remember();
}
document.querySelector('.keys').onclick = e => { const k = e.target.closest('.key'); if (k) setPanel(k.dataset.p); };
$('act').onclick = e => { // clicking the view that is on folds the sidebar away, like VS Code
  const b = e.target.closest('[data-v]'); if (!b) return;
  if (b.dataset.v === view && view !== 'hand') { $('side').hidden = !$('side').hidden; b.classList.toggle('on', !$('side').hidden); } else setView(b.dataset.v);
};
// Make: slides, posters and posts, with their own chats in the right panel
const maker = createMaker({ side: $('makeSide'), main: $('makeMain'), tools: $('makeTools'), chatBox: $('chat'), panel: $('makeEdit'), exportBtn: $('mkExport'), setPanel: p => setPanel(p), settings: to => openAiSettings(to),
  onEmpty: none => { $('chatNone').hidden = !none; if (none) $('chatNone').innerHTML = `<div class="nodoc"><p>Start a design or open one on the left, then ask for changes here.</p></div>`; }, onOpen: () => roomy() });
// a design in a narrow window: the file list folds away so the page has room (its icon brings it back)
const NARROW = 1000, roomy = () => { if (view !== 'make' || !maker.state.cur || innerWidth > NARROW || innerWidth <= 760 || $('side').hidden) return; folded = $('side').hidden = true; document.querySelector('#act [data-v=make]').classList.remove('on'); };
let folded = false; // by us, not by you: a wide window opens it again
let wasWide = innerWidth > NARROW; addEventListener('resize', () => { const wide = innerWidth > NARROW; if (wasWide && !wide) roomy(); if (wide && !wasWide && folded && view === 'make') { $('side').hidden = false; document.querySelector('#act [data-v=make]').classList.add('on'); } if (wide) folded = false; wasWide = wide; });
const editor = createHandEditor($('handSide'), $('handMain'), $('handTools'), {
  G, pen: () => penR, setPen: r => { penR = r; }, changed: hwChanged, join: joinV, setJoin: v => { localStorage.setItem('bb-join', v); paintAll(); renderLines(); },
  style: () => styleV, setStyle: s => { styleV = s; hwChanged(); },
  importFile: async () => {
    const f = await bb.pickHandwriting(), x = readFile(f);
    if (!x) { if (f) { $('hwStat').textContent = 'That file is not a handwriting export'; $('hwStat').hidden = false; } return false; }
    useHandwriting(x); hwChanged(); return true;
  },
  exportFile: () => bb.exportHandwriting(hwJSON()),
  fontFile: async () => { const { fontFile } = await import('./hand-font.js'); bb.exportFont(fontFile(G, penR)); },
});

// ---- the AI's tools: run on the tab the CLI turn belongs to, even when another tab is on screen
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
const fileErr = e => { throw new Error(/No folder is open/.test(e?.message) ? 'No work folder is open: ask the user to open the folder that holds the file (the folder button in Files)' : String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); };
const TOOLS = {
  doc_info: t => t.doc.info(),
  find_files: async (t, a) => { const files = await bb.findFiles(String(a.match ?? '')).catch(fileErr); return files.length ? { files } : { files, note: 'Nothing in the work folder matches; ask the user for the path' }; },
  read_file: (t, a) => bb.readFile(String(a.path ?? '')).catch(fileErr),
  page_text: (t, a) => pageText(t, a.page),
  page_image: (t, a) => pageImage(t, a.page),
  write_line: (t, a) => shown(t, a.page, t.doc.write(a, 'ai')),
  draw: (t, a) => shown(t, a.page, t.doc.draw(a, 'ai')),
  edit_line: (t, a) => { const { id, ...c } = a; return t.doc.edit(id, c, 'ai'); },
  delete_line: (t, a) => t.doc.remove(a.id),
};
bb.onTool(async (id, key, name, args) => {
  const t = tabOf(key);
  if (!t && maker.owns(key)) { try { bb.toolReply(id, { result: await maker.tool(key, name, args) }); } catch (e) { bb.toolReply(id, { error: e.message || String(e) }); } return; }
  if (!t) return bb.toolReply(id, { error: 'That document is no longer open' });
  try { bb.toolReply(id, { result: await TOOLS[name](t, args ?? {}) }); } catch (e) { bb.toolReply(id, { error: e.message || String(e) }); }
});
bb.onItem((key, item) => {
  const t = tabOf(key); if (!t) return maker.item(key, item);
  const c = t.turn; // the chat this turn was sent from (switching chats waits until it is done)
  if (item.kind === 'init') { if (c && item.session) { c.sid = item.session; c.engine = t.turnEngine; } }
  else if (item.kind !== 'wait') c?.log.push(item);
  if (item.kind === 'done') t.turn = null;
  save(t); t.chat.add(item);
});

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
$('save').onclick = async () => {
  const t = cur(); if (!t) return; const w = await bb.work();
  const how = await exportPop({ title: `Export ${esc(t.name)}`, n: t.pdf.numPages, at: viewer.currentPageNumber, folder: w ? esc(w.name) : null, pageList });
  if (!how) return;
  try { const at = await bb.savePdf(t.name, await outBytes(t, how.pages), !how.ask); if (at) toast(`Saved ${how.ask ? at.split(/[\\/]/).pop() : at}.`); } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
};

// right panel (chat, lines) width: drag the grip, remembered
$('grip').onpointerdown = e => {
  $('grip').setPointerCapture(e.pointerId);
  const move = ev => { const w = Math.min(Math.max(innerWidth - ev.clientX, 300), innerWidth * 0.5); document.body.style.setProperty('--chat', w + 'px'); localStorage.setItem('bb-chat', w); };
  $('grip').onpointermove = move; $('grip').onpointerup = () => { $('grip').onpointermove = null; };
};
if (localStorage.getItem('bb-chat')) document.body.style.setProperty('--chat', localStorage.getItem('bb-chat') + 'px');

// ---- AI engines: Claude Code, OpenCode, a Claude API key, a Gemini key, an OpenAI-style key. The picker lists what can run here.
let ocList = [];
async function refreshAI() {
  const a = await bb.ai(), L = [];
  if (a.claude) L.push(...[['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']].map(([m, n]) => ['claude:' + m, 'Claude Code · ' + n]));
  if (a.anthropic) L.push(...[['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-haiku-5-5', 'Haiku 5.5']].map(([m, n]) => ['anthropic:' + m, 'Claude API · ' + n + ' (beta)']));
  if (a.gemini) L.push(...a.geminiModels.map(([m, n]) => ['gemini:' + m, 'Gemini API · ' + n + ' (beta)']));
  if (a.openaiModels.length) L.push(...a.openaiModels.map(m => ['openai:' + m, 'API · ' + m + ' (beta)']));
  if (a.opencode) L.push(...ocList.map(m => ['opencode:' + m, 'OpenCode · ' + m.split('/').pop() + ' (beta)']));
  setEngines(L); return a;
}
$('aiBtn').onclick = () => openAiSettings();
// Settings: one page top to bottom, like the Coder site's (big title, section headings, outlined lists of rows)
function paintPrefs() {
  const { lang } = bbPrefs.now;
  $('langSel').value = lang; dropdown($('langSel'), 'globe').paint();
}
$('langSel').onchange = () => { bbPrefs.lang($('langSel').value); paintPrefs(); requestAnimationFrame(shapeSet); };
const shapeSet = () => shapeLines($('aiSet').querySelectorAll('.lead,.rnote,.sr .st p'));
// to = a section to show (rules), else the top
async function openAiSettings(to) {
  paintPrefs(); loadRules();
  const a = await refreshAI(), d = $('aiSet');
  $('kA').value = $('kG').value = $('kO').value = ''; delete $('kA').dataset.rm; delete $('kG').dataset.rm; delete $('kO').dataset.rm;
  $('kA').placeholder = a.anthropic ? 'Saved: type a new key to replace it' : 'sk-ant-…';
  $('kG').placeholder = a.gemini ? 'Saved: type a new key to replace it' : 'AIza…';
  $('kO').placeholder = a.openai ? 'Saved: type a new key to replace it' : 'sk-…, blank for Ollama';
  $('kBase').value = a.openaiBase; $('kM').value = a.openaiModels.join(', ');
  $('kCC').textContent = a.claude ? 'Found on this PC' : 'Not installed';
  $('kOC').textContent = a.opencode ? `Found on this PC · ${ocList.length} models` : 'Not installed';
  $('kMcp').value = await bb.mcpCommand(); $('kMcpCopy').innerHTML = icon('copy'); $('kMcpCopy').title = 'Copy';
  $('kErr').hidden = true; if (!d.open) d.showModal();
  shapeSet(); const m = d.querySelector('.setmain'); m.scrollTop = 0; if (to) { $('set-' + to)?.scrollIntoView({ block: 'start' }); if (to === 'rules') $('rulesT').focus(); }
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
$('kMcpCopy').onclick = async () => { await navigator.clipboard.writeText($('kMcp').value); $('kMcpCopy').innerHTML = icon('check'); $('kMcpCopy').title = 'Copied'; }; // the tick says it worked
$('aiSet').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { const i = $(b.dataset.rm); i.value = ''; i.dataset.rm = '1'; i.placeholder = 'Will be removed when you save'; } });
$('kGget').onclick = () => bb.geminiKeyPage();
$('kSave').onclick = async () => {
  const key = i => i.dataset.rm ? '' : i.value.trim() || undefined; // blank = keep the saved one
  try {
    await bb.setAi({ anthropicKey: key($('kA')), geminiKey: key($('kG')), openaiKey: key($('kO')), openaiBase: $('kBase').value.trim(), openaiModels: $('kM').value.split(',') });
    $('aiSet').close(); refreshAI();
  } catch (e) { $('kErr').textContent = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); $('kErr').hidden = false; }
};
// a new version finished downloading: restart now, or it installs by itself when Blackbird closes
bb.onUpdate(v => { $('updT').textContent = `Blackbird ${v} is ready`; $('upd').hidden = false; });
$('updGo').onclick = () => bb.installUpdate();
$('updLater').onclick = () => { $('upd').hidden = true; };
refreshAI(); bb.ocModels().then(l => { ocList = l; refreshAI(); });

useHandwriting(readFile(await bb.findHandwriting()));
show(-1);
await openFiles(await bb.initialFiles()); await restore(); if (!tabs.length) renderRecent(); renderTree();
window.__bb = { tabs, cur, outBytes: async () => [...await outBytes(cur())], tool: (name, args) => TOOLS[name](cur(), args), maker }; // for the end-to-end check
