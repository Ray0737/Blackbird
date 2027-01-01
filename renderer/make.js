// Make view: slides, posters, posts and stories. Pick what it is for, say what it is about, set the look and an opening
// layout, and the AI designs it by your rules; then touch up any piece by hand (make-canvas.js) or keep asking in the chat.
// Pages change only through src/design.js, so the AI's steps and yours never clash and every step can be undone.
// With a work folder open, designs, rules, images and exports are files in it (src/work.js), like a folder in VS Code.
import { FORMATS, PLAIN, LAYOUTS, pageHTML, pageList } from './make-layouts.js';
import { STARTS, STYLES, FONTS, SLOT, IMG_FILE, startEls, typeOf } from './make-free.js';
import { createDesign } from '../src/design.js';
import { createChat, setPlace } from './chat.js';
import { createCanvas, describe } from './make-canvas.js';
import { ask, dropdown, exportPop, icon, mentionIn, toast, toggleDir, treeHTML } from './ui.js';
import { pickColour, closeColour } from './colour-pick.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nice = s => s[0].toUpperCase() + s.slice(1);
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
// a small box with the format's shape, for the design list
const shape = (f, s = 26) => { const F = FORMATS[f] ?? FORMATS.slides, k = s / Math.max(F.w, F.h); return `<i class="fshape" style="width:${Math.round(F.w * k)}px;height:${Math.round(F.h * k)}px"></i>`; };
// presets: the built-in colours, then yours (colours, font and text sizes; saved in this app, up to 20)
const MINE = 'bb-make-presets';
const mine = () => { try { const a = JSON.parse(localStorage.getItem(MINE)); return Array.isArray(a) ? a : []; } catch { return []; } };
const saveMine = a => localStorage.setItem(MINE, JSON.stringify(a.slice(0, 20)));
const presets = () => mine().map((p, i) => ({ k: 'c' + i, ...p })); // only yours: nothing built in
const colours = p => JSON.stringify([p.paper, p.ink, p.accent, p.dots].map(c => String(c).toLowerCase()));
const swatch = p => `<i class="sw" style="background:${p.paper}"><i style="background:${p.ink}"></i><i style="background:${p.accent}"></i>${p.dots.slice(0, 2).map(c => `<i style="background:${c}"></i>`).join('')}</i>`;
// the rules a new user starts from; they can change every line
export const DEFAULT_RULES = `# Design rules

- Keep it plain: thin lines and space, not filled grey boxes. No shadows, no gradients.
- Line everything up on 3 or 4 columns and leave big areas empty.
- One colour for text and lines, one accent colour for the key words.
- Titles under 8 words, points under 20 words. One idea per page.
- Bold for titles and names only.
- No small label above a heading.
- Every page looks different, but clearly from the same set.
`;
// the three ways in; posts and stories share one
const WAYS = [{ f: 'slides', name: 'Slides', note: 'For a talk or a class', start: 'cards' }, { f: 'poster', name: 'Poster', note: 'A4, to print or pin up', start: 'event' }, { f: 'post', name: 'Post or story', note: 'For Instagram, LINE and stories', start: 'statement' }];

