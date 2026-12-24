// ponytail: copied from Website - Coder/hand.js (2026-12-23, commit fa9c338); upgrade = a shared package if the two copies drift
// Handwriting engine: turns typed text into the user's own drawn glyph strokes. Pure functions, no DOM,
// so blackbird.html draws the result as SVG on screen and writes the same strokes into the saved PDF.
//
// A glyph is drawn in a square cell, coordinates 0..1, y down. Guides: TOP 0.2, CAP 0.35, MID 0.5, BASE 0.7, DESC 0.86.
// Store shape: { "ก": [ { s: [[x,y,x,y,...], ...], r?: 0.61, a?: [inX,inY,outX,outY] }, ... up to 4 variants ], "the": [...] }
// A key longer than one character is a drawn word: same cell height, wider x range.
// r (marks only) is the right edge of the ghost ก the mark was drawn over; it lines the mark up with the real base.

export const CELL = 2.2;              // cell height in font sizes, so x-height (0.2 cell) is about 0.44 of the size, like a real font
export const PEN = 0.09;              // pen width in font sizes
export const GUIDES = { top: 0.2, cap: 0.35, mid: 0.5, base: 0.7, desc: 0.86 };
const TRIM = 0.18;                    // empty cell area above TOP that a line does not need
const LINE = 0.62;                    // line height in cells
const BOTTOM = 0.92;                  // lowest ink of a line (below-vowels, descenders)
const GAP = 0.045, SPACE = 0.12, MISSING = 0.2;
const VGAP = 0.03;                    // least space between a Thai mark and the ink under or over it
const TALL = 'ปฝฟฬ';                  // consonants with a tall right stem: marks shift left
const TALL_SHIFT = 0.05;
const JOIN_MAX = 0.35;                // longest gap a connector bridges, in cells
const WOBBLE = { y: 0.003, scale: 0.012, slant: 0.03 }; // per-letter variation steps, so repeats don't look stamped
const BEND = 0.016;                   // how far each copy's strokes bend, in cells (x-height is 0.2), times messy
// the hand's own style: slant in degrees (+ leans right), messy = how much each letter wobbles (0 = stamped, 1 = default),
// word = word gap as a share of the default. Saved in the export file so every place writes the same way.
export const STYLE = { slant: 0, messy: 1, word: 1 };
export const STYLE_RANGE = { slant: [-25, 25], messy: [0, 3], word: [0.4, 3] };

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i)).join('');
export const UPPER = 'ัิีึื็ํ';
export const TONE = '่้๊๋์';
export const LOWER = 'ฺุู';
export const isMark = c => UPPER.includes(c) || TONE.includes(c) || LOWER.includes(c);
export const SETS = [
  ['พยัญชนะไทย', range(0x0E01, 0x0E2E).replace(/[ฃฅ]/g, '')], // ฃ ฅ are obsolete and look like ข ค
  ['สระไทย', 'ะาเแโใไๅฯๆ' + UPPER.replace('ํ', '') + LOWER + 'ํ'],
  ['วรรณยุกต์', TONE],
  ['เลขไทย', range(0x0E50, 0x0E59)],
  ['A–Z', range(65, 90)],
  ['a–z', range(97, 122)],
  ['Bullet & ตัวเลข', range(48, 57) + '•◦▪→✓✗★'],
  ['สัญลักษณ์', '.,!?;:-()[]{}"\'/' + String.fromCharCode(92) + '|`@#$%&*+=_~<>^°×÷±≈≠≤≥√∞฿'],
  ['Greek', 'αβγδεζηθικλμνξοπρστυφχψωϕϵςϑϖ' + 'ΓΔΘΛΞΠΣΦΨΩ'],
  ['Math', '∑∏∫∬∮∯∂∇∛∝∴∵∈∉∋⊂⊃⊆⊇∪∩∅∀∃¬∧∨⇒⇔↔←↑↓⇌∠⊥∥△□○∘≡≅∼≃≪≫∓·′″‰ℝℕℤℚℂℏℓÅ℃⌊⌋⌈⌉⟨⟩⊕⊗'],
  ['x² x₂', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ' + '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₓ' + '½⅓¼¾'],
];
export const ALL = SETS.map(s => s[1]).join('');
export const CORE = ALL; // every set must be drawn before writing
// lookalikes reuse one drawing: micro/ohm/increment signs, minus, Greek capitals that are Latin letters
const SAME = { 'µ': 'μ', '\u2126': 'Ω', '∆': 'Δ', '\u212B': 'Å', '−': '-', '∙': '·', '⟂': '⊥', ...Object.fromEntries([...'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ'].map((c, i) => [c, 'ABEZHIKMNOPTYX'[i]])) };
const SAME_RE = new RegExp('[' + Object.keys(SAME).join('') + ']', 'g');

// Thai: a base letter plus the marks stacked on it. ำ is ํ on the base plus า after it.
export function clusters(s) {
  const out = [];
  for (const ch of s.replace(/ำ/g, 'ํา')) {
    if (!isMark(ch)) out.push({ ch, marks: [] });
    else if (out.length && out.at(-1).ch.trim()) out.at(-1).marks.push(ch);
    else out.push({ ch: '', marks: [ch] }); // a mark with nothing under it
  }
  return out;
}

// clusters, but any span that is a drawn word (longest first) becomes one unit. A span never starts or ends inside a Thai stack.
// ponytail: tries every length at every position, O(len x maxLen) per word; fine for typed lines
const longest = glyphs => Math.max(0, ...Object.keys(glyphs).filter(k => k.length > 1).map(k => k.length));
export function units(word, glyphs, max = longest(glyphs)) {
  const out = [];
  let rest = '';
  for (let i = 0; i < word.length;) {
    let j = Math.min(word.length, i + max);
    for (; j >= i + 2; j--) if (Object.hasOwn(glyphs, word.slice(i, j)) && glyphs[word.slice(i, j)]?.length && !isMark(word[i]) && !(j < word.length && isMark(word[j]))) break;
    if (j >= i + 2) { out.push(...clusters(rest), { ch: word.slice(i, j), marks: [] }); rest = ''; i = j; }
    else rest += word[i++];
  }
  return out.concat(clusters(rest));
}

const WORDCH = /[\p{L}\p{M}\p{N}]/u;
const hash = k => Math.imul(k + 1, 2654435761) >>> 0;
const boxes = new WeakMap();
function bbox(v) {
  let b = boxes.get(v);
  if (!b) {
    b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const s of v.s) for (let i = 0; i < s.length; i += 2) { b.x0 = Math.min(b.x0, s[i]); b.x1 = Math.max(b.x1, s[i]); b.y0 = Math.min(b.y0, s[i + 1]); b.y1 = Math.max(b.y1, s[i + 1]); }
    if (b.x0 === Infinity) b = { x0: 0, x1: MISSING, y0: GUIDES.mid, y1: GUIDES.base };
    boxes.set(v, b);
  }
  return b;
}

