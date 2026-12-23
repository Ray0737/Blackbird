// Self-check for the document model: node check/doc.check.mjs
import assert from 'node:assert';
import { createDoc } from '../src/doc.js';

const layoutFn = text => ({ missing: [...new Set([...text].filter(c => c === 'Z'))] }); // pretend Z is not drawn
const mk = lines => createDoc({ pages: [{ w: 600, h: 800 }, { w: 600, h: 800 }], lines, glyphs: {}, layoutFn });

const d = mk();
let changes = 0; d.onChange(() => changes++);
const a = d.write({ page: 1, x: 50, y: 100, text: 'four' });
assert.match(a.id, /^L\w+$/); assert.deepStrictEqual(a.missing, []);
assert.deepStrictEqual(d.lines[0], { id: a.id, page: 1, x: 50, y: 100, text: 'four', size: 16, w: 240, color: '#111111' });
assert.deepStrictEqual(d.write({ page: 2, x: 0, y: 0, text: 'aZb' }).missing, ['Z']);
assert.strictEqual(changes, 2);

// info lists pages and lines
assert.deepStrictEqual(d.info().pages, [{ page: 1, w: 600, h: 800 }, { page: 2, w: 600, h: 800 }]);
assert.strictEqual(d.info().lines.length, 2);

// edit and remove
d.edit(a.id, { text: '4', x: 60 });
assert.strictEqual(d.lines[0].text, '4'); assert.strictEqual(d.lines[0].x, 60); assert.strictEqual(d.lines[0].y, 100);
d.remove(d.lines[1].id); assert.strictEqual(d.lines.length, 1);

// the user drags line A while the AI writes line B: both survive
const b = d.write({ page: 1, x: 300, y: 300, text: 'B' });
d.edit(a.id, { x: 10, y: 20 });
assert.deepStrictEqual(d.lines.map(l => [l.id, l.x, l.y]), [[a.id, 10, 20], [b.id, 300, 300]]);

// bad input is refused with a plain message and changes nothing
const n = d.lines.length;
const no = (args, re) => assert.throws(() => d.write(args), re);
no({ page: 3, x: 1, y: 1, text: 'x' }, /page 3\b.*2 pages/i);
no({ page: 1.5, x: 1, y: 1, text: 'x' }, /page/i);
no({ page: 1, x: 700, y: 1, text: 'x' }, /x .*0 to 600/i);
no({ page: 1, x: 1, y: -5, text: 'x' }, /y .*0 to 800/i);
no({ page: 1, x: 1, y: 1, text: '' }, /text/i);
no({ page: 1, x: 1, y: 1, text: 'x'.repeat(2001) }, /text/i);
no({ page: 1, x: 1, y: 1, text: 'x', size: 300 }, /size/i);
no({ page: 1, x: 1, y: 1, text: 'x', width: 5 }, /width/i);
no({ page: 1, x: 1, y: 1, text: 'x', color: 'red' }, /colou?r/i);
no({ page: 1, x: NaN, y: 1, text: 'x' }, /x/i);
assert.throws(() => d.edit('nope', { x: 1 }), /no line/i);
assert.throws(() => d.edit(a.id, { page: 9 }), /page/i);
assert.throws(() => d.remove('nope'), /no line/i);
assert.strictEqual(d.lines.length, n);

// saved lines load back, and ids keep counting past them
const d2 = mk(d.lines.map(l => ({ ...l })));
assert.notStrictEqual(d2.write({ page: 1, x: 1, y: 1, text: 'x' }).id, a.id);
assert.strictEqual(new Set(d2.lines.map(l => l.id)).size, d2.lines.length);
console.log('doc ok');
