// Drawn handwriting -> a real TrueType font (.ttf) you can install and type with in Word, Canva, anywhere.
// Pure function, no DOM, no library. Each pen stroke becomes filled outlines: a round dot at every point and a band
// between neighbours, all wound the same way, so the overlaps merge (non-zero fill) into one smooth line.
// ponytail: version 1 of each letter only, and Thai marks sit where they were drawn (no mark positioning table),
// so a tone over a tall vowel can touch it; upgrade = GPOS mark anchors + calt for the other versions.
import { GUIDES, isMark } from './hand.js';

const UPM = 1000, CELL_U = 2.2 * UPM;   // one font size = 1 em; a drawn cell is 2.2 em tall, as in hand.js
const GAP = 0.045, SPACE = 0.12;          // letter gap and space width in cells, as in hand.js
const ROUND = 10;                         // corners on each dot

const Y = y => Math.round((GUIDES.base - y) * CELL_U); // cell y (down, baseline 0.7) -> font units (up, baseline 0)

// one stroke (flat [x, y, ...] in font units) -> closed contours, each clockwise (TrueType's outer direction)
function outline(pts, r) {
  const p = [];
  for (let i = 0; i < pts.length; i += 2) { // drop points closer than half a pen width: fewer, cleaner contours
    const q = [pts[i], pts[i + 1]], l = p.at(-1);
    if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) >= r * 0.5 || i === pts.length - 2) p.push(q);
  }
  const out = [], cw = c => { let a = 0; for (let i = 0; i < c.length; i++) { const [x1, y1] = c[i], [x2, y2] = c[(i + 1) % c.length]; a += x1 * y2 - x2 * y1; } return a > 0 ? c.reverse() : c; };
  for (const [x, y] of p) out.push(cw([...Array(ROUND)].map((_, i) => { const t = -2 * Math.PI * i / ROUND; return [Math.round(x + r * Math.cos(t)), Math.round(y + r * Math.sin(t))]; })));
  for (let i = 1; i < p.length; i++) {
    const [x1, y1] = p[i - 1], [x2, y2] = p[i], d = Math.hypot(x2 - x1, y2 - y1); if (!d) continue;
    const nx = -(y2 - y1) / d * r, ny = (x2 - x1) / d * r;
    out.push(cw([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]].map(q => q.map(Math.round))));
  }
  return out;
}

// big-endian byte writer
function bytes() {
  const a = [];
  const w = {
    u8: v => (a.push(v & 255), w), u16: v => (a.push((v >> 8) & 255, v & 255), w), i16: v => w.u16(v < 0 ? v + 65536 : v),
    u32: v => (w.u16((v >>> 16) & 65535), w.u16(v & 65535)), tag: t => ([...t].forEach(c => a.push(c.charCodeAt(0))), w),
    raw: b => { for (const v of b) a.push(v); return w; }, pad: () => { while (a.length % 4) a.push(0); return w; }, get len() { return a.length; }, out: () => Uint8Array.from(a),
  };
  return w;
}
const sum = b => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3])) >>> 0; return s; };

