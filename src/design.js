// One Make design (slides, a poster, posts): its pages change only through here, for the AI and the mouse alike.
// Every change is checked (checkPage) and undoable; a batch is one undo step. Pages are numbered from 1 for the AI.
import { STARTS, KINDS, STYLES, FONTS, COLOURS, LOOKS, ADJ, isRef, typeOf, checkEl, checkFree, freeId, startEls, startIds } from '../renderer/make-free.js';
import { FORMATS, LAYOUTS, LOOK, checkPage, checkTheme, themeOf, checkLook } from '../renderer/make-layouts.js';

// theme = the colours and text sizes in use. palette is always 'custom' now; an old file's preset name only gives its colours when it has no theme
const plain = ({ name, ...t }) => checkTheme(t);
export function createDesign({ name = 'Untitled', format = 'slides', palette = 'custom', theme, pages = [], assets = {} } = {}) {
  if (!FORMATS[format]) throw new Error(`format must be one of ${Object.keys(FORMATS).join(', ')}`);
  const d = { name, format, palette: 'custom', theme: plain(theme ?? themeOf({ palette })),
    pages: pages.map(p => p?.layout === 'free' ? checkFree(p) : checkPage({ layout: p.layout, fields: { ...p.f, items: p.items }, look: p.look }, format)) };
  // pictures by file name (images/cat.png -> data URL). They stay outside undo, so a step never copies a photo
  const isData = v => typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 60e6;
  Object.defineProperty(d, 'assets', { value: Object.fromEntries(Object.entries(assets ?? {}).filter(([k, v]) => isRef(k) && isData(v))), enumerable: true });
  const subs = [], undos = [], redos = [];
  let quiet = 0, dirty = false, inStep = false;
  const changed = () => { if (quiet) dirty = true; else subs.forEach(f => f()); };
  const snap = () => JSON.stringify({ name: d.name, format: d.format, palette: d.palette, theme: d.theme, pages: d.pages });
  const rec = () => { if (inStep) return; undos.push(snap()); if (undos.length > 100) undos.shift(); redos.length = 0; if (quiet) inStep = true; };
  const swap = (from, to) => { if (!from.length) return false; to.push(snap()); Object.assign(d, JSON.parse(from.pop())); F = FORMATS[d.format]; changed(); return true; };
  const at = n => { if (!Number.isInteger(n) || n < 1 || n > d.pages.length) throw new Error(`There is no page ${n}: the design has ${d.pages.length} page${d.pages.length === 1 ? '' : 's'}`); return n - 1; };
  let F = FORMATS[d.format]; const free = p => p.layout === 'free';
  const picture = e => { if (e.t === 'image' && e.src !== 'slot' && !d.assets[e.src]) throw new Error(`${e.id}: there is no image ${e.src}; call list_images for the ones you can use, or use "slot"`); };
  // a free page's elements after one set of changes; throws before anything is touched
  function touched(els, { add = [], change = [], remove = [], front = [], back = [] }) {
    for (const [k, v] of Object.entries({ add, change, remove, front, back })) if (!Array.isArray(v)) throw new Error(`${k} must be a list`);
    let out = els.slice(); const find = id => { const i = out.findIndex(e => e.id === id); if (i < 0) throw new Error(`There is no element ${id} on this page: it has ${out.map(e => e.id).join(', ') || 'none'}`); return i; };
    for (const id of remove) out.splice(find(id), 1);
    for (const c of change) {
      const i = find(c?.id), old = out[i]; if (c.t && c.t !== old.t) throw new Error(`${old.id} is a ${old.t}; remove it and add a ${c.t} instead`);
      const next = { ...old, ...c }; if (c.adj && old.adj) next.adj = { ...old.adj, ...c.adj };
      if (c.text !== undefined && c.ph === undefined) delete next.ph; // real words now
      out[i] = checkEl(next); if (c.src !== undefined) picture(out[i]);
    }
    for (const a of add) { const e = checkEl({ ...a, id: a?.id ?? freeId(out, a?.t ?? 'e') }); picture(e); if (out.some(o => o.id === e.id)) throw new Error(`There is already an element ${e.id} on this page; use change, or another id`); out.push(e); }
    for (const id of front) out.push(...out.splice(find(id), 1));
    for (const id of [...back].reverse()) out.unshift(...out.splice(find(id), 1));
    return out;
  }
  const fieldsOf = p => ({ ...p.f, ...(p.items ? { items: p.items } : {}) });

  return {
    get data() { return d; }, get canUndo() { return undos.length > 0; }, get canRedo() { return redos.length > 0; },
    onChange: f => subs.push(f),
    batch(f) { quiet++; try { return f(); } finally { if (!--quiet) { inStep = false; if (dirty) { dirty = false; changed(); } } } },
    undo: () => swap(undos, redos), redo: () => swap(redos, undos),
    info: () => ({ name: d.name, format: d.format, size: [FORMATS[d.format].w, FORMATS[d.format].h], theme: d.theme,
      ...(d.pages.some(p => !free(p)) ? { looks: { ...LOOK, flip: 'true = image or circle on the other side', size: '0.7 to 1.5 text size for this page' },
      layouts: Object.fromEntries(Object.entries(LAYOUTS).map(([k, L]) => [k, { about: L.about, fields: Object.keys(L.f), ...(L.items ? { items: `${L.items.min} to ${L.items.max} of { ${Object.keys(L.items.f).join(', ')} }` } : {}) }])) } : {}),
      colours: COLOURS, fonts: Object.keys(FONTS), textSizes: Object.fromEntries(Object.entries(typeOf(d)).map(([k, v]) => [k, Math.round(v * (d.theme.size ?? 1) * Math.min(F.w, F.h) / 1080)])),
      starts: Object.fromEntries(Object.entries(STARTS).map(([k, s]) => [k, { about: s.about, fill: startIds(k, F, d) }])),
      elements: Object.fromEntries(Object.entries(KINDS).map(([k, K]) => [k, { about: K.about, needs: K.need, takes: Object.keys(K.f).filter(q => q !== 'ph') }])),
      photoLooks: Object.fromEntries(Object.entries(LOOKS).map(([k, { name, ...v }]) => [k, v])), photoAdjust: Object.fromEntries(Object.entries(ADJ).map(([k, [lo, hi, was]]) => [k, `${lo} to ${hi}, ${was} = unchanged`])),
      images: Object.keys(d.assets),
      pages: d.pages.map((p, i) => free(p) ? { page: i + 1, layout: 'free', bg: p.bg, els: p.els } : ({ page: i + 1, layout: p.layout, fields: { ...fieldsOf(p), ...(p.f.image && p.f.image !== 'slot' ? { image: 'a picture the user added' } : {}) }, ...(p.look ? { look: p.look } : {}) })) }),
    // at = the page number the new page gets (default: the end)
    // start = an opening layout to begin from, then add / change / remove work on it; layout = an old fixed layout instead
    add({ layout, fields = {}, look, start = 'blank', bg, at: to, ...ops } = {}) {
      let p;
      if (layout && layout !== 'free') p = checkPage({ layout, fields, look }, d.format);
      else { const s = startEls(start, F, d); p = checkFree({ ...s, bg: bg ?? s.bg, els: touched(s.els, ops) }); }
      const i = to === undefined ? d.pages.length : Math.min(Math.max(1, to), d.pages.length + 1) - 1;
      if (to !== undefined && !Number.isInteger(to)) throw new Error('at must be a page number');
      rec(); d.pages.splice(i, 0, p); changed(); return { page: i + 1 };
    },
    // fields and look are merged onto the page's own: a value set to "" or null is cleared; a new layout keeps the fields it shares
    // a free page takes bg, add, change (merged onto each element by id; null clears a value), remove, front and back: one undo step
    edit(n, { layout, fields = {}, look, bg, ...ops } = {}) {
      if (free(d.pages[at(n)])) {
        if (layout && layout !== 'free' || look || Object.keys(fields).length) throw new Error('This is a free page: change it with add, change, remove, front, back and bg');
        const i = at(n), p = checkFree({ ...d.pages[i], bg: bg ?? d.pages[i].bg, els: touched(d.pages[i].els, ops) });
        rec(); d.pages[i] = p; changed(); return { page: n };
      }
      if (['add', 'change', 'remove', 'front', 'back'].some(k => ops[k]) || bg) throw new Error('This page uses a fixed layout: change it with layout, fields and look');
      const i = at(n), old = d.pages[i], L = layout ?? old.layout, keep = Object.fromEntries(Object.entries(fieldsOf(old)).filter(([k]) => k === 'items' ? LAYOUTS[L]?.items : LAYOUTS[L]?.f[k]));
      if (look !== undefined && look !== null) checkLook(look); // its own message before merging
      const p = checkPage({ layout: L, fields: { ...keep, ...fields }, look: { ...old.look, ...look } }, d.format);
      rec(); d.pages[i] = p; changed(); return { page: n };
    },
    remove(n) { const i = at(n); rec(); d.pages.splice(i, 1); changed(); return { removed: n }; },
    move(n, to) { const i = at(n), j = at(to); rec(); d.pages.splice(j, 0, ...d.pages.splice(i, 1)); changed(); return { page: to }; },
    copy(n) { const i = at(n); rec(); d.pages.splice(i + 1, 0, JSON.parse(JSON.stringify(d.pages[i]))); changed(); return { page: n + 1 }; },
    asset(ref, url) { if (!isRef(ref) || !isData(url)) throw new Error('That is not an image Blackbird can use (PNG, JPG, WebP or GIF)'); d.assets[ref] = url; return ref; },
    // the file changed outside the app: take it over as one undoable step
    load(raw) { const n = createDesign({ ...raw, format: d.format }); Object.assign(d.assets, n.data.assets); rec(); d.name = n.data.name; d.palette = n.data.palette; d.theme = n.data.theme; d.pages = n.data.pages; changed(); },
    // take one colour out of a row (kind back, ink, accent or dot; i counts from 0, the main colour first). One step: what used it
    // gets the row's first colour, and the colours after it keep their own colour under a new name
    dropColour(kind, i) {
      const R = { back: ['paper', 'backs', 1], ink: ['ink', 'inks', 2], accent: ['accent', 'accents', 2], dot: [null, 'dots', 1] }[kind]; if (!R) throw new Error('kind must be back, ink, accent or dot');
      const [first, list, from] = R, t = d.theme, all = [...(first ? [t[first]] : []), ...(t[list] ?? [])], names = all.map((_, j) => first && !j ? first : kind + (j - (first ? 1 : 0) + from));
      if (!Number.isInteger(i) || i < 0 || i >= all.length) throw new Error('There is no such colour'); if (all.length < 2) throw new Error('The last colour stays: change it instead');
      const left = all.filter((_, j) => j !== i), to = Object.fromEntries(names.map((n, j) => [n, j === i ? names[0] : j > i ? names[j - 1] : n])), re = v => Object.hasOwn(to, v) ? to[v] : v;
      const paint = o => { for (const k of ['color', 'fill', 'stroke', 'bg']) if (typeof o[k] === 'string') o[k] = re(o[k]); return o; };
      const theme = checkTheme({ ...t, ...(first ? { [first]: left[0], [list]: left.slice(1) } : { [list]: left }) });
      const pages = JSON.parse(JSON.stringify(d.pages)); for (const p of pages) { paint(p); if (p.look) paint(p.look); for (const e of p.els ?? []) { paint(e); e.shapes?.forEach(paint); } }
      rec(); d.theme = theme; d.pages = pages; changed(); return { theme };
    },
    // theme changes any of paper, backs, ink, accent, dots, size, font, type; format only before the first page, since every place on a page is in its px
    set({ name, theme, format } = {}) {
      if (format !== undefined && !FORMATS[format]) throw new Error(`format must be one of ${Object.keys(FORMATS).join(', ')}`);
      if (format !== undefined && format !== d.format && d.pages.length) throw new Error('The size cannot change once there are pages');
      if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 80)) throw new Error('name must be 1 to 80 characters');
      let t = d.theme;
      if (theme !== undefined) { if (!theme || typeof theme !== 'object') throw new Error('theme must be an object'); t = checkTheme({ ...t, ...theme, ...(theme.type ? { type: { ...t.type, ...theme.type } } : {}) }); }
      rec(); if (name !== undefined) d.name = name.trim(); if (format !== undefined) { d.format = format; F = FORMATS[format]; }
      d.theme = t; changed(); return { name: d.name, format: d.format, size: [F.w, F.h], theme: d.theme };
    },
  };
}
