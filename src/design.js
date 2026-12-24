// One Make design (slides, a poster, posts): its pages change only through here, for the AI and the mouse alike.
// Every change is checked (checkPage) and undoable; a batch is one undo step. Pages are numbered from 1 for the AI.
import { FORMATS, PALETTES, LAYOUTS, LOOK, checkPage, checkTheme, themeOf, checkLook } from '../renderer/make-layouts.js';

// palette = the preset the colours came from ('custom' once changed); theme = the colours and text size in use
const plain = ({ name, ...t }) => checkTheme(t);
export function createDesign({ name = 'Untitled', format = 'slides', palette = 'sub4', theme, pages = [] } = {}) {
  if (!FORMATS[format]) throw new Error(`format must be one of ${Object.keys(FORMATS).join(', ')}`);
  const d = { name, format, palette: theme ? palette : PALETTES[palette] ? palette : 'sub4', theme: plain(theme ?? themeOf({ palette })),
    pages: pages.map(p => checkPage({ layout: p.layout, fields: { ...p.f, items: p.items }, look: p.look }, format)) };
  const subs = [], undos = [], redos = [];
  let quiet = 0, dirty = false, inStep = false;
  const changed = () => { if (quiet) dirty = true; else subs.forEach(f => f()); };
  const snap = () => JSON.stringify({ name: d.name, palette: d.palette, theme: d.theme, pages: d.pages });
  const rec = () => { if (inStep) return; undos.push(snap()); if (undos.length > 100) undos.shift(); redos.length = 0; if (quiet) inStep = true; };
  const swap = (from, to) => { if (!from.length) return false; to.push(snap()); Object.assign(d, JSON.parse(from.pop())); changed(); return true; };
  const at = n => { if (!Number.isInteger(n) || n < 1 || n > d.pages.length) throw new Error(`There is no page ${n}: the design has ${d.pages.length} page${d.pages.length === 1 ? '' : 's'}`); return n - 1; };
  const fieldsOf = p => ({ ...p.f, ...(p.items ? { items: p.items } : {}) });

  return {
    get data() { return d; },
    onChange: f => subs.push(f),
    batch(f) { quiet++; try { return f(); } finally { if (!--quiet) { inStep = false; if (dirty) { dirty = false; changed(); } } } },
    undo: () => swap(undos, redos), redo: () => swap(redos, undos),
    info: () => ({ name: d.name, format: d.format, size: [FORMATS[d.format].w, FORMATS[d.format].h], palette: d.palette, palettes: Object.keys(PALETTES), theme: d.theme,
      looks: { ...LOOK, flip: 'true = image or circle on the other side', size: '0.7 to 1.5 text size for this page' },
      layouts: Object.fromEntries(Object.entries(LAYOUTS).map(([k, L]) => [k, { about: L.about, fields: Object.keys(L.f), ...(L.items ? { items: `${L.items.min} to ${L.items.max} of { ${Object.keys(L.items.f).join(', ')} }` } : {}) }])),
      pages: d.pages.map((p, i) => ({ page: i + 1, layout: p.layout, fields: fieldsOf(p), ...(p.look ? { look: p.look } : {}) })) }),
    // at = the page number the new page gets (default: the end)
    add({ layout, fields = {}, look, at: to } = {}) {
      const p = checkPage({ layout, fields, look }, d.format), i = to === undefined ? d.pages.length : Math.min(Math.max(1, to), d.pages.length + 1) - 1;
      if (to !== undefined && !Number.isInteger(to)) throw new Error('at must be a page number');
      rec(); d.pages.splice(i, 0, p); changed(); return { page: i + 1 };
    },
    // fields and look are merged onto the page's own: a value set to "" or null is cleared; a new layout keeps the fields it shares
    edit(n, { layout, fields = {}, look } = {}) {
      const i = at(n), old = d.pages[i], L = layout ?? old.layout, keep = Object.fromEntries(Object.entries(fieldsOf(old)).filter(([k]) => k === 'items' ? LAYOUTS[L]?.items : LAYOUTS[L]?.f[k]));
      if (look !== undefined && look !== null) checkLook(look); // its own message before merging
      const p = checkPage({ layout: L, fields: { ...keep, ...fields }, look: { ...old.look, ...look } }, d.format);
      rec(); d.pages[i] = p; changed(); return { page: n };
    },
    remove(n) { const i = at(n); rec(); d.pages.splice(i, 1); changed(); return { removed: n }; },
    move(n, to) { const i = at(n), j = at(to); rec(); d.pages.splice(j, 0, ...d.pages.splice(i, 1)); changed(); return { page: to }; },
    copy(n) { const i = at(n); rec(); d.pages.splice(i + 1, 0, JSON.parse(JSON.stringify(d.pages[i]))); changed(); return { page: n + 1 }; },
    // palette copies a preset's colours (keeping the text size); theme changes any of paper, ink, accent, dots, size
    set({ name, palette, theme } = {}) {
      if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 80)) throw new Error('name must be 1 to 80 characters');
      if (palette !== undefined && !PALETTES[palette]) throw new Error(`palette must be one of ${Object.keys(PALETTES).join(', ')}, or set theme colours`);
      let t = d.theme;
      if (palette !== undefined) t = plain({ ...PALETTES[palette], size: t.size });
      if (theme !== undefined) { if (!theme || typeof theme !== 'object') throw new Error('theme must be an object'); t = checkTheme({ ...t, ...theme }); }
      rec(); if (name !== undefined) d.name = name.trim();
      if (palette !== undefined || theme !== undefined) { d.theme = t; d.palette = theme !== undefined && Object.keys(theme).some(k => k !== 'size') ? 'custom' : palette ?? d.palette; }
      changed(); return { name: d.name, palette: d.palette, theme: d.theme };
    },
  };
}
