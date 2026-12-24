// Math in the handwriting engine: x^2, x_i, 1/2 and undrawn ² ½ come out small, raised or lowered.
import assert from 'node:assert';
import { layout } from '../renderer/hand.js';

// every glyph is one stroke from the cap line to the baseline, 0.2 wide
const G = Object.fromEntries([...'xik25/01.f'].map(c => [c, [{ s: [[0.1, 0.35, 0.3, 0.7]] }]]));
const L = t => layout(t, G, { size: 10, natural: false, join: 'none' });
const ys = s => [Math.min(s[1], s[3]), Math.max(s[1], s[3])];
const tall = s => ys(s)[1] - ys(s)[0];

const plain = L('x2').strokes, sup = L('x^2').strokes, sub = L('x_2').strokes;
assert.strictEqual(sup.length, 2); assert.deepStrictEqual(L('x^2').missing, [], '^ must not be asked for');
assert.ok(tall(sup[1]) < tall(plain[1]) * 0.7, 'superscript not smaller');
assert.ok(ys(sup[1])[1] < ys(plain[1])[1] - 1, 'superscript not raised');
assert.ok(ys(sub[1])[1] > ys(plain[1])[1], 'subscript not lowered');
assert.ok(L('x^2').width < L('x2').width, 'superscript takes full width');
assert.deepStrictEqual(L('x²').strokes, sup, 'undrawn ² should fall back to ^2');
assert.deepStrictEqual(L('x^{10}').strokes.length, 3);
assert.deepStrictEqual(L('x_f').missing, []); assert.deepStrictEqual(L('x_q').missing, ['q']);

// fractions stack: numerator over a drawn bar over denominator, for 1/2, ½, 5/0.01 and {m v^2}/{2}; dates and units do not
const half = L('1/2').strokes, [hn, hd, hbar] = half;
assert.strictEqual(half.length, 3, 'expected 1, 2 and a bar');
assert.ok(ys(hn)[1] < ys(hbar)[0] && ys(hbar)[1] < ys(hd)[0], 'numerator, bar, denominator not stacked');
assert.ok(Math.abs(hn[0] - hd[0]) < 1e-9, 'parts not centred over each other');
assert.deepStrictEqual(L('½').strokes, half);
assert.strictEqual(L('5/0.01').strokes.length, 6, '5/0.01 should stack (5, 0 . 0 1, bar)');
assert.strictEqual(L('{m v^2}/{2}').missing.join(), 'm,v', 'braces or ^ leaked into the text');
assert.strictEqual(L('2026/12/23').strokes.length, 8, 'a date must stay as written'); // 6 and 3 are not drawn here
assert.ok(L('1/2').height > L('12').height, 'fraction lines need more height');
// the bar covers both parts' ink, with the same overhang each side, even with the natural lean and wobble
{
  const W = Object.fromEntries([...'0123456789x'].map(c => [c, [{ s: [[0.05, 0.3, 0.35, 0.3, 0.05, 0.7, 0.35, 0.7]] }]]));
  for (const t of ['{400x4}/{7}', '{1}/{2}', '{3}/{70x10^{10}x3}']) {
    const st = layout(t, W, { size: 10, natural: true, join: 'none' }).strokes, bar = st.at(-1), parts = st.slice(0, -1);
    const xs = parts.flatMap(q => q.filter((_, i) => !(i % 2))), l = Math.min(...xs), r = Math.max(...xs);
    assert.ok(bar[0] < l && bar.at(-2) > r, `${t}: ink sticks out of the bar (${bar[0].toFixed(2)}-${bar.at(-2).toFixed(2)} vs ${l.toFixed(2)}-${r.toFixed(2)})`);
    assert.ok(Math.abs((l - bar[0]) - (bar.at(-2) - r)) < 0.05, `${t}: overhang lopsided`);
  }
}
// powers inside a part never touch the bar: each part is measured and kept clear of it, and the bar is dead straight
for (const t of ['{x}/{10^{10}x}', '{f^{2}}/{2}', '{x_{i}}/{k}']) {
  const st = L(t).strokes, bar = st.at(-1), yb = bar.filter((_, i) => i % 2);
  assert.ok(yb.every(v => v === yb[0]), 'bar should be straight');
  const ink = st.slice(0, -1).map(ys), up = ink.filter(([, b2]) => b2 < yb[0]), down = ink.filter(([a2]) => a2 > yb[0]);
  assert.strictEqual(up.length + down.length, ink.length, `${t}: a part touches the bar`);
  assert.ok(up.length && down.length, `${t}: missing a part`);
  assert.ok(Math.min(...down.map(d => d[0])) - yb[0] < 1.5 && yb[0] - Math.max(...up.map(u => u[1])) < 1.5, `${t}: parts float far from the bar`);
}
// a drawn ² is used as drawn
assert.deepStrictEqual(layout('x²', { ...G, '²': [{ s: [[0, 0, 0.1, 0.1]] }] }, { size: 10, natural: false, join: 'none' }).strokes[1].length, 4);
console.log('hand ok');