// math, written the way a person writes it: x^2, x^{10}, x_i, x_{max} come out as small raised or lowered copies of the
// user's own letters, so no extra drawing is needed. Fractions {a}/{b} (and plain numbers 5/0.01, ½) are stacked: a over a
// drawn bar over b. A drawn ² or ₁ is used as it is; an undrawn one falls back to the small copy.
// Private-use marks carry the mode through word splitting: [scale, shift in cells]; a space inside a fraction is NBS.
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ', SUP_P = '0123456789+-=()ni', SUB = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₓ', SUB_P = '0123456789+-=()x';
const FRAC = { '½': '12', '⅓': '13', '¼': '14', '¾': '34' };
const NUM = '\uE002', DEN = '\uE003', END = '\uE004', NBS = '\uE005';
const SCRIPT = { '\uE000': [0.62, -0.17], '\uE001': [0.62, 0.1], [NUM]: [0.72, 0], [DEN]: [0.72, 0] };
const BAR = 0.6, FGAP = 0.06, FPAD = 0.03, FRAC_LINE = 1.45; // bar height, ink gap to the bar, bar overhang, taller lines
const frac = (a, b) => NUM + a.replace(/ /g, NBS) + END + DEN + b.replace(/ /g, NBS) + END;
const PART = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}'; // {…} with one level of {} inside, for {m v^{2}}/{2}
function mathMarks(t, glyphs) {
  const has = c => glyphs[c]?.length;
  return t.replace(new RegExp(PART + '\\/' + PART, 'g'), (_, a, b) => frac(a, b))
    .replace(/(?<![\d.\/])(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)(?![\d.\/])/g, (_, a, b) => frac(a, b)) // 5/0.01 yes; 2026/12/23 no
    .replace(/[½⅓¼¾]/g, c => has(c) ? c : frac(...FRAC[c]))
    .replace(/[⁰¹²³⁴-⁹⁺⁻⁼⁽⁾ⁿⁱ]/g, c => has(c) ? c : '\uE000' + SUP_P[SUP.indexOf(c)] + END)
    .replace(/[₀-₎ₓ]/g, c => has(c) ? c : '\uE001' + SUB_P[SUB.indexOf(c)] + END)
    .replace(/\^(?:\{([^{}]*)\}|([+-]?[\p{L}\p{N}]+))/gu, (_, a, b) => '\uE000' + (a ?? b) + END)
    .replace(/_(?:\{([^{}]*)\}|([\p{L}\p{N}]+))/gu, (_, a, b) => '\uE001' + (a ?? b) + END);
}
// one word's measured pieces: fold NUM…END DEN…END into one stacked item, as wide as its wider part
function stackFractions(cs) {
  const out = [], wd = p => p.reduce((a, c) => a + c.adv, 0);
  for (let i = 0; i < cs.length; i++) {
    if (cs[i].open !== NUM) { out.push(cs[i]); continue; }
    const take = () => { const part = []; for (let d = 0, j = ++i; j < cs.length; j++, i++) { const c = cs[j]; if (c.open === END) { if (!d) break; d--; } else if (c.open) d++; part.push(c); } return part; };
    const num = take(); i++;
    const den = cs[i]?.open === DEN ? take() : [];
    const w = Math.max(wd(num), wd(den)) + 2 * FPAD;
    out.push({ frac: true, num, den, w, nw: wd(num), dw: wd(den), adv: w + GAP });
  }
  return out;
}

