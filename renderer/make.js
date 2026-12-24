// Make view: slides, posters and posts. Quick way: pick a format and a palette, say what it is about, and the AI
// builds the pages; then click any text to type, drop images into their spots, or keep asking in the chat.
// Pages change only through src/design.js, so the AI's steps and yours never clash and every step can be undone.
import { FORMATS, PALETTES, LAYOUTS, pageHTML } from './make-layouts.js';
import { createDesign } from '../src/design.js';
import { createChat } from './chat.js';
import { dropdown, icon } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
// a small box with the format's shape, for the format picker and the design list
const shape = (f, s = 26) => { const F = FORMATS[f], k = s / Math.max(F.w, F.h); return `<i class="fshape" style="width:${Math.round(F.w * k)}px;height:${Math.round(F.h * k)}px"></i>`; };
// colour presets: the built-in ones, then yours (saved in this app, up to 20)
const MINE = 'bb-make-presets';
const mine = () => { try { const a = JSON.parse(localStorage.getItem(MINE)); return Array.isArray(a) ? a : []; } catch { return []; } };
const saveMine = a => localStorage.setItem(MINE, JSON.stringify(a.slice(0, 20)));
const presets = () => [...Object.entries(PALETTES).map(([k, p]) => ({ k, ...p })), ...mine().map((p, i) => ({ k: 'c' + i, mine: true, ...p }))];
const colours = p => JSON.stringify([p.paper, p.ink, p.accent, p.dots].map(c => String(c).toLowerCase()));
// quick colours for the picker: every preset colour plus plain greys
const QUICK = [...new Set(['#ffffff', '#f4f4f4', '#d9d9d9', '#8a8a8a', '#3a3a3a', '#111111', ...Object.values(PALETTES).flatMap(p => [p.paper, p.ink, p.accent, ...p.dots]).map(c => c.toLowerCase())])];
const swatch = p => `<i class="sw" style="background:${p.paper}"><i style="background:${p.ink}"></i><i style="background:${p.accent}"></i>${p.dots.slice(0, 2).map(c => `<i style="background:${c}"></i>`).join('')}</i>`;