export function createMaker({ side, main, tools, chatBox, panel, exportBtn, setPanel = () => {}, settings, onEmpty = () => {}, onOpen = () => {} }) {
  let list = [], work = null, cur = null, on = false, styling = false, tgt = 'ink'; // styling: the Edit panel is showing; tgt: the colour being picked
  let step = 'home', draft = null; // the new-design screens: home (what is it), setup (about, look, layout)
  let picking = null;              // the add-page screen in an open design: { start, brief }
  const opened = new Set();        // unfolded folders in the list: all start folded, like VS Code
  const open = new Map(); // id -> { id, design, chats, cid, chat, turn, sel, folder }
  const saveT = new Map();
  const write = o => { clearTimeout(saveT.get(o.id)); saveT.delete(o.id); const { assets, ...d } = o.design.data; return bb.saveDesign(o.id, { ...d, ...(o.folder ? { folder: true } : { assets }), chats: o.chats, cid: o.cid, at: Date.now() }).then(refresh); };
  const save = o => { clearTimeout(saveT.get(o.id)); saveT.set(o.id, setTimeout(() => write(o), 300)); };
  const flush = () => Promise.all([...saveT.keys()].map(id => open.get(id)).filter(Boolean).map(write));
  const refresh = async () => { [list, work] = await Promise.all([bb.designs(), bb.work([...opened])]); setPlace(work?.name); paintSide(); if (on && !cur) paintWork(); };
  // a new design starts plain (black on white): you build the colours, or pick one of your presets at the bottom
  const freshDraft = f => ({ format: f, start: 'auto', brief: '', theme: { ...PLAIN, dots: [...PLAIN.dots] } });

  // ---- sidebar: the work folder as files, then the designs kept inside the app
  tools.innerHTML = `<button class="btn ghost sm sq" data-a="new" title="New design" aria-label="New design">${icon('plus')}</button><button class="btn ghost sm sq" data-a="folder" title="Open a work folder" aria-label="Open a work folder">${icon('open')}</button>`;
  tools.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'new') { cur = null; step = 'home'; paint(); paintSide(); } if (a === 'folder') pickFolder(); };
  const row = (id, name, format, pages, cls = '') => `<div class="tab mrow${id === cur?.id ? ' on' : ''}${cls}" data-id="${id}" title="${esc(name)}">${icon(FORMATS[format] ? 'f-' + format : 'f-slides')}<span><b>${esc(name)}</b><small>${FORMATS[format]?.name ?? ''} · ${pages} page${pages === 1 ? '' : 's'}</small></span><button data-a="del" aria-label="Delete ${esc(name)}" title="Delete">${icon('trash')}</button></div>`;
  function paintSide() {
    side.innerHTML = (work ? treeHTML(work, opened, { on: cur?.id }) : '')
      + (list.length || !work ? `<h2>${work ? 'Kept in Blackbird' : 'Designs'}</h2>` + (list.map(d => row(d.id, d.name, d.format, d.pages)).join('') || '<p class="none">Nothing made yet</p>') : '');
  }
  side.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a, r = e.target.closest('.tab');
    if (a === 'showdir') return bb.showFile(); if (a === 'closedir') return setFolder(async () => { await bb.closeWork(); return null; });
    if (!r) return;
    if (a === 'mention') return mention(r.dataset.rel);
    if (r.dataset.id) { if (a === 'del') { const f = work?.files.find(x => x.id === r.dataset.id); return askDelete(f ? { id: f.id, name: f.title, file: f.rel } : list.find(x => x.id === r.dataset.id)); } return openDesign(r.dataset.id); }
    const { rel, kind } = r.dataset;
    if (kind === 'dir') { toggleDir(opened, rel); return refresh(); }
    if (kind === 'rules') return settings('rules');
    if (kind === 'image' && !rel.startsWith('output/') && canvasNow()) return placeFile(rel); // onto the open page
    bb.openFile(rel);
  };
  // @path into the open design's chat, so the AI reads that file (read_file)
  function mention(rel) { if (!rel) return; if (!cur) return toast('Open or start a design first, then mention files in its chat'); setPanel('chat'); mentionIn(cur.chat.el.querySelector('textarea'), rel); }
  side.addEventListener('dragstart', e => { const r = e.target.closest?.('[data-kind="image"]'); if (r) e.dataTransfer.setData('application/x-bb-image', r.dataset.rel); });
  // changing folder closes the designs that live in the old one, after their last changes are written
  async function setFolder(pick) {
    await flush(); const was = work?.path, w = await pick();
    if (w?.path !== was) for (const o of [...open.values()]) if (o.folder) { if (o.turn) bb.stop(o.id); clearTimeout(saveT.get(o.id)); saveT.delete(o.id); o.chat.el.remove(); drop(o); open.delete(o.id); if (cur === o) { cur = null; step = 'home'; } }
    opened.clear(); await refresh(); paint();
  }
  const addPage = () => { picking = { start: 'cards', brief: '' }; canvas.clear(); paint(); main.querySelector('#mkBrief')?.focus(); };
  const pickFolder = () => setFolder(() => bb.pickWork());
  bb.onWork(async ids => { // files changed on disk
    await refresh();
    for (const id of ids) { const o = open.get(id); if (o) try { o.design.load(await bb.loadDesign(id)); syncPics(o); } catch (e) { toast(`${o.design.data.name} was changed outside Blackbird, but the file cannot be read: ${why(e)}`, true); } }
  });
  const why = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  // delete asks first, in the same popup as clearing the handwriting
  async function askDelete(d) {
    if (!d) return;
    if (!await ask({ title: 'Delete this design', text: `<b>${esc(d.name)}</b> ${d.file ? 'goes to the recycle bin and its chats are erased.' : 'and its chats will be erased. This can\'t be undone.'}`, ok: 'Delete design', danger: true })) return;
    const o = open.get(d.id); if (o?.turn) bb.stop(d.id);
    clearTimeout(saveT.get(d.id)); saveT.delete(d.id);
    if (o) { o.chat.el.remove(); drop(o); open.delete(d.id); } if (cur?.id === d.id) { cur = null; step = 'home'; }
    await bb.deleteDesign(d.id); await refresh(); paint();
  }
  async function openDesign(id, data) {
    let o = open.get(id);
    if (!o) {
      let raw, design; try { raw = data ?? await bb.loadDesign(id); design = createDesign(raw); } catch (e) { return toast(`This design cannot be opened: ${why(e)}`, true); }
      o = { id, design, chats: raw.chats ?? [], cid: raw.cid ?? null, sel: 0, turn: null, folder: !!work?.files.some(f => f.id === id), pics: {} };
      o.design.onChange(() => { save(o); if (o === cur) paint(); });
      o.chat = createChat(chatBox, {
        hint: 'Say what to make or change, e.g. "6 slides on climate change for my M.5 science class" or "make page 3 shorter".',
        send: (text, opts) => {
          let c = o.chats.find(c => c.cid === o.cid);
          if (!c) { c = { cid: Date.now().toString(36), sid: null, title: text.replace(/\s+/g, ' ').slice(0, 48), at: Date.now(), log: [] }; o.chats.push(c); o.cid = c.cid; }
          const past = c.log.slice(); c.log.push({ kind: 'you', text, pics: opts.pics }); c.at = Date.now(); o.turn = c; o.engine = opts.engine; save(o); o.chat.setHist(o.chats, o.cid); if (o === cur && !o.design.data.pages.length) paint();
          const note = [o.note, where(o)].filter(Boolean).join(' '); o.note = null; // what "this page" and "it" mean, for the AI only
          return bb.send(id, note ? `${text}\n\n(${note})` : text, { ...opts, kind: 'design', session: (c.engine ?? 'claude') === opts.engine ? c.sid : null, past });
        },
        stop: () => bb.stop(id),
        pick: cid => { o.cid = cid; o.chat.load(o.chats.find(c => c.cid === cid)?.log ?? []); o.chat.setHist(o.chats, o.cid); save(o); },
        settings,
        more: () => [['Add a page', addPage], ['Change colours and text', () => setPanel('edit')]],
        fresh: () => { o.cid = null; o.chat.load([]); o.chat.setHist(o.chats, null); save(o); },
      });
      o.chat.el.querySelector('.box').insertAdjacentHTML('afterbegin', '<div class="csel" hidden></div>');
      o.chat.load(o.chats.find(c => c.cid === o.cid)?.log ?? []); o.chat.setHist(o.chats, o.cid);
      open.set(id, o); syncPics(o);
    }
    if (cur !== o) { canvas.clear(); picking = null; }
    cur = o; onOpen(); paint(); paintSide(); return o;
  }
  const where = o => { const d = o.design.data; if (!d.pages.length) return ''; const p = o === cur ? canvas.picked() : []; return `The user is on page ${o.sel + 1} of ${d.pages.length}${p.length ? `, with ${p.map(e => e.id).join(', ')} selected` : ''}.`; };
  // start an AI turn from a button: the brief shows in the chat, the note goes along unseen
  const tell = (o, text, note = '') => { setPanel('chat'); o.note = note; o.chat.el.querySelector('textarea').value = text; o.chat.el.querySelector('.send').click(); };

  // ---- pictures: the design keeps them as data URLs (export needs that); the screen draws them from blob URLs, which stay light
  function syncPics(o) {
    for (const [k, url] of Object.entries(o.design.data.assets)) if (o.pics[k]?.url !== url) {
      if (o.pics[k]) URL.revokeObjectURL(o.pics[k].blob);
      const [head, b64] = url.split(','), bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      o.pics[k] = { url, blob: URL.createObjectURL(new Blob([u8], { type: head.slice(5, head.indexOf(';')) })) };
    }
    o.view = Object.fromEntries(Object.entries(o.pics).map(([k, p]) => [k, p.blob]));
  }
  const drop = o => Object.values(o.pics).forEach(p => URL.revokeObjectURL(p.blob));
  const seen = o => ({ ...o.design.data, assets: o.view });
  async function addPicture(o, name, bytes, url) { // -> the name the page uses
    const clean = String(name).replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim() || 'image.png'; let ref;
    if (o.folder) ref = await bb.addImage(clean, bytes);
    else { const ext = clean.match(IMG_FILE)[0], base = clean.slice(0, -ext.length).replace(/^\.+/, '').slice(0, 80) || 'image'; let n = 1; do ref = `images/${base}${n > 1 ? ' ' + n : ''}${ext}`; while (o.design.data.assets[ref] && ++n); }
    o.design.asset(ref, url); syncPics(o); return ref;
  }
  async function needPicture(o, ref) { if (o.design.data.assets[ref] || !o.folder) return; o.design.asset(ref, await bb.workImage(ref)); syncPics(o); }
  async function placeFile(rel, at) { try { await needPicture(cur, rel); const el = at && canvasNow().page.els.find(e => e.id === at); el ? changePage({ change: [{ id: at, src: rel }] }) : placeImage(rel); } catch (e) { flash(why(e)); } }
  async function placeImage(src) { // a new image keeps the picture's own shape
    const { F } = canvasNow(), im = new Image(); im.src = cur.view[src]; await im.decode().catch(() => {}); if (!canvasNow()) return;
    const k = Math.min(F.w * 0.5 / (im.naturalWidth || 4), F.h * 0.5 / (im.naturalHeight || 3)), w = Math.round((im.naturalWidth || 4) * k), h = Math.round((im.naturalHeight || 3) * k);
    canvas.add('image', { src, w, h, x: Math.round((F.w - w) / 2), y: Math.round((F.h - h) / 2) });
  }

  // ---- the free page on screen, edited by hand
  const canvasNow = () => { const d = cur?.design.data, page = d?.pages[cur.sel]; return on && cur?.live && page?.layout === 'free' && !picking ? { design: cur.design, data: seen(cur), F: FORMATS[d.format], page, n: cur.sel + 1 } : null; };
  function changePage(ops) { if (!ops) { paint(); return true; } try { cur.design.edit(cur.sel + 1, ops); return true; } catch (err) { paint(); flash(err.message); return false; } }
  const canvas = createCanvas(main, {
    now: canvasNow, change: changePage,
    pickImage: then => pickFile(async f => { const o = cur, p = await readImage(f); if (p) then(await addPicture(o, f.name, p.bytes, p.url)); }),
    ask: () => { setPanel('chat'); cur.chat.el.querySelector('textarea').focus(); }, pageTools: () => pageTools(),
    onSelect: els => { const c = cur?.chat.el.querySelector('.csel'); if (!c) return; c.hidden = !els.length; c.textContent = els.length === 1 ? `Picked: ${describe(els[0])}` : `Picked: ${els.length} things`; },
  });

  // ---- the middle: the new-design screens, or the open design
  function paint() {
    if (canvas.busy) return; // drawn again when the drag or the typing ends
    for (const o of open.values()) o.chat.el.hidden = !on || o !== cur;
    document.body.classList.toggle('making', on && !cur); // no chat yet: the choices get the whole width
    if (on) onEmpty(!cur); // no design open: the chat panel says to start one
    if (!cur) return step === 'home' ? paintHome() : paintSetup();
    const d = cur.design.data, F = FORMATS[d.format], n = d.pages.length, V = seen(cur); if (n && picking?.first) picking = null;
    cur.sel = Math.min(cur.sel, Math.max(0, n - 1));
    // live = a page was clicked: it is the one you edit, with its tools; until then every page is a picture and the view scrolls freely
    const pg = d.pages[cur.sel], isFree = pg?.layout === 'free', live = !!cur.live && !picking && !!n, keep = main.querySelector('.thumbs')?.scrollTop ?? 0, pick = picking || !n;
    const was = main.querySelector('.stage'), at = !pick && was?.dataset.d === cur.id ? [was.scrollLeft, was.scrollTop] : null; // stay where you were
    // every page, one under another like a PDF: the current one is the page you edit, the rest are pictures that pick a page when clicked
    const peek = i => `<div class="pframe" data-i="${i}" style="aspect-ratio:${F.w}/${F.h};--ar:${F.w / F.h};--z:${cur.zoom ?? 1}" title="Page ${i + 1}"><div class="tin" data-w="${F.w}">${pageHTML(d.pages[i], V, { show: true })}</div></div>`;
    main.innerHTML = `<div class="medit">
      <div class="mbar"><input class="mname" value="${esc(d.name)}" aria-label="Design name" title="${F.name} · ${F.w}×${F.h}" spellcheck="false">${n ? `<button class="btn ghost sq" data-a="present" title="Present full screen (F5)" aria-label="Present">${icon('f-slides')}</button>` : ''}<span class="grow"></span>
        ${pg && !isFree ? `<select id="mkLay" aria-label="Layout of this page">${Object.keys(LAYOUTS).map(k => `<option value="${k}"${k === pg.layout ? ' selected' : ''}>${nice(k)}</option>`).join('')}</select>` : ''}</div>
      ${isFree && live ? '<div class="ctx" role="toolbar" aria-label="Edit the page"></div>' : ''}
      <div class="mbody"><div class="thumbs">${d.pages.map((p, i) => `<div class="th${i === cur.sel && !picking ? ' on' : ''}" data-i="${i}"><span>${i + 1}</span><div class="tbox" style="aspect-ratio:${F.w}/${F.h}"><div class="tin" data-w="${F.w}">${pageHTML(p, V, { show: true })}</div></div></div>`).join('')}
        <div class="thadd"><button class="btn${pick ? ' on' : ''}" data-a="add">${icon('plus')}Page</button></div></div>
        <div class="stage${pick ? '' : ' pages'}" data-d="${cur.id}">${pick && !n && cur.turn ? '<div class="mnone"><b>The AI is designing</b><p>Pages show up here as it makes them.</p></div>' : pick ? pickHTML(!n) : !live ? d.pages.map((p, i) => peek(i)).join('') : `${d.pages.slice(0, cur.sel).map((p, i) => peek(i)).join('')}<div class="frame edit${isFree ? ' free' : ''}" style="aspect-ratio:${F.w}/${F.h};--ar:${F.w / F.h};--z:${cur.zoom ?? 1}"><div class="fin" data-w="${F.w}">${pageHTML(pg, V, { edit: true })}</div></div>
          ${isFree ? '' : `<div class="plook">${lookHTML(pg)}<span class="look">${pageTools()}</span></div>`}${d.pages.slice(cur.sel + 1).map((p, i) => peek(cur.sel + 1 + i)).join('')}`}<p class="merr" hidden></p></div></div>
      ${pick ? '' : `<div id="mzoom"><button class="btn sq" data-a="undo" title="Undo (Ctrl+Z)" aria-label="Undo" ${cur.design.canUndo ? '' : 'disabled'}>${icon('undo')}</button><button class="btn sq" data-a="redo" title="Redo (Ctrl+Y)" aria-label="Redo" ${cur.design.canRedo ? '' : 'disabled'}>${icon('redo')}</button>
        <i class="zsep"></i><button class="btn sq" data-a="pprev" title="Previous page" aria-label="Previous page" ${cur.sel ? '' : 'disabled'}>${icon('prev')}</button><input class="num" id="mkPg" value="${cur.sel + 1}" inputmode="numeric" aria-label="Page number" title="Type a page and press Enter"><span class="unit">/ ${n}</span><button class="btn sq" data-a="pnext" title="Next page" aria-label="Next page" ${cur.sel < n - 1 ? '' : 'disabled'}>${icon('next')}</button>
        <i class="zsep"></i><button class="btn sq" data-a="zout" title="Zoom out (Ctrl+scroll)" aria-label="Zoom out">${icon('minus')}</button><input class="num" id="mkPct" inputmode="numeric" aria-label="Zoom percent" title="Type a zoom and press Enter"><span class="unit">%</span><button class="btn sq" data-a="zin" title="Zoom in (Ctrl+scroll)" aria-label="Zoom in">${icon('plus')}</button><button class="btn sq" data-a="zfit" title="Show the whole page" aria-label="Show the whole page">${icon('fit')}</button>
        <i class="zsep"></i><button class="btn primary sq exp" data-a="export" title="Export this design as a PDF or images (Ctrl+S)" aria-label="Export" ${n ? '' : 'disabled'}>${icon('save')}</button></div>`}</div>`;
    main.querySelector('.mname').after(exportBtn); exportBtn.disabled = !n; paintPanel();
    for (const s of main.querySelectorAll('select')) dropdown(s);
    main.querySelector('.thumbs').scrollTop = keep; if (cur.seen !== cur.sel) { cur.seen = cur.sel; main.querySelector('.th.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    fit(); canvas.draw(); if (framed) watch.unobserve(framed); framed = main.querySelector('.frame,.pframe'); drawn = framed?.clientWidth; if (framed) watch.observe(framed); if (at) { const s = main.querySelector('.stage'); [s.scrollLeft, s.scrollTop] = at; } // its width also changes with a scrollbar
    if (!pick && cur.at !== cur.sel) { cur.at = cur.sel; main.querySelector(live ? '.frame' : `.pframe[data-i="${cur.sel}"]`)?.scrollIntoView({ block: at ? 'nearest' : 'start' }); } // picked another way than by scrolling: show it
  }
  // pages are drawn at full size and scaled down to their box
  const fit = () => main.querySelectorAll('.tin,.fin').forEach(el => { el.style.transform = `scale(${el.parentElement.clientWidth / +el.dataset.w})`; if (el.classList.contains('fin') || el.parentElement.classList.contains('pframe')) { const p = main.querySelector('#mkPct'); if (p && p !== document.activeElement) p.value = Math.round(el.parentElement.clientWidth / +el.dataset.w * 100); } });
  // resizing inside the observer's own callback loops it ("ResizeObserver loop completed..."): do it on the next frame
  let fitting = 0;
  const watch = new ResizeObserver(() => { cancelAnimationFrame(fitting); fitting = requestAnimationFrame(() => { if (on) { fit(); const wide = framed?.clientWidth; if (cur && !canvas.busy && wide !== drawn) { drawn = wide; canvas.draw(); } } }); }); watch.observe(main); let framed = null, drawn = 0;

  // the look, in three parts split by a line: Colours (circles: click one for its colour popup, or type its hex),
  // Text (font, sizes), Presets (only the ones you saved). Short pairs sit side by side.
  // lists of colours beside the first one: key in tgt -> [theme field, how many more, the first one, label]
  const LIST = { back: ['backs', 5, 'paper', 'Background'], inkx: ['inks', 4, 'ink', 'Text'], accx: ['accents', 4, 'accent', 'Accent'], dot: ['dots', 6, null, 'Dot'] };
  const listOf = k => /^(back|inkx|accx|dot)(\d)$/.exec(k);
  // back to how a new design starts: the small button shows only when something was changed
  const reset = (what, label) => `<button class="btn ghost sm sq" data-a="reset" data-r="${what}" title="Reset ${label}" aria-label="Reset ${label}">${icon('reset')}</button>`;
  const family = k => { const m = listOf(k); return m ? [m[1], +m[2] + (m[1] === 'dot' ? 0 : 1)] : [{ paper: 'back', ink: 'inkx', accent: 'accx' }[k], 0]; }; // a colour's row, and its place in it
  const countOf = (t, k) => (t[LIST[k][0]] ?? []).length + (k === 'dot' ? 0 : 1);
  const plainOf = k => { const [r, i] = family(k); return r === 'dot' ? PLAIN.dots[i] ?? PLAIN.dots[0] : PLAIN[LIST[r][2]]; };
  const nameOf = (t, k) => { const [r, i] = family(k), n = countOf(t, r); return LIST[r][3] + (n > 1 || r === 'dot' ? ` ${i + 1}` : ''); };
  function styleHTML(t, d) {
    if (family(tgt)[1] >= countOf(t, family(tgt)[0])) tgt = 'ink'; // the picked colour is gone (undo, or removed)
    const now = colours(t), T = typeOf(d), base = typeOf({ format: d.format }), size = Math.round((t.size ?? 1) * 100);
    const ball = (k, c) => { const l = nameOf(t, k); return `<button class="ball${tgt === k ? ' on' : ''}" data-c="${k}" data-colour-anchor data-label="${l}" title="${l} ${c}" aria-label="${l}: change colour" aria-haspopup="dialog" style="--c:${c}"></button>`; };
    // the first colour, its extra ones, and + (dots have no separate first one)
    const balls = k => { const [f, max, first, label] = LIST[k], xs = t[f] ?? []; return (first ? ball(first, t[first]) : '') + xs.map((c, i) => ball(k + i, c)).join('') + `<button class="btn ghost sm sq" data-a="${k}+" title="Add a colour" aria-label="Add a ${label.toLowerCase()} colour" ${xs.length >= max ? 'disabled' : ''}>${icon('plus')}</button>`; };
    const row = (label, body, cls = '') => `<div class="lr${cls}"><span class="lk">${label}</span><div class="lv">${body}</div></div>`;
    const label = nameOf(t, tgt), can = countOf(t, family(tgt)[0]) > 1;
    const recoloured = colours(t) !== colours(PLAIN) || ['backs', 'inks', 'accents'].some(k => t[k]?.length), retyped = t.font || t.type || size !== 100;
    return `<div class="lpanel">
      <section class="lsec"><h3>Colours${recoloured ? reset('colours', 'all colours') : ''}</h3>
        <div class="lpair">${row('Background', balls('back'))}${row('Text', balls('inkx'))}</div>
        <div class="lpair">${row('Accent', balls('accx'))}${row('Dots', balls('dot'))}</div>
        ${row('Hex: ' + esc(label), `<i class="hexsw" style="background:${tgtColour(t)}"></i><input class="hex" value="${esc(tgtColour(t))}" aria-label="Hex colour of the picked circle" spellcheck="false" maxlength="7">${tgtColour(t).toLowerCase() !== plainOf(tgt) ? reset('colour', label.toLowerCase()) : ''}${can ? `<button class="btn ghost sm sq danger" data-a="uncolour" title="Remove ${label.toLowerCase()} (Delete)" aria-label="Remove ${label.toLowerCase()}">${icon('trash')}</button>` : ''}`)}
      </section>
      <section class="lsec"><h3>Text${retyped ? reset('text', 'font and sizes') : ''}</h3>
        <div class="lpair">${row('Font', `<select id="mkFont" aria-label="Font">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}"${(t.font ?? 'seed') === k ? ' selected' : ''}>${f.name}</option>`).join('')}</select>`)}${row('All text', `<input type="range" id="mkSize" min="70" max="150" step="5" value="${size}" aria-label="Text size"><b>${size}%</b>${size !== 100 ? reset('size', 'text size') : ''}`)}</div>
        ${row('Sizes', `<span class="tys">${STYLES.map(k => `<label><span>${nice(k)}</span><input class="val" data-ty="${k}" value="${T[k]}" inputmode="numeric" aria-label="${nice(k)} size">${T[k] !== base[k] ? reset('type:' + k, k + ' size') : '<i></i>'}</label>`).join('')}</span>`, ' top')}
      </section>
      <section class="lsec"><h3>Presets</h3>
        <div class="lpair">${row('Yours', `<span class="pals">${presets().length ? '' : '<span class="none">None yet</span>'}${presets().map(p => `<span class="pal${colours(p) === now ? ' on' : ''}" data-pk="${p.k}" role="button" tabindex="0" title="${esc(p.name)}">${swatch(p)}<span>${esc(p.name)}</span><button data-a="unpreset" aria-label="Delete preset ${esc(p.name)}" title="Delete preset">${icon('x')}</button></span>`).join('')}</span>`)}${row('Name', `<input class="pname" placeholder="Name this look" aria-label="Preset name" spellcheck="false"><button class="btn sm" data-a="preset">Save</button>`)}</div>
      </section></div>`;
  }
  // Edit, beside the chat: the same place and size as Lines in Files, so it never covers the page
  function paintPanel() {
    if (!cur || !styling) return;
    const top = panel.scrollTop, d = cur.design.data;
    panel.innerHTML = `<div class="chead"><b class="ctitle">Edit</b></div><div class="mstyle">${styleHTML(d.theme, d)}</div>`;
    for (const s of panel.querySelectorAll('select')) dropdown(s);
    panel.scrollTop = top;
  }
  const looks = () => cur ? panel : main; // where the style controls are: the Edit panel, or the setup page
  const both = (type, f) => { main.addEventListener(type, f); panel.addEventListener(type, f); };
  // a whole page's buttons, in the bar over it (the same place and icons as for a picked element)
  function pageTools() {
    const n = cur.design.data.pages.length, b = (a, ico, label, off) => `<button class="btn ghost sq${a === 'del' ? ' danger' : ''}" data-a="${a}" title="${label}" aria-label="${label}" ${off ? 'disabled' : ''}>${icon(ico)}</button>`;
    return `<span class="ctxl">Page ${cur.sel + 1}</span>${b('up', 'front', 'Move page up', !cur.sel)}${b('down', 'back', 'Move page down', cur.sel >= n - 1)}${b('copy', 'copy', 'Duplicate page')}${b('del', 'trash', 'Delete page')}`;
  }
  // zoom: 1 shows the whole page; the percent is of the page's real size, like in Files
  const zoomTo = z => {
    const f = main.querySelector('.frame,.pframe'), s = main.querySelector('.stage'); if (!f || !cur) return;
    const was = cur.zoom ?? 1; cur.zoom = Math.min(8, Math.max(0.25, z)); const k = cur.zoom / was;
    for (const p of main.querySelectorAll('.frame,.pframe')) p.style.setProperty('--z', cur.zoom); s.scrollLeft = (s.scrollLeft + s.clientWidth / 2) * k - s.clientWidth / 2; s.scrollTop = (s.scrollTop + s.clientHeight / 2) * k - s.clientHeight / 2; fit(); canvas.draw(); drawn = f.clientWidth;
  };
  const tgtColour = t => { const m = listOf(tgt); if (!m) return t[tgt]; const [f, , first] = LIST[m[1]]; return t[f]?.[+m[2]] ?? t[first ?? 'ink'] ?? t.dots[0]; };
  // the style controls work on the open design, or on the design being set up
  const themeNow = () => cur ? cur.design.data.theme : draft?.theme;
  function setTheme(theme) {
    if (cur) { try { cur.design.set({ theme }); } catch (err) { paint(); flash(err.message); } return; }
    try { const probe = createDesign({ format: draft.format, theme: draft.theme }); probe.set({ theme }); draft.theme = probe.data.theme; paintSetup(); } catch (err) { paintSetup(); flash(err.message); }
  }
  // a page's look, under the page: align, place, background, flip, size
  function lookHTML(pg) {
    const lk = pg.look || {}, bg = lk.bg ?? (pg.layout === 'divider' ? 'ink' : 'paper'), T = cur.design.data.theme;
    const seg = (k, v, cur, label) => `<button class="btn ghost sm${cur === v ? ' on' : ''}" data-look="${k}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;
    const sides = ['cover', 'list', 'image'].includes(pg.layout);
    return `<span class="look"><small>Align</small>${seg('align', 'center', lk.align ?? 'center', 'Center')}${seg('align', 'left', lk.align ?? 'center', 'Left')}</span>
      <span class="look"><small>Place</small>${seg('place', 'top', lk.place ?? 'middle', 'Top')}${seg('place', 'middle', lk.place ?? 'middle', 'Middle')}${seg('place', 'bottom', lk.place ?? 'middle', 'Bottom')}</span>
      <span class="look"><small>Background</small>${[['paper', T.paper, 'Background 1'], ...(T.backs ?? []).map((c, i) => ['back' + (i + 1), c, 'Background ' + (i + 2)]), ['ink', T.ink, 'Text colour'], ['accent', T.accent, 'Accent colour']].map(([v, c, l]) => `<button class="ball sm${bg === v ? ' on' : ''}" data-look="bg" data-v="${v}" title="${l} behind the page" aria-label="${l} behind the page" aria-pressed="${bg === v}" style="--c:${c}"></button>`).join('')}</span>
      ${sides ? `<button class="btn ghost sm${lk.flip ? ' on' : ''}" data-look="flip" aria-pressed="${!!lk.flip}" title="Image on the other side">Flip</button>` : ''}
      <span class="look"><small>Text</small><button class="btn ghost sm sq" data-look="size" data-v="-1" aria-label="Smaller text" title="Smaller text">${icon('minus')}</button><span class="lsz">${Math.round((lk.size ?? 1) * 100)}%</span><button class="btn ghost sm sq" data-look="size" data-v="1" aria-label="Bigger text" title="Bigger text">${icon('plus')}</button></span>`;
  }

  // ---- a new design, first screen: what is it? Three cards in a row
  const sample = (start, format, theme) => { const d = { format, theme, pages: [] }; return `<div class="tin" data-w="${FORMATS[format].w}">${pageHTML(startEls(start, FORMATS[format], d), d, { sample: true })}</div>`; };
  function paintHome() {
    const T = PLAIN;
    main.innerHTML = `<div class="mhome"><h1>What are we making?</h1><p class="lead">Pick one. The AI designs it by your rules, then you touch it up.</p>
      <div class="ways">${WAYS.map(w => `<button class="way" data-way="${w.f}"><span class="wpic"><span class="tbox" style="aspect-ratio:${FORMATS[w.f].w}/${FORMATS[w.f].h}">${sample(w.start, w.f, T)}</span></span><b>${icon('plus')}${w.name}</b><small>${w.note}</small></button>`).join('')}</div>
      <div class="mwork"></div></div>`;
    paintWork(); fit();
  }
  function paintWork() {
    const el = main.querySelector('.mwork'); if (!el) return;
    el.innerHTML = work ? `${icon('open')}<span>Working in <b title="${esc(work.path)}">${esc(work.name)}</b>. Designs, images and exports are saved there.</span><button class="btn" data-a="folder">Change</button>`
      : `${icon('open')}<span>Work in a folder, and designs, images and exports are saved there as files.</span><button class="btn" data-a="folder">Open folder</button>`;
  }
  // the opening layouts, three in a row
  const startsHTML = (format, theme, picked, auto) => `<div class="starts" role="radiogroup" aria-label="Opening layout">${auto ? `<button class="st${picked === 'auto' ? ' on' : ''}" data-start="auto" role="radio" aria-checked="${picked === 'auto'}"><span class="spic ai">${icon('spark')}</span><b>AI picks</b></button>` : ''}${Object.entries(STARTS).filter(([k]) => !auto || k !== 'blank').map(([k, s]) => `<button class="st${picked === k ? ' on' : ''}" data-start="${k}" role="radio" aria-checked="${picked === k}" title="${esc(s.about)}"><span class="spic${FORMATS[format].w > FORMATS[format].h ? ' wide' : ''}"><span class="tbox" style="aspect-ratio:${FORMATS[format].w}/${FORMATS[format].h};--ar:${FORMATS[format].w / FORMATS[format].h}">${sample(k, format, theme)}</span></span><b>${s.name}</b></button>`).join('')}</div>`;
  const composer = (brief, hint, rows = 2) => `<div class="cbx"><textarea id="mkBrief" rows="${rows}" spellcheck="false" placeholder="${esc(hint)}" aria-label="What is it about?">${esc(brief)}</textarea></div>`;
  // second screen: say what it is for, set the look for this work, pick the opening layout
  function paintSetup() {
    const top = main.scrollTop, F = FORMATS[draft.format], social = draft.format === 'post' || draft.format === 'story', d = { format: draft.format, theme: draft.theme };
    const HINT = { slides: 'What is it for? e.g. A 6-slide talk on plastic in the sea for my M.5 science class, ending with what students can do', poster: 'What is it for? e.g. A poster for our school science fair on 20 January in the main hall', post: 'What is it for? e.g. A post that invites people to join the robotics club', story: 'What is it for? e.g. A story that counts down to the open house on Friday' };
    main.innerHTML = `<div class="gbar mgbar"><button class="btn ghost sq" data-a="home" title="Back" aria-label="Back">${icon('prev')}</button><b>New ${F.name.toLowerCase()}</b><span class="lbl">${F.w}×${F.h}</span><span class="grow"></span>
        ${social ? `<div class="seg" role="radiogroup" aria-label="Size">${['post', 'story'].map(f => `<button class="${draft.format === f ? 'on' : ''}" data-fm="${f}" role="radio" aria-checked="${draft.format === f}">${FORMATS[f].name}</button>`).join('')}</div><i class="zsep"></i>` : ''}
        <button class="btn" data-a="empty" title="Open the page empty and design it yourself">Start by hand</button><button class="btn primary" data-a="make" title="The AI designs it from your words, the look and the layout">${icon('spark')}Make it</button></div>
      <div class="msetup"><p class="merr" hidden></p>
      ${composer(draft.brief, HINT[draft.format], 3)}
      <h2>Look</h2><div class="mstyle">${styleHTML(draft.theme, d)}</div>
      <h2 class="sep">Opening layout</h2>${startsHTML(draft.format, draft.theme, draft.start, true)}</div>`;
    for (const s of main.querySelectorAll('select')) dropdown(s);
    main.scrollTop = top; fit();
  }
  // + Page in an open design: the same choice for one page
  function pickHTML(first) {
    const d = cur.design.data; picking ??= { start: 'cards', brief: '', first };
    return `<div class="gbar mgbar">${first ? '' : `<button class="btn ghost sq" data-a="nopick" title="Back to page ${cur.sel + 1}" aria-label="Back to page ${cur.sel + 1}">${icon('prev')}</button>`}<b>${first ? 'Add the first page' : 'Add a page'}</b><span class="grow"></span><button class="btn" data-a="addempty" title="Add the layout with its sample words">Add empty</button><button class="btn primary" data-a="addai" title="The AI fills the layout in from your words">${icon('spark')}Make it</button></div>
      <div class="mpick">${composer(picking.brief, 'What is this page for? e.g. The three causes, one card each')}
      <h2>Opening layout</h2>
      ${startsHTML(d.format, d.theme, picking.start, false)}</div>`;
  }
  async function create(ai) {
    const { format, theme, start } = draft, brief = draft.brief.trim(), name = brief ? brief.replace(/\s+/g, ' ').split(' ').slice(0, 6).join(' ').slice(0, 60) : `New ${FORMATS[format].name.toLowerCase()}`;
    const design = createDesign({ name, format, theme }); if (start !== 'auto') design.add({ start }); else if (!ai) design.add({ start: 'blank' });
    const { assets, ...raw } = design.data; let id;
    if (work) id = await bb.createDesign(name, raw); else { id = newId(); await bb.saveDesign(id, { ...raw, at: Date.now() }); }
    await refresh(); draft = null; step = 'home';
    const o = await openDesign(id, raw);
    if (ai && o) tell(o, brief, start === 'auto' ? '' : `Page 1 already holds the opening layout "${start}", which the user picked: fill that page in with edit_page, then add the rest.`);
  }

  // ---- clicks and typing in the middle
  both('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a, brief = main.querySelector('#mkBrief');
    if (a === 'folder') return pickFolder();
    const st = e.target.closest('[data-start]')?.dataset.start;
    if (!cur) {
      const way = e.target.closest('[data-way]')?.dataset.way; if (way) { draft = freshDraft(way); step = 'setup'; paint(); main.scrollTop = 0; return main.querySelector('#mkBrief').focus(); }
      if (!draft) return;
      const fm = e.target.closest('[data-fm]')?.dataset.fm; if (fm) { draft.format = fm; return paintSetup(); }
      if (st) { draft.start = st; return paintSetup(); }
      if (a === 'home') { step = 'home'; return paint(); }
      if (a === 'make' && !draft.brief.trim()) return brief.focus();
      if (a === 'make' || a === 'empty') return create(a === 'make');
    } else if (picking) {
      if (st) { picking.start = st; const s = main.querySelector('.stage'), y = s.scrollTop; paint(); main.querySelector('.stage').scrollTop = y; return; }
      if (a === 'nopick') { picking = null; return paint(); }
      if (a === 'addai' && !picking.brief.trim()) return brief.focus();
      if (a === 'addai' && cur.turn) return flash('The AI is still working. Add the page empty, or wait until it is done.');
      if (a === 'addai' || a === 'addempty') {
        const { start, brief: words } = picking, at = cur.design.data.pages.length ? cur.sel + 2 : 1; picking = null; canvas.clear();
        const ai = a === 'addai'; cur.sel = at - 1; cur.live = true; cur.design.add({ start, at });
        if (ai) tell(cur, words.trim(), `The user just added page ${at} from the opening layout "${start}" for this: fill in that page with edit_page and leave the other pages alone.`);
        return;
      }
    }
    // style: the open design's, or the one being set up
    const T = themeNow();
    if (T) {
      if (a === 'unpreset') { const i = +e.target.closest('[data-pk]').dataset.pk.slice(1), m = mine(); m.splice(i, 1); saveMine(m); return paint(); }
      const pk = e.target.closest('[data-pk]')?.dataset.pk;
      if (pk) { const P = presets().find(p => p.k === pk); return setTheme({ paper: P.paper, backs: P.backs ?? [], ink: P.ink, inks: P.inks ?? [], accent: P.accent, accents: P.accents ?? [], dots: P.dots, font: P.font ?? null, type: { ...Object.fromEntries(STYLES.map(k => [k, null])), ...P.type } }); }
      const c = e.target.closest('[data-c]')?.dataset.c;
      if (c) { tgt = c; paint(); return openPicker(); }
      const pm = /^(back|inkx|accx|dot)\+$/.exec(a ?? '');
      if (pm) { const [f, , first] = LIST[pm[1]], xs = T[f] ?? []; tgt = pm[1] + xs.length; return setTheme({ [f]: [...xs, pm[1] === 'back' ? '#f4f4f4' : pm[1] === 'dot' ? T.accent : T[first]] }); }
      if (a === 'uncolour') return dropColour();
      const rs = e.target.closest('[data-r]')?.dataset.r;
      if (rs) return resetLook(rs);
      if (a === 'preset') {
        const nm = looks().querySelector('.pname').value.trim().slice(0, 30) || `My look ${mine().length + 1}`;
        saveMine([...mine(), { name: nm, paper: T.paper, ...(T.backs ? { backs: T.backs } : {}), ...(T.inks ? { inks: T.inks } : {}), ...(T.accents ? { accents: T.accents } : {}), ink: T.ink, accent: T.accent, dots: T.dots, ...(T.font ? { font: T.font } : {}), ...(T.type ? { type: T.type } : {}) }]); return paint();
      }
    }
    if (!cur) return;
    const pf = e.target.closest('.pframe'); if (pf) { cur.sel = cur.at = +pf.dataset.i; cur.live = true; canvas.clear(); return paint(); }
    if (e.target.classList.contains('stage') && cur.live && !canvas.picked().length) { cur.live = false; canvas.clear(); return paint(); } // the space around the pages: put the tools away
    const th = e.target.closest('.th'); if (th) { cur.sel = +th.dataset.i; cur.live = true; picking = null; canvas.clear(); return paint(); }
    const D = cur.design, n = cur.sel + 1;
    const run = f => { try { f(); } catch (err) { flash(err.message); } };
    if (a === 'add') return addPage();
    if (a === 'undo') return D.undo(); if (a === 'redo') return D.redo();
    if (a === 'up') return run(() => { cur.sel--; D.move(n, n - 1); });
    if (a === 'down') return run(() => { cur.sel++; D.move(n, n + 1); });
    if (a === 'copy') return run(() => { cur.sel++; canvas.clear(); D.copy(n); });
    if (a === 'del') return run(() => { canvas.clear(); D.remove(n); });
    if (a === 'noimg') return run(() => D.edit(n, { fields: { image: 'slot' } }));
    if (a === 'pprev' || a === 'pnext') { cur.sel += a === 'pnext' ? 1 : -1; canvas.clear(); return paint(); }
    if (a === 'zin' || a === 'zout') return zoomTo((cur.zoom ?? 1) * (a === 'zin' ? 1.2 : 1 / 1.2)); if (a === 'zfit') return zoomTo(1);
    if (a === 'present') return present(); if (a === 'export') return exportBtn.click();
    // a fixed-layout page's look
    const lb = e.target.closest('[data-look]');
    if (lb && D.data.pages[cur.sel]) {
      const k = lb.dataset.look, v = lb.dataset.v, pg = D.data.pages[cur.sel], lk = pg.look || {};
      const def = { align: 'center', place: 'middle', bg: pg.layout === 'divider' ? 'ink' : 'paper' };
      const look = k === 'flip' ? { flip: lk.flip ? null : true }
        : k === 'size' ? { size: Math.min(1.5, Math.max(0.7, Math.round(((lk.size ?? 1) + 0.1 * +v) * 10) / 10)) }
        : { [k]: v === def[k] ? null : v };
      return run(() => D.edit(n, { look }));
    }
    const im = e.target.closest('.frame [data-img]'); if (im) pickFile(useFixed);
  });
  // the picked circle's colour popup: dragging previews on the circle, a pick or a typed hex changes the design
  const openPicker = () => {
    const at = looks().querySelector(`.ball[data-c="${tgt}"]`), T = themeNow(); if (!at || !T) return;
    pickColour(at, { value: tgtColour(T), title: at.dataset.label, mine: [T.paper, ...(T.backs ?? []), T.ink, ...(T.inks ?? []), T.accent, ...(T.accents ?? []), ...T.dots],
      onInput: c => { const b = looks().querySelector(`.ball[data-c="${tgt}"]`); if (b) b.style.setProperty('--c', c); },
      onPick: c => setColour(c), onReset: () => { resetLook('colour'); return tgtColour(themeNow()); }, onRemove: countOf(T, family(tgt)[0]) > 1 ? () => dropColour() : null });
  };
  // take the picked colour out: what used it goes back to the row's first colour (src/design.js moves the names along)
  function dropColour() {
    const [r, i] = family(tgt); if (countOf(themeNow(), r) < 2) return;
    closeColour(); tgt = LIST[r][2] ?? 'dot0'; const kind = { inkx: 'ink', accx: 'accent' }[r] ?? r;
    if (cur) return cur.design.dropColour(kind, i);
    const probe = createDesign({ format: draft.format, theme: draft.theme }); probe.dropColour(kind, i); draft.theme = probe.data.theme; paintSetup();
  }
  const noType = () => Object.fromEntries(STYLES.map(k => [k, null]));
  function resetLook(what) {
    if (what === 'colour') return setColour(plainOf(tgt));
    if (what === 'colours') { tgt = 'ink'; closeColour(); return setTheme({ paper: PLAIN.paper, ink: PLAIN.ink, accent: PLAIN.accent, dots: [...PLAIN.dots], backs: [], inks: [], accents: [] }); }
    if (what === 'text') return setTheme({ font: null, size: 1, type: noType() });
    if (what === 'size') return setTheme({ size: 1 });
    if (what.startsWith('type:')) return setTheme({ type: { [what.slice(5)]: null } });
  }
  exportBtn.onclick = async () => {
    const o = cur; if (!o?.design.data.pages.length) return;
    const how = await exportPop({ title: `Export ${esc(o.design.data.name)}`, n: o.design.data.pages.length, at: o.sel + 1, types: [['pdf', 'PDF'], ['png', 'PNG images']], folder: o.folder ? esc(work?.name ?? '') : null, pageList });
    if (how) exportAs(o, how);
  };
  main.addEventListener('wheel', e => { if (e.ctrlKey && cur && e.target.closest('.stage')) { e.preventDefault(); zoomTo((cur.zoom ?? 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
  const setColour = c => {
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return flash('A colour looks like #292d7a');
    const T = themeNow(), m = listOf(tgt), f = m && LIST[m[1]][0];
    setTheme(m ? { [f]: (T[f] ?? []).map((x, i) => i === +m[2] ? c : x) } : { [tgt]: c });
  };
  // a fixed-layout page changed to a layout with items needs at least one item to start from
  const blank = l => LAYOUTS[l].items ? { items: Array.from({ length: LAYOUTS[l].items.min }, () => ({})) } : {};
  both('change', e => {
    const t = e.target; if (t.closest('.ctx') || !themeNow()) return;
    if (t.id === 'mkSize') return setTheme({ size: +t.value / 100 });
    if (t.id === 'mkFont') return setTheme({ font: t.value });
    if (t.dataset.ty) { const v = Math.round(parseFloat(t.value)); return setTheme({ type: { [t.dataset.ty]: Number.isFinite(v) ? Math.min(400, Math.max(10, v)) : null } }); }
    if (t.classList.contains('hex')) { const v = t.value.trim(); return setColour(v.startsWith('#') ? v : '#' + v); }
    if (!cur) return;
    if (t.id === 'mkPg') { const v = parseInt(t.value), n = cur.design.data.pages.length; if (v >= 1) { cur.sel = Math.min(v, n) - 1; canvas.clear(); } return paint(); }
    if (t.id === 'mkPct') { const v = parseFloat(t.value), f = main.querySelector('.frame,.pframe'); if (v > 0) zoomTo(v / 100 * FORMATS[cur.design.data.format].w / (f.clientWidth / (cur.zoom ?? 1))); return fit(); }
    if (t.id === 'mkLay') try { cur.design.edit(cur.sel + 1, { layout: t.value, fields: LAYOUTS[t.value].items && !cur.design.data.pages[cur.sel].items ? blank(t.value) : {} }); } catch (err) { flash(err.message); paint(); }
    if (t.classList.contains('mname') && t.value.trim()) try { cur.design.set({ name: t.value }); } catch (err) { flash(err.message); }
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
  // ---- present: the pages full screen, one at a time. Arrows, space or a click go on; Esc leaves
  function present(from = cur?.sel ?? 0) {
    if (!cur?.design.data.pages.length || document.querySelector('.show')) return;
    const d = cur.design.data, F = FORMATS[d.format], V = seen(cur), n = d.pages.length; let i = Math.min(from, n - 1), idle;
    const sh = document.createElement('div'); sh.className = 'show'; sh.tabIndex = -1;
    sh.innerHTML = `<div class="sbox"></div><div class="sbar"><button class="btn ghost sq" data-s="prev" title="Back (Left arrow)" aria-label="Back">${icon('prev')}</button><span class="sn"></span><button class="btn ghost sq" data-s="next" title="Next (Right arrow or Space)" aria-label="Next">${icon('next')}</button><i class="zsep"></i><button class="btn ghost sq" data-s="out" title="Stop presenting (Esc)" aria-label="Stop presenting">${icon('x')}</button></div>`;
    const box = sh.querySelector('.sbox'), show = () => {
      const s = Math.min(innerWidth / F.w, innerHeight / F.h); box.style.width = F.w * s + 'px'; box.style.height = F.h * s + 'px';
      box.innerHTML = `<div class="tin" data-w="${F.w}" style="transform:scale(${s})">${pageHTML(d.pages[i], V, { show: true })}</div>`; sh.querySelector('.sn').textContent = `${i + 1} / ${n}`;
    };
    const go = k => { i = Math.max(0, Math.min(n - 1, i + k)); show(); };
    const wake = () => { sh.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => sh.classList.add('idle'), 2000); };
    const key = e => { const k = e.key; e.stopPropagation();
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) go(1); else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) go(-1);
      else if (k === 'Home') go(-n); else if (k === 'End') go(n); else if (k === 'Escape') close(); else return; e.preventDefault(); };
    const close = () => { removeEventListener('keydown', key, true); removeEventListener('resize', show); clearTimeout(idle); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); sh.remove(); cur.sel = i; paint(); };
    sh.onclick = e => { const b = e.target.closest('[data-s]')?.dataset.s; if (b === 'out') return close(); go(b === 'prev' ? -1 : 1); };
    sh.onmousemove = wake; addEventListener('keydown', key, true); addEventListener('resize', show);
    sh.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && sh.isConnected) close(); });
    document.body.append(sh); show(); wake(); sh.focus(); sh.requestFullscreen?.().catch(() => {}); // ponytail: no full screen (a test, a refusal) still shows it over the window
  }
  both('keydown', e => {
    if (e.key === 'F5' && cur && !picking) { e.preventDefault(); return present(); }
    if (e.key === 'Escape' && e.target.closest('[data-f]')) e.target.blur();
    if (e.key === 'Enter' && e.target.matches('.mname,.val,.hex,.pname,.num') && !e.target.closest('.ctx')) e.target.blur();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.id === 'mkBrief') { e.preventDefault(); main.querySelector('[data-a="make"],[data-a="addai"]')?.click(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && e.target.matches('.ball[data-c]')) { e.preventDefault(); tgt = e.target.dataset.c; return dropColour(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pk]')) { e.preventDefault(); e.target.click(); }
  });
  both('input', e => {
    if (e.target.id === 'mkSize') e.target.nextElementSibling.textContent = e.target.value + '%';
    if (e.target.id === 'mkBrief') { if (cur && picking) picking.brief = e.target.value; else if (draft) draft.brief = e.target.value; }
  });

  // ---- images: pick, drop or paste one (a drop stays here: it must not open as a PDF)
  const pickFile = then => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' }); i.onchange = async () => { if (i.files[0] && cur) try { await then(i.files[0]); } catch (e) { flash(why(e)); } }; i.click(); };
  const target = e => e.target.closest?.('.frame [data-img], .frame.free');
  main.addEventListener('dragover', e => { const im = target(e); if (im) { e.preventDefault(); e.stopPropagation(); im.classList.add('over'); } });
  main.addEventListener('dragleave', e => target(e)?.classList.remove('over'));
  main.addEventListener('drop', async e => {
    const im = target(e); if (!im) return; e.preventDefault(); e.stopPropagation(); im.classList.remove('over'); document.querySelectorAll('.drop.over').forEach(d => d.classList.remove('over'));
    const under = e.target.closest('[data-el]')?.dataset.el, on = canvasNow()?.page.els.find(q => q.id === under && q.t === 'image')?.id, rel = e.dataTransfer.getData('application/x-bb-image');
    if (rel && canvasNow()) return placeFile(rel, on);
    const f = [...e.dataTransfer.files].find(f => IMG_FILE.test(f.name)); if (!f) return flash('Drop an image file (PNG, JPG, WebP or GIF)');
    if (canvasNow()) useFree(f, on); else useFixed(f);
  });
  addEventListener('paste', e => {
    if (!canvasNow() || document.activeElement?.closest('input,textarea,[contenteditable],dialog')) return;
    const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); return useFree(new File([f], IMG_FILE.test(f.name) ? f.name : 'pasted.png', { type: f.type })); }
    if (canvas.pasteText(e.clipboardData.getData('text/plain'))) e.preventDefault();
  });
  async function useFree(file, on) { const o = cur; try { const p = await readImage(file); if (!p) return; const ref = await addPicture(o, file.name, p.bytes, p.url); if (o !== cur || !canvasNow()) return; on ? changePage({ change: [{ id: on, src: ref }] }) : placeImage(ref); } catch (e) { flash(why(e)); } }
  async function useFixed(file) { const o = cur, n = cur.sel + 1, p = await readImage(file); if (p) try { o.design.edit(n, { fields: { image: p.url } }); } catch (err) { flash(err.message); } }
  // a big photo is scaled down to 2400 px on its long side, so designs stay small
  async function readImage(file) {
    if (file.size > 40e6) return flash('That image is over 40 MB');
    const read = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    let url = await read(file); const im = new Image(); im.src = url; try { await im.decode(); } catch { return flash('That image cannot be read'); }
    let out = file;
    if (Math.max(im.naturalWidth, im.naturalHeight) > 2400 || file.size > 3e6) {
      const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)), c = Object.assign(document.createElement('canvas'), { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) });
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); out = await new Promise(r => c.toBlob(r, ['image/png', 'image/webp'].includes(file.type) ? file.type : 'image/jpeg', 0.9)); url = await read(out);
    }
    return { url, bytes: new Uint8Array(await out.arrayBuffer()) };
  }
  let flashT = 0;
  function flash(msg) { const m = main.querySelector('.merr'); if (!m) return; m.textContent = msg; m.hidden = false; clearTimeout(flashT); flashT = setTimeout(() => { m.hidden = true; }, 6000); }
  const pagesHTML = o => o.design.data.pages.map(p => pageHTML(p, o.design.data));
  // nums = the page numbers to write (all by default); ask = pick the place even in a work folder
  const writeOut = (o, type, nums, ask) => { const d = o.design.data, F = FORMATS[d.format], all = pagesHTML(o); nums ??= all.map((_, i) => i + 1); return bb.exportDesign(d.name, nums.map(i => all[i - 1]), F.w, F.h, type, ask ? null : o.id, nums); };
  async function exportAs(o, { type, pages, ask }) {
    const left = pages.filter(i => { const p = o.design.data.pages[i - 1]; return p?.layout === 'free' && p.els.some(e => e.ph || e.src === SLOT); }); exportBtn.disabled = true;
    try { const out = await writeOut(o, type, pages, ask); if (out) { toast((o.folder && !ask ? `Saved ${out.length === 1 ? out[0] : out.length + ' images in output'}.` : 'Saved.') + (left.length ? ` ${left.length > 1 ? `Pages ${left.join(', ')} still have` : `Page ${left[0]} still has`} sample words or empty image spots, which are left out.` : '')); refresh(); } } catch (err) { flash(why(err)); }
    exportBtn.disabled = !cur?.design.data.pages.length;
  }

  // ---- the AI's tools: they run on the design the chat belongs to, even if another one is on screen.
  // Every change answers with what is wrong on the page (text off the page, on other text, out of its card), so the AI fixes it.
  async function measure(o, n, f) {
    await Promise.all(['400 20px "LINE Seed"', '700 20px "LINE Seed"'].map(q => document.fonts.load(q, 'aก'))); const p = o.design.data.pages[n - 1];
    const box = Object.assign(document.createElement('div'), { style: 'position:fixed;left:-30000px;top:0', innerHTML: pageHTML(p, { ...o.design.data, assets: {} }, { edit: true }) });
    document.body.append(box); try { return f(box.firstElementChild, p); } finally { box.remove(); }
  }
  const heights = (o, n) => measure(o, n, (mk, p) => p.els.map(e => e.t === 'text' ? { ...e, h: mk.querySelector(`[data-el="${e.id}"]`).offsetHeight } : e));
  const problems = (o, n) => measure(o, n, (mk, p) => {
    const F = FORMATS[o.design.data.format], page = mk.getBoundingClientRect(), out = [];
    const words = p.els.filter(e => e.t === 'text' && !e.rot).map(e => { const n = mk.querySelector(`[data-el="${e.id}"]`), r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { e, l: b.left - page.left, t: n.offsetTop, r: b.right - page.left, b: n.offsetTop + n.offsetHeight }; }); // as wide as the words, as tall as the lines
    for (const w of words) {
      if (w.l < -1 || w.t < -1 || w.r > F.w + 1 || w.b > F.h + 1) out.push(`${w.e.id} runs off the page`);
      const card = w.e.g && p.els.filter(c => (c.t === 'rect' || c.t === 'oval') && c.g === w.e.g).sort((a, b) => b.w * b.h - a.w * a.h)[0];
      if (card && card.w > w.e.w * 0.9 && (w.r > card.x + card.w + 1 || w.b > card.y + card.h + 1 || w.l < card.x - 1 || w.t < card.y - 1)) out.push(`${w.e.id} runs out of ${card.id}`);
    }
    words.forEach((a, i) => words.slice(i + 1).forEach(b => { const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (x > 4 && y > 0.25 * Math.min(a.b - a.t, b.b - b.t, 60)) out.push(`${a.e.id} and ${b.e.id} overlap`); }));
    const ph = p.els.filter(e => e.ph).map(e => e.id); if (ph.length) out.push(`sample words left in ${ph.join(', ')}: write real ones or remove them`);
    return out;
  });
  function fits(o, n) { // a fixed-layout page
    const box = Object.assign(document.createElement('div'), { style: 'position:fixed;left:-30000px;top:0', innerHTML: pageHTML(o.design.data.pages[n - 1], o.design.data) });
    document.body.append(box);
    const mk = box.firstElementChild, r = mk.getBoundingClientRect();
    const out = [...mk.querySelectorAll('h1,h2,h3,h4,p,li,.num,.big,.cols,.grid,ol')].some(el => { const b = el.getBoundingClientRect(); return b.bottom > r.bottom - 20 || b.right > r.right + 1 || b.top < r.top - 1 || el.scrollWidth > el.clientWidth + 2; });
    box.remove(); return !out;
  }
  async function shown(o, n, full) {
    if (o === cur && !canvas.busy && (!picking || picking.first)) { if (cur.sel !== n - 1) canvas.clear(); cur.sel = n - 1; paint(); }
    if (o.design.data.pages[n - 1].layout !== 'free') return fits(o, n) ? { page: n } : { page: n, fits: false, note: 'Something runs off the page or into the margin: shorten the text or split the page, then check with page_image.' };
    const els = (await heights(o, n)).map(({ id, t, x, y, w, h }) => ({ id, t, x, y, w, h })), bad = await problems(o, n);
    return { page: n, ...(full ? { els } : { textHeights: Object.fromEntries(els.filter(e => e.t === 'text').map(e => [e.id, e.h])) }), ...(bad.length ? { problems: bad } : {}) };
  }
  // pictures the AI names are read from the folder first, so the design knows them
  const bring = async (o, a) => { for (const e of [...(Array.isArray(a.add) ? a.add : []), ...(Array.isArray(a.change) ? a.change : [])]) if (typeof e?.src === 'string' && e.src !== SLOT) await needPicture(o, e.src); };
  const nofolder = e => { throw /No folder is open/.test(why(e)) ? new Error('No work folder is open: ask the user to open the folder that holds the file (Open folder in Make)') : new Error(why(e)); };
  const pictures = async o => [...new Set([...(o.folder ? await bb.workImages() : []), ...Object.keys(o.design.data.assets)])];
  const TOOLS = {
    design_info: async o => {
      const info = o.design.info(); for (const p of info.pages) if (p.layout === 'free') p.els = await heights(o, p.page);
      return { rules: await bb.rules() ?? DEFAULT_RULES, ...info, images: await pictures(o), folder: o.folder ? work?.name : 'none open: the user saves exports with the Export button' };
    },
    add_page: async (o, a) => { await bring(o, a); return shown(o, o.design.add(a).page, true); },
    edit_page: async (o, a) => { await bring(o, a); const { page, ...ops } = a; return shown(o, o.design.edit(page, ops).page); },
    delete_page: (o, a) => o.design.remove(a.page),
    move_page: (o, a) => o.design.move(a.page, a.to),
    set_design: (o, a) => o.design.set(a),
    page_image: async (o, a) => { const d = o.design.data, F = FORMATS[d.format], p = d.pages[a.page - 1]; if (!p) throw new Error(`There is no page ${a.page}`); return { image: await bb.designImage(pageHTML(p, d, { show: true }), F.w, F.h) }; },
    list_images: async o => { const l = await pictures(o); return { images: l, ...(l.length ? {} : { note: 'No pictures yet: use src "slot" and tell the user what to put there, or draw it.' }) }; },
    see_image: async (o, a) => {
      await needPicture(o, a.src); const url = o.design.data.assets[a.src]; if (!url) throw new Error(`There is no image ${a.src}; call list_images`);
      const im = new Image(); im.src = url; await im.decode(); const k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(im.naturalWidth * k)), height: Math.max(1, Math.round(im.naturalHeight * k)) });
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return { image: c.toDataURL('image/png').split(',')[1] };
    },
    find_files: async (o, a) => { const files = await bb.findFiles(String(a.match ?? '')).catch(nofolder); return files.length ? { files } : { files, note: 'Nothing in the work folder matches; ask the user for the path' }; },
    read_file: (o, a) => bb.readFile(String(a.path ?? '')).catch(nofolder),
    export_design: async (o, a) => { if (!o.folder) throw new Error('This design is not in a work folder: ask the user to press Export'); if (!['pdf', 'png'].includes(a.type)) throw new Error('type must be pdf or png'); if (!o.design.data.pages.length) throw new Error('There are no pages to export'); const files = await writeOut(o, a.type); refresh(); return { files }; },
  };

  return {
    // on = the Make view is showing
    show(v) { on = v; if (v) refresh(); paint(); },
    owns: key => open.has(key),
    // from the Files tree: open a design, or change the work folder (the designs of the old one close)
    open: id => openDesign(id), folder: pick => setFolder(pick),
    // the Edit panel was shown or hidden
    editing(v) { styling = v; paintPanel(); },
    zoom: k => cur && zoomTo(k ? (cur.zoom ?? 1) * k : 1),
    async tool(key, name, args) { const o = open.get(key); if (!o) throw new Error('That design is no longer open'); if (!Object.hasOwn(TOOLS, name)) throw new Error(`${name} is not a design tool`); return TOOLS[name](o, args ?? {}); },
    item(key, item) {
      const o = open.get(key); if (!o) return;
      const c = o.turn;
      if (item.kind === 'init') { if (c && item.session) { c.sid = item.session; c.engine = o.engine; } } else if (item.kind !== 'wait') c?.log.push(item);
      if (item.kind === 'done') { o.turn = null; if (o === cur && !o.design.data.pages.length) paint(); }
      save(o); o.chat.add(item);
    },
    key(e) { // when you are not typing: Ctrl+Z / Ctrl+Y undo and redo the design, the rest acts on what is picked
      if (!cur || e.target.closest('[data-f],[contenteditable],input,textarea,select,dialog')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); return k === 'y' || e.shiftKey ? cur.design.redo() : cur.design.undo(); }
      if (canvasNow() && canvas.key(e)) return e.preventDefault();
      if ((k === 'pagedown' || k === 'pageup') && cur.design.data.pages.length) { e.preventDefault(); picking = null; canvas.clear(); cur.sel = Math.max(0, Math.min(cur.design.data.pages.length - 1, cur.sel + (k === 'pagedown' ? 1 : -1))); paint(); }
    },
    refresh, flush,
    get state() { return { cur, work, step, draft }; }, // for the end-to-end check
  };
}