// pick a variant and the width for one cluster; k keeps the choice stable while the text is edited elsewhere.
// sc = [scale, shift] for a raised or lowered letter, or null
// used = the version each letter took last time, so the same letter never comes out twice in a row the same way ("ll", "000")
const pickV = (list, h, ch, used) => { let i = h % list.length; if (list.length > 1 && used?.get(ch) === i) i = (i + 1) % list.length; used?.set(ch, i); return list[i]; };
function measure(c, glyphs, k, missing, spacing, sc, word = 1, used) {
  const s = sc ? sc[0] : 1, m = { c, k, adv: 0, base: null, marks: [], sk: s, sy: sc ? sc[1] : 0 };
  if (c.ch && (/\s/.test(c.ch) || c.ch === NBS)) m.adv = (c.ch === '\t' ? SPACE * 4 : SPACE) * s * word;
  else if (c.ch) {
    const list = glyphs[c.ch];
    if (list?.length) { const v = pickV(list, hash(k), c.ch, used), b = bbox(v); m.base = { v, b }; m.adv = Math.max(0.02, (b.x1 - b.x0 + GAP) * s + spacing); }
    else { missing.add(c.ch); m.adv = MISSING * s; }
  }
  for (const mk of c.marks) {
    const list = glyphs[mk];
    if (list?.length) m.marks.push({ ch: mk, v: pickV(list, hash(k + mk.charCodeAt(0)), mk, used) });
    else missing.add(mk);
  }
  return m;
}

// move by (dx, dy), then scale and lean around the letter's baseline point (ox, oy)
const place = (s, dx, dy, ox, oy, k, sl) => s.map((v, i) => {
  if (i % 2) return oy + (v + dy - oy) * k;
  return ox + (v + dx - ox) * k - (s[i + 1] + dy - oy) * sl;
});

