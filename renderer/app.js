// Blackbird page: PDF tabs, the handwritten lines on them, the AI's document tools, and Save.
// Lines change only through each tab's doc (src/doc.js), so the AI's writes and the user's drags never clash.
import { layout, pathD, readExport, fixThai, CELL } from './hand.js';
import { createDoc } from '../src/doc.js';
import { createChat } from './chat.js';

const PDFJS = '../node_modules/pdfjs-dist/';
const pdfjsLib = await import(PDFJS + 'build/pdf.mjs');
globalThis.pdfjsLib = pdfjsLib; // pdf_viewer.mjs reads the lib from here
pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.mjs';
const { PDFViewer, PDFLinkService, EventBus } = await import(PDFJS + 'web/pdf_viewer.mjs');
const LOAD = { cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' };

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---- handwriting: from the pdf.html export file
let G = {}, penR = 3.2 / 96;
const joinV = () => localStorage.getItem('bb-join') || 'en';
function useHandwriting(found) {
  const x = found && (() => { try { return readExport(JSON.parse(found.text)); } catch { return null; } })();
  G = x?.glyphs || {}; if (x?.pen) penR = x.pen;
  const keys = Object.keys(G), letters = keys.filter(k => [...k].length === 1).length;
  $('hwStat').textContent = x ? `${letters} letters, ${keys.length - letters} words` : found ? 'That file is not a handwriting export' : 'No handwriting file';
  $('hwStat').classList.toggle('bad', !x);
  $('hwStat').title = found?.path || 'In the PDF tool, open My handwriting and press Export';
  paintAll();
}
$('hw').onclick = async () => { const f = await bb.pickHandwriting(); if (f) useHandwriting(f); };
$('join').value = joinV();
$('join').onchange = e => { localStorage.setItem('bb-join', e.target.value); paintAll(); };

// ---- viewer: one pdf.js viewer, the active tab's PDF in it
const bus = new EventBus(), link = new PDFLinkService({ eventBus: bus });
const vc = $('vc'), viewer = new PDFViewer({ container: vc, viewer: $('viewer'), eventBus: bus, linkService: link });
link.setViewer(viewer);
bus.on('pagesinit', () => { viewer.currentScaleValue = 'page-width'; });
bus.on('pagerendered', e => paintLayer(e.pageNumber));
new ResizeObserver(() => { if (cur()) viewer.currentScaleValue = viewer.currentScaleValue; }).observe(vc);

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
    const t = { ...f, pdf, session: st.session, fresh: new Set() };
    t.doc = createDoc({ pages, lines: st.lines, glyphs: G, layoutFn: (text, g, o) => layout(text, G, { ...o, join: joinV() }) });
    t.doc.onChange(() => { save(t); if (t === cur()) paintAll(); });
    t.chat = createChat($('chat'), {
      send: (text, opts) => bb.send(t.key, text, { ...opts, session: t.session }),
      stop: () => bb.stop(t.key),
    });
    tabs.push(t); show(tabs.length - 1);
  }
}
let saveT = new Map();
const save = t => { clearTimeout(saveT.get(t)); saveT.set(t, setTimeout(() => bb.saveState(t.key, { lines: t.doc.lines, session: t.session }), 300)); };
function show(i) {
  active = i; sel = null;
  const t = cur();
  $('empty').hidden = !!t; $('save').disabled = !t;
  viewer.setDocument(t?.pdf ?? null); link.setDocument(t?.pdf ?? null, null);
  for (const x of tabs) x.chat.el.hidden = x !== t;
  renderTabs();
}
function close(i) {
  const t = tabs[i]; bb.stop(t.key); t.chat.el.remove(); t.pdf.destroy();
  tabs.splice(i, 1);
  show(Math.min(active === i ? i : active > i ? active - 1 : active, tabs.length - 1));
}
function renderTabs() {
  $('tabs').innerHTML = tabs.map((t, i) => `<div class="tab${i === active ? ' on' : ''}" data-i="${i}" title="${esc(t.name)}"><span>${esc(t.name)}</span><button aria-label="Close ${esc(t.name)}">×</button></div>`).join('');
}
$('tabs').onclick = e => { const tab = e.target.closest('.tab'); if (!tab) return; e.target.closest('button') ? close(+tab.dataset.i) : show(+tab.dataset.i); };
$('open').onclick = $('open2').onclick = async () => openFiles(await bb.openPdf());

// ---- lines on the pages (same drawing as pdf.html)
let sel = null, drag = null;
const calc = v => `calc(var(--scale-factor)*${v}px)`;
const sfOf = div => parseFloat(getComputedStyle(div).getPropertyValue('--scale-factor')) || 1;
function render(n) {
  const r = layout(n.text, G, { size: n.size, width: n.w, join: joinV() });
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
    el.className = 'note' + (n.id === sel ? ' sel' : '') + (t.fresh.has(n.id) ? ' new' : ''); el.dataset.id = n.id;
    paintNote(el, n); return el;
  }));
  t.fresh.clear();
}
const paintAll = () => { if (cur()) for (let i = 1; i <= cur().pdf.numPages; i++) paintLayer(i); };
const lineOf = id => cur()?.doc.lines.find(l => l.id === id);
function select(id) { sel = id; document.querySelectorAll('.note').forEach(x => x.classList.toggle('sel', x.dataset.id === sel)); }

