// Make's free pages: every text, shape, image and drawing is an element with its own place and size, so the AI can lay
// out anything and the user can touch up any piece by hand. Pure, no DOM: the screen, the export and the checks share it.
// Colours are names from the design's theme (or a hex), and text sizes are named styles, so changing the theme restyles
// every page. The AI never writes HTML: elements are checked here and drawn by freeHTML.

export const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// *marked* words in the accent colour; a times sign between numbers is ×, never the letter x
export const rich = s => esc(String(s).replace(/(\d\s*)[xX](?=\s*\d)/g, '$1×')).replace(/\*([^*\n]+)\*/g, '<span class="acc">$1</span>').replace(/\n/g, '<br>');

// ---- text styles: sizes in px on a 1080-px short side. Posts and stories are read on a phone, so they start bigger
export const STYLES = ['big', 'title', 'heading', 'sub', 'body', 'caption'];
const TYPE = { big: 130, title: 84, heading: 56, sub: 40, body: 30, caption: 22 }, PHONE = { big: 150, title: 92, heading: 60, sub: 42, body: 34, caption: 26 };
const BOLD = new Set(['big', 'title', 'heading', 'sub']);
export const typeOf = d => ({ ...(d.format === 'post' || d.format === 'story' ? PHONE : TYPE), ...d.theme?.type });
// fonts: LINE Seed ships with the app (Thai and Latin); the others are the ones every Windows PC has
export const FONTS = {
  seed: { name: 'LINE Seed', css: '"LINE Seed",system-ui,sans-serif' },
  sans: { name: 'Plain sans', css: '"Segoe UI","Leelawadee UI",system-ui,sans-serif' },
  serif: { name: 'Serif', css: 'Georgia,"Noto Serif Thai","Angsana New",serif' },
  mono: { name: 'Mono', css: 'Consolas,"Cascadia Mono",ui-monospace,monospace' },
};

// ---- colours: a theme name or a hex. tint and soft are thin mixes for card fills; line is a quiet outline
export const COLOURS = ['paper', 'back1', 'back2', 'back3', 'back4', 'back5', 'ink', 'ink2', 'ink3', 'ink4', 'ink5', 'accent', 'accent2', 'accent3', 'accent4', 'accent5', 'dot1', 'dot2', 'dot3', 'dot4', 'dot5', 'dot6', 'tint', 'soft', 'line'];
const VAR = { paper: 'var(--paper)', ink: 'var(--ink)', accent: 'var(--acc)', tint: 'color-mix(in srgb,var(--ink) 6%,var(--paper))', soft: 'color-mix(in srgb,var(--acc) 16%,var(--paper))', line: 'color-mix(in srgb,var(--ink) 22%,var(--paper))' };
export const cssColour = c => VAR[c] ?? (/^(dot|back|ink|accent)\d$/.test(c) ? `var(--${c})` : HEX.test(c) ? c : 'transparent');
// the CSS variables a page (or a colour button) needs; theme colours are hex only, so they are safe in a style attribute
// a colour that is not set falls back to the first of its kind (paper, ink, accent)
const more = (t, k, name, base, n) => Array.from({ length: n }, (_, i) => `--${name}${i + (name === 'back' ? 1 : 2)}:${t[k]?.[i] ?? base}`).join(';');
export const themeVars = t => `--paper:${t.paper};--ink:${t.ink};--acc:${t.accent};${[0, 1, 2, 3, 4, 5].map(i => `--dot${i + 1}:${t.dots[i % t.dots.length]}`).join(';')};${more(t, 'backs', 'back', t.paper, 5)};${more(t, 'inks', 'ink', t.ink, 4)};${more(t, 'accents', 'accent', t.accent, 4)}`;

// ---- photo touch-ups: ready looks, or each value by hand (100 = as it is)
export const LOOKS = {
  none: { name: 'Original' }, vivid: { name: 'Vivid', bright: 104, contrast: 112, sat: 135 }, warm: { name: 'Warm', bright: 104, sat: 112, warm: 28 },
  soft: { name: 'Soft', bright: 110, contrast: 86, sat: 90 }, mono: { name: 'Mono', contrast: 108, sat: 0 }, film: { name: 'Film', bright: 106, contrast: 88, sat: 78, warm: 18 },
};
export const ADJ = { bright: [20, 200, 100], contrast: [20, 200, 100], sat: [0, 200, 100], warm: [0, 100, 0], blur: [0, 40, 0] };