// join anchors [inX, inY, outX, outY]: stored ones, or where the first stroke starts and the last one ends; null if nothing is drawn
export function anchors(v) {
  if (v.a) return v.a;
  const ss = v.s.filter(s => s.length);
  return ss.length ? [ss[0][0], ss[0][1], ss.at(-1).at(-2), ss.at(-1).at(-1)] : null;
}

function draw(m, x, ly, out, natural, st = STYLE) { // ly = the line's top, in cells
  const h = hash(m.k), step = (sh, n) => natural ? (((h >>> sh) % (2 * n + 1)) - n) * st.messy : 0;
  const ty = ly - TRIM + step(8, 4) * WOBBLE.y + m.sy;            // tiny baseline wobble (+ raised/lowered)
  // a little size and lean per letter, on top of the hand's own slant
  const k = (1 + step(13, 2) * WOBBLE.scale) * m.sk, sl = step(18, 2) * WOBBLE.slant / 2 + Math.tan(st.slant * Math.PI / 180);
  // each copy also bends its own way: two smooth waves across the cell, seeded by k, so one drawn version never repeats exactly.
  // Marks share the base letter's bend and transform, so stacks stay lined up
  const a = natural ? BEND * st.messy : 0, f = 8 + (h >>> 22) % 6, p = (h % 628) / 100, q = ((h >>> 11) % 628) / 100;
  const bend = s => a ? s.map((v, i) => i % 2 ? v + a * Math.sin(f * s[i - 1] + q) : v + a * Math.sin(f * s[i + 1] + p)) : s;
  const put = (s, dx, dy) => out.push(place(bend(s), dx, dy, x, ty + GUIDES.base, k, sl));
  let right = x, ends = null;
  if (m.base) {
    const { v, b } = m.base, ss = v.s.filter(s => s.length);
    for (const s of ss) put(s, x - b.x0, ty);
    right = x + b.x1 - b.x0;
    const an = anchors(v);
    if (an) { const e = place(bend(an), x - b.x0, ty, x, ty + GUIDES.base, k, sl); ends = { entry: e.slice(0, 2), exit: e.slice(2) }; }
  }
  if (TALL.includes(m.c.ch)) right -= TALL_SHIFT;
  right = x + (right - x) * m.sk;
  // marks keep the height they were drawn at, unless that touches the ink they sit on: then they move just clear of it.
  // Upper marks stack (vowel, then tone over it); a tall stem (ป) is passed on the side, so it does not count.
  const b = m.base?.b;
  let top = b && !TALL.includes(m.c.ch) ? b.y0 : GUIDES.mid, bot = b ? Math.max(GUIDES.base, b.y1) : GUIDES.base;
  for (const mk of m.marks) {
    const mb = bbox(mk.v), low = LOWER.includes(mk.ch);
    const dy = low ? Math.max(0, bot + VGAP - mb.y0) : Math.min(0, top - VGAP - mb.y1);
    if (low) bot = mb.y1 + dy; else top = mb.y0 + dy;
    for (const s of mk.v.s) if (s.length) put(s, right - (mk.v.r ?? 0.6), ty + dy);
  }
  return ends;
}

// which connector setting lets a letter join (a drawn word joins by its first and last letter); symbols never join
const script = ch => !ch ? null : /[A-Za-z]/.test(ch) ? 'en' : /[\u0E01-\u0E5B]/.test(ch) ? 'th' : null;
const joins = (join, sc) => sc && (join === 'all' || (join === 'en' && sc === 'en'));
// ponytail: one fixed curve shape and a distance cutoff; upgrade = learn connector shapes from the drawn words
function connector([x1, y1], [x2, y2]) {
  const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + 0.02, out = [];
  for (let i = 0; i <= 5; i++) { const t = i / 5, u = 1 - t; out.push(u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2); }
  return out;
}

