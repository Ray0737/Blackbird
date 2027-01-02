// Touching up a free page by hand: click to select, drag to move (it snaps to the page and to the other elements), handles
// to resize and turn, double-click to type, and one bar over the page with what the picked element can change.
// Nothing here stores anything: a finished drag or a typed word is one edit on the design, so undo and the AI see it too.
import { STYLES, FONTS, LOOKS, ADJ, SLOT, typeOf, cssColour, filterOf, themeVars, freeId, esc } from './make-free.js';
import { icon, dropdown, keyOf } from './ui.js';

const nice = s => s[0].toUpperCase() + s.slice(1);
const SWATCH = ['paper', 'back1', 'back2', 'back3', 'back4', 'back5', 'ink', 'ink2', 'ink3', 'ink4', 'ink5', 'accent', 'accent2', 'accent3', 'accent4', 'accent5', 'dot1', 'dot2', 'dot3', 'dot4', 'tint', 'soft', 'line'];
// names for the colour buttons: Dot 2, Background 3, Text 2, Accent 2
const colourName = c => COLOUR_NAME[c] ?? (([, k, n]) => ({ dot: 'Dot ' + n, back: 'Background ' + (+n + 1), ink: 'Text ' + n, accent: 'Accent ' + n })[k])(/^(\D+)(\d)$/.exec(c));
const COLOUR_NAME = { paper: 'Background', ink: 'Text', accent: 'Accent', tint: 'Light fill', soft: 'Light accent', line: 'Quiet line' };
const HANDLES = { text: ['e', 'w', 'se'], line: ['p1', 'p2'], box: ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] };
export const describe = e => e.t === 'text' ? `"${e.text.replace(/\s+/g, ' ').slice(0, 28)}"` : e.name || ({ rect: 'box', oval: 'circle', line: 'line', image: 'image', draw: 'drawing' })[e.t];