export function createMaker({ side, main, tools, chatBox, settings, onEmpty = () => {} }) {
  let list = [], cur = null, fmt = 'slides', pal = 'sub4', on = false, styling = false, tgt = 'ink';
  const open = new Map(); // id -> { id, design, chats, cid, chat, turn, sel }
  const saveT = new Map();
  const save = o => { clearTimeout(saveT.get(o.id)); saveT.set(o.id, setTimeout(() => bb.saveDesign(o.id, { ...o.design.data, chats: o.chats, cid: o.cid, at: Date.now() }).then(refresh), 300)); };
  const refresh = async () => { list = await bb.designs(); paintSide(); };

  // ---- sidebar: the designs, newest first
  tools.innerHTML = `<button class="btn ghost sm sq" data-a="new" title="New design" aria-label="New design">${icon('plus')}</button>`;
  tools.onclick = e => { if (e.target.closest('[data-a="new"]')) { cur = null; paint(); } };
  function paintSide() {
    side.innerHTML = '<h2>Designs</h2>' + (list.map(d => `<div class="tab mrow${d.id === cur?.id ? ' on' : ''}" data-id="${d.id}" title="${esc(d.name)}">${shape(d.format)}<span><b>${esc(d.name)}</b><small>${FORMATS[d.format]?.name ?? ''} · ${d.pages} page${d.pages === 1 ? '' : 's'}</small></span><button data-a="del" aria-label="Delete ${esc(d.name)}" title="Delete">${icon('trash')}</button></div>`).join('') || '<p class="none">Nothing made yet</p>');
  }
  side.onclick = async e => {
    const row = e.target.closest('.mrow'); if (!row) return;
    if (e.target.closest('[data-a="del"]')) return askDelete(list.find(x => x.id === row.dataset.id));
    openDesign(row.dataset.id);
  };
  // delete asks first, in the app's own popup
  function askDelete(d) {
    if (!d) return;
    const dlg = document.getElementById('mkDel'); dlg.querySelector('b').textContent = d.name; dlg.returnValue = ''; dlg.showModal();
    dlg.addEventListener('close', async () => {
      if (dlg.returnValue !== 'del') return;
      if (open.get(d.id)?.turn) bb.stop(d.id);
      open.get(d.id)?.chat.el.remove(); open.delete(d.id); if (cur?.id === d.id) cur = null;
      await bb.deleteDesign(d.id); await refresh(); paint();
    }, { once: true });
  }

  async function openDesign(id, data) {
    let o = open.get(id);
    if (!o) {
      const raw = data ?? await bb.loadDesign(id);
      o = { id, design: createDesign(raw), chats: raw.chats ?? [], cid: raw.cid ?? null, sel: 0, turn: null };
      o.design.onChange(() => { save(o); if (o === cur) paint(); });
      o.chat = createChat(chatBox, {
        hint: 'Say what to make or change, e.g. "6 slides on climate change for my M.5 science class" or "make page 3 shorter".',
        send: (text, opts) => {
          let c = o.chats.find(c => c.cid === o.cid);
          if (!c) { c = { cid: Date.now().toString(36), sid: null, title: text.replace(/\s+/g, ' ').slice(0, 48), at: Date.now(), log: [] }; o.chats.push(c); o.cid = c.cid; }
          const past = c.log.slice(); c.log.push({ kind: 'you', text }); c.at = Date.now(); o.turn = c; o.engine = opts.engine; save(o); o.chat.setHist(o.chats, o.cid);
          return bb.send(id, text, { ...opts, kind: 'design', session: (c.engine ?? 'claude') === opts.engine ? c.sid : null, past });
        },
        stop: () => bb.stop(id),
        pick: cid => { o.cid = cid; o.chat.load(o.chats.find(c => c.cid === cid)?.log ?? []); o.chat.setHist(o.chats, o.cid); save(o); },
        settings,
        fresh: () => { o.cid = null; o.chat.load([]); o.chat.setHist(o.chats, null); save(o); },
      });
      o.chat.load(o.chats.find(c => c.cid === o.cid)?.log ?? []); o.chat.setHist(o.chats, o.cid);
      open.set(id, o);
    }
    cur = o; paint(); paintSide(); return o;
  }

  // ---- the middle: the quick start, or the open design
  function paint() {
    for (const o of open.values()) o.chat.el.hidden = !on || o !== cur;
    if (on) onEmpty(!cur); // no design open: the chat panel says to start one
    if (!cur) return paintStart();
    const d = cur.design.data, F = FORMATS[d.format], n = d.pages.length;
    cur.sel = Math.min(cur.sel, Math.max(0, n - 1));
    const pg = d.pages[cur.sel];
    main.innerHTML = `<div class="medit">
      <div class="mbar"><input class="mname" value="${esc(d.name)}" aria-label="Design name" spellcheck="false">
        <span class="mfmt">${F.name} · ${F.w}×${F.h}</span>
        <button class="btn sm${styling ? ' on' : ''}" data-a="style" aria-expanded="${styling}" title="Colours and text size">${swatch(d.theme)}Style</button>
        ${pg ? `<select id="mkLay" aria-label="Layout of this page">${Object.keys(LAYOUTS).map(k => `<option value="${k}"${k === pg.layout ? ' selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select>` : ''}
        <span class="grow"></span>
        <button class="btn ghost sm sq" data-a="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${icon('prev')}</button><button class="btn ghost sm sq" data-a="redo" title="Redo (Ctrl+Y)" aria-label="Redo">${icon('next')}</button>
        <button class="btn sm" data-a="png" ${n ? '' : 'disabled'} title="Each page as a PNG image">PNG</button><button class="btn primary sm" data-a="pdf" ${n ? '' : 'disabled'}>${icon('save')}Export PDF</button></div>
      ${styling ? styleHTML(d) : ''}
      <div class="mbody"><div class="thumbs">${d.pages.map((p, i) => `<div class="th${i === cur.sel ? ' on' : ''}" data-i="${i}"><span>${i + 1}</span><div class="tbox" style="aspect-ratio:${F.w}/${F.h}"><div class="tin">${pageHTML(p, d)}</div></div></div>`).join('')}
        <div class="thadd"><select id="mkAdd" aria-label="Add a page">${Object.keys(LAYOUTS).map(k => `<option value="${k}">${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select><button class="btn sm" data-a="add">${icon('plus')}Page</button></div></div>
        <div class="stage">${pg ? `<div class="frame edit" style="aspect-ratio:${F.w}/${F.h};--ar:${F.w / F.h}"><div class="fin">${pageHTML(pg, d, { edit: true })}</div></div>
          <div class="pbar"><button class="btn ghost sm sq" data-a="up" title="Move up" aria-label="Move page up" ${cur.sel ? '' : 'disabled'}>${icon('prev')}</button><span>Page ${cur.sel + 1} of ${n}</span><button class="btn ghost sm sq" data-a="down" title="Move down" aria-label="Move page down" ${cur.sel < n - 1 ? '' : 'disabled'}>${icon('next')}</button>
          <i class="zsep"></i><button class="btn ghost sm" data-a="copy">${icon('copy')}Duplicate</button>${pg.f.image && pg.f.image !== 'slot' ? `<button class="btn ghost sm" data-a="noimg">Remove image</button>` : ''}<button class="btn ghost sm danger" data-a="del">${icon('trash')}Delete</button></div>
          <div class="plook">${lookHTML(pg)}</div>`
          : `<div class="mnone"><b>No pages yet</b><p>Ask in the chat, e.g. "make 6 slides about this", or add a page on the left.</p></div>`}<p class="merr" hidden></p></div></div></div>`;
    for (const id of ['mkLay', 'mkAdd']) { const s = main.querySelector('#' + id); if (s) dropdown(s); }
    fit();
  }
  // pages are drawn at full size and scaled down to their box
  const fit = () => main.querySelectorAll('.tin,.fin').forEach(el => { const k = el.parentElement.clientWidth / FORMATS[cur.design.data.format].w; el.style.transform = `scale(${k})`; });
  new ResizeObserver(() => cur && on && fit()).observe(main);

  // the Style panel: presets, then each colour (pick a box, then a quick colour or type a hex), text size, save as preset
  function styleHTML(d) {
    const t = d.theme, now = colours(t);
    const box = (k, c, label) => `<button class="cbox${tgt === k ? ' on' : ''}" data-c="${k}" title="${label}" aria-label="${label}"><i style="background:${c}"></i><span>${label}</span></button>`;
    return `<div class="mstyle" role="dialog" aria-label="Style">
      <div class="pals">${presets().map(p => `<span class="pal${colours(p) === now ? ' on' : ''}" data-pk="${p.k}" role="button" tabindex="0" title="${esc(p.name)}">${swatch(p)}<span>${esc(p.name)}</span>${p.mine ? `<button data-a="unpreset" aria-label="Delete preset ${esc(p.name)}" title="Delete preset">×</button>` : ''}</span>`).join('')}</div>
      <div class="crow">${box('paper', t.paper, 'Background')}${box('ink', t.ink, 'Text')}${box('accent', t.accent, 'Accent')}${t.dots.map((c, i) => box('dot' + i, c, 'Dot ' + (i + 1))).join('')}
        <button class="btn ghost sm sq" data-a="dot+" title="Add a dot colour" aria-label="Add a dot colour" ${t.dots.length >= 6 ? 'disabled' : ''}>${icon('plus')}</button><button class="btn ghost sm sq" data-a="dot-" title="Remove the last dot colour" aria-label="Remove the last dot colour" ${t.dots.length <= 1 ? 'disabled' : ''}>${icon('minus')}</button></div>
      <div class="qc">${QUICK.map(c => `<button data-q="${c}" style="background:${c}" title="${c}" aria-label="${c}"></button>`).join('')}<input class="hex" value="${esc(tgtColour(t))}" aria-label="Colour as hex" spellcheck="false"></div>
      <div class="srow"><span>Text size</span><input type="range" id="mkSize" min="70" max="150" step="5" value="${Math.round(t.size * 100)}" aria-label="Text size"><b>${Math.round(t.size * 100)}%</b>
        <span class="grow"></span><input class="pname" placeholder="Preset name" aria-label="Preset name" spellcheck="false"><button class="btn sm" data-a="preset">Save preset</button></div></div>`;
  }
  const tgtColour = t => tgt.startsWith('dot') ? t.dots[+tgt.slice(3)] ?? t.dots[0] : t[tgt];
  // a page's look, under the page: align, place, background, flip, size
  function lookHTML(pg) {
    const lk = pg.look || {}, bg = lk.bg ?? (pg.layout === 'divider' ? 'ink' : 'paper'), T = cur.design.data.theme;
    const seg = (k, v, cur, label) => `<button class="btn ghost sm${cur === v ? ' on' : ''}" data-look="${k}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;
    const sides = ['cover', 'list', 'image'].includes(pg.layout);
    return `<span class="look"><small>Align</small>${seg('align', 'center', lk.align ?? 'center', 'Center')}${seg('align', 'left', lk.align ?? 'center', 'Left')}</span>
      <span class="look"><small>Place</small>${seg('place', 'top', lk.place ?? 'middle', 'Top')}${seg('place', 'middle', lk.place ?? 'middle', 'Middle')}${seg('place', 'bottom', lk.place ?? 'middle', 'Bottom')}</span>
      <span class="look"><small>Background</small>${['paper', 'ink', 'accent'].map(v => `<button class="bgsw${bg === v ? ' on' : ''}" data-look="bg" data-v="${v}" title="${v === 'paper' ? 'Background colour' : v === 'ink' ? 'Text colour' : 'Accent colour'} behind the page" aria-pressed="${bg === v}"><i style="background:${T[v]}"></i></button>`).join('')}</span>
      ${sides ? `<button class="btn ghost sm${lk.flip ? ' on' : ''}" data-look="flip" aria-pressed="${!!lk.flip}" title="Image on the other side">Flip</button>` : ''}
      <span class="look"><small>Text</small><button class="btn ghost sm sq" data-look="size" data-v="-1" aria-label="Smaller text" title="Smaller text">${icon('minus')}</button><span class="lsz">${Math.round((lk.size ?? 1) * 100)}%</span><button class="btn ghost sm sq" data-look="size" data-v="1" aria-label="Bigger text" title="Bigger text">${icon('plus')}</button></span>`;
  }

  function paintStart() {
    main.innerHTML = `<div class="mstart"><h1>Make something</h1><p class="lead">Slides, a poster or a post, in one plain style. Say what it is about and the AI builds it.</p>
      <div class="fmts" role="radiogroup" aria-label="Format">${Object.entries(FORMATS).map(([k, F]) => `<button class="fmt${k === fmt ? ' on' : ''}" data-f="${k}" role="radio" aria-checked="${k === fmt}">${shape(k, 40)}<b>${F.name}</b><small>${F.note}</small></button>`).join('')}</div>
      <div class="pals" role="radiogroup" aria-label="Colours">${presets().map(p => `<button class="pal${p.k === pal ? ' on' : ''}" data-p="${p.k}" role="radio" aria-checked="${p.k === pal}" title="${esc(p.name)}">${swatch(p)}<span>${esc(p.name)}</span></button>`).join('')}</div>
      <textarea id="mkBrief" rows="3" spellcheck="false" placeholder="What is it about? e.g. A 6-slide talk on plastic in the sea for my M.5 science class, ending with what students can do"></textarea>
      <div class="mgo"><button class="btn primary" data-a="make">${icon('spark')}Make it</button><button class="link" data-a="empty">or start empty</button></div></div>`;
  }

  // ---- clicks and typing in the middle
  main.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a, f = e.target.closest('.fmt')?.dataset.f, p = e.target.closest('.pal')?.dataset.p;
    if (f) { fmt = f; return paintStart(); }
    if (p) { pal = p; return paintStart(); }
    if (a === 'make' || a === 'empty') {
      const brief = main.querySelector('#mkBrief').value.trim();
      if (a === 'make' && !brief) return main.querySelector('#mkBrief').focus();
      const id = newId(), name = brief ? brief.replace(/\s+/g, ' ').split(' ').slice(0, 6).join(' ').slice(0, 60) : `New ${FORMATS[fmt].name.toLowerCase()}`;
      const P = presets().find(p => p.k === pal) ?? { k: 'sub4', ...PALETTES.sub4 };
      const raw = { name, format: fmt, palette: P.mine ? 'custom' : P.k, theme: { paper: P.paper, ink: P.ink, accent: P.accent, dots: P.dots, size: 1 }, pages: [] };
      await bb.saveDesign(id, { ...raw, at: Date.now() }); await refresh();
      const o = await openDesign(id, raw);
      if (a === 'make') o.chat.el.querySelector('textarea').value = brief, o.chat.el.querySelector('.send').click();
      return;
    }
    if (!cur) return;
    const th = e.target.closest('.th'); if (th) { cur.sel = +th.dataset.i; return paint(); }
    const D = cur.design, n = cur.sel + 1;
    const run = f => { try { f(); } catch (err) { flash(err.message); } };
    if (a === 'add') return run(() => { cur.sel = D.add({ layout: main.querySelector('#mkAdd').value, fields: blank(main.querySelector('#mkAdd').value), at: D.data.pages.length ? n + 1 : 1 }).page - 1; });
    if (a === 'undo') return D.undo(); if (a === 'redo') return D.redo();
    if (a === 'up') return run(() => { D.move(n, n - 1); cur.sel--; });
    if (a === 'down') return run(() => { D.move(n, n + 1); cur.sel++; });
    if (a === 'copy') return run(() => { D.copy(n); cur.sel++; });
    if (a === 'del') return run(() => D.remove(n));
    if (a === 'noimg') return run(() => D.edit(n, { fields: { image: 'slot' } }));
    if (a === 'pdf' || a === 'png') return exportAs(a);
    // style panel
    if (a === 'style') { styling = !styling; return paint(); }
    const T = D.data.theme, setT = t => run(() => D.set({ theme: t }));
    if (a === 'unpreset') { const i = +e.target.closest('[data-pk]').dataset.pk.slice(1), m = mine(); m.splice(i, 1); saveMine(m); return paint(); }
    const pk = e.target.closest('[data-pk]')?.dataset.pk;
    if (pk) { const P = presets().find(p => p.k === pk); return run(() => P.mine ? D.set({ theme: { paper: P.paper, ink: P.ink, accent: P.accent, dots: P.dots } }) : D.set({ palette: pk })); }
    const c = e.target.closest('[data-c]')?.dataset.c; if (c) { tgt = c; return paint(); }
    const q = e.target.closest('[data-q]')?.dataset.q; if (q) return setColour(q);
    if (a === 'dot+') return setT({ dots: [...T.dots, T.accent] });
    if (a === 'dot-') { if (tgt === 'dot' + (T.dots.length - 1)) tgt = 'ink'; return setT({ dots: T.dots.slice(0, -1) }); }
    if (a === 'preset') {
      const nm = main.querySelector('.pname').value.trim().slice(0, 30) || `My colours ${mine().length + 1}`;
      saveMine([...mine(), { name: nm, paper: T.paper, ink: T.ink, accent: T.accent, dots: T.dots }]); return paint();
    }
    // page look
    const lb = e.target.closest('[data-look]');
    if (lb && D.data.pages[cur.sel]) {
      const k = lb.dataset.look, v = lb.dataset.v, pg = D.data.pages[cur.sel], lk = pg.look || {};
      const def = { align: 'center', place: 'middle', bg: pg.layout === 'divider' ? 'ink' : 'paper' };
      const look = k === 'flip' ? { flip: lk.flip ? null : true }
        : k === 'size' ? { size: Math.min(1.5, Math.max(0.7, Math.round(((lk.size ?? 1) + 0.1 * +v) * 10) / 10)) }
        : { [k]: v === def[k] ? null : v };
      return run(() => D.edit(n, { look }));
    }
    const im = e.target.closest('.frame [data-img]'); if (im) pickImage();
  });
  const setColour = c => {
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return flash('A colour looks like #292d7a');
    const T = cur.design.data.theme, t = tgt.startsWith('dot') ? { dots: T.dots.map((x, i) => i === +tgt.slice(3) ? c : x) } : { [tgt]: c };
    try { cur.design.set({ theme: t }); } catch (err) { flash(err.message); }
  };
  // a new page from the + button: list layouts need at least one item to start from
  const blank = l => LAYOUTS[l].items ? { items: Array.from({ length: LAYOUTS[l].items.min }, () => ({})) } : {};
  main.addEventListener('change', e => {
    if (!cur) return;
    if (e.target.id === 'mkSize') try { cur.design.set({ theme: { size: +e.target.value / 100 } }); } catch (err) { flash(err.message); }
    if (e.target.classList.contains('hex')) setColour(e.target.value.trim());
    if (e.target.id === 'mkLay') try { cur.design.edit(cur.sel + 1, { layout: e.target.value, fields: LAYOUTS[e.target.value].items && !cur.design.data.pages[cur.sel].items ? blank(e.target.value) : {} }); } catch (err) { flash(err.message); paint(); }
    if (e.target.classList.contains('mname') && e.target.value.trim()) try { cur.design.set({ name: e.target.value }); } catch (err) { flash(err.message); }
  });
  // text: while typing you see the raw words (with *accent* marks); leaving the box saves it through the design
  const raw = path => { const p = cur.design.data.pages[cur.sel], [a, i, k] = path.split('.'); return (a === 'items' ? p.items?.[i]?.[k] : p.f[a]) ?? ''; };
  main.addEventListener('focusin', e => { const el = e.target.closest('[data-f]'); if (el && cur) { el.textContent = raw(el.dataset.f); el.classList.remove('ph'); } });
  main.addEventListener('focusout', e => {
    const el = e.target.closest('[data-f]'); if (!el || !cur) return;
    const v = el.innerText.replace(/\n$/, ''), path = el.dataset.f;
    if (v === raw(path)) return paint();
    const [a, i, k] = path.split('.'), pg = cur.design.data.pages[cur.sel];
    const fields = a === 'items' ? { items: pg.items.map((it, j) => j === +i ? { ...it, [k]: v } : it) } : { [a]: v };
    try { cur.design.edit(cur.sel + 1, { fields }); } catch (err) { flash(err.message); paint(); }
  });
  main.addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.closest('[data-f]')) e.target.blur();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pk]')) { e.preventDefault(); e.target.click(); }
  });
  main.addEventListener('input', e => { if (e.target.id === 'mkSize') e.target.nextElementSibling.textContent = e.target.value + '%'; });
  // images: click a spot to pick one, or drop one on it (the drop stays here: it must not open as a PDF)
  const pickImage = () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' }); i.onchange = () => i.files[0] && useImage(i.files[0]); i.click(); };
  main.addEventListener('dragover', e => { const im = e.target.closest('.frame [data-img]'); if (im) { e.preventDefault(); e.stopPropagation(); im.classList.add('over'); } });
  main.addEventListener('dragleave', e => e.target.closest?.('[data-img]')?.classList.remove('over'));
  main.addEventListener('drop', e => { const im = e.target.closest('.frame [data-img]'); if (!im) return; e.preventDefault(); e.stopPropagation(); const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) useImage(f); else flash('Drop an image file (PNG, JPG, WebP or GIF)'); });
  // a big photo is scaled down to 2400 px on its long side, so designs stay small
  async function useImage(file) {
    if (!cur) return;
    if (file.size > 40e6) return flash('That image is over 40 MB');
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    const im = new Image(); im.src = url; await im.decode().catch(() => {});
    let out = url;
    if (Math.max(im.naturalWidth, im.naturalHeight) > 2400 || file.size > 3e6) {
      const k = 2400 / Math.max(im.naturalWidth, im.naturalHeight, 2400), c = Object.assign(document.createElement('canvas'), { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) });
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); out = c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9);
    }
    try { cur.design.edit(cur.sel + 1, { fields: { image: out } }); } catch (err) { flash(err.message); }
  }
  let flashT = 0;
  function flash(msg) { const m = main.querySelector('.merr'); if (!m) return; m.textContent = msg; m.hidden = false; clearTimeout(flashT); flashT = setTimeout(() => { m.hidden = true; }, 6000); }
  const pagesHTML = o => o.design.data.pages.map(p => pageHTML(p, o.design.data));
  async function exportAs(type) { const d = cur.design.data, F = FORMATS[d.format]; try { await bb.exportDesign(d.name, pagesHTML(cur), F.w, F.h, type); } catch (err) { flash(err.message); } }

  // ---- the AI's tools: they run on the design the chat belongs to, even if another one is on screen.
  // Every change answers with fits: false if something runs off the page, so the AI shortens it.
  function fits(o, n) {
    const box = Object.assign(document.createElement('div'), { style: 'position:fixed;left:-30000px;top:0', innerHTML: pageHTML(o.design.data.pages[n - 1], o.design.data) });
    document.body.append(box);
    const mk = box.firstElementChild, r = mk.getBoundingClientRect();
    const out = [...mk.querySelectorAll('h1,h2,h3,h4,p,li,.num,.big,.cols,.grid,ol')].some(el => { const b = el.getBoundingClientRect(); return b.bottom > r.bottom - 20 || b.right > r.right + 1 || b.top < r.top - 1 || el.scrollWidth > el.clientWidth + 2; });
    box.remove(); return !out;
  }
  const shown = (o, n) => { if (o === cur) { cur.sel = n - 1; paint(); } const ok = fits(o, n); return ok ? { page: n } : { page: n, fits: false, note: 'Something runs off the page or into the margin: shorten the text or split the page, then check with page_image.' }; };
  const TOOLS = {
    design_info: o => o.design.info(),
    add_page: (o, a) => shown(o, o.design.add(a).page),
    edit_page: (o, a) => shown(o, o.design.edit(a.page, a).page),
    delete_page: (o, a) => o.design.remove(a.page),
    move_page: (o, a) => o.design.move(a.page, a.to),
    set_design: (o, a) => o.design.set(a),
    page_image: async (o, a) => { const d = o.design.data, F = FORMATS[d.format], p = d.pages[a.page - 1]; if (!p) throw new Error(`There is no page ${a.page}`); return { image: await bb.designImage(pageHTML(p, d), F.w, F.h) }; },
  };

  return {
    // on = the Make view is showing
    show(v) { on = v; if (v && !list.length) refresh(); paint(); },
    owns: key => open.has(key),
    async tool(key, name, args) { const o = open.get(key); if (!o) throw new Error('That design is no longer open'); if (!TOOLS[name]) throw new Error(`${name} is not a design tool`); return TOOLS[name](o, args ?? {}); },
    item(key, item) {
      const o = open.get(key); if (!o) return;
      const c = o.turn;
      if (item.kind === 'init') { if (c && item.session) { c.sid = item.session; c.engine = o.engine; } } else c?.log.push(item);
      if (item.kind === 'done') o.turn = null;
      save(o); o.chat.add(item);
    },
    key(e) { // Ctrl+Z / Ctrl+Y undo and redo the design when you are not typing
      if (!cur || e.target.closest('[data-f],input,textarea,select,dialog')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); return k === 'y' || e.shiftKey ? cur.design.redo() : cur.design.undo(); }
    },
    refresh,
  };
}