// x_i^2: the 2 sits over the i (same x), not after it
const st = L('x_i^2').strokes;
assert.ok(Math.abs(Math.min(st[1][0], st[1][2]) - Math.min(st[2][0], st[2][2])) < 1e-9, 'sup not stacked over sub');
assert.ok(L('x_i^2').width < L('x_i2').width + 1e-9 && L('x_i^2').width === L('x_i').width, 'stack should not add width');
console.log('stack ok');
const tf = L('x_f^2').strokes, ti = L('x_i^2').strokes;
assert.ok(ys(tf[2])[1] < ys(ti[2])[1], 'sup over a tall subscript should sit higher');
console.log('tall ok');

// Thai marks: drawn too low, ี then ่ on ท each end up clear of the ink below; ุ under ญ (tail) goes under the tail
const TH = { 'ท': [{ s: [[0.1, 0.5, 0.3, 0.7]] }], 'ญ': [{ s: [[0.1, 0.5, 0.3, 0.8]] }], 'ี': [{ s: [[0.1, 0.45, 0.3, 0.52]] }], '่': [{ s: [[0.2, 0.42, 0.2, 0.5]] }], 'ุ': [{ s: [[0.2, 0.72, 0.2, 0.78]] }] };
const T = t => layout(t, TH, { size: 10, natural: false, join: 'none' }).strokes;
const [base, vow, tone] = T('ที่');
assert.ok(ys(vow)[1] < ys(base)[0], 'upper vowel touches the consonant');
assert.ok(ys(tone)[1] < ys(vow)[0], 'tone mark touches the upper vowel');
assert.ok(ys(T('ท่')[1])[1] < ys(T('ท่')[0])[0], 'tone mark touches the consonant');
const [nyo, u] = T('ญุ'); assert.ok(ys(u)[0] > ys(nyo)[1], 'below vowel overlaps the tail');
console.log('thai ok');


// style: slant leans letters, the font file is real TrueType (the full table checks live in Website - Coder/check-hand.mjs)
const lean = s => s[0] - s[2]; // top x minus bottom x of a one-stroke glyph
const S = st => layout('x', G, { size: 10, natural: false, join: 'none', style: st }).strokes[0];
assert.ok(lean(S({ slant: 15, messy: 0 })) > lean(S({ messy: 0 })), 'slant does not lean');
const { fontFile } = await import('../renderer/hand-font.js');
const ttf = fontFile(G, 0.03);
assert.strictEqual(new DataView(ttf.buffer).getUint32(0), 0x00010000, 'not a TrueType file');
console.log('style + font ok');

// versions: a letter drawn 2 ways never comes out the same way twice in a row
const three = { l: [0.35, 0.45, 0.55].map(y => ({ s: [[0.1, y, 0.1, 0.7]] })) }; // versions differ in where the stroke starts
const tops = layout('l'.repeat(40), three, { size: 10, natural: false, join: 'none' }).strokes.map(s => +s[1].toFixed(4));
for (let i = 1; i < tops.length; i++) assert.notStrictEqual(tops[i], tops[i - 1], 'same version twice in a row at ' + i);
// times: x between numbers draws the user's ×, but only when they drew one; a letter x stays x
const TG = { ...G, '×': [{ s: [[0.1, 0.4, 0.3, 0.6]] }], '3': G['2'], '+': G['1'] };
const n = (t, g) => layout(t, g, { size: 10, natural: false, join: 'none' }).strokes;
assert.deepStrictEqual(n('2 x 5', TG), n('2 × 5', TG), '"2 x 5" is not drawn as 2 × 5');
assert.deepStrictEqual(n('2x10', TG), n('2×10', TG), '"2x10" is not drawn as 2×10');
assert.notDeepStrictEqual(n('2x + 1', TG), n('2× + 1', TG), 'the letter x in 2x + 1 became ×');
assert.deepStrictEqual(n('2 x 5', G), n('2 x 5', G), 'no × drawn: keep the letter');
assert.deepStrictEqual(layout('2 x 5', G, { size: 10 }).missing, [], 'asked for × the user never drew');
console.log('versions + times ok');

