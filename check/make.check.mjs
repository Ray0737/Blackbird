// Make: layouts are checked, pages render in the house style, designs change only through checked, undoable steps.
import assert from 'node:assert';
import { checkPage, pageHTML, dotOf, PALETTES, SLOT, checkTheme } from '../renderer/make-layouts.js';
import { createDesign } from '../src/design.js';

// checks: plain messages the AI can act on
assert.throws(() => checkPage({ layout: 'fancy' }), /layout must be one of cover, divider/);
assert.throws(() => checkPage({ layout: 'cover', fields: { colour: 'red' } }), /cover has no field "colour"/);
assert.throws(() => checkPage({ layout: 'columns', fields: { title: 'x' } }), /columns needs items: a list of 1 to 4/);
assert.throws(() => checkPage({ layout: 'columns', fields: { items: [{ title: 'a', icon: 'b' }] } }), /item 1 has no field "icon"/);
assert.throws(() => checkPage({ layout: 'statement', fields: { text: 'x'.repeat(241) } }), /keep it to 240/);
assert.throws(() => checkPage({ layout: 'image', fields: { image: 'http://evil/x.png' } }), /must be "slot"/);
assert.throws(() => checkPage({ layout: 'grid', fields: { items: Array(9).fill({ title: 'one two three', text: 'four five six seven eight nine ten' }) } }, 'post'), /at most 40: shorten it or split/);
assert.deepStrictEqual(checkPage({ layout: 'cover', fields: { title: 'Hi', subtitle: '', image: SLOT } }), { layout: 'cover', f: { title: 'Hi', image: SLOT } });

