// Make: slides, posters and posts in one plain house style (Ray's pitch deck rules). Pure, no DOM, so the
// screen, the export and the checks all use the same HTML. The AI never writes HTML: it picks a layout,
// fills its fields (*word* marks accent words) and may set a page's look (align, place, background, flip, size).
// New pages are free pages (make-free.js); the fixed layouts here still draw and edit the designs made with them.
import { HEX, STYLES, FONTS, checkFree, freeHTML, themeVars, cssColour, esc, rich } from './make-free.js';

// page sizes in CSS px; u = one rule unit (1px on a 1080-px short side), so every format keeps the same proportions
export const FORMATS = {
  slides: { name: 'Slides', w: 1920, h: 1080, words: 50, note: '16:9, for talks' },
  poster: { name: 'Poster', w: 1240, h: 1754, words: 120, note: 'A4 portrait' },
  post: { name: 'Post', w: 1080, h: 1080, words: 40, note: 'square, IG and LINE' },
  story: { name: 'Story', w: 1080, h: 1920, words: 40, note: '9:16, stories' },
};
// a new design: black on white, nothing picked for you
export const PLAIN = { paper: '#ffffff', ink: '#111111', accent: '#6b6b6b', dots: ['#111111'], size: 1 };
// old colour sets: never offered any more, only used to open designs saved with one of these names
export const PALETTES = {
  sub4: { name: 'Sub 4', paper: '#ffffff', ink: '#292d7a', accent: '#f5423d', dots: ['#8acd6e', '#f5423d', '#FFB162', '#C41616'] },
  main: { name: 'Main', paper: '#ffffff', ink: '#043299', accent: '#f5423d', dots: ['#a5f2cc', '#fff48c', '#f5cfff', '#f5423d'] },
  sub1: { name: 'Sub 1', paper: '#ffffff', ink: '#1428a0', accent: '#C41616', dots: ['#ffa477', '#C41616'] },
  sub2: { name: 'Sub 2', paper: '#ffffff', ink: '#292d7a', accent: '#eb6132', dots: ['#8acd6e', '#eb6132', '#373a8c'] },
  sub3: { name: 'Sub 3', paper: '#EEE9DF', ink: '#1B2632', accent: '#A35139', dots: ['#FFB162', '#A35139', '#2C3B4D'] },
};
// the design's colours and text size: a preset copied in, then changed freely
export function checkTheme(t) {
  const out = {};
  for (const k of ['paper', 'ink', 'accent']) { if (!HEX.test(t?.[k] ?? '')) throw new Error(`theme ${k} must be a colour like #292d7a`); out[k] = t[k]; }
  if (!Array.isArray(t.dots) || t.dots.length < 1 || t.dots.length > 6 || !t.dots.every(c => HEX.test(c))) throw new Error('theme dots must be 1 to 6 colours like #8acd6e');
  out.dots = [...t.dots];
  // more backgrounds beside paper, for pages and boxes (back1 to back5)
  // more colours beside paper, ink and accent: backs (back1 to back5), inks (ink2 to ink5), accents (accent2 to accent5)
  for (const [k, n, eg] of [['backs', 5, '#f4f4f4'], ['inks', 4, '#3a3a3a'], ['accents', 4, '#eb6132']]) {
    if (t[k] === undefined || t[k] === null) continue;
    if (!Array.isArray(t[k]) || t[k].length > n || !t[k].every(c => HEX.test(c))) throw new Error(`theme ${k} must be up to ${n} colours like ${eg}`);
    if (t[k].length) out[k] = [...t[k]];
  }
  const s = t.size ?? 1; if (typeof s !== 'number' || !(s >= 0.7 && s <= 1.5)) throw new Error('theme size must be 0.7 to 1.5 (1 = normal text)');
  out.size = s;
  // optional: a font for the whole design, and the size of each text style (px on a 1080-px short side)
  if (t.font !== undefined && t.font !== null && t.font !== 'seed') { if (!Object.hasOwn(FONTS, t.font)) throw new Error(`theme font must be one of ${Object.keys(FONTS).join(', ')}`); out.font = t.font; }
  if (t.type) {
    const y = {};
    for (const [k, v] of Object.entries(t.type)) { if (v === null) continue; if (!STYLES.includes(k)) throw new Error(`theme type has no "${k}"; it has ${STYLES.join(', ')}`); if (typeof v !== 'number' || !(v >= 10 && v <= 400)) throw new Error(`theme type ${k} must be 10 to 400`); y[k] = v; }
    if (Object.keys(y).length) out.type = y;
  }
  return out;
}
// an old design has only a palette name
export const themeOf = d => d.theme ?? { ...(PALETTES[d.palette] ?? PLAIN), size: 1 };
// a page's look; anything left out is the layout's normal look. divider pages are ink by default
export const LOOK = { align: ['center', 'left'], place: ['middle', 'top', 'bottom'], bg: ['paper', 'back1', 'back2', 'back3', 'back4', 'back5', 'ink', 'accent'] };
export function checkLook(l) {
  if (l === undefined || l === null) return undefined;
  if (typeof l !== 'object' || Array.isArray(l)) throw new Error('look must be an object like { align: "left" }');
  const out = {};
  for (const [k, v] of Object.entries(l)) {
    if (v === null || v === undefined || v === '') continue;
    if (LOOK[k]) { if (!LOOK[k].includes(v)) throw new Error(`look ${k} must be one of ${LOOK[k].join(', ')}`); out[k] = v; }
    else if (k === 'flip') { if (typeof v !== 'boolean') throw new Error('look flip must be true or false (image on the other side)'); if (v) out.flip = true; }
    else if (k === 'size') { if (typeof v !== 'number' || !(v >= 0.7 && v <= 1.5)) throw new Error('look size must be 0.7 to 1.5'); if (v !== 1) out.size = v; }
    else throw new Error(`look has no "${k}"; it has align, place, bg, flip, size`);
  }
  return Object.keys(out).length ? out : undefined;
}
// each layout: its fields (s = text up to n characters, img = an image or an empty slot) and items (a list of small objects)
const T = n => ({ t: 's', n }), IMG = { t: 'img' };
export const LAYOUTS = {
  cover: { about: 'first page: title, subtitle, a footer line (event, class, date); image = a logo or photo in the circle', f: { title: T(80), subtitle: T(120), footer: T(80), image: IMG } },
  divider: { about: 'starts a part of the talk: full ink background, white title', f: { title: T(80), subtitle: T(120) } },
  statement: { about: 'one big sentence, the key words marked *like this*', f: { section: T(40), text: T(240) } },
  columns: { about: 'a heading over 1 to 4 side-by-side points (title, sub, text)', f: { section: T(40), title: T(80) }, items: { min: 1, max: 4, f: { title: T(40), sub: T(40), text: T(160) } } },
  numbers: { about: 'big numbers with a caption each (1 to 4), a heading and a source line', f: { section: T(40), title: T(80), text: T(200), source: T(120) }, items: { min: 1, max: 4, f: { value: T(12), label: T(80) } } },
  list: { about: 'numbered points 01, 02... (1 to 6) on the left, an image on the right if given', f: { section: T(40), title: T(120), image: IMG }, items: { min: 1, max: 6, f: { title: T(60), text: T(120) } } },
  image: { about: 'an image on one half, a title and short text on the other', f: { section: T(40), title: T(80), text: T(300), image: IMG } },
  grid: { about: 'a heading over 2 to 9 small blocks (title + text) in rows of 3', f: { section: T(40), title: T(80) }, items: { min: 2, max: 9, f: { title: T(40), text: T(120) } } },
  end: { about: 'last page: thanks, contact, a QR code or link image', f: { title: T(80), text: T(160), image: IMG } },
};
export const SLOT = 'slot'; // an image the user still has to drop in