// natural writing: one drawn version still comes out a little different each time (a bend, not only size and lean),
// and nothing changes at messy 0 or from one call to the next
{
  const STR = { l: [{ s: [[0.1, 0.35, 0.1, 0.5, 0.1, 0.7]] }] }; // a dead straight stroke: size and lean keep it straight, a bend does not
  const run = m => layout('l'.repeat(12), STR, { size: 10, join: 'none', style: { messy: m } }).strokes;
  const off = s => Math.abs((s[2] - s[0]) * (s[5] - s[1]) - (s[3] - s[1]) * (s[4] - s[0])); // twice the triangle area of the 3 points
  assert.ok(run(1).some(s => off(s) > 0.05), 'copies of one version are not bent');
  assert.ok(run(0).every(s => off(s) < 1e-9), 'messy 0 must stay exact');
  assert.deepStrictEqual(run(1), run(1), 'the same text must draw the same strokes every time');
}
console.log('natural ok');

// drawings: marks and figures fill their box, labels use the user's letters, bad shapes are refused in plain words
{
  const { sketch, checkShapes } = await import('../renderer/hand.js');
  const inBox = (r, w, h) => r.strokes.flat().every((v, i) => i % 2 ? v > -0.1 * h && v < 1.1 * h : v > -0.1 * w && v < 1.1 * w);
  for (const mark of ['circle', 'tick', 'cross', 'underline']) {
    const r = sketch([{ mark }], 40, 20, G, { seed: 'L1' });
    assert.ok(r.strokes.length && inBox(r, 40, 20), mark + ' not inside its box');
  }
  const ring = sketch([{ mark: 'circle' }], 40, 20, G, { seed: 'L1' }).strokes[0];
  assert.ok(Math.hypot(ring[0] - ring.at(-2), ring[1] - ring.at(-1)) > 0.5, 'a hand circle should not close exactly');
  const graph = [{ line: [0.1, 0.9, 0.1, 0.05], arrow: true }, { line: [0.1, 0.9, 0.95, 0.9], arrow: true }, { poly: [0.1, 0.9, 0.5, 0.5, 0.9, 0.2] }, { dot: [0.5, 0.5] }, { text: 'x', x: 0.9, y: 0.92, size: 8 }, { oval: [0.5, 0.5, 0.2, 0.2] }];
  const g = sketch(graph, 200, 120, G, { seed: 'L2' });
  assert.ok(inBox(g, 200, 120), 'graph strokes outside the box');
  assert.strictEqual(g.strokes.length, 2 * 3 + 1 + 1 + 1 + 1, 'two arrows (line + 2 head strokes), a poly, a dot, a label, an oval');
  assert.deepStrictEqual(g, sketch(graph, 200, 120, G, { seed: 'L2' }), 'same drawing must redraw the same');
  assert.notDeepStrictEqual(g.strokes[0], sketch(graph, 200, 120, G, { seed: 'L3' }).strokes[0], 'another drawing should wobble its own way');
  assert.deepStrictEqual(sketch([{ text: 'q', x: 0, y: 0 }], 50, 50, G).missing, ['q']);
  for (const [bad, msg] of [[[], /1 to 200 shapes/], [[{ mark: 'star' }], /circle, tick, cross or underline/], [[{ line: [0, 0, 1] }], /line needs 4 numbers/],
    [[{ dot: [0, 9] }], /from -0.5 to 1.5/], [[{ blob: 1 }], /one of mark, line, poly, oval, dot, text/], [[{ text: '', x: 0, y: 0 }], /text must be 1 to 200/], [[{ line: [0, 0, 1, 1], mark: 'tick' }], /one of/]])
    assert.throws(() => checkShapes(bad), msg);
}
console.log('drawings ok');