// now() -> { design, data, F, page, n } for the free page on screen, or null. change(ops) = one undoable edit of that page (null = only
// draw it again); false when it was refused.
// pickImage(then) asks for a picture file; ask() moves the cursor to the chat; onSelect() tells the chat what is picked
export function createCanvas(main, { now, front = () => true, change, pickImage, ask, onSelect, pageTools = () => '' }) {
  let sel = new Set(), pop = null, editing = null, drag = null;
  const els = () => now()?.page.els ?? [], picked = () => els().filter(e => sel.has(e.id));
  const frame = () => main.querySelector('.frame.free'), node = id => main.querySelector(`.frame.free [data-el="${CSS.escape(id)}"]`);
  const scale = () => frame().clientWidth / now().F.w;
  const rect = id => { const n = node(id); return n && { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }; };
  const patch = f => { const list = picked().map(e => ({ id: e.id, ...f(e) })); if (list.length) change({ change: list }); };
  function select(ids, keepPop = false) { sel = new Set(ids); if (!keepPop) pop = null; draw(); }

  // ---- the picked elements' outlines and handles, over the page and never part of it
  function draw() {
    const fr = frame(); if (!fr || !now()) return onSelect([]); // the page can stay in the DOM while Make is hidden; now() is null then
    for (const id of sel) if (!els().some(e => e.id === id)) sel.delete(id);
    const k = scale(), list = picked(), one = list.length === 1 && !editing && !list[0].lock ? list[0] : null;
    let ov = fr.querySelector('.ov'); if (!ov) { ov = document.createElement('div'); ov.className = 'ov'; fr.append(ov); }
    ov.innerHTML = list.map(e => {
      const r = rect(e.id); if (!r) return '';
      const hs = e !== one ? '' : e.t === 'line' ? HANDLES.line.map((h, i) => { const right = i === 1, low = e.up ? !right : right; return `<i class="hd" data-h="${h}" style="left:${right ? r.w * k : 0}px;top:${low ? r.h * k : 0}px"></i>`; }).join('')
        : (HANDLES[e.t] ?? HANDLES.box).map(h => `<i class="hd" data-h="${h}" style="left:${h.includes('e') ? 100 : h.includes('w') ? 0 : 50}%;top:${h.includes('s') ? 100 : h.includes('n') ? 0 : 50}%"></i>`).join('') + '<i class="hd rot" data-h="rot" title="Turn"></i>';
      return `<div class="sb${list.length > 1 ? ' in' : ''}${e.lock ? ' lk' : ''}" style="left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px;transform:rotate(${e.rot ?? 0}deg)">${hs}</div>`;
    }).join('') + (list.length > 1 && !editing && !list.some(q => q.lock) ? grpBox(list, k) : '') + askBtn(list, k, fr);
    bar(); onSelect(list);
  }

  // "Ask AI" floats on the page under what is picked; above it when there is no room, and inside when it fills the page
  function askBtn(list, k, fr) {
    const rs = list.map(e => rect(e.id)).filter(Boolean); if (!rs.length || editing) return '';
    const b = bounds(rs), W = fr.clientWidth, H = fr.clientHeight, under = (b.y + b.h) * k + 12, over = b.y * k - 56; // over: clear of the turn handle
    return `<button class="btn askai" data-cx="ask" title="Ask the AI to change what is picked" style="left:${Math.min(Math.max((b.x + b.w / 2) * k, 44), W - 44)}px;top:${under + 30 <= H ? under : over >= 0 ? over : H - 40}px">${icon('chat')}Ask AI</button>`;
  }

  // several picked (or a group): one box around them all with its own handles, like Canva; corners scale everything, sides stretch
  const bounds = rs => { const l = Math.min(...rs.map(r => r.x)), t = Math.min(...rs.map(r => r.y)); return { x: l, y: t, w: Math.max(...rs.map(r => r.x + r.w)) - l, h: Math.max(...rs.map(r => r.y + r.h)) - t }; };
  function grpBox(list, k) {
    const rs = list.map(e => rect(e.id)).filter(Boolean); if (!rs.length) return ''; const b = bounds(rs);
    return `<div class="sb grp" style="left:${b.x * k}px;top:${b.y * k}px;width:${b.w * k}px;height:${b.h * k}px">${HANDLES.box.map(h => `<i class="hd" data-h="${h}" style="left:${h.includes('e') ? 100 : h.includes('w') ? 0 : 50}%;top:${h.includes('s') ? 100 : h.includes('n') ? 0 : 50}%"></i>`).join('')}</div>`;
  }

  // ---- the bar: add things, or change what is picked
  const act = (a, ico, label, on = false, more = '') => `<button class="btn ghost sq${on ? ' on' : ''}" data-cx="${a}" title="${label}" aria-label="${label}"${more}>${icon(ico)}</button>`;
  const col = (key, c, label) => `<button class="btn ghost cxc${pop === key ? ' on' : ''}" data-cx="pop" data-v="${key}" title="${label}" aria-expanded="${pop === key}"><i style="background:${c === 'none' || !c ? 'none' : cssColour(c)}"${c === 'none' || !c ? ' class="no"' : ''}></i><span class="bl">${label}</span></button>`;
  const num = (key, v, label, lo, hi) => `<label class="cxn" title="${label}"><span class="bl">${label}</span><input class="val" data-num="${key}" value="${v}" inputmode="decimal" data-lo="${lo}" data-hi="${hi}" aria-label="${label}"></label>`;
  const same = (list, f) => { const v = f(list[0]); return list.every(e => f(e) === v) ? v : ''; };
  function bar() {
    const el = main.querySelector('.ctx'), s = now(); if (!el || !s) return;
    const list = picked(), kinds = new Set(list.map(e => e.t)), only = kinds.size === 1 ? [...kinds][0] : null, e = list[0];
    let html;
    if (!list.length) html = `<button class="btn ghost" data-cx="new" data-v="text" title="Add: text" aria-label="Text">${icon('font')}<span class="bl">Text</span></button><button class="btn ghost" data-cx="new" data-v="rect" title="Add: box" aria-label="Box">${icon('box')}<span class="bl">Box</span></button><button class="btn ghost" data-cx="new" data-v="oval" title="Add: circle" aria-label="Circle">${icon('circle')}<span class="bl">Circle</span></button><button class="btn ghost" data-cx="new" data-v="line" title="Add: line" aria-label="Line">${icon('minus')}<span class="bl">Line</span></button><button class="btn ghost" data-cx="new" data-v="arrow" title="Add: arrow" aria-label="Arrow">${icon('arrow')}<span class="bl">Arrow</span></button><button class="btn ghost" data-cx="new" data-v="image" title="Add: image" aria-label="Image">${icon('image')}<span class="bl">Image</span></button><i class="zsep"></i>${col('bg', s.page.bg, 'Background')}<span class="grow"></span>${pageTools()}`;
    else {
      const px = q => Math.round(q.size ?? typeOf(s.data)[q.style ?? 'body'] * (s.data.theme.size ?? 1) * Math.min(s.F.w, s.F.h) / 1080);
      html = only === 'text' ? `<select data-sel="style" aria-label="Text style">${STYLES.map(k => `<option value="${k}"${same(list, q => q.style ?? 'body') === k ? ' selected' : ''}>${nice(k)}</option>`).join('')}</select>${num('size', same(list, px), 'Size', 8, 800)}
          <button class="btn ghost sq${same(list, q => q.bold ?? !['body', 'caption'].includes(q.style ?? 'body')) ? ' on' : ''}" data-cx="bold" title="Bold" aria-label="Bold"><b>B</b></button><button class="btn ghost sq${same(list, q => !!q.italic) ? ' on' : ''}" data-cx="italic" title="Italic" aria-label="Italic"><i class="it">I</i></button>
          <i class="zsep"></i>${['left', 'center', 'right'].map(a => act('align', 'al-' + a, 'Align ' + a, same(list, q => q.align ?? 'left') === a, ` data-v="${a}"`)).join('')}<i class="zsep"></i>${col('color', e.color ?? 'ink', 'Colour')}`
        : only === 'rect' || only === 'oval' ? `${col('fill', e.fill ?? 'none', 'Fill')}${col('stroke', e.stroke ?? 'none', 'Outline')}${num('sw', e.stroke && e.stroke !== 'none' ? e.sw ?? 2 : 0, 'Width', 0, 80)}${only === 'rect' ? num('r', e.r ?? 0, 'Corner', 0, 2000) : ''}`
        : only === 'line' ? `${col('stroke', e.stroke ?? 'ink', 'Colour')}${num('sw', e.sw ?? 3, 'Width', 1, 80)}<button class="btn ghost${e.arrow ? ' on' : ''}" data-cx="arrow">${icon('arrow')}Arrow</button>`
        : only === 'image' ? `<button class="btn ghost" data-cx="replace">${icon('image')}${e.src === SLOT ? 'Choose image' : 'Replace'}</button>${e.src === SLOT ? '' : `<button class="btn ghost${pop === 'adj' ? ' on' : ''}" data-cx="pop" data-v="adj" aria-expanded="${pop === 'adj'}">${icon('spark')}<span class="bl">Touch up</span></button>`}${num('r', e.r ?? 0, 'Corner', 0, 2000)}` : '';
      const grouped = list.length > 1 && list.every(q => q.g && q.g === e.g);
      const locked = list.some(q => q.lock);
      html += `<span class="grow"></span><button class="btn ghost${pop === 'pos' ? ' on' : ''}" data-cx="pop" data-v="pos" aria-expanded="${pop === 'pos'}" title="Line up or space out">${icon('grid')}<span class="bl">Position</span></button>${act('lock', 'lock', locked ? 'Unlock' : 'Lock so it cannot move', locked)}${list.length > 1 ? `<button class="btn ghost" data-cx="${grouped ? 'ungroup' : 'group'}">${grouped ? 'Ungroup' : 'Group'}</button>` : ''}${num('opacity', Math.round((e.opacity ?? 1) * 100), 'Opacity', 0, 100)}
        ${act('front', 'front', 'Bring to front')}${act('back', 'back', 'Send to back')}${act('dup', 'copy', 'Duplicate (Ctrl+D)')}${act('del', 'trash', 'Delete')}`;
    }
    el.style.cssText = themeVars(s.data.theme); el.innerHTML = html + popup(list);
    el.querySelectorAll('select').forEach(q => dropdown(q));
  }
  function popup(list) {
    const e = list[0]; if (!pop || (!e && pop !== 'bg')) return '';
    if (pop === 'pos') { // one thing lines up on the page; several line up with each other
      const n = units(list).length, b = (a, l) => `<button data-cx="al" data-v="${a}">${l}</button>`;
      return `<div class="cxpop pos" role="dialog" aria-label="Position"><p>${n > 1 ? 'Line up with each other' : 'Line up on the page'}</p><div class="cxg">${b('left', 'Left')}${b('mid', 'Centre')}${b('right', 'Right')}${b('top', 'Top')}${b('middle', 'Middle')}${b('bottom', 'Bottom')}</div>
        <p>Space out evenly</p><div class="cxg two"><button data-cx="spread" data-v="x"${n < 3 ? ' disabled title="Pick 3 or more"' : ''}>Across</button><button data-cx="spread" data-v="y"${n < 3 ? ' disabled title="Pick 3 or more"' : ''}>Down</button></div></div>`;
    }
    if (pop === 'adj') {
      const a = e.adj ?? {}, L = { bright: 'Brightness', contrast: 'Contrast', sat: 'Colour', warm: 'Warmth', blur: 'Blur' }, sl = (k, v, lo, hi, label) => `<label><span>${label}</span><input type="range" data-adj="${k}" min="${lo}" max="${hi}" step="${k === 'zoom' ? 0.05 : 1}" value="${v}"><output>${v}</output></label>`;
      return `<div class="cxpop adj" role="dialog" aria-label="Touch up"><div class="cxl">${Object.entries(LOOKS).map(([k, { name, ...v }]) => `<button data-cx="look" data-v="${k}"${JSON.stringify(sorted(v)) === JSON.stringify(sorted(a)) ? ' class="on"' : ''}><span class="lk"><img src="${esc(now().data.assets[e.src] ?? '')}" alt="" style="filter:${filterOf(v)}"></span>${name}</button>`).join('')}</div>
        ${Object.entries(ADJ).map(([k, [lo, hi, was]]) => sl(k, a[k] ?? was, k === 'bright' || k === 'contrast' ? 50 : lo, k === 'bright' || k === 'contrast' ? 150 : hi, L[k])).join('')}
        ${sl('zoom', e.zoom ?? 1, 1, 5, 'Zoom')}${sl('px', e.px ?? 50, 0, 100, 'Left and right')}${sl('py', e.py ?? 50, 0, 100, 'Up and down')}
        <div class="row"><button class="btn ghost" data-cx="fit">${(e.fit ?? 'cover') === 'cover' ? 'Show the whole image' : 'Fill the box'}</button><span class="grow"></span><button class="btn ghost" data-cx="look" data-v="reset">Reset</button></div></div>`;
    }
    const was = pop === 'bg' ? now().page.bg : e[pop], t = now().data.theme;
    return `<div class="cxpop" role="dialog" aria-label="Colours"><div class="cxs">${pop === 'fill' || pop === 'stroke' && e.t !== 'line' ? `<button data-cx="colour" data-v="none" title="None" aria-label="None" class="no${was === 'none' || !was ? ' on' : ''}"></button>` : ''}${SWATCH.filter(c => { const m = /^(dot|back|ink|accent)(\d)$/.exec(c); return !m ? true : m[1] === 'dot' ? +m[2] <= t.dots.length : m[1] === 'back' ? +m[2] <= (t.backs?.length ?? 0) : +m[2] - 1 <= (t[m[1] + 's']?.length ?? 0); }).map(c => `<button data-cx="colour" data-v="${c}" title="${colourName(c)}" aria-label="${colourName(c)}" style="background:${cssColour(c)}"${was === c ? ' class="on"' : ''}></button>`).join('')}</div><label class="cxh">Any colour<input class="hex" data-hex value="${was?.startsWith?.('#') ? esc(was) : ''}" placeholder="#292d7a" spellcheck="false" aria-label="Colour as hex"></label></div>`;
  }
  const sorted = o => Object.fromEntries(Object.entries(o).sort());
  // what moves as one: a group, or a single element; locked ones stay put
  function units(list) { const m = new Map(); for (const e of list) if (!e.lock) { const k = e.g || e.id; m.set(k, [...(m.get(k) ?? []), e]); } return [...m.values()].map(es => ({ es, r: bounds(es.map(q => rect(q.id)).filter(Boolean)) })).filter(u => Number.isFinite(u.r.x)); }
  const shift = (us, f) => { const out = us.flatMap(u => { const [dx, dy] = f(u); return u.es.map(e => ({ id: e.id, x: Math.round(e.x + dx), y: Math.round(e.y + dy) })); }); if (out.length) change({ change: out }); };
  function lineUp(a) {
    const us = units(picked()), { F } = now(), T = us.length > 1 ? bounds(us.map(u => u.r)) : { x: 0, y: 0, w: F.w, h: F.h };
    shift(us, ({ r }) => ({ left: [T.x - r.x, 0], mid: [T.x + T.w / 2 - r.x - r.w / 2, 0], right: [T.x + T.w - r.x - r.w, 0], top: [0, T.y - r.y], middle: [0, T.y + T.h / 2 - r.y - r.h / 2], bottom: [0, T.y + T.h - r.y - r.h] })[a]);
  }
  // the first and last stay; the ones between get equal gaps
  function spread(ax) {
    const us = units(picked()); if (us.length < 3) return; const [p, s] = ax === 'x' ? ['x', 'w'] : ['y', 'h'];
    us.sort((a, b) => a.r[p] - b.r[p]); const last = us.at(-1).r, gap = (last[p] + last[s] - us[0].r[p] - us.reduce((t, u) => t + u.r[s], 0)) / (us.length - 1);
    let at = us[0].r[p]; const to = new Map(us.map(u => { const v = at; at += u.r[s] + gap; return [u, v]; }));
    shift(us, u => ax === 'x' ? [to.get(u) - u.r.x, 0] : [0, to.get(u) - u.r.y]);
  }
  const setColour = c => pop === 'bg' ? change({ bg: c }) : patch(e => ({ [pop]: c, ...(pop === 'stroke' && c !== 'none' && !e.sw ? { sw: 2 } : {}) }));

  function add(t, more = {}) {
    const { F, page, data } = now(), u = Math.min(F.w, F.h) / 1080, r = Math.round, c = (w, h) => ({ x: r((F.w - w) / 2), y: r((F.h - h) / 2), w: r(w), h: r(h) });
    const e = { text: { t: 'text', ...c(560 * u, 60 * u), style: 'heading', text: 'New text' }, rect: { t: 'rect', ...c(420 * u, 280 * u), stroke: 'ink', sw: r(3 * u), r: r(20 * u) }, oval: { t: 'oval', ...c(300 * u, 300 * u), fill: 'accent' },
      line: { t: 'line', ...c(500 * u, 0), h: 0, stroke: 'ink', sw: r(4 * u) }, arrow: { t: 'line', ...c(500 * u, 0), h: 0, stroke: 'ink', sw: r(4 * u), arrow: true }, image: { t: 'image', ...c(560 * u, 400 * u), src: SLOT } }[t];
    const x = { ...e, ...more, id: freeId(page.els, e.t) }; if (x.t === 'text') delete x.h;
    if (page.bg === 'ink' && x.t !== 'image') for (const k of ['color', 'stroke']) if (x[k] === 'ink' || k === 'color' && x.t === 'text') x[k] = 'paper';
    if (change({ add: [x] })) { select([x.id]); if (t === 'text') type(x.id); }
    return x.id;
  }

  // ---- typing: the words as they are (with *accent* marks); leaving the box saves them
  function type(id) {
    const n = node(id), e = els().find(q => q.id === id); if (!n || e?.t !== 'text') return;
    editing = id; sel = new Set([id]); draw();
    n.contentEditable = 'plaintext-only'; n.classList.remove('ph'); n.textContent = e.text; n.focus(); getSelection().selectAllChildren(n);
    n.oninput = () => { const r = rect(id), b = main.querySelector('.ov .sb'); if (b && r) b.style.height = r.h * scale() + 'px'; };
    n.onblur = () => {
      const v = n.innerText.replace(/\n$/, ''); editing = null;
      if (!v.trim()) change({ remove: [id] }); else if (v !== e.text) change({ change: [{ id, text: v }] });
      else change(null); // nothing new: just draw the page again
    };
  }

  // ---- dragging
  const group = id => { const g = els().find(e => e.id === id)?.g; return g ? els().filter(e => e.g === g).map(e => e.id) : [id]; };
  main.addEventListener('pointerdown', ev => {
    if (ev.button || !now() || !ev.target.closest('.stage')) return;
    const h = ev.target.closest('.hd')?.dataset.h, hit = ev.target.closest('.frame.free [data-el]')?.dataset.el;
    if (editing) { if (hit === editing) return; document.activeElement?.blur(); }
    if (ev.target.closest('.pbar,.plook,.askai')) return;
    const k = scale(), at = { x: ev.clientX, y: ev.clientY };
    if (h && ev.target.closest('.grp')) { const was = picked().map(e => ({ id: e.id, t: e.t, up: e.up, ...rect(e.id), fs: e.t === 'text' ? parseFloat(getComputedStyle(node(e.id)).fontSize) : 0 })); drag = { kind: h, grp: true, was, b: bounds(was), k, at }; }
    else if (h) { const e = picked()[0]; drag = { kind: h, e, r: rect(e.id), k, at }; }
    else if (hit) {
      if (ev.shiftKey) { const ids = group(hit), off = sel.has(hit); select(off ? [...sel].filter(i => !ids.includes(i)) : [...sel, ...ids]); }
      else if (!sel.has(hit)) select(group(hit));
      if (!sel.size) return;
      if (picked().some(q => q.lock)) { ev.preventDefault(); return; } // locked: it can be picked, not moved
      drag = { kind: 'move', k, at, was: picked().map(e => ({ id: e.id, ...rect(e.id) })) };
    } else { if (!ev.shiftKey) select([]); if (!frame()) return; drag = { kind: 'box', k, at, had: [...sel] }; }
    ev.preventDefault(); if (document.activeElement?.closest?.('.ctx,.mbar')) document.activeElement.blur();
  });
  addEventListener('pointermove', ev => {
    if (!drag || !frame()) return;
    const dx = (ev.clientX - drag.at.x) / drag.k, dy = (ev.clientY - drag.at.y) / drag.k;
    if (!drag.on && Math.hypot(dx, dy) * drag.k < 3) return; drag.on = true;
    if (drag.kind === 'move') move(dx, dy, ev.ctrlKey || ev.metaKey, ev.shiftKey); else if (drag.kind === 'box') boxPick(ev); else resize(dx, dy, ev);
  });
  addEventListener('pointerup', () => {
    const d = drag; drag = null; if (!d?.on || !frame()) return;
    main.querySelectorAll('.guide,.pickbox').forEach(g => g.remove());
    if (d.kind === 'box') return; // the picking is already done
    if (d.out) change({ change: d.out });
  });
  function guides(xs, ys, gaps = []) { const ov = frame().querySelector('.ov'), k = drag.k; ov.querySelectorAll('.guide').forEach(g => g.remove()); ov.insertAdjacentHTML('beforeend', xs.map(x => `<i class="guide v" style="left:${x * k}px"></i>`).join('') + ys.map(y => `<i class="guide h" style="top:${y * k}px"></i>`).join('')
    + gaps.map(([x1, y1, x2, y2]) => `<i class="guide gap ${y1 === y2 ? 'gh' : 'gv'}" style="left:${x1 * k}px;top:${y1 * k}px;width:${Math.max(1, (x2 - x1) * k)}px;height:${Math.max(1, (y2 - y1) * k)}px"></i>`).join('')); }
  // where things snap: the page's edges, margins and middle, and the edges and middles of everything not being dragged
  function lines(ids) {
    const { F, page } = now(), M = Math.round(80 * Math.min(F.w, F.h) / 1080), rest = page.els.filter(e => !ids.has(e.id)).map(e => rect(e.id)).filter(Boolean);
    return { X: [0, M, F.w / 2, F.w - M, F.w, ...rest.flatMap(q => [q.x, q.x + q.w / 2, q.x + q.w])], Y: [0, M, F.h / 2, F.h - M, F.h, ...rest.flatMap(q => [q.y, q.y + q.h / 2, q.y + q.h])] };
  }
  const snap = (d, mine, ls) => { let best = null; const near = 6 / drag.k; for (const m of mine) for (const q of ls) { const off = q - (m + d); if (Math.abs(off) <= near && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, q }; } return best; };
  // a moving edge at v: the snapped edge and its guide, or v as it is
  const edge = (v, ls, g) => { const s = snap(0, [v], ls); if (!s) return v; g.push(s.q); return s.q; };
  function move(dx, dy, loose, straight) {
    const W = drag.was, ids = new Set(W.map(w => w.id));
    if (straight) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
    const l = Math.min(...W.map(w => w.x)), t = Math.min(...W.map(w => w.y)), r = Math.max(...W.map(w => w.x + w.w)), b = Math.max(...W.map(w => w.y + w.h));
    let { X, Y } = lines(ids), sx = loose ? null : snap(dx, [l, (l + r) / 2, r], X), sy = loose ? null : snap(dy, [t, (t + b) / 2, b], Y), gaps = [];
    // equal space: right in the middle between the nearest thing on each side, like Canva's spacing marks
    if (!loose) {
      const rest = now().page.els.filter(e => !ids.has(e.id)).map(e => rect(e.id)).filter(Boolean), near = 6 / drag.k;
      const eq = (lo, hi, P, S, cross) => { const L = rest.filter(cross).filter(q => q[P] + q[S] <= lo + near), R = rest.filter(cross).filter(q => q[P] >= hi - near); if (!L.length || !R.length) return null; const a = Math.max(...L.map(q => q[P] + q[S])), z = Math.min(...R.map(q => q[P])), pos = (a + z - (hi - lo)) / 2; return pos > a ? { pos, a, z } : null; };
      const ex = eq(l + dx, r + dx, 'x', 'w', q => q.y < b + dy && q.y + q.h > t + dy), ey = eq(t + dy, b + dy, 'y', 'h', q => q.x < r + dx && q.x + q.w > l + dx);
      if (ex && Math.abs(ex.pos - l - dx) <= near && (!sx || Math.abs(ex.pos - l - dx) < Math.abs(sx.off))) { sx = null; dx = ex.pos - l; const y = t + dy + (b - t) / 2; gaps.push([ex.a, y, ex.pos, y], [ex.pos + r - l, y, ex.z, y]); }
      if (ey && Math.abs(ey.pos - t - dy) <= near && (!sy || Math.abs(ey.pos - t - dy) < Math.abs(sy.off))) { sy = null; dy = ey.pos - t; const x = l + dx + (r - l) / 2; gaps.push([x, ey.a, x, ey.pos], [x, ey.pos + b - t, x, ey.z]); }
    }
    if (sx) dx += sx.off; if (sy) dy += sy.off;
    drag.out = W.map(w => ({ id: w.id, x: Math.round(w.x + dx), y: Math.round(w.y + dy) }));
    live(); guides(sx ? [sx.q] : [], sy ? [sy.q] : [], gaps);
  }
  // show a drag at once by moving the drawn boxes; the design changes when the mouse is let go
  function live() {
    const ai = frame().querySelector('.askai'); if (ai) ai.hidden = true; // out of the way until the mouse is let go
    for (const o of drag.out) { const n = node(o.id); if (!n) continue; for (const [k, p] of [['x', 'left'], ['y', 'top'], ['w', 'width'], ['h', 'height'], ['size', 'fontSize']]) if (o[k] !== undefined) n.style[p] = o[k] + 'px'; if (o.rot !== undefined) n.style.transform = `rotate(${o.rot}deg)`; }
    const k = drag.k, list = picked(), g = frame().querySelector('.ov .grp'); if (g) { const b = bounds(list.map(e => rect(e.id)).filter(Boolean)); Object.assign(g.style, { left: b.x * k + 'px', top: b.y * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px' }); }
    frame().querySelectorAll('.ov .sb:not(.grp)').forEach((s, i) => { const r = list[i] && rect(list[i].id); if (!r) return; Object.assign(s.style, { left: r.x * k + 'px', top: r.y * k + 'px', width: r.w * k + 'px', height: r.h * k + 'px' }); if (drag.out[0]?.rot !== undefined) s.style.transform = `rotate(${drag.out[0].rot}deg)`; });
  }
  function resize(dx, dy, ev) {
    if (drag.grp) return resizeAll(dx, dy, ev);
    const { e, r, kind: h } = drag, R = Math.round, a = (e.rot ?? 0) * Math.PI / 180;
    if (h === 'rot') {
      const f = frame().getBoundingClientRect(), cx = f.left + (r.x + r.w / 2) * drag.k, cy = f.top + (r.y + r.h / 2) * drag.k;
      let d = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90; if (d > 180) d -= 360; if (ev.shiftKey) d = R(d / 15) * 15; if (Math.abs(d) < 3) d = 0;
      drag.out = [{ id: e.id, rot: R(d) }]; return live();
    }
    if (e.t === 'line') {
      const y1 = e.up ? e.y + e.h : e.y, y2 = e.up ? e.y : e.y + e.h, p = h === 'p1' ? [e.x + dx, y1 + dy, e.x + e.w, y2] : [e.x, y1, e.x + e.w + dx, y2 + dy], near = 8 / drag.k;
      if (Math.abs(p[0] - p[2]) < near) p[h === 'p1' ? 0 : 2] = p[h === 'p1' ? 2 : 0]; if (Math.abs(p[1] - p[3]) < near) p[h === 'p1' ? 1 : 3] = p[h === 'p1' ? 3 : 1];
      const [x1, a1, x2, a2] = p[0] <= p[2] ? p : [p[2], p[3], p[0], p[1]];
      drag.out = [{ id: e.id, x: R(x1), y: R(Math.min(a1, a2)), w: R(x2 - x1), h: R(Math.abs(a2 - a1)), up: a2 < a1 }];
      const n = node(e.id).querySelector('path'), o = drag.out[0]; n.setAttribute('d', o.up ? `M0 ${o.h}L${o.w} 0` : `M0 0L${o.w} ${o.h}`); return live();
    }
    // sizes change along the element's own sides, and the opposite side stays where it was, also when it is turned
    const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a), sx = h.includes('e') ? 1 : h.includes('w') ? -1 : 0, sy = h.includes('s') ? 1 : h.includes('n') ? -1 : 0;
    let w = Math.max(10, r.w + sx * lx), hh = Math.max(10, r.h + sy * ly);
    if (!a && !(ev.ctrlKey || ev.metaKey)) { // straight elements snap the edge being pulled, like a move
      const { X, Y } = lines(new Set([e.id])), gx = [], gy = [];
      if (sx > 0) w = edge(r.x + w, X, gx) - r.x; else if (sx < 0) w = r.x + r.w - edge(r.x + r.w - w, X, gx);
      if (sy > 0 && e.t !== 'text') hh = edge(r.y + hh, Y, gy) - r.y; else if (sy < 0) hh = r.y + r.h - edge(r.y + r.h - hh, Y, gy);
      w = Math.max(10, w); hh = Math.max(10, hh); guides(gx, gy);
    }
    if (e.t === 'text') {
      const out = { id: e.id, w: R(w), x: R(sx < 0 ? r.x + r.w - w : r.x) }; if (h === 'se') out.size = Math.max(8, Math.min(800, R(parseFloat(drag.fs ??= getComputedStyle(node(e.id)).fontSize) * w / r.w)));
      drag.out = [out]; return live();
    }
    if (sx && sy && (ev.shiftKey || e.t === 'draw')) { const q = Math.max(w / r.w, hh / r.h); w = r.w * q; hh = r.h * q; } // corners keep the shape: Shift, and always for a drawing
    const mx = sx * (w - r.w) / 2, my = sy * (hh - r.h) / 2, cx = r.x + r.w / 2 + mx * Math.cos(a) - my * Math.sin(a), cy = r.y + r.h / 2 + mx * Math.sin(a) + my * Math.cos(a);
    drag.out = [{ id: e.id, x: R(cx - w / 2), y: R(cy - hh / 2), w: R(w), h: R(hh) }]; live();
  }
  // the group box's handles: corners scale everything and its text, sides stretch one way (text only gets wider)
  function resizeAll(dx, dy, ev) {
    const { b, was, kind: h } = drag, R = Math.round, sx = h.includes('e') ? 1 : h.includes('w') ? -1 : 0, sy = h.includes('s') ? 1 : h.includes('n') ? -1 : 0, gx = [], gy = [];
    const { X, Y } = lines(new Set(was.map(w => w.id))), free = ev.ctrlKey || ev.metaKey;
    let w = b.w + sx * dx, hh = b.h + sy * dy;
    if (!free && sx > 0) w = edge(b.x + w, X, gx) - b.x; else if (!free && sx < 0) w = b.x + b.w - edge(b.x + b.w - w, X, gx);
    if (!free && sy > 0) hh = edge(b.y + hh, Y, gy) - b.y; else if (!free && sy < 0) hh = b.y + b.h - edge(b.y + b.h - hh, Y, gy);
    let qx = sx ? Math.max(10, w) / b.w : 1, qy = sy ? Math.max(10, hh) / b.h : 1;
    if (sx && sy) qx = qy = Math.max(qx, qy);
    const nx = sx < 0 ? b.x + b.w * (1 - qx) : b.x, ny = sy < 0 ? b.y + b.h * (1 - qy) : b.y;
    drag.out = was.map(o => { const out = { id: o.id, x: R(nx + (o.x - b.x) * qx), y: R(ny + (o.y - b.y) * qy), w: R(o.w * qx) };
      if (o.t === 'text') { if (sx && sy) out.size = Math.max(8, Math.min(800, R(o.fs * qx))); } else out.h = R(o.h * qy);
      return out; });
    live(); guides(gx, gy);
    for (const [i, o] of was.entries()) if (o.t === 'line') { const q = drag.out[i]; node(o.id)?.querySelector('path')?.setAttribute('d', o.up ? `M0 ${q.h}L${q.w} 0` : `M0 0L${q.w} ${q.h}`); }
  }
  function boxPick(ev) {
    const f = frame().getBoundingClientRect(), k = drag.k, x1 = (Math.min(ev.clientX, drag.at.x) - f.left) / k, y1 = (Math.min(ev.clientY, drag.at.y) - f.top) / k, x2 = (Math.max(ev.clientX, drag.at.x) - f.left) / k, y2 = (Math.max(ev.clientY, drag.at.y) - f.top) / k;
    const ids = els().filter(e => { const r = rect(e.id); return r && r.x < x2 && r.x + r.w > x1 && r.y < y2 && r.y + r.h > y1; }).flatMap(e => group(e.id));
    select([...drag.had, ...ids]);
    frame().querySelector('.ov').insertAdjacentHTML('beforeend', `<i class="pickbox" style="left:${x1 * k}px;top:${y1 * k}px;width:${(x2 - x1) * k}px;height:${(y2 - y1) * k}px"></i>`);
  }
  main.addEventListener('dblclick', ev => {
    const hit = ev.target.closest('.frame.free [data-el]')?.dataset.el, e = els().find(q => q.id === hit); if (!e || editing) return;
    if (e.t === 'text') type(e.id); else if (e.t === 'image' && e.src === SLOT) { select([e.id]); fill(e.id); } else select([e.id]); // a second click reaches inside a group
  });
  const fill = id => pickImage(src => change({ change: [{ id, src }] }));

  // ---- the bar's buttons, numbers and sliders
  main.addEventListener('click', ev => {
    const b = ev.target.closest('.ctx [data-cx],.askai'); if (!b || !now()) return; const v = b.dataset.v, list = picked(), e = list[0];
    ({ new: () => v === 'image' ? pickImage(src => add('image', { src })) : add(v), pop: () => { pop = pop === v ? null : v; draw(); }, colour: () => setColour(v),
      bold: () => { const on = !(e.bold ?? !['body', 'caption'].includes(e.style ?? 'body')); patch(() => ({ bold: on })); }, italic: () => { const on = !e.italic; patch(() => ({ italic: on || null })); }, align: () => patch(() => ({ align: v })), arrow: () => { const on = !e.arrow; patch(() => ({ arrow: on || null })); },
      replace: () => fill(e.id), fit: () => patch(q => ({ fit: (q.fit ?? 'cover') === 'cover' ? 'contain' : null })),
      look: () => { const L = v === 'reset' ? {} : LOOKS[v]; patch(() => ({ adj: { ...Object.fromEntries(Object.keys(ADJ).map(k => [k, null])), ...Object.fromEntries(Object.entries(L).filter(([k]) => k !== 'name')) }, ...(v === 'reset' ? { zoom: null, px: null, py: null } : {}) })); },
      front: () => change({ front: list.map(q => q.id) }), back: () => change({ back: list.map(q => q.id) }), dup, del, ask,
      al: () => lineUp(v), spread: () => spread(v), lock: () => { const on = !list.some(q => q.lock); patch(() => ({ lock: on || null })); },
      group: () => { const used = new Set(els().map(q => q.g)); let n = 1; while (used.has('group' + n)) n++; patch(() => ({ g: 'group' + n })); }, ungroup: () => patch(() => ({ g: null })) })[b.dataset.cx]?.();
  });
  main.addEventListener('change', ev => {
    const t = ev.target; if (!t.closest('.ctx') || !now()) return;
    if (t.dataset.sel === 'style') return patch(() => ({ style: t.value, size: null, bold: null }));
    if (t.dataset.hex !== undefined) return setColour(t.value.trim());
    if (t.dataset.adj) { const k = t.dataset.adj, v = +t.value; return patch(() => ADJ[k] ? { adj: { [k]: v } } : { [k]: v }); }
    if (t.dataset.num) {
      const k = t.dataset.num, n = Math.min(+t.dataset.hi, Math.max(+t.dataset.lo, parseFloat(t.value))); if (!Number.isFinite(n)) return draw();
      patch(e => k === 'opacity' ? { opacity: n / 100 } : k === 'sw' && e.t !== 'line' ? { sw: n, ...(n && (!e.stroke || e.stroke === 'none') ? { stroke: 'ink' } : {}) } : { [k]: n });
    }
  });
  main.addEventListener('input', ev => { // a slider shows on the picture at once and is saved when it is let go
    const k = ev.target.dataset.adj, e = picked()[0]; if (!k || !e) return; ev.target.nextElementSibling.textContent = ev.target.value;
    const im = node(e.id)?.querySelector('img'), val = q => +main.querySelector(`.ctx [data-adj="${q}"]`).value; if (!im) return;
    im.style.filter = filterOf(Object.fromEntries(Object.keys(ADJ).map(q => [q, val(q)]))); im.style.objectPosition = im.style.transformOrigin = `${val('px')}% ${val('py')}%`; im.style.transform = `scale(${val('zoom')})`;
  });
  main.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('.ctx input')) ev.target.blur(); if (ev.key === 'Escape' && editing) { ev.stopPropagation(); ev.target.blur(); } });

  const del = () => { const ids = [...sel]; sel.clear(); change({ remove: ids }); };
  // copies get their own ids, and their own group so they do not move with the first one
  function paste(list, off = 24) {
    const have = els().slice(), gs = new Set(have.map(e => e.g)), map = {}, out = list.map(e => { const id = freeId(have, e.t); have.push({ id }); let g; if (e.g) { if (!map[e.g]) { let n = 2; while (gs.has(e.g + '-' + n)) n++; map[e.g] = e.g + '-' + n; gs.add(map[e.g]); } g = map[e.g]; } return { ...e, id, x: e.x + off, y: e.y + off, ...(g ? { g } : {}) }; });
    if (out.length && change({ add: out })) select(out.map(e => e.id));
  }
  const dup = () => paste(picked());
  const typing = t => t?.closest?.('input,textarea,select,[contenteditable],dialog');
  addEventListener('copy', ev => { if (!now() || !front() || !frame()?.isConnected || !main.checkVisibility() || typing(document.activeElement) || !sel.size) return; ev.preventDefault(); ev.clipboardData.setData('text/plain', 'blackbird:' + JSON.stringify(picked())); });

  return {
    draw, add, select, picked,
    get busy() { return !!(editing || drag?.on); }, // someone is typing or dragging: the page must not be redrawn under them
    clear() { sel.clear(); pop = null; },
    closePop() { if (pop) { pop = null; draw(); } },
    // text copied from a page comes back as elements; every one is checked like the AI's
    pasteText(t) { if (!t.startsWith('blackbird:')) return false; try { paste(JSON.parse(t.slice(10))); } catch { return false; } return true; },
    key(ev) {
      const k = keyOf(ev), mod = ev.ctrlKey || ev.metaKey, step = ev.shiftKey ? 10 : 1, dir = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
      if (mod && k === 'a') { select(els().map(e => e.id)); return true; }
      if (!sel.size) return false;
      if (k === 'escape') { pop ? this.closePop() : select([]); return true; }
      if (mod && k === 'd') { dup(); return true; }
      if ((dir || k === 'delete' || k === 'backspace') && picked().some(e => e.lock)) return true; // locked: no moving or deleting by key
      if (k === 'delete' || k === 'backspace') { del(); return true; }
      if (dir && !mod) { patch(e => ({ x: e.x + dir[0] * step, y: e.y + dir[1] * step })); return true; }
      if (k === 'enter' && picked().length === 1 && picked()[0].t === 'text') { type(picked()[0].id); return true; }
      return false;
    },
  };
}