// ---- checks: what the AI (or a file) sends. Returns a clean page; throws a plain message the AI can fix
const isImg = v => v === SLOT || (typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 12e6);
function field(k, spec, v, where) {
  if (v === undefined || v === null || v === '') return undefined;
  if (spec.t === 'img') { if (!isImg(v)) throw new Error(`${where}${k} must be "${SLOT}" (an empty spot the user fills) or an image the user added`); return v; }
  if (typeof v !== 'string') throw new Error(`${where}${k} must be text`);
  if (v.length > spec.n) throw new Error(`${where}${k} is ${v.length} characters; keep it to ${spec.n}, or split the page`);
  return v;
}
// words on a page; Thai has no spaces, so a long run of characters counts as about one word per 7 characters
// ponytail: a rough count for the word cap only; upgrade = Intl.Segmenter word count
export const words = page => [page.f, ...(page.items || [])].flatMap(o => Object.entries(o || {}).filter(([k]) => k !== 'image').map(([, v]) => String(v)))
  .reduce((n, s) => n + s.split(/\s+/).filter(Boolean).reduce((m, w) => m + Math.max(1, Math.round(w.length / 7)), 0), 0);
export function checkPage(p, format = 'slides') {
  if (p?.layout === 'free') return checkFree(p);
  const L = LAYOUTS[p?.layout];
  if (!L) throw new Error(`layout must be one of ${Object.keys(LAYOUTS).join(', ')}`);
  const f = {};
  for (const [k, v] of Object.entries(p.fields || {})) {
    if (k === 'items') continue;
    if (!L.f[k]) throw new Error(`${p.layout} has no field "${k}"; its fields are ${Object.keys(L.f).join(', ')}${L.items ? ', items' : ''}`);
    const c = field(k, L.f[k], v, ''); if (c !== undefined) f[k] = c;
  }
  const out = { layout: p.layout, f };
  const look = checkLook(p.look); if (look) out.look = look;
  const items = p.fields?.items;
  if (L.items) {
    if (!Array.isArray(items) || items.length < L.items.min || items.length > L.items.max) throw new Error(`${p.layout} needs items: a list of ${L.items.min} to ${L.items.max}, each { ${Object.keys(L.items.f).join(', ')} }`);
    out.items = items.map((it, i) => Object.fromEntries(Object.entries(it || {}).map(([k, v]) => {
      if (!L.items.f[k]) throw new Error(`item ${i + 1} has no field "${k}"; items have ${Object.keys(L.items.f).join(', ')}`);
      return [k, field(k, L.items.f[k], v, `item ${i + 1} `)];
    }).filter(([, v]) => v !== undefined)));
  } else if (items !== undefined) throw new Error(`${p.layout} has no items`);
  const n = words(out), max = FORMATS[format]?.words ?? 50;
  if (n > max) throw new Error(`about ${n} words on one page; a ${FORMATS[format]?.name ?? 'page'} takes at most ${max}: shorten it or split it into two pages`);
  return out;
}