export const SLOT = 'slot'; // an image the user (or the AI) still has to choose
// an image is a file: images/cat.png in the work folder, or the same name kept inside a design that has no folder
export const IMG_FILE = /\.(png|jpe?g|webp|gif)$/i;
export const isRef = v => typeof v === 'string' && v.length <= 300 && IMG_FILE.test(v) && !/^[\\/]|[\\:*?"<>|\0]/.test(v) && !v.split('/').some(p => !p || p === '..' || p === '.');

// ---- checks. Every message is plain, so the AI can fix its own mistake
const MAX_ELS = 150, r1 = n => Math.round(n * 10) / 10;
const number = (lo, hi) => (v, k) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k} must be a number from ${lo} to ${hi}`); return r1(v); };
const oneOf = list => (v, k) => { if (!list.includes(v)) throw new Error(`${k} must be one of ${list.join(', ')}`); return v; };
const yes = (v, k) => { if (typeof v !== 'boolean') throw new Error(`${k} must be true or false`); return v; };
const text = n => (v, k) => { if (typeof v !== 'string' || v.length > n) throw new Error(`${k} must be text of at most ${n} characters`); return v; };
const colour = (v, k) => { if (typeof v !== 'string' || !(COLOURS.includes(v) || HEX.test(v))) throw new Error(`${k} must be ${COLOURS.join(', ')}, or a hex colour like #292d7a`); return v; };
const paint = (v, k) => v === 'none' ? v : colour(v, k);
const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9eE+\-., \n]+$/;
function shapes(v, k) {
  if (!Array.isArray(v) || !v.length || v.length > 120) throw new Error(`${k} must be a list of 1 to 120 shapes`);
  return v.map((s, i) => {
    const at = `${k} ${i + 1}`;
    if (!s || typeof s.d !== 'string' || s.d.length > 6000 || !PATH.test(s.d) || !/^\s*[Mm]/.test(s.d)) throw new Error(`${at}: d must be an SVG path like "M10 10 L90 10 Z", drawn in a 100 by 100 box`);
    const o = { d: s.d }; for (const q of Object.keys(s)) if (!['d', 'fill', 'stroke', 'sw'].includes(q)) throw new Error(`${at} has no "${q}"; a shape has d, fill, stroke, sw`);
    if (s.fill !== undefined) o.fill = paint(s.fill, `${at} fill`); if (s.stroke !== undefined) o.stroke = paint(s.stroke, `${at} stroke`); if (s.sw !== undefined) o.sw = number(0, 40)(s.sw, `${at} sw`);
    return o;
  });
}
function adjust(v, k) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${k} must be an object like { bright: 110 }`);
  const o = {};
  for (const [q, n] of Object.entries(v)) { if (n === null) continue; const A = ADJ[q]; if (!A) throw new Error(`${k} has no "${q}"; it has ${Object.keys(ADJ).join(', ')}`); const x = number(A[0], A[1])(n, `${k} ${q}`); if (x !== A[2]) o[q] = x; }
  return o;
}
const BOX = { x: number(-4000, 6000), y: number(-4000, 6000), w: number(1, 6000), h: number(1, 6000), rot: number(-360, 360), opacity: number(0, 1), name: text(60), g: text(40), lock: yes };
// each kind of element: what it takes, and what it starts from
export const KINDS = {
  text: { about: 'words in a box w wide; the height follows the words', need: ['x', 'y', 'w', 'text'],
    f: { ...BOX, text: text(2000), style: oneOf(STYLES), size: number(8, 800), bold: yes, italic: yes, align: oneOf(['left', 'center', 'right']), color: colour, lh: number(0.8, 3), font: oneOf(Object.keys(FONTS)), ph: yes } },
  rect: { about: 'a box: a card, a panel, a bar', need: ['x', 'y', 'w', 'h'], f: { ...BOX, fill: paint, stroke: paint, sw: number(0, 80), r: number(0, 2000) } },
  oval: { about: 'a circle or an oval', need: ['x', 'y', 'w', 'h'], f: { ...BOX, fill: paint, stroke: paint, sw: number(0, 80) } },
  line: { about: 'a straight line across its box, corner to corner (h 0 = flat, w 0 = upright); up = it rises; arrow = a head at its end', need: ['x', 'y', 'w', 'h'], f: { ...BOX, w: number(0, 6000), h: number(0, 6000), stroke: colour, sw: number(1, 80), up: yes, arrow: yes } },
  image: { about: 'a photo or picture file, or "slot": an empty spot to fill', need: ['x', 'y', 'w', 'h', 'src'],
    f: { ...BOX, src: (v, k) => { if (v !== SLOT && !isRef(v)) throw new Error(`${k} must be "slot" or an image from list_images, like images/cat.png`); return v; }, fit: oneOf(['cover', 'contain']), r: number(0, 2000), zoom: number(1, 5), px: number(0, 100), py: number(0, 100), adj: adjust } },
  draw: { about: 'an illustration or icon made of SVG paths in a 100 by 100 box, stretched to w by h', need: ['x', 'y', 'w', 'h', 'shapes'], f: { ...BOX, shapes } },
};
const shown = e => e.id ? `${e.id}: ` : '';
export function checkEl(e) {
  const K = KINDS[e?.t]; if (!K) throw new Error(`t must be one of ${Object.keys(KINDS).join(', ')}`);
  if (typeof e.id !== 'string' || !/^[\w-]{1,40}$/.test(e.id)) throw new Error('id must be 1 to 40 letters, digits, - or _');
  const out = { id: e.id, t: e.t };
  for (const [k, v] of Object.entries(e)) {
    if (k === 'id' || k === 't' || v === undefined || v === null) continue;
    if (!K.f[k]) throw new Error(`${shown(e)}${e.t} has no "${k}"; it has ${Object.keys(K.f).filter(q => q !== 'ph').join(', ')}`);
    out[k] = K.f[k](v, shown(e) + k);
  }
  for (const k of K.need) if (out[k] === undefined) throw new Error(`${shown(e)}${e.t} needs ${k}`);
  if (out.t === 'text') { delete out.h; if (out.ph === false) delete out.ph; }
  if (out.adj && !Object.keys(out.adj).length) delete out.adj;
  return out;
}
export function checkFree(p) {
  const els = p.els ?? []; if (!Array.isArray(els) || els.length > MAX_ELS) throw new Error(`a page takes at most ${MAX_ELS} elements`);
  const seen = new Set(), out = { layout: 'free', bg: colour(p.bg ?? 'paper', 'bg'), els: els.map(checkEl) };
  for (const e of out.els) { if (seen.has(e.id)) throw new Error(`two elements are called ${e.id}`); seen.add(e.id); }
  if (p.start) out.start = text(30)(p.start, 'start');
  return out;
}
export const freeId = (els, base = 'e') => { const used = new Set(els.map(e => e.id)); let n = 1; while (used.has(base + n)) n++; return base + n; };

// ---- HTML: one free page. edit = empty spots and sample words show faintly; show = the same for the AI's own look at it;
// sample = the sample words at full strength, for the layout pictures
const box = e => `left:${e.x}px;top:${e.y}px;width:${e.w}px;${e.t === 'text' ? '' : `height:${e.h}px;`}${e.rot ? `transform:rotate(${e.rot}deg);` : ''}${e.opacity !== undefined && e.opacity < 1 ? `opacity:${e.opacity};` : ''}`;
const edge = e => e.stroke && e.stroke !== 'none' && e.sw !== 0 ? `border:${e.sw ?? 2}px solid ${cssColour(e.stroke)};` : '';
export const filterOf = a => !a ? '' : [a.bright && `brightness(${a.bright}%)`, a.contrast && `contrast(${a.contrast}%)`, a.sat !== undefined && `saturate(${a.sat}%)`, a.warm && `sepia(${a.warm}%)`, a.blur && `blur(${a.blur}px)`].filter(Boolean).join(' ');
export function freeHTML(page, design, { edit = false, show = false, sample = false } = {}) {
  const type = typeOf(design), u = design.u ?? 1, scale = (design.theme?.size ?? 1) * u, faint = edit || show || sample;
  const one = e => {
    const open = (cls, style = '') => `<div class="el ${cls}"${edit ? ` data-el="${e.id}"` : ''} style="${box(e)}${style}">`;
    if (e.t === 'text') {
      if (e.ph && !faint) return ''; // sample words never leave the app
      const st = e.style ?? 'body', bold = e.bold ?? BOLD.has(st), size = e.size ?? r1(type[st] * scale);
      return `${open('txt' + (e.ph && !sample ? ' ph' : ''), `font-size:${size}px;line-height:${e.lh ?? (size / u >= 60 ? 1.1 : size / u >= 30 ? 1.25 : 1.45)};font-weight:${bold ? 700 : 400};${e.italic ? 'font-style:italic;' : ''}text-align:${e.align ?? 'left'};color:${cssColour(e.color ?? 'ink')};${e.font ? `font-family:${esc(FONTS[e.font].css).replace(/&quot;/g, "'")};` : ''}`)}${rich(e.text)}</div>`;
    }
    if (e.t === 'rect') return `${open('', `background:${e.fill && e.fill !== 'none' ? cssColour(e.fill) : 'none'};${edge(e)}${e.r ? `border-radius:${e.r}px;` : ''}`)}</div>`;
    if (e.t === 'oval') return `${open('', `background:${e.fill && e.fill !== 'none' ? cssColour(e.fill) : 'none'};${edge(e)}border-radius:50%;`)}</div>`;
    if (e.t === 'line') {
      const sw = e.sw ?? 3, [x1, y1, x2, y2] = e.up ? [0, e.h, e.w, 0] : [0, 0, e.w, e.h], a = Math.atan2(y2 - y1, x2 - x1), L = Math.max(14, sw * 4);
      const head = e.arrow ? `<path d="M${[a + 2.6, 0, a - 2.6].map((q, i) => i === 1 ? `${x2} ${y2}` : `${r1(x2 + L * Math.cos(q))} ${r1(y2 + L * Math.sin(q))}`).join('L')}"/>` : '';
      return `${open('ln')}<svg width="${Math.max(1, e.w)}" height="${Math.max(1, e.h)}" style="stroke:${cssColour(e.stroke ?? 'ink')};stroke-width:${sw}px"><path d="M${x1} ${y1}L${x2} ${y2}"/>${head}</svg></div>`;
    }
    if (e.t === 'draw') return `${open('dr')}<svg viewBox="0 0 100 100" preserveAspectRatio="none">${e.shapes.map(s => `<path d="${esc(s.d)}" style="fill:${s.fill ? s.fill === 'none' ? 'none' : cssColour(s.fill) : s.stroke ? 'none' : 'var(--ink)'};stroke:${s.stroke && s.stroke !== 'none' ? cssColour(s.stroke) : 'none'};stroke-width:${s.sw ?? 2}"/>`).join('')}</svg></div>`;
    const src = design.assets?.[e.src], rad = e.r ? `border-radius:${e.r}px;` : '';
    if (!src) return faint ? `${open('slot2', rad)}<span>${e.src === SLOT ? 'Image' : 'Missing: ' + esc(e.src)}</span></div>` : '';
    const at = `${e.px ?? 50}% ${e.py ?? 50}%`, f = filterOf(e.adj);
    return `${open('im', rad)}<img src="${src}" alt="" draggable="false" style="object-fit:${e.fit ?? 'cover'};object-position:${at};${e.zoom > 1 ? `transform:scale(${e.zoom});transform-origin:${at};` : ''}${f ? `filter:${f};` : ''}"></div>`;
  };
  return page.els.map(one).join('');
}

// ---- opening layouts: what a new page starts from. Built from the page's own size, so each one fits slides, posters,
// posts and stories (side by side becomes top to bottom on tall pages). Sample words carry ph until someone writes real ones.
export const STARTS = {
  blank: { name: 'Blank', about: 'an empty page' },
  cards: { name: 'Three cards', about: 'a heading over three points side by side, no boxes: each a two-colour icon (card1-icon, a draw: redraw it to fit the point), card1-title and card1-text, centred; card1 is the invisible box that holds them' },
  cover: { name: 'Cover', about: 'a big title, a line under it, a footer and a round image' },
  word: { name: 'One word', about: 'one short word or number in the middle of a full colour, light weight, with a line under it: a beat between fuller pages' },
  hero: { name: 'Dark photo', about: 'a darkened photo over the whole page with a centred title; shade is the dark layer, keep it so the words read' },
  essay: { name: 'Text grid', about: 'a long bold statement across the top, small columns of text under it, captions at the edges' },
  grid: { name: 'Photo grid', about: 'a big photo on one side; captions, a small photo and a short text lined up on columns on the other, lots of empty space' },
  lists: { name: 'Three lists', about: 'three columns of facts split by thin lines, each a quiet label over a bold value' },
  stat: { name: 'Big number', about: 'one huge light number in the middle of a full colour with a line under it, three smaller numbers along the bottom split by thin lines' },
  icon: { name: 'Icon and word', about: 'one simple icon beside a short light title and a line, on a full colour: a chapter or a single problem' },
  rows: { name: 'Ruled rows', about: 'a short title at the left, three rows at the right split by thin lines, each an icon (row1-icon, a draw) with a name and a line' },
  badge: { name: 'Number card', about: 'a darkened photo or screenshot with one filled card on it: a number, a name and a line. Use one page per point, 01, 02, 03' },
  tiers: { name: 'Two halves', about: 'the page cut into a light and a dark half, each with a big light title and a note at the right: two prices, two choices' },
  list: { name: 'Numbered list', about: 'a heading, numbered points down the left and a picture or screenshot at the right' },
  index: { name: 'Label and columns', about: 'sections with a short label in the first column and small items in the next three, lots of empty space' },
  circles: { name: 'Circles by size', about: 'three outlined circles that grow with their number, a line under each: make each w and h fit its value' },
  pair: { name: 'Two photos', about: 'two wide photos side by side, a title and small text columns lined up under them, captions at the edges' },
  photo: { name: 'Full photo', about: 'one photo over the whole page, with a title panel at the bottom' },
  split: { name: 'Photo and text', about: 'a photo on one half, a title and text on the other' },
  statement: { name: 'Big statement', about: 'one strong sentence on a dark page' },
  numbers: { name: 'Three numbers', about: 'three big numbers with captions and a source' },
  steps: { name: 'Steps', about: 'four numbered steps joined by a line' },
  gallery: { name: 'Gallery', about: 'a heading over four tall photos, each a little dark with its name at the bottom left' },
  compare: { name: 'Compare', about: 'two panels side by side: before and after, for and against' },
  event: { name: 'Event', about: 'a title, date, place and details, for a poster' },
  end: { name: 'Ending', about: 'thanks, contact details and a spot for a QR code' },
};
// starter icons for the three points, in two theme colours (100 by 100 box): a light bulb, a puzzle, a cup
const star = (cx, cy, r) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * 0.42 : r; return `${(cx + k * Math.cos(a)).toFixed(1)} ${(cy + k * Math.sin(a)).toFixed(1)}`; }).join(' L') + ' Z';
const ICONS = [
  [{ d: 'M50 4 C29 4 15 20 15 39 C15 52 22 61 30 68 L32 76 L68 76 L70 68 C78 61 85 52 85 39 C85 20 71 4 50 4 Z', fill: 'ink' },
    { d: 'M55 16 L35 45 L48 45 L43 66 L65 35 L52 35 Z', fill: 'paper' },
    { d: 'M33 81 L67 81 A4 4 0 0 1 67 89 L33 89 A4 4 0 0 1 33 81 Z', fill: 'accent' }, { d: 'M40 92 L60 92 A4 4 0 0 1 60 100 L40 100 A4 4 0 0 1 40 92 Z', fill: 'accent' }],
  [{ d: 'M10 6 L48 6 L48 48 L6 48 L6 10 A4 4 0 0 1 10 6 Z', fill: 'ink' }, { d: 'M52 6 L90 6 A4 4 0 0 1 94 10 L94 48 L52 48 Z', fill: 'accent' },
    { d: 'M6 52 L48 52 L48 94 L10 94 A4 4 0 0 1 6 90 Z', fill: 'accent' }, { d: 'M52 52 L94 52 L94 90 A4 4 0 0 1 90 94 L52 94 Z', fill: 'ink' },
    { d: 'M42 27 A8 8 0 1 0 58 27 A8 8 0 1 0 42 27 Z', fill: 'ink' }, { d: 'M65 50 A8 8 0 1 0 81 50 A8 8 0 1 0 65 50 Z', fill: 'accent' },
    { d: 'M42 73 A8 8 0 1 0 58 73 A8 8 0 1 0 42 73 Z', fill: 'ink' }, { d: 'M19 50 A8 8 0 1 0 35 50 A8 8 0 1 0 19 50 Z', fill: 'accent' }],
  [{ d: 'M28 18 L14 18 C14 34 20 42 31 44', stroke: 'ink', sw: 6, fill: 'none' }, { d: 'M72 18 L86 18 C86 34 80 42 69 44', stroke: 'ink', sw: 6, fill: 'none' },
    { d: 'M26 8 L74 8 L74 38 C74 53 63 62 50 62 C37 62 26 53 26 38 Z', fill: 'ink' }, { d: 'M45 61 L55 61 L55 80 L45 80 Z', fill: 'ink' },
    { d: 'M30 80 L70 80 A3 3 0 0 1 73 83 L73 96 L27 96 L27 83 A3 3 0 0 1 30 80 Z', fill: 'accent' }, { d: star(50, 33, 14), fill: 'paper' }],
];
const onInk = shapes => shapes.map(s => ({ ...s, ...Object.fromEntries(['fill', 'stroke'].filter(k => s[k]).map(k => [k, { ink: 'paper', paper: 'ink' }[s[k]] ?? s[k]])) })); // the same icon on a dark page
export function startEls(name, { w: W, h: H }, design) {
  if (!STARTS[name]) throw new Error(`start must be one of ${Object.keys(STARTS).join(', ')}`);
  const u = Math.min(W, H) / 1080, tall = H > W * 1.2, sq = !tall && W < H * 1.2, M = Math.round((tall || sq ? 80 : 108) * u), inner = W - 2 * M;
  const type = typeOf(design), px = s => type[s] * u * (design.theme?.size ?? 1), R = n => Math.round(n), els = [];
  const lh = s => { const z = px(s); return z * (z / u >= 60 ? 1.1 : z / u >= 30 ? 1.25 : 1.45); }; // one line's height
  const T = (id, x, y, w, style, words, more = {}) => els.push({ id, t: 'text', x: R(x), y: R(y), w: R(w), style, text: words, ph: true, ...more });
  const B = (id, x, y, w, h, more) => els.push({ id, t: 'rect', x: R(x), y: R(y), w: R(w), h: R(h), ...more });
  const O = (id, x, y, d, more) => els.push({ id, t: 'oval', x: R(x), y: R(y), w: R(d), h: R(d), ...more });
  const I = (id, x, y, w, h, more = {}) => els.push({ id, t: 'image', x: R(x), y: R(y), w: R(w), h: R(h), src: SLOT, ...more });
  const card = { stroke: 'line', sw: Math.max(2, R(2 * u)), r: 0 }, gap = R(36 * u), pad = R(40 * u);
  // n boxes in a row, or in a column on tall pages and squares, under a heading: [x, y, w, h] each
  const row = (n, top, bottom, g = gap) => { const down = tall || sq, L = (down ? bottom - top : inner) - g * (n - 1), s = L / n; return Array.from({ length: n }, (_, i) => down ? [M, top + i * (s + g), inner, s] : [M + i * (s + g), top, s, bottom - top]); };
  let bg = 'paper';
  const headEnd = M + lh('heading') + R(56 * u), heading = words => T('title', M, M, inner, 'heading', words);

  if (name === 'cards') {
    // three points, no boxes: a big two-colour icon over a centred title and text (on tall pages: icon left, words right)
    heading('Three things to *know*');
    const down = tall || sq, top = headEnd + (down ? 0 : 40 * u);
    row(3, top, down ? H - M : H - M - 40 * u, down ? R(28 * u) : R(64 * u)).forEach(([x, y, w, h], i) => {
      const n = i + 1, g = 'card' + n, words = lh('sub') + 14 * u + lh('body') * 2;
      B(g, x, y, w, h, { g }); // invisible: it holds the point together when dragged
      if (down) {
        const d = R(Math.min(h - 16 * u, 200 * u)), tx = x + d + R(48 * u), ty = y + (h - words) / 2;
        els.push({ id: g + '-icon', t: 'draw', x: R(x), y: R(y + (h - d) / 2), w: d, h: d, shapes: ICONS[i], g });
        T(g + '-title', tx, ty, x + w - tx, 'sub', `Point ${n}`, { g }); T(g + '-text', tx, ty + lh('sub') + 14 * u, x + w - tx, 'body', 'Say it in a short sentence or two.', { g });
      } else {
        const d = R(Math.min(w * 0.42, 190 * u)), gy = y + (h - d - 56 * u - words) / 2;
        els.push({ id: g + '-icon', t: 'draw', x: R(x + (w - d) / 2), y: R(gy), w: d, h: d, shapes: ICONS[i], g });
        const ty = gy + d + 56 * u;
        T(g + '-title', x, ty, w, 'sub', `Point ${n}`, { g, align: 'center' }); T(g + '-text', x, ty + lh('sub') + 14 * u, w, 'body', 'Say it in a short sentence or two.', { g, align: 'center' });
      }
    });
  } else if (name === 'cover') {
    const d = R((tall ? 620 : sq ? 380 : 560) * u), side = !tall && !sq, tw = side ? inner - d - 80 * u : inner, block = lh('title') * 2 + lh('sub') * 2;
    const ty = side ? (H - block) / 2 : M + d + (tall ? 110 : 40) * u;
    I('photo', side ? W - M - d : M, side ? (H - d) / 2 : M, d, d, { r: d });
    T('title', M, ty, tw, 'title', 'A clear title that fits on two lines'); T('subtitle', M, ty + lh('title') * 2 + 16 * u, tw, 'sub', 'One line that says what this is about', { bold: false });
    T('footer', M, H - M - lh('caption'), inner, 'caption', 'Name, class or date');
  } else if (name === 'word') {
    bg = 'ink'; const y = (H - lh('big') - lh('sub') - 20 * u) / 2;
    T('title', M, y, inner, 'big', 'One idea', { color: 'paper', bold: false, align: 'center' }); T('text', M, y + lh('big') + 20 * u, inner, 'sub', 'A short line that explains it', { color: 'paper', bold: false, align: 'center' });
  } else if (name === 'hero') {
    bg = 'ink'; const y = (H - lh('big') - lh('sub') - 20 * u) / 2;
    I('photo', 0, 0, W, H, { adj: { sat: 0 } }); B('shade', 0, 0, W, H, { fill: '#000000', opacity: 0.65 });
    T('title', M, y, inner, 'big', 'The topic', { color: '#ffffff', bold: false, align: 'center' }); T('text', M, y + lh('big') + 20 * u, inner, 'sub', 'What to look at', { color: '#ffffff', bold: false, align: 'center' });
  } else if (name === 'essay') {
    const down = tall || sq, w = down ? inner : inner * 0.8, lines = down ? 5 : 3, y = M + (down ? lh('caption') + 48 * u : 0), top = y + lh('title') * lines + (down ? 56 : 88) * u, foot = H - M - lh('caption'), c = (inner - gap * 3) / 4;
    T('corner', down ? M : W - M - c, M, down ? inner : c, 'caption', 'Subject 001', down ? {} : { align: 'right' }); T('title', M, y, w, 'title', 'Say the whole point in one long, clear sentence that people remember');
    if (sq) T('text', M, top, inner, 'body', 'Explain it here in two or three short lines.');
    else (tall ? [[M, top, inner], [M, top + lh('body') * 3 + 40 * u, inner]] : [[M, top, c], [M + c + gap, top, c], [W - M - c, top, c]]).forEach(([x, ty, tw], i) => T('text' + (i + 1), x, ty, tw, 'body', ['Explain the first part in a few short lines.', 'Then the second part, about as long.', 'End with what follows from it.'][i]));
    T('footer', M, foot, inner / 2, 'caption', 'Name or source');
  } else if (name === 'grid') {
    const down = tall || sq, foot = H - M - lh('caption');
    if (down) {
      const h = R(H * (sq ? 0.5 : 0.55)), w = (inner - gap) / 2, y = h + 56 * u; I('photo', 0, 0, W, h);
      T('title', M, y, w, 'sub', 'A short title'); T('text', M + w + gap, y, w, 'body', 'Two or three short lines about the photo.'); T('footer', M, foot, inner / 2, 'caption', 'Name or source');
    } else {
      const pw = R(W * 0.4), x0 = pw + M, c = (W - M - x0 - gap * 2) / 3, x3 = x0 + (c + gap) * 2, ph = R(c * 1.25), y = M + ph + 48 * u; I('photo', 0, 0, pw, H); I('photo2', x3, M, c, ph);
      T('corner', x0, M, c * 2, 'caption', 'Subject 001'); T('title', x0, y, c * 2 + gap - 40 * u, 'heading', 'A short title for the photos'); T('text', x3, y, c, 'body', 'Two or three short lines that explain them.'); T('footer', x0, foot, c * 2, 'caption', 'Name or source');
    }
  } else if (name === 'lists') {
    const down = tall || sq, n = sq ? 2 : 3, rows = down ? (sq ? 2 : 3) : 4, rh = lh('caption') + lh('body') + 44 * u, head = lh('heading') + 28 * u, bh = head + rh * rows;
    const top = down ? M : (H - bh) / 2, step = down ? (H - 2 * M - bh) / (n - 1) : 0, w = down ? inner : (inner - gap * 2) / 3;
    for (let i = 0; i < n; i++) {
      const x = down ? M : M + i * (w + gap), y = top + i * step, g = 'list' + (i + 1); T(g + '-title', x, y, w, 'heading', ['The facts', 'The people', 'The plan'][i], { g });
      for (let r = 0; r < rows; r++) { const ry = y + head + r * rh, q = `${g}-${r + 1}`; els.push({ id: q + '-rule', t: 'line', x: R(x), y: R(ry), w: R(w), h: 0, stroke: 'line', sw: Math.max(2, R(2 * u)), g }); T(q + '-label', x, ry + 20 * u, w, 'caption', 'Label', { g, opacity: 0.6 }); T(q, x, ry + 20 * u + lh('caption'), w, 'body', 'A short fact', { bold: true, g }); }
    }
  } else if (name === 'stat') {
    bg = 'ink'; const y = H * 0.44 - (lh('big') + lh('body')) / 2, w = (inner - gap * 2) / 3, by = H - M - lh('sub') - lh('caption'), p = { color: 'paper', bold: false };
    T('title', M, y, inner, 'big', '35/100', { ...p, align: 'center' }); T('text', M, y + lh('big') + 16 * u, inner, 'body', 'What this number means', { ...p, align: 'center' });
    for (let i = 0; i < 3; i++) {
      const n = i + 1, g = 'num' + n, x = M + i * (w + gap); if (i) els.push({ id: g + '-line', t: 'line', x: R(x - gap), y: R(by), w: 0, h: R(lh('sub') + lh('caption')), stroke: 'paper', sw: 2, g });
      T(g, x, by, w, 'sub', ['96%', '4.1/5', '290'][i], { ...p, g }); T(g + '-label', x, by + lh('sub'), w, 'caption', 'What it means', { ...p, g });
    }
  } else if (name === 'icon') {
    bg = 'ink'; const down = tall || sq, d = R(240 * u), tw = down ? inner : 760 * u, bh = lh('title') + lh('sub') + 8 * u, x = down ? M - d * 0.14 : (W - d - 64 * u - tw) / 2 + 60 * u, y = (H - (down ? d + 56 * u + bh : d)) / 2, tx = down ? M : x + d + 64 * u, ty = down ? y + d + 56 * u : (H - bh) / 2;
    els.push({ id: 'icon', t: 'draw', x: R(x), y: R(y), w: d, h: d, shapes: onInk(ICONS[0]) }); T('title', tx, ty, tw, 'title', 'The problem', { color: 'paper', bold: false }); T('text', tx, ty + lh('title') + 8 * u, tw, 'sub', 'One line that explains it', { color: 'paper', bold: false });
  } else if (name === 'rows') {
    bg = 'ink'; const down = tall || sq, lw = down ? inner : inner * 0.27, x = down ? M : M + lw + gap, w = W - M - x, d = R(88 * u), p = { color: 'paper', bold: false };
    const rh = down ? (sq ? 220 : 300) * u : 240 * u, top = down ? M + lh('heading') + (sq ? 80 : 160) * u : (H - rh * 3) / 2, rule = (id, rx, ry, rw, g) => els.push({ id, t: 'line', x: R(rx), y: R(ry), w: R(rw), h: 0, stroke: 'paper', sw: 2, ...(g ? { g } : {}) });
    if (!down) rule('title-rule', M, top, lw); T('title', M, down ? M : top + 32 * u, lw, 'heading', 'What we have now', p);
    for (let i = 0; i < 3; i++) {
      const g = 'row' + (i + 1), y = top + i * rh, tx = x + d + 80 * u, ty = y + (rh - lh('heading') - lh('body')) / 2; rule(g + '-rule', x, y, w, g);
      els.push({ id: g + '-icon', t: 'draw', x: R(x + 16 * u), y: R(y + (rh - d) / 2), w: d, h: d, shapes: onInk(ICONS[i]), g }); T(g + '-title', tx, ty, W - M - tx, 'heading', `Part ${i + 1}`, { ...p, g }); T(g + '-text', tx, ty + lh('heading'), W - M - tx, 'body', 'One short line about it.', { ...p, g });
    }
  } else if (name === 'badge') {
    bg = 'ink'; const w = Math.min(inner, 940 * u), h = lh('sub') + lh('body') * 2 + 2 * pad, x = (W - w) / 2, y = (H - h) / 2, nw = 190 * u, g = 'card', p = { color: 'paper', bold: false, g };
    I('photo', 0, 0, W, H); B('shade', 0, 0, W, H, { fill: '#000000', opacity: 0.55 }); B('card', x, y, w, h, { fill: 'ink', g });
    T('number', x + pad, y + (h - lh('title')) / 2, nw, 'title', '01', p); T('title', x + pad + nw, y + pad, w - 2 * pad - nw, 'sub', 'Name of the point', p); T('text', x + pad + nw, y + pad + lh('sub'), w - 2 * pad - nw, 'body', 'What it does, in one or two short lines.', p);
  } else if (name === 'tiers') {
    const down = tall || sq, h = H / 2, nx = down ? M : M + inner * 0.68, nw = W - M - nx, lead = lh('title') + lh('body'), note = lh('body') * (down ? 2 : 3); B('half', 0, h, W, H - h, { fill: 'ink' });
    for (let i = 0; i < 2; i++) {
      const g = i ? 'bottom' : 'top', color = i ? 'paper' : 'ink', y = i * h + (h - lead - (down ? note + 40 * u : 0)) / 2, ny = down ? y + lead + 40 * u : i * h + (h - note) / 2;
      T(g + '-title', M, y, down ? inner : inner * 0.62, 'title', i ? '179 a month' : 'Free', { color, bold: false, g }); T(g + '-text', M, y + lh('title'), down ? inner : inner * 0.62, 'body', 'Who it is for', { color, g });
      T(g + '-note', nx, ny, nw, 'body', i ? 'Full access' : 'Limited access', { color, bold: true, g }); T(g + '-more', nx, ny + lh('body'), nw, 'body', 'What you get with it.', { color, g });
    }
  } else if (name === 'list') {
    heading('How we *solve* it'); const down = tall || sq, n = down ? 4 : 5, rh = lh('body') * 2 + (tall ? 48 : 36) * u, nw = 80 * u, w = down ? inner : inner * 0.42;
    for (let i = 0; i < n; i++) { const g = 'point' + (i + 1), y = headEnd + i * rh; T(g + '-no', M, y, nw, 'body', '0' + (i + 1), { bold: true, g }); T(g + '-title', M + nw, y, w - nw, 'body', `Point ${i + 1}`, { bold: true, g }); T(g + '-text', M + nw, y + lh('body'), w - nw, 'body', 'Say it in one short line.', { g }); }
    if (tall) { const y = headEnd + n * rh + 40 * u; I('photo', M, y, inner, H - M - y); } else if (!sq) I('photo', M + w + 2 * gap, headEnd, inner - w - 2 * gap, H - M - headEnd);
  } else if (name === 'index') {
    const down = tall || sq, n = sq ? 2 : 3, cols = tall ? 1 : sq ? 2 : 4, c = (inner - gap * (cols - 1)) / cols, ih = lh('body') * 3, rg = 44 * u, head = down ? lh('sub') + 32 * u : 0, sh = head + (tall ? n * ih + (n - 1) * rg : ih), sg = (tall ? 120 : 160) * u, top = (H - sh * 2 - sg) / 2;
    for (let s = 0; s < 2; s++) {
      const y = top + s * (sh + sg), k = 'part' + (s + 1); T(k, M, y, down ? inner : c, down ? 'sub' : 'body', s ? 'What it does' : 'Who it is for', { bold: true });
      for (let i = 0; i < n; i++) { const g = `${k}-${i + 1}`, x = tall ? M : M + (i + (sq ? 0 : 1)) * (c + gap), iy = y + head + (tall ? i * (ih + rg) : 0); T(g + '-title', x, iy, c, 'body', `Item ${i + 1}`, { bold: true, g }); T(g + '-text', x, iy + lh('body'), c, 'body', 'Say it in one or two short lines.', { g }); }
    }
  } else if (name === 'circles') {
    heading('How *big* it is'); const down = tall || sq, h = (H - M - headEnd) / 3, D = down ? Math.min(h - 40 * u, 420 * u) : 430 * u, w = (inner - gap * 2) / 3;
    for (let i = 0; i < 3; i++) {
      const g = 'size' + (i + 1), d = D * [0.62, 0.8, 1][i], cx = down ? M + D / 2 : M + i * (w + gap) + w / 2, cy = down ? headEnd + h * (i + 0.5) : headEnd + D / 2 + 24 * u, tx = down ? M + D + 56 * u : M + i * (w + gap);
      O(g + '-ring', cx - d / 2, cy - d / 2, d, { fill: 'none', stroke: 'ink', sw: 3, g }); T(g, cx - d / 2, cy - lh('sub') / 2, d, 'sub', ['5K', '34K', '491K'][i], { align: 'center', g });
      T(g + '-text', tx, down ? cy - lh('body') / 2 : cy + D / 2 + 40 * u, down ? W - M - tx : w, 'body', 'What this one counts.', { ...(down ? {} : { align: 'center' }), g });
    }
  } else if (name === 'pair') {
    const down = tall || sq, s = 12 * u, w = (inner - s) / 2, y = M + lh('caption') + 64 * u, h = R((tall ? 760 : sq ? 420 : 400) * u), x2 = M + w + s, ty = y + h + 56 * u, c = (w - gap) / 2;
    T('corner', M, M, w, 'caption', 'Subject 001', { bold: true }); T('corner2', x2, M, w, 'caption', 'Name or class', { bold: true }); I('photo1', M, y, w, h); I('photo2', x2, y, w, h);
    T('title', M, ty, w - gap, down ? 'sub' : 'heading', 'A short title for both');
    if (down) T('text', x2, ty, w, 'body', 'Two or three short lines about them.'); else for (let i = 0; i < 2; i++) T('text' + (i + 1), x2 + i * (c + gap), ty, c, 'body', i ? 'Then what it means, about as long.' : 'Say what the photos show in a few short lines.');
    T('footer', M, H - M - lh('caption'), inner, 'caption', 'Name or source');
  } else if (name === 'photo') {
    const ph = R(lh('title') + lh('body') * 2 + 2 * pad + 24 * u);
    I('photo', 0, 0, W, H); B('panel', M, H - M - ph, tall || sq ? inner : inner * 0.6, ph, { fill: 'paper', r: card.r, g: 'panel' });
    const pw = (tall || sq ? inner : inner * 0.6) - 2 * pad; T('title', M + pad, H - M - ph + pad, pw, 'title', 'A short title', { g: 'panel' });
    T('text', M + pad, H - M - ph + pad + lh('title') + 20 * u, pw, 'body', 'One or two lines about the photo.', { g: 'panel' });
  } else if (name === 'split') {
    if (tall || sq) { const h = R(H * (sq ? 0.46 : 0.5)); I('photo', 0, 0, W, h); T('title', M, h + 64 * u, inner, 'heading', 'What the photo shows'); T('text', M, h + 64 * u + lh('heading') + 20 * u, inner, 'body', 'Explain it in a few short sentences.'); }
    else { const w = R(W * 0.46); I('photo', 0, 0, w, H); const tx = w + 100 * u, tw = W - M - tx, ty = H / 2 - lh('heading') * 2; T('title', tx, ty, tw, 'heading', 'What the photo shows, in one clear line'); T('text', tx, ty + lh('heading') * 2 + 24 * u, tw, 'body', 'Explain it in a few short sentences.'); }
  } else if (name === 'statement') {
    bg = 'ink'; const w = Math.min(inner, 1400 * u); B('bar', M, H / 2 - lh('title') * 1.5 - 60 * u, 120 * u, 10 * u, { fill: 'accent' });
    T('text', M, H / 2 - lh('title') * 1.5, w, 'title', 'One strong sentence with the *key words* marked', { color: 'paper' });
  } else if (name === 'numbers') {
    heading('The numbers');
    row(3, headEnd, H - M - lh('caption') - 40 * u).forEach(([x, y, w, h], i) => { const n = i + 1, g = 'num' + n, b = lh('big') + lh('body') * 2, ty = y + Math.max(0, (h - b) / 2); T(g, x, ty, w, 'big', ['75%', '3 of 4', '120'][i], { color: i ? 'ink' : 'accent', g }); T(g + '-label', x, ty + lh('big') + 12 * u, w, 'body', 'What this number means', { g }); });
    T('source', M, H - M - lh('caption'), inner, 'caption', 'Source: where the numbers come from');
  } else if (name === 'steps') {
    heading('How it works'); const d = R(88 * u), down = tall || sq, end = down ? H - M : Math.min(H - M, headEnd + 520 * u), b = row(4, headEnd, end, down ? 0 : gap), my = down ? 0 : headEnd + (H - M - headEnd - d - lh('sub') - lh('body') * 3) / 2;
    if (down) els.push({ id: 'path', t: 'line', x: R(M + d / 2), y: R(headEnd + d / 2), w: 0, h: R(b[3][1] - headEnd), stroke: 'line', sw: 4 }); else els.push({ id: 'path', t: 'line', x: R(M + d / 2), y: R(my + d / 2), w: R(b[3][0] - M), h: 0, stroke: 'line', sw: 4 });
    b.forEach(([x, y, w], i) => {
      const n = i + 1, g = 'step' + n, oy = down ? y : my, tx = down ? x + d + 40 * u : x, ty = down ? y + (d - lh('sub')) / 2 : my + d + 36 * u, tw = down ? inner - d - 40 * u : w;
      O(g + '-dot', x, oy, d, { fill: n === 1 ? 'accent' : 'ink', g }); T(g + '-no', x, oy + (d - lh('sub')) / 2, d, 'sub', String(n), { color: 'paper', align: 'center', g }); delete els.at(-1).ph;
      T(g + '-title', tx, ty, tw, 'sub', `Step ${n}`, { g }); T(g + '-text', tx, ty + lh('sub') + 10 * u, tw, 'body', 'What happens here.', { g });
    });
  } else if (name === 'gallery') {
    heading('In pictures'); const cols = tall || sq ? 2 : 4, rows = 4 / cols, w = (inner - gap * (cols - 1)) / cols, h = (Math.min(H - M, headEnd + (cols === 4 ? 640 * u : 1e9)) - headEnd - gap * (rows - 1)) / rows;
    for (let i = 0; i < 4; i++) I('photo' + (i + 1), M + (i % cols) * (w + gap), headEnd + Math.floor(i / cols) * (h + gap), w, h, { g: 'photo' + (i + 1) });
    for (let i = 0; i < 4; i++) { const { x, y } = els.find(e => e.id === 'photo' + (i + 1)), g = 'photo' + (i + 1), p = 32 * u; B(g + '-shade', x, y, w, h, { fill: '#000000', opacity: 0.45, g }); T(g + '-title', x + p, y + h - p - lh('body'), w - 2 * p, 'body', `Photo ${i + 1}`, { color: '#ffffff', bold: true, g }); }
  } else if (name === 'compare') {
    heading('Before and after');
    row(2, headEnd, H - M).forEach(([x, y, w, h], i) => { const g = i ? 'right' : 'left'; B(g, x, y, w, h, i ? { fill: 'ink', r: card.r, g } : { ...card, g }); const color = i ? 'paper' : 'ink'; T(g + '-title', x + pad, y + pad, w - 2 * pad, 'heading', i ? 'After' : 'Before', { color, g }); T(g + '-text', x + pad, y + pad + lh('heading') + 20 * u, w - 2 * pad, 'body', 'Two or three short points.', { color, g }); });
  } else if (name === 'event') {
    const top = R(H * (tall ? 0.42 : 0.4)); I('photo', 0, 0, W, top); const y = top + 56 * u;
    T('title', M, y, inner, 'title', 'Name of the event'); const y2 = y + lh('title')  + 24 * u; T('details', M, y2, inner, 'body', 'What it is and who it is for.');
    const fh = R(lh('sub') + 2 * R(32 * u)); B('bar', 0, H - fh, W, fh, { fill: 'accent' }); T('date', M, H - fh + 32 * u, inner / 2 - gap / 2, 'sub', 'Date and time', { color: 'paper' }); T('place', W / 2 + gap / 2, H - fh + 32 * u, inner / 2 - gap / 2, 'sub', 'Place', { color: 'paper', align: 'right' });
  } else if (name === 'end') {
    const d = R(300 * u), y = (H - d - lh('title') - lh('body') * 2 - 60 * u) / 2; I('qr', (W - d) / 2, y, d, d, { fit: 'contain' });
    T('title', M, y + d + 40 * u, inner, 'title', 'Thank you', { align: 'center' }); T('text', M, y + d + 40 * u + lh('title') + 16 * u, inner, 'body', 'Your name and how to reach you', { align: 'center' });
  }
  return { layout: 'free', start: name, bg, els };
}
// what a start is made of, for the AI: the ids it can fill
export const startIds = (name, F, d) => startEls(name, F, d).els.filter(e => e.t === 'text' || e.t === 'image').map(e => e.id);