// text -> strokes in points, relative to the box's top-left. width = box width in points (Infinity = one line per paragraph).
// spacing = extra gap between letters, in font sizes (negative packs them tighter); natural = small per-letter wobble
// join = connectors between letters that touch: 'none', 'en' (English only) or 'all' (English and Thai)
// style = { slant, messy, word } (see STYLE); missing keys take the default
export function layout(text, glyphs, { size, width = Infinity, spacing = 0, natural = true, join = 'en', style }) {
  const st = { ...STYLE, ...style };
  text = mathMarks(text.replace(SAME_RE, c => SAME[c]), glyphs);
  // the letter x between two numbers ("12 x 3", "2x10^3") means times: draw the user's × if they drew one.
  // ponytail: digits on both sides only, so 3x + 2 stays a letter; "3x2" meaning 3x² would turn into 3×2 (the prompt asks for x^2)
  if (glyphs['×']?.length) text = text.replace(/(\d\s*)[xX](?=\s*\d)/g, '$1×');
  const LH = text.includes(NUM) ? LINE * FRAC_LINE : LINE; // stacked fractions need taller lines
  const cell = size * CELL, W = width / cell;
  const missing = new Set(), strokes = [], used = new Map();
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  let line = 0, maxX = 0, k = 0;
  const max = longest(glyphs);
  text.split('\n').forEach((para, pi) => {
    if (pi) line++;
    let x = 0, run = null, last = null; const modes = []; // open raised/lowered/fraction parts; the run in progress, the one just closed
    const words = [];
    for (const w of seg ? Array.from(seg.segment(para), s => s.segment) : para.split(/(\s+)/)) {
      const prev = words.at(-1);
      // keep "(ok)" and "2+2" whole: glue touching pieces unless both sides are letters (Thai word breaks stay)
      if (prev && !/\s$/.test(prev) && !/^\s/.test(w) && !(WORDCH.test(prev.at(-1)) && WORDCH.test(w[0]))) words[words.length - 1] += w;
      else words.push(w);
    }
    for (const word of words) {
      if (!word) continue;
      const cs = stackFractions(units(word, glyphs, max).map(c => {
        if (c.ch === END) { modes.pop(); return { skip: true, open: END, adv: 0 }; }
        if (SCRIPT[c.ch]) { modes.push(SCRIPT[c.ch]); return { skip: true, open: c.ch, adv: 0 }; }
        // nested parts multiply: v^2 in a numerator is a small copy of a small copy
        const sc = modes.reduce((a, [s, dy]) => [a[0] * s, a[1] + dy * a[0]], [1, 0]);
        return measure(c, glyphs, k++, missing, spacing / CELL, modes.length ? sc : null, st.word, used);
      }));
      const w = cs.reduce((a, c) => a + c.adv, 0);
      if (!word.trim()) { if (x > 0) x += w; continue; }      // spaces: none at the start of a line
      if (x > 0 && x + w > W) { line++; x = 0; }              // word does not fit: next line
      let prev = null;
      for (const c of cs) {
        if (c.skip) { // x_i^2: the sup goes over the sub, not after it
          if (c.open === END) { if (run) { run.end = x = Math.max(x, run.over ?? x); last = run; run = null; } }
          else {
            const stack = last && last.end === x && last.line === line && last.open !== c.open && '\uE000\uE001'.includes(c.open) && '\uE000\uE001'.includes(last.open);
            run = { open: c.open, start: stack ? last.start : x, line, over: stack ? x : null, dy: stack && last.tall ? (c.open === '\uE000' ? -0.08 : 0.06) : 0 };
            x = run.start; last = null;
          }
          continue;
        }
        if (c.frac) { // a over a straight bar over b, each part centred, its real ink kept FGAP clear of the bar
          if (x > 0 && x + c.adv > W) { line++; x = 0; }
          // placed by their real ink (lean and trailing gaps make advance widths lie): centred on the box, the bar as wide as the wider part
          const by = line * LH - TRIM + BAR, cx = x + c.w / 2; let half = 0;
          for (const [part, up] of [[c.num, true], [c.den, false]]) {
            const ink = []; let px = x;
            for (const p of part) if (!p.skip) { draw(p, px, line * LH, ink, natural, st); px += p.adv; }
            const e = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
            for (const st of ink) for (let i = 0; i < st.length; i += 2) { e.x0 = Math.min(e.x0, st[i]); e.x1 = Math.max(e.x1, st[i]); e.y0 = Math.min(e.y0, st[i + 1]); e.y1 = Math.max(e.y1, st[i + 1]); }
            if (!ink.length) continue;
            const dx = cx - (e.x0 + e.x1) / 2, dy = up ? by - FGAP - e.y1 : by + FGAP - e.y0;
            half = Math.max(half, (e.x1 - e.x0) / 2);
            for (const st of ink) strokes.push(st.map((v, i) => v + (i % 2 ? dy : dx)));
          }
          strokes.push([cx - half - FPAD, by, cx + half + FPAD, by]);
          prev = null; x += c.adv; maxX = Math.max(maxX, x - GAP); continue;
        }
        if (run) { c.sy += run.dy; if (/[A-Z0-9bdfhklt]/.test(c.c.ch)) run.tall = true; } // a tall subscript pushes the stacked one away
        if (x > 0 && x + c.adv > W) { line++; x = 0; }        // word wider than the box: break inside it
        const n = strokes.length, ends = draw(c, x, line * LH, strokes, natural, st), sc = c.sk === 1 ? script(c.c.ch[0]) : null; // small letters never join
        if (prev && ends && prev.line === line && prev.sc === sc && joins(join, sc) && Math.hypot(ends.entry[0] - prev.exit[0], ends.entry[1] - prev.exit[1]) < JOIN_MAX)
          strokes.splice(n, 0, connector(prev.exit, ends.entry));
        prev = ends && { exit: ends.exit, line, sc: c.sk === 1 ? script(c.c.ch.at(-1)) : null };
        x += c.adv; maxX = Math.max(maxX, x - (c.base ? GAP + spacing / CELL : 0));
      }
    }
  });
  let deep = -Infinity; // a deep denominator makes the box taller
  for (const st of strokes) for (let i = 1; i < st.length; i += 2) deep = Math.max(deep, st[i] + 0.04);
  return {
    strokes: strokes.map(s => s.map(v => v * cell)),
    width: Math.max(0, maxX) * cell,
    height: Math.max(line * LH + BOTTOM - TRIM, deep) * cell,
    missing: [...missing],
  };
}

