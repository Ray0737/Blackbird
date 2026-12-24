// Self-check for the document model: node check/doc.check.mjs
import assert from 'node:assert';
import { createDoc } from '../src/doc.js';

const layoutFn = text => ({ missing: [...new Set([...text].filter(c => c === 'Z'))], width: text.length * 10, height: 20 }); // pretend Z is not drawn
const mk = lines => createDoc({ pages: [{ w: 600, h: 800 }, { w: 600, h: 800 }], lines, glyphs: {}, layoutFn });

const d = mk();
let changes = 0; d.onChange(() => changes++);
const a = d.write({ page: 1, x: 50, y: 100, text: 'four' });
assert.match(a.id, /^L\w+$/); assert.deepStrictEqual(a.missing, []); assert.ok(a.w > 0 && a.h === 20, 'write_line must report the box size');
assert.deepStrictEqual(d.lines[0], { id: a.id, page: 1, x: 50, y: 100, text: 'four', size: 16, w: 240, ls: 0, color: '#111111', by: 'you' });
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
// spacing (letter gap in font sizes) and who wrote the line
const d3 = mk();
const s1 = d3.write({ page: 1, x: 1, y: 1, text: 'x', spacing: 0.3 }, 'ai');
assert.strictEqual(d3.lines[0].ls, 0.3); assert.strictEqual(d3.lines[0].by, 'ai');
assert.strictEqual(d3.lines[0].ls, 0.3);
d3.write({ page: 1, x: 1, y: 1, text: 'y' });
assert.strictEqual(d3.lines[1].by, 'you'); assert.strictEqual(d3.lines[1].ls, 0);
d3.edit(s1.id, { spacing: -0.1 }); assert.strictEqual(d3.lines[0].ls, -0.1);
assert.throws(() => d3.edit(s1.id, { spacing: 3 }), /spacing/);
assert.throws(() => d3.edit(s1.id, { by: 'you' }), /by/); // the AI cannot relabel a line
// the AI may not draw a fraction bar as its own line (it must write {top}/{bottom}); a person may draw blanks
assert.throws(() => d3.write({ page: 1, x: 1, y: 1, text: '__________' }, 'ai'), /\{top\}\/\{bottom\}/);
assert.throws(() => d3.write({ page: 1, x: 1, y: 1, text: ' ——— ' }, 'ai'), /\{top\}\/\{bottom\}/);
assert.throws(() => d3.edit(s1.id, { text: '-----' }, 'ai'), /\{top\}\/\{bottom\}/);
assert.ok(d3.write({ page: 1, x: 1, y: 1, text: '__________' }).id, 'a person can still draw a blank');
assert.ok(d3.write({ page: 1, x: 1, y: 1, text: 'x = 3 - 1' }, 'ai').id);
// batch: many changes, one redraw (moving or deleting 40 lines must not repaint 40 times); a throw still ends the batch
{
  const d4 = mk(); let n4 = 0; d4.onChange(() => n4++);
  const ids = [1, 2, 3].map(i => d4.write({ page: 1, x: i, y: i, text: 'x' }).id); n4 = 0;
  d4.batch(() => { ids.forEach(id => d4.edit(id, { x: 50 })); d4.remove(ids[0]); });
  assert.strictEqual(n4, 1); assert.strictEqual(d4.lines.length, 2);
  assert.throws(() => d4.batch(() => { d4.edit(ids[1], { x: 60 }); d4.edit('nope', { x: 1 }); }));
  assert.strictEqual(n4, 2, 'a failed batch still reports what it changed'); d4.edit(ids[1], { x: 70 }); assert.strictEqual(n4, 3);
}
// undo / redo: every change (by you or the AI) can be taken back; a batch is one step; typing in one line is one step
{
  let t = 0; const d5 = createDoc({ pages: [{ w: 600, h: 800 }], glyphs: {}, layoutFn, now: () => t });
  assert.strictEqual(d5.undo(), false, 'nothing to undo yet');
  const a5 = d5.write({ page: 1, x: 10, y: 10, text: 'a' }).id; t += 5000;
  d5.edit(a5, { text: 'ab' }); t += 200; d5.edit(a5, { text: 'abc' }); t += 200; d5.edit(a5, { text: 'abcd' }); t += 5000; // one typing burst
  d5.batch(() => { d5.write({ page: 1, x: 20, y: 20, text: 'b' }); d5.edit(a5, { x: 50 }); }); t += 5000;
  assert.ok(d5.undo()); assert.deepStrictEqual(d5.lines.map(l => [l.text, l.x]), [['abcd', 10]], 'batch undone as one step');
  assert.ok(d5.undo()); assert.strictEqual(d5.lines[0].text, 'a', 'the typing burst is one step');
  assert.ok(d5.redo()); assert.strictEqual(d5.lines[0].text, 'abcd');
  d5.edit(a5, { y: 30 }); assert.strictEqual(d5.redo(), false, 'a new change clears redo');
  assert.ok(d5.undo()); assert.ok(d5.undo()); assert.ok(d5.undo()); assert.strictEqual(d5.lines.length, 0); assert.strictEqual(d5.undo(), false);
  let n5 = 0; d5.onChange(() => n5++); d5.redo(); assert.strictEqual(n5, 1, 'undo and redo report a change');
  const again = d5.write({ page: 1, x: 1, y: 1, text: 'new' }).id; assert.ok(!d5.lines.slice(0, -1).some(l => l.id === again), 'ids never repeat after undo');
}
console.log('doc ok');

// drawings: a line kind of its own, checked, movable, undoable; text tools refuse it
{
  const d6 = mk();
  const r = d6.draw({ page: 1, x: 40, y: 50, w: 30, h: 20, shapes: [{ mark: 'circle' }] }, 'ai');
  assert.deepStrictEqual(d6.lines[0], { id: r.id, kind: 'draw', page: 1, x: 40, y: 50, w: 30, h: 20, shapes: [{ mark: 'circle' }], size: 16, color: '#111111', by: 'ai' });
  assert.deepStrictEqual([r.w, r.h], [30, 20]);
  d6.edit(r.id, { x: 60, h: 40 }); assert.deepStrictEqual([d6.lines[0].x, d6.lines[0].h], [60, 40]);
  assert.throws(() => d6.edit(r.id, { text: 'hi' }), /drawing has no text/);
  assert.throws(() => d6.draw({ page: 1, x: 0, y: 0, w: 30, h: 20, shapes: [{ mark: 'star' }] }), /circle, tick, cross or underline/);
  assert.throws(() => d6.draw({ page: 1, x: 0, y: 0, shapes: [{ mark: 'tick' }] }), /w and h are needed/);
  assert.throws(() => d6.edit(d6.write({ page: 1, x: 0, y: 0, text: 'a' }).id, { shapes: [{ mark: 'tick' }] }), /only for drawings/);
  d6.undo(); d6.undo(); d6.undo(); assert.strictEqual(d6.lines.length, 0);
}
console.log('doc drawings ok');