// ---- HTML: one page. edit = text can be clicked and typed in (data-f says which field), image slots take a drop
// dot colour per section: the same section name always gets the same dot, in order of first use in the design
export const dotOf = (pages, pal, name) => { const seen = [...new Set(pages.map(p => p.f?.section).filter(Boolean))]; return pal.dots[Math.max(0, seen.indexOf(name)) % pal.dots.length]; };
export function pageHTML(page, design, { edit = false, show = false, sample = false } = {}) {
  const fm = FORMATS[design.format] ?? FORMATS.slides, pal = themeOf(design), f = page.f || {}, lk = page.look || {};
  const font = pal.font ? `;font-family:${FONTS[pal.font].css.replace(/"/g, "'")}` : '';
  if (page.layout === 'free') {
    const u = Math.min(fm.w, fm.h) / 1080;
    return `<div class="mk free" style="width:${fm.w}px;height:${fm.h}px;--u:${u}px;--t:${u}px;${themeVars(pal)};--bg:${cssColour(page.bg)}${font}">${freeHTML(page, { ...design, theme: pal, u }, { edit, show, sample })}</div>`;
  }
  const u = Math.min(fm.w, fm.h) / 1080, tall = fm.h > fm.w * 1.2, sq = !tall && fm.w < fm.h * 1.2;
  const ed = edit ? ' contenteditable="plaintext-only" spellcheck="true"' : '';
  const tx = (k, tag = 'p', cls = k) => f[k] || edit ? `<${tag} class="${cls}${f[k] ? '' : ' ph'}" data-f="${k}"${ed}>${f[k] ? rich(f[k]) : edit ? esc(k) : ''}</${tag}>` : '';
  const it = (i, k, tag = 'p', cls = k) => { const v = page.items?.[i]?.[k]; return v || edit ? `<${tag} class="${cls}${v ? '' : ' ph'}" data-f="items.${i}.${k}"${ed}>${v ? rich(v) : edit ? esc(k) : ''}</${tag}>` : ''; };
  const img = (cls = 'pic') => f.image && f.image !== SLOT ? `<div class="${cls}" data-img="image"><img src="${f.image}" alt=""></div>`
    : f.image === SLOT || (edit && 'image' in (LAYOUTS[page.layout]?.f || {})) ? `<div class="${cls} slot" data-img="image">${edit ? 'Drop an image' : ''}</div>` : '';
  const sec = f.section || edit ? `<div class="sec"><i style="background:${dotOf(design.pages || [page], pal, f.section)}"></i>${tx('section', 'b', 'stitle')}</div>` : '';
  const items = page.items || [];
  const body = {
    cover: () => `<div class="mid row">${img('disc')}<div>${tx('title', 'h1')}${tx('subtitle')}</div></div>${tx('footer', 'p', 'foot')}`,
    divider: () => `<div class="mid row"><div>${tx('title', 'h1')}${tx('subtitle')}</div></div>`,
    statement: () => `${sec}<div class="mid">${tx('text', 'p', 'big')}</div>`,
    columns: () => `${sec}<div class="mid">${tx('title', 'h2', 'head')}<div class="cols n${items.length}">${items.map((_, i) => `<div class="col">${it(i, 'title', 'h3')}${it(i, 'sub', 'h4')}${it(i, 'text')}</div>`).join('')}</div></div>`,
    numbers: () => `${sec}<div class="mid">${tx('title', 'h2', 'head')}${tx('text', 'p', 'lead')}<div class="cols n${items.length}">${items.map((_, i) => `<div class="col">${it(i, 'value', 'p', 'num')}${it(i, 'label')}</div>`).join('')}</div></div>${tx('source', 'p', 'foot')}`,
    list: () => `${sec}<div class="mid split${f.image || edit ? '' : ' one'}"><div>${tx('title', 'h2', 'head left')}<ol>${items.map((_, i) => `<li><b class="no">${String(i + 1).padStart(2, '0')}</b><div>${it(i, 'title', 'p', 'lt')}${it(i, 'text')}</div></li>`).join('')}</ol></div>${img()}</div>`,
    image: () => `${sec}<div class="mid split">${img()}<div>${tx('title', 'h2', 'head left')}${tx('text', 'p', 'left')}</div></div>`,
    grid: () => `${sec}<div class="mid">${tx('title', 'h2', 'head')}<div class="grid">${items.map((_, i) => `<div>${it(i, 'title', 'h3', 'gt')}${it(i, 'text')}</div>`).join('')}</div></div>`,
    end: () => `<div class="mid">${img('qr')}${tx('title', 'h2', 'head')}${tx('text')}</div>`,
  }[page.layout] ?? (() => '');
  // colours come from checkTheme (hex only), so they are safe inside the style attribute
  const t = (pal.size ?? 1) * (lk.size ?? 1), bg = lk.bg ?? (page.layout === 'divider' ? 'ink' : 'paper');
  const style = `width:${fm.w}px;height:${fm.h}px;--u:${u}px;--t:${u * t}px;${themeVars(pal)}${font}`;
  const cls = [page.layout, tall ? 'tall' : sq ? 'sq' : '', lk.align === 'left' ? 'al-left' : '', lk.place && lk.place !== 'middle' ? 'at-' + lk.place : '', bg !== 'paper' ? 'bg-' + bg : '', lk.flip ? 'flip' : ''].filter(Boolean).join(' ');
  return `<div class="mk ${esc(cls)}" style="${style}">${body()}</div>`;
}

// "1-3, 5" -> [1, 2, 3, 5] within 1..n, in page order; null when it names no page or a page that is not there
export function pageList(spec, n) {
  const out = new Set();
  for (const part of String(spec).split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:[-–](\d+))?$/); if (!m) return null;
    const a = +m[1], b = m[2] ? +m[2] : a; if (a < 1 || b > n || a > b) return null;
    for (let i = a; i <= b; i++) out.add(i);
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
}