// Thai fonts from Office/Canva store shifted vowels and tone marks as private-use glyphs U+F700–U+F71A.
// Map them back to real Thai so selection, copy and find give เป็น, not เปน.
const THAI_PUA = '\u0E10\u0E34\u0E35\u0E36\u0E37\u0E48\u0E49\u0E4A\u0E4B\u0E4C\u0E48\u0E49\u0E4A\u0E4B\u0E4C\u0E0D\u0E31\u0E4D\u0E47\u0E48\u0E49\u0E4A\u0E4B\u0E4C\u0E38\u0E39\u0E3A';
export const fixThai = s => s.replace(/[\uF700-\uF71A]/g, c => THAI_PUA[c.charCodeAt(0) - 0xF700]).replace(/\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, '$1\u0E33'); // nikhahit + aa = sara am

// a handwriting export file: { v: 2, pen, glyphs, style } (style is optional; v1 is the same; older exports are the bare glyph map).
// Keys are letters, or drawn words up to 16 characters. a = join anchors [inX, inY, outX, outY].
// It comes from outside, so accept only short keys with up to 4 versions of finite numbers. -> { glyphs, pen } or null
const nums = (a, n) => Array.isArray(a) && (n === undefined ? a.length % 2 === 0 : a.length === n) && a.every(Number.isFinite);
const validGlyphs = o => o && typeof o === 'object' && !Array.isArray(o) && Object.entries(o).every(([k, l]) => k !== '__proto__' && [...k].length >= 1 && [...k].length <= 16 && Array.isArray(l) && l.length <= 4
  && l.every(v => Array.isArray(v?.s) && v.s.every(s => nums(s)) && (v.r === undefined || Number.isFinite(v.r)) && (v.a === undefined || nums(v.a, 4))));