// move, change width (text re-wraps), or scale from the corner; the doc gets one edit when the drag ends
vc.addEventListener('pointerdown', e => {
  const el = e.target.closest('.note');
  if (!el) return select(null);
  e.preventDefault(); select(el.dataset.id);
  const n = lineOf(sel), mode = e.target.classList.contains('hc') ? 'scale' : e.target.classList.contains('hr') ? 'width' : 'move';
  drag = { el, mode, x: e.clientX, y: e.clientY, s: { ...n, h: el.offsetHeight / sfOf(el.closest('.page')) }, n: { ...n }, sf: sfOf(el.closest('.page')) };
});
addEventListener('pointermove', e => {
  if (!drag) return;
  const { s, n, mode } = drag, dx = (e.clientX - drag.x) / drag.sf, dy = (e.clientY - drag.y) / drag.sf;
  if (mode === 'move') { n.x = s.x + dx; n.y = s.y + dy; }
  else if (mode === 'width') n.w = Math.max(n.size * CELL * 0.4, s.w + dx);
  else { const k = 1 + (dx * s.w + dy * s.h) / (s.w * s.w + s.h * s.h); if (Number.isFinite(k)) { n.size = Math.min(120, Math.max(6, s.size * k)); n.w = s.w * n.size / s.size; } }
  paintNote(drag.el, n);
});
addEventListener('pointerup', () => {
  if (!drag) return;
  const { n } = drag, pg = cur().doc.info().pages[n.page - 1]; drag = null;
  try { cur().doc.edit(n.id, { x: Math.min(Math.max(0, n.x), pg.w), y: Math.min(Math.max(0, n.y), pg.h), w: n.w, size: n.size }); } catch { paintAll(); }
});
vc.addEventListener('dblclick', e => { const el = e.target.closest('.note'); if (el) editLine(el.dataset.id); });
addEventListener('keydown', e => {
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !e.target.closest('textarea,input')) { cur().doc.remove(sel); sel = null; }
});
function editLine(id) {
  const n = lineOf(id); if (!n) return;
  const d = $('ed'); $('edText').value = n.text; d.returnValue = ''; d.showModal(); $('edText').select();
  d.addEventListener('close', () => {
    if (d.returnValue === 'del') cur().doc.remove(id);
    else if (d.returnValue === 'ok' && $('edText').value.trim()) cur().doc.edit(id, { text: $('edText').value });
  }, { once: true });
}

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
const TOOLS = {
  doc_info: t => t.doc.info(),
  page_text: (t, a) => pageText(t, a.page),
  page_image: (t, a) => pageImage(t, a.page),
  write_line: (t, a) => { const r = t.doc.write(a); t.fresh.add(r.id); if (t === cur()) { viewer.currentPageNumber = a.page; paintLayer(a.page); } return r; },
  edit_line: (t, a) => { const { id, ...c } = a; return t.doc.edit(id, c); },
  delete_line: (t, a) => t.doc.remove(a.id),
};
bb.onTool(async (id, key, name, args) => {
  const t = tabOf(key);
  if (!t) return bb.toolReply(id, { error: 'That document is no longer open' });
  try { bb.toolReply(id, { result: await TOOLS[name](t, args ?? {}) }); } catch (e) { bb.toolReply(id, { error: e.message || String(e) }); }
});
bb.onItem((key, item) => {
  const t = tabOf(key); if (!t) return;
  if (item.kind === 'init' && item.session) { t.session = item.session; save(t); }
  t.chat.add(item);
});

// ---- save: the original PDF plus every line drawn in as vector strokes (same as pdf.html)
async function outBytes(t) {
  const { PDFDocument, rgb, LineCapStyle } = await import('../node_modules/pdf-lib/dist/pdf-lib.esm.min.js');
  const out = await PDFDocument.load(t.bytes, { ignoreEncryption: true }), pages = out.getPages();
  for (const n of t.doc.lines) {
    const { strokes } = layout(n.text, G, { size: n.size, width: n.w, join: joinV() });
    if (!strokes.length) continue;
    const vp = (await t.pdf.getPage(n.page)).getViewport({ scale: 1 });
    const d = strokes.map(s => pathD(s, (x, y) => { const [px, py] = vp.convertToPdfPoint(n.x + x, n.y + y); return [px, -py]; })).join('');
    const [r, g, b] = [1, 3, 5].map(i => parseInt(n.color.slice(i, i + 2), 16) / 255);
    pages[n.page - 1].drawSvgPath(d, { x: 0, y: 0, borderColor: rgb(r, g, b), borderWidth: n.size * penR * CELL, borderLineCap: LineCapStyle.Round });
  }
  return out.save();
}
$('save').onclick = async () => { const t = cur(); if (t) await bb.savePdf(t.name, await outBytes(t)); };

// chat pane width: drag the grip, remembered
$('grip').onpointerdown = e => {
  $('grip').setPointerCapture(e.pointerId);
  const move = ev => { const w = Math.min(Math.max(ev.clientX, 280), innerWidth * 0.6); document.body.style.setProperty('--chat', w + 'px'); localStorage.setItem('bb-chat', w); };
  $('grip').onpointermove = move; $('grip').onpointerup = () => { $('grip').onpointermove = null; };
};
if (localStorage.getItem('bb-chat')) document.body.style.setProperty('--chat', localStorage.getItem('bb-chat') + 'px');

useHandwriting(await bb.findHandwriting());
show(-1);
openFiles(await bb.initialFiles());
window.__bb = { tabs, cur, outBytes: async () => [...await outBytes(cur())], tool: (name, args) => TOOLS[name](cur(), args) }; // for the end-to-end check