// glyphs = the handwriting map ({ char: [{ s: [[x, y, ...]], r }] }), pen = pen width as a share of the cell.
// -> Uint8Array of a .ttf. Word keys (several letters) are skipped: a font maps one character to one shape.
export function fontFile(glyphs, pen, name = 'My Handwriting') {
  const r = Math.max(8, pen * CELL_U / 2);
  const chars = Object.keys(glyphs).filter(c => [...c].length === 1 && c.codePointAt(0) <= 0xFFFF && c !== ' ' && glyphs[c]?.[0]?.s?.some(s => s.length)).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  // glyph 0 = .notdef (a plain box), 1 = space, then the drawn letters
  // .notdef: an outer square clockwise and an inner one the other way round, so it is a frame
  const list = [{ cs: [[[50, 0], [50, 700], [450, 700], [450, 0]], [[100, 50], [400, 50], [400, 650], [100, 650]]], adv: 500 }, { cs: [], adv: Math.round(SPACE * CELL_U), code: 32 }];
  for (const c of chars) {
    const v = glyphs[c][0], ss = v.s.filter(s => s.length);
    let x0 = Infinity, x1 = -Infinity;
    for (const s of ss) for (let i = 0; i < s.length; i += 2) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); }
    // a Thai mark has no width and sits over the letter before it, where it was drawn against the guide ก (r = that ก's right edge)
    const mark = isMark(c), dx = mark ? -(v.r ?? 0.6) - GAP : -x0;
    const cs = ss.flatMap(s => outline(s.flatMap((u, i) => i % 2 ? [Y(u)] : [Math.round((u + dx) * CELL_U)]), r));
    if (cs.reduce((a, c) => a + c.length, 0) > 65000) continue; // a TrueType letter holds at most 65,535 points
    list.push({ cs, adv: mark ? 0 : Math.round((x1 - x0 + GAP) * CELL_U), code: c.codePointAt(0) });
  }

  // glyf + loca
  const glyf = bytes(), loca = [], box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let maxPts = 0, maxCs = 0;
  for (const g of list) {
    loca.push(glyf.len);
    g.lsb = 0;
    if (!g.cs.length) continue;
    const all = g.cs.flat(), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const b = [xs.reduce((a, v) => Math.min(a, v)), ys.reduce((a, v) => Math.min(a, v)), xs.reduce((a, v) => Math.max(a, v)), ys.reduce((a, v) => Math.max(a, v))];
    g.lsb = b[0]; g.xMax = b[2];
    box.x0 = Math.min(box.x0, b[0]); box.y0 = Math.min(box.y0, b[1]); box.x1 = Math.max(box.x1, b[2]); box.y1 = Math.max(box.y1, b[3]);
    maxPts = Math.max(maxPts, all.length); maxCs = Math.max(maxCs, g.cs.length);
    glyf.i16(g.cs.length).i16(b[0]).i16(b[1]).i16(b[2]).i16(b[3]);
    let n = -1; for (const c of g.cs) glyf.u16(n += c.length);
    glyf.u16(0);                                  // no hinting instructions
    for (let i = 0; i < all.length; i++) glyf.u8(1); // every point on the curve, coordinates as 16-bit deltas
    let px = 0; for (const [x] of all) { glyf.i16(x - px); px = x; }
    let py = 0; for (const [, y] of all) { glyf.i16(y - py); py = y; }
    glyf.pad();
  }
  loca.push(glyf.len);
  const n = list.length, asc = Y(0.18), desc = Y(0.92), advMax = Math.max(...list.map(g => g.adv));

  const T = {}, now = Math.floor(Date.now() / 1000) + 2082844800; // seconds since 1904, the font clock
  T.head = bytes().u32(0x10000).u32(0x10000).u32(0).u32(0x5F0F3CF5).u16(3).u16(UPM).u32(0).u32(now).u32(0).u32(now)
    .i16(box.x0).i16(box.y0).i16(box.x1).i16(box.y1).u16(0).u16(8).i16(2).i16(1).i16(0);
  T.hhea = bytes().u32(0x10000).i16(asc).i16(desc).i16(0).u16(advMax).i16(Math.min(...list.map(g => g.lsb))).i16(0).i16(box.x1).i16(1).i16(0).i16(0)
    .i16(0).i16(0).i16(0).i16(0).i16(0).u16(n);
  T.maxp = bytes().u32(0x10000).u16(n).u16(maxPts).u16(maxCs).u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);
  T.hmtx = bytes(); for (const g of list) T.hmtx.u16(g.adv).i16(g.lsb);
  T.loca = bytes(); for (const o of loca) T.loca.u32(o);
  T.glyf = glyf;
  // cmap format 4: one segment per character, plus the closing 0xFFFF
  const codes = list.map((g, i) => [g.code, i]).filter(([c]) => c !== undefined), seg = codes.length + 1;
  const sr = 2 * 2 ** Math.floor(Math.log2(seg)), c4 = bytes();
  c4.u16(4).u16(16 + seg * 8).u16(0).u16(seg * 2).u16(sr).u16(Math.log2(sr / 2)).u16(seg * 2 - sr);
  for (const [c] of codes) c4.u16(c); c4.u16(0xFFFF).u16(0);
  for (const [c] of codes) c4.u16(c); c4.u16(0xFFFF);
  for (const [c, i] of codes) c4.u16((i - c + 65536) % 65536); c4.u16(1);
  for (let i = 0; i < seg; i++) c4.u16(0);
  T.cmap = bytes().u16(0).u16(1).u16(3).u16(1).u32(12).raw(c4.out());
  const first = codes[0]?.[0] ?? 32, last = codes.at(-1)?.[0] ?? 32, thai = codes.some(([c]) => c >= 0x0E00 && c <= 0x0E7F);
  T['OS/2'] = bytes().u16(4).i16(Math.round(list.reduce((a, g) => a + g.adv, 0) / n)).u16(400).u16(5).u16(0)
    .i16(650).i16(600).i16(0).i16(75).i16(650).i16(600).i16(0).i16(350).i16(50).i16(300).i16(0)
    .raw(Array(10).fill(0)).u32(1 | (thai ? 1 << 24 : 0)).u32(0).u32(0).u32(0).tag('NONE')
    .u16(0x40).u16(Math.min(first, 0xFFFF)).u16(Math.min(last, 0xFFFF)).i16(asc).i16(desc).i16(0).u16(asc).u16(-desc)
    .u32(1 | (thai ? 1 << 16 : 0)).u32(0).i16(Y(GUIDES.mid)).i16(Y(GUIDES.cap)).u16(0).u16(32).u16(1);
  const family = name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'My Handwriting', ps = family.replace(/[^A-Za-z0-9-]/g, '') || 'MyHandwriting';
  const names = [[1, family], [2, 'Regular'], [3, ps + '-Regular'], [4, family], [5, 'Version 1.000'], [6, ps + '-Regular']];
  const utf16 = s => [...s].flatMap(ch => { const u = ch.charCodeAt(0); return [u >> 8, u & 255]; });
  const nm = bytes().u16(0).u16(names.length).u16(6 + names.length * 12), strs = [];
  let off = 0; for (const [id, s] of names) { const b = utf16(s); nm.u16(3).u16(1).u16(0x409).u16(id).u16(b.length).u16(off); strs.push(...b); off += b.length; }
  T.name = nm.raw(strs);
  T.post = bytes().u32(0x30000).u32(0).i16(-100).i16(50).u32(0).u32(0).u32(0).u32(0).u32(0);

  // the file: a table directory, then each table padded to 4 bytes; head carries the whole-file checksum fix
  const tags = Object.keys(T).sort(), tbl = Object.fromEntries(tags.map(t => [t, T[t].out()]));
  const dir = bytes(), tsr = 16 * 2 ** Math.floor(Math.log2(tags.length));
  dir.u32(0x10000).u16(tags.length).u16(tsr).u16(Math.log2(tsr / 16)).u16(tags.length * 16 - tsr);
  let at = 12 + tags.length * 16; const body = bytes();
  for (const t of tags) { const b = tbl[t]; dir.tag(t).u32(sum(b)).u32(at).u32(b.length); body.raw(b).pad(); at = 12 + tags.length * 16 + body.len; }
  const head = dir.out(), rest = body.out(), file = new Uint8Array(head.length + rest.length);
  file.set(head); file.set(rest, head.length);
  const adj = (0xB1B0AFBA - sum(file)) >>> 0, hp = 12 + tags.length * 16 + tags.slice(0, tags.indexOf('head')).reduce((a, t) => a + Math.ceil(tbl[t].length / 4) * 4, 0) + 8;
  file[hp] = adj >>> 24; file[hp + 1] = (adj >>> 16) & 255; file[hp + 2] = (adj >>> 8) & 255; file[hp + 3] = adj & 255;
  return file;
}
