// My handwriting, ported from Website - Coder/pdf.html: draw every letter (up to 4 versions), then whole words
// (word boxes), and drag join points. Strokes are in cell units (0..1 of the card height), the same as the web tool,
// so its export files work in both places.
import { SETS, CORE, GUIDES, thin, isMark, anchors } from './hand.js';
import { SENTENCES, UNITS, suggestWords } from './hand-words.js';
import { icon, ask } from './ui.js';

const VARS = 4, BOX = 110, PENPX = 120; // versions per letter; word box height in px; card size the pen slider's px refer to
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const label = c => isMark(c) ? '◌' + c : c;
const boxW = u => Math.max(1, 0.5 * [...u].length); // word box width in box heights
// each word comes twice in SENTENCES; a box's version = how often the word came before it
const wVer = SENTENCES.map((r, i) => r.map(u => SENTENCES.slice(0, i).flat().filter(x => x === u).length));

// side = left-pane controls, main = the drawing area. G is the shared glyph map (edited in place).
// pen() / setPen(r) = pen width as a share of the cell; changed() after every edit; joinOn() = connectors are on.
// texts() = every line of text on the open PDFs, for the From-your-PDFs row
export function createHandEditor(side, main, { G, pen, setPen, changed, joinOn, importFile, exportFile, texts }) {
  let set = 0, filter = 'all', words = false, pts = false, wAt = 0, cellPx = 96, active = null, last = null, penSeen = false;
  const gVar = {};
  const drawn = () => [...CORE].filter(c => G[c]?.length).length;
  const ready = () => drawn() === CORE.length;
  const vi = c => Math.min(gVar[c] || 0, G[c]?.length || 0);
  const boxV = (u, v) => Math.min(v, G[u]?.length || 0); // ponytail: a box drawn before an earlier version saves as the next free one

  side.innerHTML = `<div class="hside">
    <div class="stat"><p class="big" id="hCount"></p><span class="pct" id="hPct"></span></div><div class="meter"><i id="hMeter"></i></div>
    <div class="seg"><button class="on" data-m="letters">${icon('pen')}Letters</button><button data-m="words">${icon('words')}Words</button></div>
    <p class="note2" id="hLock">Draw every letter to unlock Words.</p>
    <div class="sec" id="hSetsH"><span class="lbl">Sets</span></div>
    <div id="hSets"></div>
    <div class="sec"><span class="lbl">Pen</span></div>
    <div class="group">
      <label class="field"><span class="lbl">Width</span><input type="range" id="hPen" min="1" max="10" step="0.1" aria-label="Pen width"><input class="val" type="number" id="hPenV" min="1" max="10" step="0.1" aria-label="Pen width in px" title="Pen width (px)"></label>
      <button class="toggle" id="hPts" aria-pressed="false" title="Show where each letter's link starts and ends, and drag them">${icon('link')}<span>Join points</span><i class="sw"></i></button>
    </div>
    <div class="sec"><span class="lbl">File</span></div>
    <div class="row"><button class="btn grow" id="hImp">${icon('open')}Import</button><button class="btn grow" id="hExp">${icon('export')}Export</button></div>
    <p class="note2">Same file as the web tool.</p>
    <button class="btn danger ghost" id="hClear">${icon('trash')}Clear all handwriting</button></div>`;
  main.innerHTML = `<div class="gbar" id="hBar"><b id="hSetT"></b><span class="lbl" id="hSetN"></span><span class="grow"></span><div class="seg" id="hFilt"><button data-f="all">All</button><button data-f="todo">To draw</button><button data-f="done">Drawn</button></div></div><div id="hGrid"></div><div id="hWords" hidden><div class="bar"><button class="btn sq" id="wPrev" aria-label="Previous row">${icon('prev')}</button><span class="lbl" id="wInfo"></span><button class="btn sq" id="wNext" aria-label="Next row">${icon('next')}</button><span class="grow"></span><span class="lbl" id="wDone"></span></div><div id="wRow"></div></div>`;
  const $ = id => side.querySelector('#' + id) || main.querySelector('#' + id);

  // ---- letters
  const setsHTML = () => SETS.map(([t], i) => `<button class="${i === set ? 'on' : ''}${[...SETS[i][1]].every(c => G[c]?.length) ? ' done' : ''}" data-i="${i}"><span>${t}</span>${[...SETS[i][1]].every(c => G[c]?.length) ? icon('check') : `<small>${[...SETS[i][1]].filter(c => G[c]?.length).length}/${[...SETS[i][1]].length}</small>`}</button>`).join('');
  const varsHTML = c => {
    const n = G[c]?.length || 0, on = vi(c);
    const b = [...Array(n).keys()].map(i => `<button class="${i === on ? 'on' : ''}" data-v="${i}">${i + 1}</button>`);
    if (on === n) b.push(`<button class="on" data-v="${n}">${n + 1}</button>`);
    else if (n && n < VARS) b.push(`<button data-v="${n}" title="Draw another version">+</button>`);
    return b.length > 1 || on ? b.join('') : '';
  };
  function render() {
    count();
    $('hClear').disabled = !Object.keys(G).length;
    side.querySelectorAll('[data-m]').forEach(b => { b.classList.toggle('on', (b.dataset.m === 'words') === words); b.disabled = b.dataset.m === 'words' && !ready(); });
    $('hSets').hidden = $('hSetsH').hidden = $('hBar').hidden = words; $('hLock').hidden = ready(); $('hGrid').hidden = words; $('hWords').hidden = !words;
    $('hPen').value = (pen() * PENPX).toFixed(1); if (document.activeElement !== $('hPenV')) $('hPenV').value = (pen() * PENPX).toFixed(1);
    $('hGrid').classList.toggle('big', filter === 'todo'); // To draw: a few big cards per row, room for detail
    $('hPts').classList.toggle('on', pts);
    $('hSetT').textContent = SETS[set][0]; setN();
    if (words) { if (wAt < 0) mine = suggestWords(texts(), G); return renderWords(); }
    $('hSets').innerHTML = setsHTML();
    for (const b of $('hFilt').children) b.classList.toggle('on', b.dataset.f === filter);
    const chars = [...SETS[set][1]].filter(c => filter === 'all' || (filter === 'done') === !!G[c]?.length);
    $('hGrid').innerHTML = chars.map(c => `<div class="gcard" data-ch="${esc(c)}"><div class="row"><span>${esc(label(c))}</span><span class="grow"></span><i class="st${G[c]?.length ? ' done' : ''}"></i></div>
      <canvas aria-label="Draw ${esc(c)}"></canvas><div class="row"><span class="vars">${varsHTML(c)}</span><span class="grow"></span><button class="btn ghost sm sq gr" title="Clear this version" aria-label="Clear this version">${icon('reset')}</button></div></div>`).join('') || '<div class="emptybox sm"><p>Nothing here</p></div>';
    cellPx = $('hGrid').querySelector('canvas')?.clientWidth || cellPx;
    for (const card of $('hGrid').querySelectorAll('.gcard')) paintCard(card);
  }
  const guides = (x, W, H) => {
    for (const [k, y] of Object.entries(GUIDES)) {
      x.strokeStyle = k === 'base' ? '#3a3f45' : '#2a2e33'; x.lineWidth = 1; x.setLineDash(k === 'base' ? [] : [3, 3]);
      x.beginPath(); x.moveTo(0, Math.round(y * H) + .5); x.lineTo(W, Math.round(y * H) + .5); x.stroke();
    }
    x.setLineDash([]);
  };
  const ink = (x, strokes) => {
    x.strokeStyle = '#f2f2f2'; x.lineWidth = pen(); x.lineCap = x.lineJoin = 'round';
    for (const s of strokes) { x.beginPath(); x.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) x.lineTo(s[i], s[i + 1]); if (s.length === 2) x.lineTo(s[0] + 0.001, s[1]); x.stroke(); }
  };
  const showJoin = c => pts && joinOn() && !isMark(c) && /[A-Za-z\u0E01-\u0E5B]/.test(c);
  // guides, a faint reference letter, then the strokes; marks are drawn over a ghost ก so they land where they sit on a consonant
  function paintCard(card, live) {
    const c = card.dataset.ch, cv = card.querySelector('canvas'), S = cellPx, dpr = devicePixelRatio || 1, x = cv.getContext('2d');
    if (cv.width !== Math.round(S * dpr)) cv.width = cv.height = Math.round(S * dpr);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, S, S); guides(x, S, S);
    x.font = `${0.42 * S}px "LINE Seed"`; x.fillStyle = '#1e2226';
    const bw = x.measureText(isMark(c) ? 'ก' : c).width, left = (S - bw) / 2;
    x.fillText(isMark(c) ? 'ก' + c : c, left, GUIDES.base * S);
    card.ghostR = (left + bw) / S;
    x.setTransform(dpr * S, 0, 0, dpr * S, 0, 0);
    ink(x, [...(G[c]?.[vi(c)]?.s || []), ...(live ? [live] : [])]);
    const a = showJoin(c) && !live && G[c]?.[vi(c)] && anchors(G[c][vi(c)]);
    if (a) { x.lineWidth = 1.5 / S; x.strokeStyle = x.fillStyle = '#e5402f'; const q = 0.035; x.strokeRect(a[0] - q / 2, a[1] - q / 2, q, q); x.fillRect(a[2] - q / 2, a[3] - q / 2, q, q); }
  }
  const point = (cv, e, h) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / (h ? r.height : r.width), (e.clientY - r.top) / r.height]; };
  const cardRow = card => { const c = card.dataset.ch; card.querySelector('.vars').innerHTML = varsHTML(c); card.querySelector('.st').classList.toggle('done', !!G[c]?.length); };
  const count = () => { $('hCount').innerHTML = `${drawn()}<small> / ${CORE.length} letters</small>`; $('hMeter').style.width = $('hPct').textContent = Math.floor(100 * drawn() / CORE.length) + '%'; };
  const edited = () => { changed(); count(); $('hClear').disabled = !Object.keys(G).length; if (!words) { $('hSets').innerHTML = setsHTML(); setN(); } };
  const setN = () => { $('hSetN').textContent = `${[...SETS[set][1]].filter(c => G[c]?.length).length} / ${[...SETS[set][1]].length}`; };

  // ---- one pointer handler for cards and word boxes
  main.addEventListener('pointerdown', e => {
    const cv = e.target.closest('canvas'); if (!cv) return;
    if (e.pointerType === 'pen') penSeen = true;
    else if (e.pointerType === 'touch' && penSeen) return; // palm rejection once a stylus has been used
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const card = cv.closest('.gcard'), box = cv.closest('.wbox');
    if (card) {
      const c = card.dataset.ch, v = G[c]?.[vi(c)], p = point(cv, e);
      const a = showJoin(c) && v && anchors(v), end = a ? [0, 2].find(j => Math.hypot(p[0] - a[j], p[1] - a[j + 1]) < 0.04) : undefined;
      if (end !== undefined) { v.a = [...a]; active = { card, cv, drag: end, c }; return; }
      if (pts) return; // editing join points: no drawing
      active = { card, cv, s: p };
      paintCard(card, active.s);
    } else if (box) { active = { box, cv, s: point(cv, e, true) }; paintBox(box, active.s); }
  });
  main.addEventListener('pointermove', e => {
    if (!active || !active.cv.hasPointerCapture(e.pointerId)) return;
    if (active.drag !== undefined) {
      const [px, py] = point(active.cv, e), v = G[active.c][vi(active.c)];
      v.a[active.drag] = +Math.min(1, Math.max(0, px)).toFixed(4); v.a[active.drag + 1] = +Math.min(1, Math.max(0, py)).toFixed(4);
      return paintCard(active.card);
    }
    for (const ev of e.getCoalescedEvents?.() || [e]) active.s.push(...point(active.cv, ev, !!active.box));
    active.card ? paintCard(active.card, active.s) : paintBox(active.box, active.s);
  });
  const end = () => {
    if (!active) return;
    const a = active; active = null;
    if (a.drag !== undefined) return edited();
    if (a.card) {
      const c = a.card.dataset.ch, list = (G[c] ||= []), i = vi(c), v = (list[i] ||= { s: [] });
      v.s.push(thin(a.s)); if (isMark(c)) v.r = +a.card.ghostR.toFixed(4);
      last = [c, i]; cardRow(a.card); paintCard(a.card);
      const was = ready(); edited(); if (!was && ready()) render(); // Words just unlocked
    } else {
      const i = +a.box.dataset.i, u = rowU()[i], list = (G[u] ||= []), v = boxV(u, rowV(i));
      (list[v] ||= { s: [] }).s.push(thin(a.s)); last = [u, v]; paintBox(a.box); edited(); doneLabel();
    }
  };
  main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
  main.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; render(); return; }
    const card = e.target.closest('.gcard'), box = e.target.closest('.wbox');
    if (card) {
      const c = card.dataset.ch, vb = e.target.closest('.vars button');
      if (vb) { gVar[c] = +vb.dataset.v; cardRow(card); paintCard(card); return; }
      if (!e.target.closest('.gr')) return;
      const i = vi(c); G[c]?.splice(i, 1); if (!G[c]?.length) delete G[c];
      gVar[c] = Math.max(0, i - 1); cardRow(card); paintCard(card); edited();
    } else if (box && e.target.closest('.gr')) {
      const i = +box.dataset.i, u = rowU()[i], v = boxV(u, rowV(i));
      if (G[u]?.[v]) { G[u].splice(v, 1); if (!G[u].length) delete G[u]; edited(); renderWords(); }
    }
  });
  // Ctrl+Z: undo the last stroke drawn
  addEventListener('keydown', e => {
    if (main.hidden || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || !last || !G[last[0]]?.[last[1]]) return;
    e.preventDefault();
    const [c, i] = last, list = G[c];
    list[i].s.pop(); if (!list[i].s.length) { list.splice(i, 1); gVar[c] = Math.max(0, i - 1); if (!list.length) delete G[c]; }
    edited(); render();
  });

  // ---- words: one row of boxes at a time. Row -1 = From your PDFs, picked when you go to it and fixed while it is on screen
  let mine = [];
  const rowU = () => wAt < 0 ? mine : SENTENCES[wAt];
  const rowV = i => wAt < 0 ? 0 : wVer[wAt][i];
  const doneLabel = () => { $('wDone').textContent = `${UNITS.filter(u => G[u]?.length).length} / ${UNITS.length} words`; };
  function renderWords() {
    $('wRow').innerHTML = rowU().map((u, i) => `<div class="wbox" data-i="${i}"><canvas style="width:${Math.round(BOX * boxW(u))}px;height:${BOX}px" aria-label="Write ${esc(u)}"></canvas>
      <div class="row"><span>${esc(u)}</span><span class="grow"></span><button class="btn ghost sm sq gr" title="Clear this box" aria-label="Clear this box">${icon('reset')}</button></div></div>`).join('')
      || '<div class="emptybox sm"><p>Nothing to suggest yet. Open a PDF that has lines on it, or you have drawn every word it uses.</p></div>';
    $('wInfo').textContent = wAt < 0 ? 'From your PDFs: the words you use most' : `Row ${wAt + 1} / ${SENTENCES.length}`;
    $('wPrev').disabled = wAt < 0; $('wNext').disabled = wAt === SENTENCES.length - 1; doneLabel();
    for (const b of $('wRow').children) paintBox(b);
  }
  function paintBox(box, live) {
    const i = +box.dataset.i, u = rowU()[i], cv = box.querySelector('canvas'), H = BOX, W = H * boxW(u), dpr = devicePixelRatio || 1, x = cv.getContext('2d');
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); guides(x, W, H);
    x.font = `${0.42 * H}px "LINE Seed"`; x.fillStyle = '#1e2226'; x.fillText(u, 0.1 * H, GUIDES.base * H);
    x.setTransform(dpr * H, 0, 0, dpr * H, 0, 0);
    ink(x, [...(G[u]?.[boxV(u, rowV(i))]?.s || []), ...(live ? [live] : [])]);
  }
  const go = d => { wAt = Math.max(-1, Math.min(SENTENCES.length - 1, wAt + d)); localStorage.setItem('bb-wat', wAt); if (wAt < 0) mine = suggestWords(texts(), G); renderWords(); };
  wAt = localStorage.getItem('bb-wat') === null ? -1 : Math.max(-1, Math.min(+localStorage.getItem('bb-wat') || 0, SENTENCES.length - 1));

  // ---- side controls
  side.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) { words = b.dataset.m === 'words' && ready(); render(); }
    else if (b.dataset.i) { set = +b.dataset.i; filter = 'all'; render(); main.scrollTop = 0; }
    else if (b.id === 'hPts') { pts = !pts; b.setAttribute('aria-pressed', pts); render(); }
    else if (b.id === 'hImp') { if (await importFile()) render(); }
    else if (b.id === 'hExp') exportFile();
    else if (b.id === 'hClear') {
      if (!await ask({ title: 'Clear all handwriting', text: 'Every letter and word you drew will be erased. This can\'t be undone, so export first if you want a copy.', ok: 'Erase everything', danger: true })) return;
      for (const k of Object.keys(G)) delete G[k];
      edited(); render();
    }
  });
  $('hPen').oninput = e => { setPen(+e.target.value / PENPX); render(); changed(); };
  $('hPenV').onchange = e => { // typed width, pulled inside the slider's range
    const v = parseFloat(e.target.value); if (!Number.isFinite(v)) { e.target.value = (pen() * PENPX).toFixed(1); return; }
    $('hPen').value = Math.min(10, Math.max(1, v)); setPen(+$('hPen').value / PENPX); e.target.value = (+$('hPen').value).toFixed(1); render(); changed();
  };
  $('wPrev').onclick = () => go(-1); $('wNext').onclick = () => go(1);
  new ResizeObserver(() => { const w = $('hGrid').querySelector('canvas')?.clientWidth; if (!main.hidden && !words && w && w !== cellPx) render(); }).observe(main);

  return { render, ready };
}
