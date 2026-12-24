// The open document's handwritten lines. The AI's tools and the user's mouse both change lines only through here,
// so one never overwrites the other. Positions are PDF points from the top-left of the page as shown.
// Everything the AI sends is checked: a bad value throws a plain message the AI can read and fix.
// A line is text, or (kind 'draw') a drawing: shapes inside a w x h box (see sketch in renderer/hand.js).
import { checkShapes } from '../renderer/hand.js';

export function createDoc({ pages, lines = [], glyphs, layoutFn, sketchFn = l => ({ missing: [], width: l.w, height: l.h }), now = Date.now }) {
  const list = lines.map(l => ({ ...l }));
  const subs = [];
  let n = Math.max(0, ...list.map(l => parseInt(l.id?.slice(1), 36) || 0));
  let quiet = 0, dirty = false; // inside batch(): one change report at the end
  const changed = () => { if (quiet) dirty = true; else subs.forEach(f => f()); };
  // undo: a copy of all lines before each change. A batch is one step; edits to the same fields of one line
  // less than a second apart (typing) are one step. ponytail: whole-list JSON copies, capped at 100 steps; fine for hundreds of lines
  const undos = [], redos = [];
  let last = null, lastT = 0, inStep = false;
  const rec = key => {
    if (inStep) return;
    const t = now();
    if (!(key && key === last && t - lastT < 1000)) { undos.push(JSON.stringify(list)); if (undos.length > 100) undos.shift(); }
    last = key; lastT = t; redos.length = 0;
    if (quiet) inStep = true;
  };
  const swap = (from, to) => {
    if (!from.length) return false;
    to.push(JSON.stringify(list)); list.splice(0, list.length, ...JSON.parse(from.pop()));
    last = null; changed(); return true;
  };

  const range = (v, name, lo, hi) => {
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${name} must be a number from ${lo} to ${hi}, got ${v}`);
    return v;
  };
  const pageOf = p => {
    if (!Number.isInteger(p) || p < 1 || p > pages.length) throw new Error(`There is no page ${p}: the PDF has ${pages.length} pages`);
    return pages[p - 1];
  };
  // apply changes on top of a line (or defaults), checking each field that is set
  function check(base, c) {
    const l = { ...base };
    if (c.page !== undefined) { pageOf(c.page); l.page = c.page; }
    const pg = pageOf(l.page);
    if (c.x !== undefined) l.x = range(c.x, 'x', 0, pg.w);
    if (c.y !== undefined) l.y = range(c.y, 'y', 0, pg.h);
    if (c.text !== undefined && l.kind === 'draw') throw new Error('A drawing has no text: delete it and draw it again');
    if (c.shapes !== undefined) { if (l.kind !== 'draw') throw new Error('shapes are only for drawings'); l.shapes = checkShapes(c.shapes); }
    if (c.h !== undefined) l.h = range(c.h, 'height', 4, 5000);
    if (c.text !== undefined) {
      if (typeof c.text !== 'string' || !c.text.trim() || c.text.length > 2000) throw new Error('text must be 1 to 2000 characters');
      l.text = c.text;
    }
    if (c.by !== undefined) throw new Error('by cannot be changed');
    if (c.size !== undefined) l.size = range(c.size, 'size', 4, 200);
    if (c.spacing !== undefined) l.ls = range(c.spacing, 'spacing', -0.5, 2);
    if (c.width !== undefined) l.w = range(c.width, 'width', 10, 5000);
    if (c.w !== undefined) l.w = range(c.w, 'width', 10, 5000);
    if (c.color !== undefined) {
      if (!/^#[0-9a-f]{6}$/i.test(c.color)) throw new Error('color must look like #112233');
      l.color = c.color;
    }
    // a line moved to a smaller page must still fit
    range(l.x, 'x', 0, pg.w); range(l.y, 'y', 0, pg.h);
    return l;
  }
  // a line that is only a bar is a fraction drawn the old way (top, bar, bottom as three lines): the AI must write it whole
  const noBar = (c, by) => {
    if (by === 'ai' && typeof c.text === 'string' && /^[\s_\-‐-―‾]+$/.test(c.text) && c.text.trim().length >= 3)
      throw new Error('Do not draw a fraction bar as its own line. Write the whole fraction in one write_line as {top}/{bottom}, e.g. d = {100×0.3}/{66.7}, and delete any lines you wrote as just a top or bottom.');
  };
  const find = id => {
    const i = list.findIndex(l => l.id === id);
    if (i < 0) throw new Error(`No line with id ${id}`);
    return i;
  };
  // what the AI gets back: undrawn characters, and the box the ink fills (points), so it can check the answer fits
  const box = l => { const r = l.kind === 'draw' ? sketchFn(l) : layoutFn(l.text, glyphs, { size: l.size, width: l.w, spacing: l.ls || 0 }); return { missing: r.missing, w: Math.round(r.width || 0), h: Math.round(r.height || 0) }; };

  return {
    get lines() { return list; },
    onChange: f => subs.push(f),
    batch(f) { quiet++; try { return f(); } finally { if (!--quiet) { inStep = false; if (dirty) { dirty = false; changed(); } } } },
    undo: () => swap(undos, redos),
    redo: () => swap(redos, undos),
    get canUndo() { return undos.length > 0; },
    get canRedo() { return redos.length > 0; },
    info: () => ({ pages: pages.map((p, i) => ({ page: i + 1, w: p.w, h: p.h })), lines: list.map(l => ({ ...l })) }),
    // by = who wrote it: 'you' (the person, from the Lines tab) or 'ai' (a tool call); it never changes afterwards
    write(a, by = 'you') {
      if (a.text === undefined) throw new Error('text must be 1 to 2000 characters');
      if (a.x === undefined || a.y === undefined) throw new Error('x and y are needed');
      noBar(a, by);
      const l = check({ id: '', page: a.page, x: 0, y: 0, text: '', size: 16, w: 240, ls: 0, color: '#111111', by: by === 'ai' ? 'ai' : 'you' }, a);
      l.id = 'L' + (++n).toString(36);
      rec(null); list.push(l); changed();
      return { id: l.id, ...box(l) };
    },
    draw(a, by = 'you') {
      if (a.x === undefined || a.y === undefined || a.w === undefined || a.h === undefined) throw new Error('x, y, w and h are needed');
      if (a.shapes === undefined) throw new Error('shapes must be a list of 1 to 200 shapes');
      const l = check({ id: '', kind: 'draw', page: a.page, x: 0, y: 0, w: 100, h: 100, shapes: [], size: 16, color: '#111111', by: by === 'ai' ? 'ai' : 'you' }, a);
      l.id = 'L' + (++n).toString(36);
      rec(null); list.push(l); changed();
      return { id: l.id, ...box(l) };
    },
    edit(id, c, by = 'you') {
      const i = find(id); noBar(c, by);
      const l = check(list[i], c); rec(id + ':' + Object.keys(c).sort()); list[i] = l; changed();
      return { id, ...box(list[i]) };
    },
    remove(id) { const i = find(id); rec(null); list.splice(i, 1); changed(); return { removed: id }; },
  };
}