// style: only the known keys, each a number inside its range; anything else is dropped
export const readStyle = o => Object.fromEntries(Object.entries(STYLE_RANGE).filter(([k, [a, b]]) => Number.isFinite(o?.[k]) && o[k] >= a && o[k] <= b).map(([k]) => [k, o[k]]));
export function readExport(o) {
  const glyphs = o?.glyphs ?? o, pen = o?.glyphs ? o.pen : undefined;
  if (!validGlyphs(glyphs) || (pen !== undefined && !(Number.isFinite(pen) && pen > 0 && pen < 0.2))) return null;
  return { glyphs, pen, style: { ...STYLE, ...readStyle(o?.style) } };
}

// one stroke -> smooth SVG/PDF path: midpoint quadratic curves. f maps a point (used to flip into PDF space)
export function pathD(s, f = (x, y) => [x, y]) {
  const p = [];
  for (let i = 0; i < s.length; i += 2) p.push(f(s[i], s[i + 1]));
  const n = a => a.map(v => +v.toFixed(2)).join(' ');
  if (p.length === 1) return `M${n(p[0])}L${n([p[0][0] + 0.01, p[0][1]])}`; // a dot
  let d = `M${n(p[0])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${n(p[i])} ${n([(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2])}`;
  return d + `L${n(p.at(-1))}`;
}

// drop points closer than eps to the last kept one; keeps the store small
export function thin(s, eps = 0.004) {
  if (s.length <= 4) return s.map(v => +v.toFixed(4));
  const out = [s[0], s[1]];
  for (let i = 2; i < s.length; i += 2) {
    const last = i >= s.length - 2;
    if (last || Math.hypot(s[i] - out.at(-2), s[i + 1] - out.at(-1)) >= eps) out.push(s[i], s[i + 1]);
  }
  return out.map(v => +v.toFixed(4));
}

