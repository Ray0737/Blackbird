// My handwriting, ported from Website - Coder/pdf.html: draw every letter (up to 4 versions) and drag join points. Strokes are in cell units (0..1 of the card height), the same as the web tool,
// so its export files work in both places.
import { SETS, GUIDES, CELL, STYLE_RANGE, thin, isMark, anchors, layout, pathD } from './hand.js';
import { icon, ask, dropdown, keyOf } from './ui.js';

const VARS = 4, PENPX = 120; // versions per letter; card size the pen slider's px refer to
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const label = c => isMark(c) ? '◌' + c : c;

const TABS = [['Thai', [0, 1, 2, 3]], ['English', [4, 5]], ['Symbols', [6, 7]], ['Math', [8, 9, 10]], ['Settings']]; // which sets (hand.js) each tab shows, one under another; Settings = how the writing looks, and its file
const SAMPLE = 'สวัสดี Hello, this is my handwriting 123';

// main = the whole page: tabs, then the letters of the tab, or the settings with a sample. G is the shared glyph map (edited in place).
// pen() / setPen(r) = pen width as a share of the cell; changed() after every edit.
// the hand's style sliders: key, label, step, how the value reads, what it does
const STYLES = [['slant', 'Slant', 1, v => v + '°', 'Lean every letter: right is +, left is -'], ['messy', 'Messy', 0.1, v => v.toFixed(1) + '×', 'How much each letter wobbles: 0 looks stamped'],
  ['word', 'Words', 0.1, v => v.toFixed(1) + '×', 'Space between words']];

