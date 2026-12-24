// My handwriting, ported from Website - Coder/pdf.html: draw every letter (up to 4 versions) and drag join points. Strokes are in cell units (0..1 of the card height), the same as the web tool,
// so its export files work in both places.
import { SETS, GUIDES, CELL, STYLE_RANGE, thin, isMark, anchors, layout, pathD } from './hand.js';
import { icon, ask } from './ui.js';

const VARS = 4, PENPX = 120; // versions per letter; card size the pen slider's px refer to
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const label = c => isMark(c) ? '◌' + c : c;

// side = left-pane controls, main = the drawing area. G is the shared glyph map (edited in place).
// pen() / setPen(r) = pen width as a share of the cell; changed() after every edit.
// the hand's style sliders: key, label, step, how the value reads, what it does
const STYLES = [['slant', 'Slant', 1, v => v + '°', 'Lean every letter: right is +, left is -'], ['messy', 'Messy', 0.1, v => v.toFixed(1) + '×', 'How much each letter wobbles: 0 looks stamped'],
  ['word', 'Words', 0.1, v => v.toFixed(1) + '×', 'Space between words']];
const TRY = 26; // preview text size, px

// join() = connectors none / en / all; style() / setStyle(s) = slant, messiness, word gap; fontFile() = save it as a .ttf
export function createHandEditor(side, main, { G, pen, setPen, changed, join, importFile, exportFile, fontFile, style, setStyle }) {
  const joinOn = () => join() !== 'none';
  let set = 0, filter = 'all', pts = false, cellPx = 96, active = null, last = null, penSeen = false;
  const gVar = {};
  const vi = c => Math.min(gVar[c] || 0, G[c]?.length || 0);

  // plain: the sets (each with its count), the pen, then file actions; no boxes or rules
  side.innerHTML = `<div class="hside">
    <span class="hl">Sets</span>
    <div id="hSets"></div>
    <span class="hl">Pen</span>
    <label class="field"><span>Width</span><input type="range" id="hPen" min="1" max="10" step="0.1" aria-label="Pen width"><input class="val" type="number" id="hPenV" min="1" max="10" step="0.1" aria-label="Pen width in px" title="Pen width (px)"></label>
    <button class="toggle" id="hPts" aria-pressed="false" title="Show where each letter's link starts and ends, and drag them"><span>Join points</span><i class="sw"></i></button>
    <span class="hl">Style</span>
    ${STYLES.map(([k, t, st, , tip]) => `<label class="field" title="${tip}"><span>${t}</span><input type="range" data-st="${k}" min="${STYLE_RANGE[k][0]}" max="${STYLE_RANGE[k][1]}" step="${st}" aria-label="${t}"><output data-sv="${k}"></output></label>`).join('')}
    <button class="btn wide" id="hTtf" title="Your handwriting as a font file: install it and type with it in Word, Canva or anywhere">${icon('export')}Save as font (.ttf)</button>
    <div class="hfoot"><button class="btn" id="hImp" title="Load a handwriting file (also the web tool's)">${icon('open')}Import</button><button class="btn" id="hExp" title="Save your handwriting to a file">${icon('export')}Export</button><span class="grow"></span><button class="btn danger" id="hClear" title="Clear all handwriting">${icon('trash')}Clear</button></div></div>`;
  main.innerHTML = `<div class="try"><input id="hTry" value="Hello, สวัสดีครับ 12 × 8 = 96" spellcheck="false" aria-label="Type to try your handwriting" placeholder="Type to try your handwriting"><div id="hTryOut" aria-hidden="true"></div><p class="tmiss" id="hTryM" hidden></p></div><div class="gbar" id="hBar"><b id="hSetT"></b><span class="lbl" id="hSetN"></span><span class="grow"></span><div class="seg" id="hFilt"><button data-f="all">All</button><button data-f="todo">To draw</button><button data-f="done">Drawn</button></div></div><div id="hGrid"></div>`;
  const $ = id => side.querySelector('#' + id) || main.querySelector('#' + id);

  // ---- letters
  const setsHTML = () => SETS.map(([t], i) => `<button class="${i === set ? 'on' : ''}${[...SETS[i][1]].every(c => G[c]?.length) ? ' done' : ''}" data-i="${i}"><span>${t}</span><small>${[...SETS[i][1]].filter(c => G[c]?.length).length}/${[...SETS[i][1]].length}</small></button>`).join('');
  const varsHTML = c => {
    const n = G[c]?.length || 0, on = vi(c);
    const b = [...Array(n).keys()].map(i => `<button class="${i === on ? 'on' : ''}" data-v="${i}">${i + 1}</button>`);
    if (on === n) b.push(`<button class="on" data-v="${n}">${n + 1}</button>`);
    else if (n && n < VARS) b.push(`<button data-v="${n}" title="Draw another version">+</button>`);
    return b.length > 1 || on ? b.join('') : '';
  };
  // Try it: the typed line in this hand, through the same engine Blackbird writes with
  function preview() {
    const box = $('hTryOut'), w = box.clientWidth || 600, text = $('hTry').value, h = TRY * 1.6;
    const r = layout(text, G, { size: TRY, width: w, join: join(), style: style() }), H = Math.max(h, r.height);
    box.innerHTML = `<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}"><g fill="none" stroke="#f2f2f2" stroke-width="${(pen() * TRY * CELL).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${r.strokes.map(s => `<path d="${pathD(s)}"/>`).join('')}</g></svg>`;
    const m = $('hTryM'); m.hidden = !r.missing.length; m.textContent = r.missing.length ? 'Not drawn yet: ' + r.missing.join(' ') : '';
  }
  const showStyle = () => { const st = style(); for (const [k, , , f] of STYLES) { side.querySelector(`[data-st="${k}"]`).value = st[k]; side.querySelector(`[data-sv="${k}"]`).textContent = f(st[k]); } };
  function render() {
    $('hClear').disabled = $('hTtf').disabled = !Object.keys(G).length;
    showStyle(); preview();
    $('hPen').value = (pen() * PENPX).toFixed(1); if (document.activeElement !== $('hPenV')) $('hPenV').value = (pen() * PENPX).toFixed(1);
    $('hGrid').classList.toggle('big', filter === 'todo'); // To draw: a few big cards per row, room for detail
    $('hPts').classList.toggle('on', pts);
    $('hSetT').textContent = SETS[set][0]; setN();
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
  const edited = () => { changed(); $('hClear').disabled = $('hTtf').disabled = !Object.keys(G).length; $('hSets').innerHTML = setsHTML(); setN(); preview(); };
  const setN = () => { $('hSetN').textContent = `${[...SETS[set][1]].filter(c => G[c]?.length).length} / ${[...SETS[set][1]].length}`; };

  // ---- drawing on a card
  main.addEventListener('pointerdown', e => {
    const cv = e.target.closest('canvas'); if (!cv) return;
    if (e.pointerType === 'pen') penSeen = true;
    else if (e.pointerType === 'touch' && penSeen) return; // palm rejection once a stylus has been used
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const card = cv.closest('.gcard');
    if (card) {
      const c = card.dataset.ch, v = G[c]?.[vi(c)], p = point(cv, e);
      const a = showJoin(c) && v && anchors(v), end = a ? [0, 2].find(j => Math.hypot(p[0] - a[j], p[1] - a[j + 1]) < 0.04) : undefined;
      if (end !== undefined) { v.a = [...a]; active = { card, cv, drag: end, c }; return; }
      if (pts) return; // editing join points: no drawing
      active = { card, cv, s: p };
      paintCard(card, active.s);
    }
  });
  main.addEventListener('pointermove', e => {
    if (!active || !active.cv.hasPointerCapture(e.pointerId)) return;
    if (active.drag !== undefined) {
      const [px, py] = point(active.cv, e), v = G[active.c][vi(active.c)];
      v.a[active.drag] = +Math.min(1, Math.max(0, px)).toFixed(4); v.a[active.drag + 1] = +Math.min(1, Math.max(0, py)).toFixed(4);
      return paintCard(active.card);
    }
    for (const ev of e.getCoalescedEvents?.() || [e]) active.s.push(...point(active.cv, ev));
    paintCard(active.card, active.s);
  });
  const end = () => {
    if (!active) return;
    const a = active; active = null;
    if (a.drag !== undefined) return edited();
    if (a.card) {
      const c = a.card.dataset.ch, list = (G[c] ||= []), i = vi(c), v = (list[i] ||= { s: [] });
      v.s.push(thin(a.s)); if (isMark(c)) v.r = +a.card.ghostR.toFixed(4);
      last = [c, i]; cardRow(a.card); paintCard(a.card); edited();
    }
  };
  main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
  main.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; render(); return; }
    const card = e.target.closest('.gcard');
    if (card) {
      const c = card.dataset.ch, vb = e.target.closest('.vars button');
      if (vb) { gVar[c] = +vb.dataset.v; cardRow(card); paintCard(card); return; }
      if (!e.target.closest('.gr')) return;
      const i = vi(c); G[c]?.splice(i, 1); if (!G[c]?.length) delete G[c];
      gVar[c] = Math.max(0, i - 1); cardRow(card); paintCard(card); edited();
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

  // ---- side controls
  side.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.i) { set = +b.dataset.i; filter = 'all'; render(); main.scrollTop = 0; }
    else if (b.id === 'hPts') { pts = !pts; b.setAttribute('aria-pressed', pts); render(); }
    else if (b.id === 'hImp') { if (await importFile()) render(); }
    else if (b.id === 'hExp') exportFile();
    else if (b.id === 'hTtf') fontFile();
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
  side.addEventListener('input', e => { const k = e.target.dataset.st; if (!k) return; setStyle({ ...style(), [k]: +e.target.value }); showStyle(); preview(); });
  $('hTry').oninput = preview;
  new ResizeObserver(() => { const w = $('hGrid').querySelector('canvas')?.clientWidth; if (!main.hidden && w && w !== cellPx) render(); else if (!main.hidden) preview(); }).observe(main);

  return { render };
}