// ---- drawings: marks (circle the answer, tick, cross, underline) and simple figures (graphs, arrows, labels) in the user's pen.
// A drawing fills a box w x h points. Shape coordinates are shares of the box, 0..1 from its top-left, y down
// (-0.5..1.5 is allowed, for a label just outside an axis). Lines wobble a little, seeded by the drawing's id.
const KINDS = ['mark', 'line', 'poly', 'oval', 'dot', 'text'], MARKS = ['circle', 'tick', 'cross', 'underline'];
export function checkShapes(shapes) {
  if (!Array.isArray(shapes) || !shapes.length || shapes.length > 200) throw new Error('shapes must be a list of 1 to 200 shapes');
  const nums = (v, n, what) => {
    if (!Array.isArray(v) || (n ? v.length !== n : v.length < 4 || v.length > 400 || v.length % 2)) throw new Error(`${what} needs ${n ? n : '4 to 400 (pairs of)'} numbers`);
    if (!v.every(x => Number.isFinite(x) && x >= -0.5 && x <= 1.5)) throw new Error(`${what}: every number must be from -0.5 to 1.5 (shares of the box)`);
    return v.slice();
  };
  return shapes.map((s, i) => {
    const has = KINDS.filter(k => s && Object.hasOwn(s, k));
    if (has.length !== 1) throw new Error(`shape ${i + 1} must have exactly one of mark, line, poly, oval, dot, text`);
    const k = has[0], v = s[k];
    if (k === 'mark') { if (!MARKS.includes(v)) throw new Error('mark must be circle, tick, cross or underline'); return { mark: v }; }
    if (k === 'line') return { line: nums(v, 4, 'line'), ...(s.arrow ? { arrow: true } : {}) };
    if (k === 'poly') return { poly: nums(v, 0, 'poly') };
    if (k === 'oval') return { oval: nums(v, 4, 'oval') };
    if (k === 'dot') return { dot: nums(v, 2, 'dot') };
    if (typeof v !== 'string' || !v.trim() || v.length > 200) throw new Error('text must be 1 to 200 characters');
    const [x, y] = nums([s.x, s.y], 2, 'text x, y');
    if (s.size !== undefined && !(Number.isFinite(s.size) && s.size >= 4 && s.size <= 200)) throw new Error('text size must be from 4 to 200');
    return { text: v, x, y, ...(s.size !== undefined ? { size: s.size } : {}) };
  });
}
// seeded random numbers, so a drawing looks the same on every redraw and in the saved PDF
const rng = seed => { let t = [...String(seed)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261); return () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
// shapes -> { strokes (points, relative to the box's top-left), width, height, missing }; size = the pen's writing size (labels default to it)
export function sketch(shapes, w, h, glyphs, { seed = '', size = 16, join = 'en', style } = {}) {
  const st = { ...STYLE, ...style }, r = rng(seed), m = st.messy, out = [], missing = new Set();
  const P = (x, y) => [x * w, y * h], rnd = n => (r() * 2 - 1) * n;
  // a hand line: slightly bowed and uneven, ends a touch off; joined segments of a poly make one stroke
  const seg = ([x1, y1], [x2, y2], s = []) => {
    const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.ceil(len / 6)), nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
    const bow = rnd(Math.min(len * 0.012, size * 0.15) * m), wav = Math.min(len * 0.004, size * 0.04) * m, ph = r() * 6.3;
    for (let i = s.length ? 1 : 0; i <= n; i++) { const t = i / n, o = bow * Math.sin(Math.PI * t) + wav * Math.sin(ph + t * 9); s.push(x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o); }
    return s;
  };
  // a hand oval: starts anywhere, radius drifts, and does not close exactly (over = extra turn in radians)
  const oval = (cx, cy, rx, ry, over = 0.25) => {
    const a0 = r() * 6.3, end = Math.PI * 2 + over * (0.6 + r() * 0.8), n = Math.max(16, Math.ceil((rx + ry) / 2)), ph = r() * 6.3, s = [];
    for (let i = 0; i <= n; i++) { const t = a0 + end * i / n, k = 1 + 0.04 * m * Math.sin(2 * t + ph) - 0.03 * m * i / n; s.push(cx + rx * k * Math.cos(t), cy + ry * k * Math.sin(t)); }
    return s;
  };
  const head = ([x1, y1], [x2, y2]) => { // an arrow head: two short strokes back from the tip
    const L = Math.min(Math.hypot(x2 - x1, y2 - y1) * 0.25, size * 0.6), a = Math.atan2(y2 - y1, x2 - x1);
    for (const d of [0.45, -0.45]) out.push(seg([x2, y2], [x2 - L * Math.cos(a + d + rnd(0.08)), y2 - L * Math.sin(a + d + rnd(0.08))]));
  };
  for (const s of shapes) {
    if (s.line) { const a = P(s.line[0], s.line[1]), b = P(s.line[2], s.line[3]); out.push(seg(a, b)); if (s.arrow) head(a, b); }
    else if (s.poly) { let q = []; for (let i = 2; i < s.poly.length; i += 2) q = seg(P(s.poly[i - 2], s.poly[i - 1]), P(s.poly[i], s.poly[i + 1]), q); out.push(q); }
    else if (s.oval) { const [cx, cy] = P(s.oval[0], s.oval[1]); out.push(oval(cx, cy, s.oval[2] * w, s.oval[3] * h, 0.08)); }
    else if (s.dot) { const [cx, cy] = P(...s.dot), d = size * 0.12; out.push(oval(cx, cy, d, d, 0.4)); }
    else if (s.text) { const t = layout(s.text, glyphs, { size: s.size ?? size, join, style }), [x, y] = P(s.x, s.y); t.missing.forEach(c => missing.add(c)); out.push(...t.strokes.map(q => q.map((v, i) => v + (i % 2 ? y : x)))); }
    else if (s.mark === 'circle') out.push(oval(w / 2, h / 2, w * 0.48, h * 0.46));
    else if (s.mark === 'tick') out.push(seg(P(0.38, 0.92), P(0.92, 0.1), seg(P(0.08, 0.55), P(0.38, 0.92)))); // down, then up: one stroke
    else if (s.mark === 'cross') { out.push(seg(P(0.1, 0.1), P(0.9, 0.9))); out.push(seg(P(0.9, 0.1), P(0.1, 0.9))); }
    else if (s.mark === 'underline') out.push(seg(P(0, 0.85), P(1, 0.85 + rnd(0.04))));
  }
  return { strokes: out, width: w, height: h, missing: [...missing] };
}