// join() = connectors none / en / all; style() / setStyle(s) = slant, messiness, word gap; fontFile() = save it as a .ttf
export function createHandEditor(main, { G, pen, setPen, changed, join, setJoin, importFile, exportFile, fontFile, style, setStyle }) {
  const joinOn = () => join() !== 'none';
  let tab = 0, filter = 'all', pts = false, cellPx = 96, active = null, last = null, penSeen = false;
  const gVar = {}, gap = {}; // the version on each card; gap = the empty place waiting for a stroke (a new version, or one just cleared)
  const vi = c => Math.min(gVar[c] || 0, G[c]?.length || 0), shown = c => c in gap ? undefined : G[c]?.[vi(c)];

  const btn = (id, ico, name, cls = '') => `<button class="btn soft${cls}" type="button" id="${id}">${icon(ico)}${name}</button>`;
  const row = (name, text, control) => `<div class="sr"><div class="st"><b>${name}</b><p>${text}</p></div><div class="sc">${control}</div></div>`;
  main.innerHTML = `<div class="mbar bbar"></div>
  <div class="hpage"><header class="bhd"><h1>My handwriting</h1></header>
    <div class="gbar"><div class="btabs" id="hTabs" role="tablist">${TABS.map(([t], i) => `<button type="button" role="tab" data-i="${i}">${t}</button>`).join('')}</div><span class="grow"></span>
      <button class="link" type="button" id="hPtsOff">Stop editing join points</button>
      <div class="seg" id="hFilt"><button data-f="all">All</button><button data-f="todo">To draw</button><button data-f="done">Drawn</button></div></div>
    <div id="hGrid"></div>
    <div id="hPenTab" hidden><div id="hSample"></div><div class="setlist">
      ${row('Width', 'How thick the lines are', '<input type="range" id="hPen" min="1" max="10" step="0.1" aria-label="Pen width"><input class="val" type="number" id="hPenV" min="1" max="10" step="0.1" aria-label="Pen width in px" title="Pen width (px)">')}
      ${STYLES.map(([k, t, st, , tip]) => row(t, tip, `<input type="range" data-st="${k}" min="${STYLE_RANGE[k][0]}" max="${STYLE_RANGE[k][1]}" step="${st}" aria-label="${t}"><output data-sv="${k}"></output>`)).join('')}
      ${row('Join', 'Link letters that sit next to each other', '<select id="hJoin" aria-label="Join letters"><option value="none">Off</option><option value="en">English</option><option value="all">English + Thai</option></select>')}
      ${row('Join points', "Show where each letter's link starts and ends, and drag them", '<button class="toggle" type="button" id="hPts" aria-label="Join points" aria-pressed="false"><i class="sw"></i></button>')}</div>
      <h2>Your handwriting</h2><div class="setlist">
      ${row('Import', "A handwriting file, also the web tool's", btn('hImp', 'open', 'Import'))}
      ${row('Export', 'Save your handwriting to a file', btn('hExp', 'export', 'Export'))}
      ${row('Save as font', 'A .ttf to install and type with in Word, Canva or anywhere', btn('hTtf', 'font', 'Save'))}
      ${row('Clear', 'Erase every letter you drew', btn('hClear', 'trash', 'Clear', ' danger'))}</div></div></div>`;
  const $ = id => main.querySelector('#' + id);

  // ---- letters
  const varsHTML = c => { // one number for each version, the empty place too; + is there while there is room for more
    const n = G[c]?.length || 0, open = c in gap, all = n + open, on = open ? gap[c] : vi(c); if (!n) return '';
    return [...Array(all).keys()].map(i => `<button class="${i === on ? 'on' : ''}" data-v="${i}">${i + 1}</button>`).join('') + (!open && n < VARS ? `<button data-v="${n}" title="Draw another version" aria-label="Draw another version">+</button>` : '');
  };
  const showStyle = () => { const st = style(); for (const [k, , , f] of STYLES) { main.querySelector(`[data-st="${k}"]`).value = st[k]; main.querySelector(`[data-sv="${k}"]`).textContent = f(st[k]); } };
  // the sample: what you drew, written the way a PDF line is
  function sample() {
    const write = t => layout(t, G, { size: 30, width: 660, join: join(), style: style() }), s = write(SAMPLE), r = s.strokes.length ? s : write(Object.keys(G).slice(0, 20).join(' ')); // none of its letters yet: the ones you have
    $('hSample').innerHTML = r.strokes.length ? `<svg viewBox="0 0 ${Math.max(r.width || 0, 480)} ${Math.max(r.height, 40)}" role="img" aria-label="Your handwriting"><path d="${r.strokes.map(s => pathD(s)).join('')}" stroke-width="${30 * pen() * CELL}"/></svg>` : '<p class="hdone">Nothing drawn yet</p>';
  }
  function render() {
    const sets = TABS[tab][1]; able(); showStyle();
    for (const b of $('hTabs').children) b.setAttribute('aria-selected', +b.dataset.i === tab);
    $('hPenTab').hidden = !!sets; $('hGrid').hidden = $('hFilt').hidden = !sets; $('hPtsOff').hidden = tab > 1 || !joinOn() || !pts; // only Thai and English letters join
    $('hPts').closest('.sr').hidden = !joinOn(); $('hPts').classList.toggle('on', pts); $('hPts').setAttribute('aria-pressed', pts);
    $('hPen').value = (pen() * PENPX).toFixed(1); if (document.activeElement !== $('hPenV')) $('hPenV').value = (pen() * PENPX).toFixed(1);
    if (!sets) return sample();
    $('hGrid').classList.toggle('big', filter === 'todo'); // To draw: a few big cards per row, room for detail
    for (const b of $('hFilt').children) b.classList.toggle('on', b.dataset.f === filter);
    $('hGrid').innerHTML = sets.map(i => {
      const chars = [...SETS[i][1]].filter(c => filter === 'all' || (filter === 'done') === !!G[c]?.length); if (!chars.length) return '';
      return `<h2>${SETS[i][0]}</h2>` + chars.map(c => `<div class="gcard" data-ch="${esc(c)}"><div class="row"><span>${esc(label(c))}</span></div>
      <canvas aria-label="Draw ${esc(c)}"></canvas><div class="row"><span class="vars">${varsHTML(c)}</span><span class="grow"></span><button class="btn ghost sm sq hclr" title="Clear this version" aria-label="Clear this version"${shown(c) ? '' : ' disabled'}>${icon('reset')}</button></div></div>`).join('');
    }).join('') || `<p class="hdone">${filter === 'done' ? 'Nothing drawn yet' : "You're done :)"}</p>`;
    cellPx = $('hGrid').querySelector('canvas')?.clientWidth || cellPx;
    for (const card of $('hGrid').querySelectorAll('.gcard')) paintCard(card);
  }
  const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim(); // canvas colours come from the CSS
  const guides = (x, W, H) => {
    for (const [k, y] of Object.entries(GUIDES)) {
      x.strokeStyle = css(k === 'base' ? '--line2' : '--line'); x.lineWidth = 1; x.setLineDash(k === 'base' ? [] : [3, 3]);
      x.beginPath(); x.moveTo(0, Math.round(y * H) + .5); x.lineTo(W, Math.round(y * H) + .5); x.stroke();
    }
    x.setLineDash([]);
  };
  const ink = (x, strokes) => {
    x.strokeStyle = css('--fg'); x.lineWidth = pen(); x.lineCap = x.lineJoin = 'round';
    for (const s of strokes) { x.beginPath(); x.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) x.lineTo(s[i], s[i + 1]); if (s.length === 2) x.lineTo(s[0] + 0.001, s[1]); x.stroke(); }
  };
  const showJoin = c => pts && joinOn() && !isMark(c) && /[A-Za-z\u0E01-\u0E5B]/.test(c);
  // guides, a faint reference letter, then the strokes; marks are drawn over a ghost ก so they land where they sit on a consonant
  function paintCard(card, live) {
    const c = card.dataset.ch, cv = card.querySelector('canvas'), S = cellPx, dpr = devicePixelRatio || 1, x = cv.getContext('2d');
    if (cv.width !== Math.round(S * dpr)) cv.width = cv.height = Math.round(S * dpr);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, S, S); guides(x, S, S);
    x.font = `${0.42 * S}px "LINE Seed"`; x.fillStyle = css('--ghost');
    const bw = x.measureText(isMark(c) ? 'ก' : c).width, left = (S - bw) / 2;
    x.fillText(isMark(c) ? 'ก' + c : c, left, GUIDES.base * S);
    card.ghostR = (left + bw) / S;
    x.setTransform(dpr * S, 0, 0, dpr * S, 0, 0);
    ink(x, [...(shown(c)?.s || []), ...(live ? [live] : [])]);
    const a = showJoin(c) && !live && shown(c) && anchors(shown(c));
    if (a) { x.lineWidth = 1.5 / S; x.strokeStyle = x.fillStyle = css('--red'); const q = 0.035; x.strokeRect(a[0] - q / 2, a[1] - q / 2, q, q); x.fillRect(a[2] - q / 2, a[3] - q / 2, q, q); }
  }
  const point = (cv, e, h) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / (h ? r.height : r.width), (e.clientY - r.top) / r.height]; };
  const cardRow = card => { const c = card.dataset.ch; card.querySelector('.vars').innerHTML = varsHTML(c); card.querySelector('.hclr').disabled = !shown(c); };
  const able = () => { $('hClear').disabled = $('hTtf').disabled = !Object.keys(G).length; };
  const edited = () => { changed(); able(); };

  // a version goes, its place stays open: the next stroke draws it again there, not into another version
  const drop = (c, i) => { G[c].splice(i, 1); gVar[c] = i; if (G[c].length) gap[c] = i; else { delete G[c]; delete gap[c]; } };

  // ---- drawing on a card
  main.addEventListener('pointerdown', e => {
    const cv = e.target.closest('canvas'); if (!cv) return;
    if (e.pointerType === 'pen') penSeen = true;
    else if (e.pointerType === 'touch' && penSeen) return; // palm rejection once a stylus has been used
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const card = cv.closest('.gcard');
    if (card) {
      const c = card.dataset.ch, v = shown(c), p = point(cv, e);
      const a = showJoin(c) && v && anchors(v), end = a ? [0, 2].find(j => Math.hypot(p[0] - a[j], p[1] - a[j + 1]) < 0.04) : undefined;
      if (end !== undefined) { v.a = [...a]; active = { card, cv, drag: end, c }; return; }
      if (a) return; // editing join points: no drawing over them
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
      const c = a.card.dataset.ch, list = (G[c] ||= []);
      if (c in gap) { list.splice(gap[c], 0, { s: [] }); gVar[c] = gap[c]; delete gap[c]; }
      const i = vi(c), v = (list[i] ||= { s: [] });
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
      if (vb) { const v = +vb.dataset.v, n = G[c].length, g = gap[c]; if (v === g) return; if (g === undefined && v === n) gap[c] = n; else { gVar[c] = v > g ? v - 1 : v; delete gap[c]; } cardRow(card); paintCard(card); return; }
      if (e.target.closest('.hclr') && shown(c)) { drop(c, vi(c)); last = null; cardRow(card); paintCard(card); edited(); }
    }
  });
  // Ctrl+Z: undo the last stroke drawn
  addEventListener('keydown', e => {
    if (main.hidden || !(e.ctrlKey || e.metaKey) || keyOf(e) !== 'z' || !last || !G[last[0]]?.[last[1]]) return;
    e.preventDefault();
    const [c, i] = last, list = G[c];
    list[i].s.pop(); if (!list[i].s.length) { drop(c, i); last = null; } else { gVar[c] = i; delete gap[c]; }
    edited(); render();
  });

  // ---- the sets, the controls and the file buttons
  const onClick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.i) { tab = +b.dataset.i; filter = 'all'; render(); main.querySelector('.hpage').scrollTop = 0; }
    else if (b.id === 'hPts' || b.id === 'hPtsOff') { pts = !pts; render(); }
    else if (b.id === 'hImp') { if (await importFile()) { for (const k in gap) delete gap[k]; last = null; render(); } }
    else if (b.id === 'hExp') exportFile();
    else if (b.id === 'hTtf') fontFile();
    else if (b.id === 'hClear') {
      if (!await ask({ title: 'Clear all handwriting', text: 'Every letter and word you drew will be erased. This can\'t be undone, so export first if you want a copy.', ok: 'Erase everything', danger: true })) return;
      for (const k of Object.keys(G)) { delete G[k]; delete gap[k]; } last = null;
      edited(); render();
    }
  };
  main.addEventListener('click', onClick);
  $('hPen').oninput = e => { setPen(+e.target.value / PENPX); render(); changed(); };
  $('hPenV').onchange = e => { // typed width, pulled inside the slider's range
    const v = parseFloat(e.target.value); if (!Number.isFinite(v)) { e.target.value = (pen() * PENPX).toFixed(1); return; }
    $('hPen').value = Math.min(10, Math.max(1, v)); setPen(+$('hPen').value / PENPX); e.target.value = (+$('hPen').value).toFixed(1); render(); changed();
  };
  main.addEventListener('input', e => { const k = e.target.dataset.st; if (!k) return; setStyle({ ...style(), [k]: +e.target.value }); showStyle(); sample(); });
  $('hJoin').value = join(); dropdown($('hJoin'), 'link');
  $('hJoin').onchange = e => { setJoin(e.target.value); render(); };
  new ResizeObserver(() => requestAnimationFrame(() => { const w = $('hGrid').querySelector('canvas')?.clientWidth; if (!main.hidden && w && w !== cellPx) render(); })).observe(main);

  return { render };
}