// HTML: accent words, × for times, escaping, the page size, edit hooks only when editing
const D = { format: 'slides', palette: 'sub4', pages: [] };
const h = pageHTML(checkPage({ layout: 'statement', fields: { section: 'Problem', text: 'Debts are *scattered* <b> 21M x 69' } }), D);
assert.match(h, /<span class="acc">scattered<\/span>/); assert.match(h, /&lt;b&gt;/); assert.match(h, /21M × 69|21M x 69/); assert.match(h, /width:1920px;height:1080px/);
assert.match(pageHTML(checkPage({ layout: 'numbers', fields: { items: [{ value: '2 x 3' }] } }), D), /2 × 3/);
assert.doesNotMatch(h, /contenteditable/); assert.match(pageHTML(checkPage({ layout: 'statement', fields: { text: 'a' } }), D, { edit: true }), /contenteditable/);
assert.match(pageHTML(checkPage({ layout: 'cover', fields: { title: 'a', image: SLOT } }), D, { edit: true }), /slot" data-img="image">Drop an image/);
assert.match(pageHTML(checkPage({ layout: 'cover', fields: { title: 'a' } }), { ...D, format: 'story' }), /mk cover tall/);
// dots: one colour per section, kept in order of first use
const pages = ['Intro', 'Market', 'Intro'].map(s => ({ f: { section: s } }));
assert.strictEqual(dotOf(pages, PALETTES.sub4, 'Intro'), PALETTES.sub4.dots[0]); assert.strictEqual(dotOf(pages, PALETTES.sub4, 'Market'), PALETTES.sub4.dots[1]);

// design: add, edit (merge, clear, switch layout), move, copy, delete, undo; bad steps change nothing
const d = createDesign({ name: 'Pitch', format: 'slides' });
let n = 0; d.onChange(() => n++);
d.add({ layout: 'cover', fields: { title: 'Team' } });
d.add({ layout: 'statement', fields: { section: 'Problem', text: 'Too much *debt*' } });
assert.deepStrictEqual(d.add({ layout: 'divider', fields: { title: 'Part 2' }, at: 1 }), { page: 1 });
assert.deepStrictEqual(d.data.pages.map(p => p.layout), ['divider', 'cover', 'statement']);
d.edit(2, { fields: { subtitle: 'Your money', title: null } }); assert.deepStrictEqual(d.data.pages[1].f, { subtitle: 'Your money' });
d.edit(3, { layout: 'image', fields: { title: 'Why' } }); assert.deepStrictEqual(d.data.pages[2], { layout: 'image', f: { section: 'Problem', text: 'Too much *debt*', title: 'Why' } });
d.move(1, 3); assert.deepStrictEqual(d.data.pages.map(p => p.layout), ['cover', 'image', 'divider']);
d.copy(1); d.remove(4); assert.strictEqual(d.data.pages.length, 3);
assert.throws(() => d.edit(9, {}), /no page 9: the design has 3 pages/);
assert.throws(() => d.set({ palette: 'neon' }), /palette must be one of/);
const before = JSON.stringify(d.data.pages);
assert.throws(() => d.edit(1, { fields: { title: 'x'.repeat(99) } })); assert.strictEqual(JSON.stringify(d.data.pages), before, 'a refused edit changed the page');
d.batch(() => { d.add({ layout: 'end', fields: { title: 'Thanks' } }); d.set({ palette: 'sub3' }); });
assert.ok(d.undo()); assert.strictEqual(JSON.stringify(d.data.pages), before, 'a batch should undo in one step'); assert.strictEqual(d.data.palette, 'sub4');
assert.ok(d.redo()); assert.strictEqual(d.data.palette, 'sub3');
assert.ok(n >= 8);
assert.deepStrictEqual(d.info().pages[0], { page: 1, layout: 'cover', fields: { subtitle: 'Your money' } });
// a saved design loads back through the same checks
assert.deepStrictEqual(createDesign(JSON.parse(JSON.stringify(d.data))).data.pages, d.data.pages);
assert.throws(() => createDesign({ format: 'video' }), /format must be one of slides, poster, post, story/);
// looks: checked, shown as classes, merged and cleared by edit; the divider is ink unless told otherwise
assert.throws(() => checkPage({ layout: 'cover', look: { align: 'right' } }), /look align must be one of center, left/);
assert.throws(() => checkPage({ layout: 'cover', look: { tilt: 3 } }), /look has no "tilt"/);
assert.throws(() => checkPage({ layout: 'cover', look: { size: 3 } }), /0.7 to 1.5/);
const lp = checkPage({ layout: 'image', fields: { title: 'a' }, look: { align: 'left', place: 'top', bg: 'accent', flip: true, size: 1.2 } });
assert.match(pageHTML(lp, D), /class="mk image al-left at-top bg-accent flip"/);
assert.match(pageHTML(checkPage({ layout: 'divider', fields: { title: 'a' } }), D), /mk divider bg-ink/);
assert.doesNotMatch(pageHTML(checkPage({ layout: 'divider', fields: { title: 'a' }, look: { bg: 'paper' } }), D), /bg-ink/);
const g = createDesign({ format: 'post' });
g.add({ layout: 'statement', fields: { text: 'hi' }, look: { align: 'left' } });
g.edit(1, { look: { place: 'bottom' } }); assert.deepStrictEqual(g.data.pages[0].look, { align: 'left', place: 'bottom' });
g.edit(1, { look: { align: null, place: null } }); assert.strictEqual(g.data.pages[0].look, undefined);
assert.throws(() => g.edit(1, { look: { bg: 'red' } }), /look bg must be one of/);
// theme: colours and text size, from a preset or changed freely; only hex colours get into the page
assert.throws(() => checkTheme({ paper: 'red', ink: '#000', accent: '#f00', dots: ['#0f0'] }), /theme paper must be a colour/);
assert.throws(() => g.set({ theme: { ink: '#000;background:url(x)' } }), /theme ink must be a colour/);
assert.throws(() => g.set({ theme: { dots: [] } }), /1 to 6 colours/);
g.set({ theme: { accent: '#00aa55', size: 1.2 } }); assert.strictEqual(g.data.palette, 'custom'); assert.strictEqual(g.data.theme.ink, PALETTES.sub4.ink);
assert.match(pageHTML(g.data.pages[0], g.data), /--t:1.2px;--ink:#292d7a;--acc:#00aa55/);
g.set({ palette: 'sub3' }); assert.deepStrictEqual([g.data.palette, g.data.theme.paper, g.data.theme.size], ['sub3', '#EEE9DF', 1.2]);
assert.ok(g.undo()); assert.strictEqual(g.data.theme.accent, '#00aa55');
// an old saved design (palette only) still loads
assert.strictEqual(createDesign({ palette: 'sub1', pages: [] }).data.theme.ink, PALETTES.sub1.ink);
assert.strictEqual(createDesign(JSON.parse(JSON.stringify(g.data))).data.theme.accent, '#00aa55');

// ---- free pages: every value is checked, the opening layouts fit every format, and one edit is one undo step
import { startEls, STARTS, COLOURS, isRef } from '../renderer/make-free.js';
import { FORMATS } from '../renderer/make-layouts.js';
const fd = createDesign({ format: 'slides' });
fd.add({ start: 'cards', change: [{ id: 'card1-title', text: 'Clean *water*' }], add: [{ t: 'oval', x: 0, y: 0, w: 50, h: 50, fill: 'soft' }], remove: ['card3-text'] });
const fp = () => fd.data.pages[0], fe = id => fp().els.find(e => e.id === id);
assert.strictEqual(fp().layout, 'free'); assert.strictEqual(fe('card1-title').text, 'Clean *water*'); assert.ok(!fe('card1-title').ph && fe('card2-title').ph); assert.ok(fe('oval1') && !fe('card3-text'));
const out = pageHTML(fp(), fd.data); assert.match(out, /Clean <span class="acc">water<\/span>/); assert.doesNotMatch(out, /Point 2|data-el/, 'sample words must not reach an export');
assert.match(pageHTML(fp(), fd.data, { edit: true }), /data-el="card2-title"[^>]*>Point 2/);
const was = JSON.stringify(fp());
for (const [ops, re] of [[{ add: [{ t: 'blob' }] }, /t must be one of text, rect/], [{ add: [{ t: 'rect', x: 1, y: 1, w: 5 }] }, /needs h/], [{ change: [{ id: 'nope', x: 1 }] }, /There is no element nope/], [{ change: [{ id: 'card1', fill: 'red;}' }] }, /fill must be/], [{ change: [{ id: 'card1', style: 'x' }] }, /rect has no "style"/],
  [{ add: [{ id: 'card1', t: 'oval', x: 0, y: 0, w: 9, h: 9 }] }, /already an element card1/], [{ add: [{ id: 'a"b', t: 'oval', x: 0, y: 0, w: 9, h: 9 }] }, /id must be/], [{ add: [{ t: 'oval', x: 0, y: 0, w: NaN, h: 9 }] }, /w must be a number/], [{ add: [{ t: 'image', x: 0, y: 0, w: 9, h: 9, src: 'images/none.png' }] }, /there is no image/], [{ add: [{ t: 'image', x: 0, y: 0, w: 9, h: 9, src: 'https://x/y.png' }] }, /must be "slot" or an image/],
  [{ add: [{ t: 'draw', x: 0, y: 0, w: 9, h: 9, shapes: [{ d: 'M0 0"/><script>' }] }] }, /must be an SVG path/], [{ layout: 'cover' }, /free page/], [{ bg: 'url(x)' }, /bg must be/]]) assert.throws(() => fd.edit(1, ops), re);
assert.strictEqual(JSON.stringify(fp()), was, 'a refused edit changed the page');
fd.edit(1, { change: [{ id: 'card1', x: 5, rot: 10 }], front: ['card1'], bg: 'ink' }); assert.strictEqual(fp().els.at(-1).id, 'card1'); assert.strictEqual(fp().bg, 'ink');
fd.edit(1, { change: [{ id: 'card1', rot: null }] }); assert.ok(!('rot' in fe('card1'))); fd.undo(); fd.undo(); assert.strictEqual(JSON.stringify(fp()), was, 'one edit should be one undo step');
fd.asset('images/cat.png', 'data:image/png;base64,AAAA'); fd.edit(1, { add: [{ id: 'cat', t: 'image', x: 0, y: 0, w: 90, h: 90, src: 'images/cat.png', adj: { bright: 120, sat: 100 } }] });
assert.deepStrictEqual(fe('cat').adj, { bright: 120 }); assert.match(pageHTML(fp(), fd.data), /src="data:image\/png;base64,AAAA"[^>]*filter:brightness\(120%\)/);
assert.ok(!JSON.stringify(fd.info()).includes('base64'), 'design_info must never carry picture data');
const old = createDesign({ format: 'post' }); old.add({ layout: 'image', fields: { title: 'a', image: 'data:image/png;base64,' + 'A'.repeat(5000) } }); assert.ok(JSON.stringify(old.info()).length < 12000, 'design_info must never carry picture data'); assert.throws(() => old.edit(1, { add: [] }), /fixed layout/);
assert.deepStrictEqual(createDesign(JSON.parse(JSON.stringify(fd.data))).data.pages, fd.data.pages);
assert.ok(isRef('images/a b.png') && !isRef('../a.png') && !isRef('/a.png') && !isRef('C:\\a.png') && !isRef('a/../b.png') && !isRef('a.exe'));
for (const [f, F] of Object.entries(FORMATS)) for (const s of Object.keys(STARTS)) {
  const x = createDesign({ format: f }); x.add({ start: s }); // checks every value
  for (const e of startEls(s, F, x.data).els) assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= F.w + 1 && e.y + (e.h ?? 0) <= F.h + 1, `${s} on ${f}: ${e.id} is off the page`);
}
// the look: font and the size of each text style, kept when the colours change, cleared with null
fd.set({ theme: { font: 'serif', type: { title: 100 } } }); fd.set({ palette: 'sub3' }); assert.deepStrictEqual([fd.data.theme.font, fd.data.theme.type], ['serif', { title: 100 }]); assert.strictEqual(fd.info().textSizes.title, 100);
fd.set({ theme: { font: null, type: null } }); assert.ok(!fd.data.theme.font && !fd.data.theme.type); assert.throws(() => fd.set({ theme: { type: { title: 4 } } }), /10 to 400/); assert.throws(() => fd.set({ theme: { font: 'x' } }), /theme font must be/);
assert.ok(COLOURS.includes('tint'));
console.log('make ok');
