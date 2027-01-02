// The Brain: the marks (only a passed quiz makes a topic Known), its files in the work folder, lessons, and what the AI models share.
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWork } from '../src/work.js';
import { createBrain } from '../src/brain.js';
import { createContext, fileKey, nowPage, readHandoff, writeHandoff } from '../src/context.js';
import { checkLinks, checkPlaces, isWeak, placeOf, places, relOf, setKnown, tree, under, readModule, checkTopics, makeLesson, readLesson, readTopic, reviewOf, score, startOver, stateOf } from '../renderer/brain-rules.js';
import { lessonHTML } from '../renderer/lesson.js';
import { md } from '../renderer/md.js';
{ const t = readTopic({ id: 'w', title: 'Waves' }), one = score(t, { right: 4, total: 5, missed: ['crest'] }, 1); // weak: missed something last time, or failed; a clean pass or a tick clears it
  assert.deepStrictEqual([t, one, score(one, { right: 5, total: 5 }, 2), score(t, { right: 1, total: 5 }, 1), setKnown(score(t, { right: 1, total: 5 }, 1), 2)].map(isWeak), [false, true, false, true, false]); }

// ---- the marks
const DAY = 864e5, T = 1e12, t0 = readTopic({ id: 't1', title: 'Free fall' }), quiz = (t, right, total, at, missed = []) => score(t, { right, total, missed }, at);
assert.strictEqual(stateOf(t0, T), 'new'); assert.strictEqual(stateOf({ ...t0, seen: T }, T), 'exploring', 'reading it is not knowing it');
const k = quiz(t0, 5, 5, T); assert.strictEqual(stateOf(k, T), 'known'); assert.strictEqual(k.due, T + 3 * DAY); assert.strictEqual(stateOf(k, k.due), 'review');
assert.strictEqual(stateOf(quiz(t0, 2, 2, T), T), 'exploring', 'two questions are too few'); assert.strictEqual(stateOf(quiz(t0, 3, 5, T), T), 'exploring');
const part = quiz(t0, 4, 5, T, ['Why?']); assert.deepStrictEqual([stateOf(part, T), part.due, part.again], ['known', T + DAY, ['Why?']], 'a missed question brings it back sooner');
{ // topics of other subjects: a few for each, never the same twice, never the module's own
  const m = { name: 'Physics', topics: [readTopic({ id: 'a1', title: 'Waves', links: [{ to: 'Math > Trigonometry', why: 'x' }, { to: 'nothing' }, 3] })] }; assert.deepStrictEqual(m.topics[0].links, [{ to: 'Math > Trigonometry', why: 'x' }]);
  const r = checkLinks([{ topic: 'waves', subject: 'Math', title: 'trigonometry', why: '' }, { subject: 'Music', title: 'Pitch', why: 'sound' }, { topic: 'Gone', subject: 'Math', title: 'Area' }], m, 'a1'); assert.deepStrictEqual([r.found.get('a1').map(l => l.to), r.unknown], [['Math > Trigonometry', 'Music > Pitch'], ['Gone']]); assert.throws(() => checkLinks([{ subject: 'physics', title: 'Light' }], m, 'a1'), /another subject/); assert.throws(() => checkLinks([], m), /1 to 20/);
}
assert.strictEqual(quiz(k, 5, 5, T + 1).step, 0, 'again the same day does not push it away'); assert.strictEqual(quiz(k, 5, 5, k.due).due, k.due + 7 * DAY);
const lost = quiz(k, 1, 5, k.due, ['g?']); assert.deepStrictEqual([stateOf(lost, k.due), lost.known, lost.due], ['exploring', null, k.due]); assert.strictEqual(stateOf(startOver(lost), T), 'new');
const M = { id: 'a'.repeat(32), topics: [k, { ...t0, id: 't2', seen: T }, { ...t0, id: 't3' }] };
assert.deepStrictEqual(reviewOf([M], k.due).map(x => x.t.id), ['t1']);
assert.deepStrictEqual(checkTopics([{ title: ' Waves ', about: 'x' }, 'waves', { title: 'Light', part: 'P' }], [{ title: 'LIGHT' }]), [{ title: 'Waves', about: 'x', part: '' }]); assert.throws(() => checkTopics([{}]), /topic 1/); assert.throws(() => checkTopics(['a'], [{ title: 'A' }]), /already/);

// the map: topics grow out of topics, and never in a loop
assert.deepStrictEqual([stateOf(setKnown(t0, T), T), setKnown(t0, T).due], ['known', T + 3 * DAY]);
const G = readModule({ id: 'b'.repeat(32), name: 'G', topics: [{ id: 'a', title: 'A', up: 'b' }, { id: 'b', title: 'B', up: 'a' }, { id: 'c', title: 'C' }, { id: 'd', title: 'D', up: 'b' }] });
assert.deepStrictEqual(tree(G).map(x => [x.t.id, x.deep, x.kids]), [['a', 0, 2], ['b', 1, 1], ['d', 2, 0], ['c', 0, 0]]); assert.deepStrictEqual(under(G, 'a').map(t => t.id), ['b', 'd']);

// ---- lessons
const long = '> [!aha] One line.\n\n## Start\n' + 'Words about it. '.repeat(20), L = makeLesson('Free fall', { summary: 'Falls.\nFast', text: `---\ntitle: x\n---\n${long}` });
assert.deepStrictEqual([readLesson(L).title, readLesson(L).summary, readLesson(L).body], ['Free fall', 'Falls. Fast', long.trim()]); assert.throws(() => makeLesson('x', { text: 'short' }), /too short/); assert.throws(() => makeLesson('x', { text: 'a'.repeat(300) }), /headings/);
assert.strictEqual(readLesson('\uFEFF---\r\ntitle: A: b\r\n---\r\nHi').title, 'A: b'); assert.strictEqual(readLesson('just words').body, 'just words');
const h = lessonHTML('> [!aha] **One**\n\n> [!more] Answers\n> 1. a\n> 2. <b>b</b>\n\n> plain\n\n```math\nA = [ 1  2 ]\n```\n\n```flow\ncube | A | square\n```\n\n```js\n1<2\n```');
assert.match(h, /<div class="call aha"><span>Aha!<\/span><p><b>One<\/b><\/p><\/div>/); assert.match(h, /<details class="more"><summary>Answers<\/summary><div><ol><li>a<\/li><li>&lt;b&gt;b/); assert.match(h, /<blockquote><p>plain/); assert.match(h, /<pre class="math">A = \[ 1 {2}2 \]/);
assert.match(h, /<dt>A<\/dt><dd>square<\/dd>/); assert.match(h, /<pre><code>1&lt;2/); assert.ok(!/<script/.test(lessonHTML('```math\n<script>\n```\n> [!<script>] x'))); assert.match(md('> [!aha] x'), /<blockquote>/, 'the chat stays as it was');

// ---- the files
const top = mkdtempSync(join(tmpdir(), 'bb-brain-')), dir = join(top, 'school'); mkdirSync(dir); const w = createWork({ file: join(top, 'work.json') }), b = createBrain(w, join(top, 'brain.json'));
try {
  assert.strictEqual(b.list(), null); assert.throws(() => b.create({ name: 'x', topics: ['a'] }), /No folder/); w.open(dir); assert.deepStrictEqual(b.list(), []);
  // nothing is written before the user chose the folder
  assert.strictEqual(b.home().ok, false); assert.throws(() => b.create({ name: 'x', topics: [] }), /Choose the folder/); assert.ok(!existsSync(join(dir, 'brain'))); b.use(); assert.ok(b.home().ok); assert.ok(!existsSync(join(dir, 'brain')));
  const id = b.create({ name: 'Physics: M.5', lang: 'th', topics: [{ title: 'Waves/light', part: 'P' }, { title: 'คลื่นเสียง' }] }), home = join(dir, 'brain', 'Physics M.5'); assert.ok(existsSync(join(home, 'module.json')));
  let m = b.list()[0]; assert.deepStrictEqual(m.topics.map(t => [t.file, t.has]), [['01 Waves light.md', false], ['02 คลื่นเสียง.md', false]]); const a = m.topics[0].id;
  b.write(id, a, L); b.note(id, a, 'mine'); assert.strictEqual(readFileSync(join(home, '01 Waves light.notes.md'), 'utf8'), 'mine'); assert.strictEqual(b.read(id, a).notes, 'mine'); m = b.list()[0]; assert.ok(m.topics[0].has); assert.strictEqual(m.topics.length, 2, 'notes are not a topic');
  b.mark(id, { ...score(m.topics[0], { right: 5, total: 5 }, T), title: 'changed', file: '../../x.md' }); m = b.list()[0]; assert.deepStrictEqual([m.topics[0].known, m.topics[0].title, m.topics[0].file], [T, 'Waves/light', '01 Waves light.md']);
  // changed in another program: a file of your own is a topic, a broken module.json is left alone, a copied folder is its own module
  writeFileSync(join(home, 'My own.md'), '---\ntitle: Mine\n---\nhello'); assert.deepStrictEqual(b.list()[0].topics.at(-1).title, 'Mine'); const own = b.list()[0].topics.at(-1).id; b.mark(id, { id: own, seen: T, runs: [], again: [] }); assert.strictEqual(b.list()[0].topics.find(t => t.id === own).seen, T);
  cpSync(home, join(dir, 'brain', 'Copy'), { recursive: true }); assert.strictEqual(new Set(b.list().map(m => m.id)).size, 2); mkdirSync(join(dir, 'brain', 'Bad')); writeFileSync(join(dir, 'brain', 'Bad', 'module.json'), '{'); assert.strictEqual(b.list().length, 2); rmSync(join(dir, 'brain', 'Copy'), { recursive: true });
  const j = JSON.parse(readFileSync(join(home, 'module.json'), 'utf8')); j.topics[1].file = '../../../secret.md'; writeFileSync(join(home, 'module.json'), JSON.stringify(j)); writeFileSync(join(top, 'secret.md'), 'no'); assert.strictEqual(b.list()[0].topics[1].file, ''); assert.strictEqual(b.read(id, j.topics[1].id).lesson, ''); assert.throws(() => b.write(id, j.topics[1].id, 'x'), /no file/);
  b.add(id, [{ title: 'Waves light' }]); assert.strictEqual(new Set(b.list()[0].topics.map(t => t.file)).size, 4); b.note(id, a, ' '); assert.ok(!existsSync(join(home, '01 Waves light.notes.md')));
  const c = b.create({ name: 'Map', topics: [] }), [r] = b.add(c, [{ title: 'Root' }]), kids = b.add(c, [{ title: 'Kid' }], r); b.add(c, [{ title: 'Grandkid' }], kids[0]); assert.throws(() => b.add(c, [{ title: 'x' }], 'nope'), /not in the module/); assert.deepStrictEqual(tree(b.list().find(m => m.id === c)).map(x => x.deep), [0, 1, 2]); b.write(c, kids[0], L); const files = b.drop(c, r); assert.strictEqual(files.length, 1); files.forEach(f => rmSync(f)); assert.strictEqual(b.list().find(m => m.id === c).topics.length, 0); b.drop(c); rmSync(join(dir, 'brain', 'Map'), { recursive: true });
  { const A = b.create({ name: 'Maths', topics: [] }), [p, q] = b.add(A, [{ title: 'Trig', part: 'P' }, { title: 'Algebra' }]), [k] = b.add(A, [{ title: 'Sine' }], p), B2 = b.create({ name: 'Phys', topics: [] }), [s] = b.add(B2, [{ title: 'SHM' }]), M = i => b.list().find(m => m.id === i); b.link(B2, s, [{ to: 'Maths > Trig', why: 'x' }]); b.write(A, p, 'LESSON');
    assert.deepStrictEqual(b.edit(A, { name: 'Math', topics: [{ id: p, title: 'Trigonometry', up: q }] }).slice(0, 2), [['Maths', 'Math'], ['Maths > Trig', 'Math > Trigonometry']]); assert.deepStrictEqual(M(A).topics.map(t => [t.title, t.up, t.part]), [['Algebra', '', ''], ['Trigonometry', q, ''], ['Sine', p, '']]); assert.strictEqual(b.read(A, p).lesson, 'LESSON'); assert.strictEqual(M(B2).topics[0].links[0].to, 'Math > Trigonometry', 'a branch lost its topic');
    assert.throws(() => b.edit(A, { topics: [{ id: q, up: k }] }), /under itself/); assert.throws(() => b.edit(A, { topics: [{ id: q, title: 'sine' }] }), /another topic/); assert.throws(() => b.edit(A, { name: 'phys' }), /another module/); assert.strictEqual(M(A).topics.length, 3); b.edit(A, { topics: [{ id: k, up: '', part: 'Z' }] }); assert.deepStrictEqual([M(A).topics.at(-1).title, M(A).topics.at(-1).part], ['Sine', 'Z']); }
  const gone = b.drop(id, a); assert.deepStrictEqual(gone, [join(home, '01 Waves light.md')]); assert.ok(!JSON.parse(readFileSync(join(home, 'module.json'), 'utf8')).topics.some(t => t.id === a)); assert.deepStrictEqual(b.drop(id), [home]);
  assert.ok(!readdirSync(home).some(f => f.endsWith('.tmp')));
  // a folder of the same name that is not ours is never written into
  mkdirSync(join(dir, 'brain', 'Art')); b.create({ name: 'Art', topics: ['x'].map(title => ({ title })) }); assert.ok(existsSync(join(dir, 'brain', 'Art 2', 'module.json'))); assert.deepStrictEqual(readdirSync(join(dir, 'brain', 'Art')), []);
} finally { w.stop(); rmSync(top, { recursive: true, force: true }); }

// ---- what the models share
const P = [{ id: 'a', name: 'Physics', topics: [{ id: '1', title: 'Waves' }] }, { id: 'b', name: 'Art', topics: [] }]; assert.deepStrictEqual(checkPlaces(['physics > WAVES', 'waves', 'Art', 'Cooking'], P), { topics: ['Physics > Waves', 'Art'], unknown: ['Cooking'] }); assert.strictEqual(placeOf(places(P), relOf(P[0], P[0].topics[0])).t.id, '1'); assert.throws(() => checkPlaces('x', P), /list/);
const H = readHandoff('intro\n\n## Working on\nA\n\n### sub\nB\n\n## Mine\nkept\n\n## next\nC'); assert.deepStrictEqual(H, { working: 'A\n\n### sub\nB', decided: '', next: 'C', rest: 'intro\n\n## Mine\nkept' }); assert.deepStrictEqual(readHandoff(writeHandoff(H)), { ...H, rest: H.rest }, 'a part was lost on the way');
const at = new Date(2027, 0, 2, 11), lines = nowPage({ plans: [{ id: 'p', title: 'Science fair', date: '2027-01-20', time: '', tasks: [{ text: 'x', done: true }, { text: 'y', done: false }] }], sets: [{ id: 'q', type: 'quiz', title: 'Waves', items: [], runs: [{ at: 1, right: 3, total: 5 }] }], mods: [M, { ...M, name: 'Empty', topics: [] }].map(m => ({ name: 'Physics', ...m })) }, at);
assert.deepStrictEqual(lines.slice(0, 3), ['Today is Saturday 2027-01-02', 'Calendar: Science fair on 2027-01-20 (18 days left, 1 of 2 steps done)', 'Exercises: 0 cards to review; last quiz "Waves", 3 of 5 right']); assert.match(lines[3], /^Map, Physics: 1 of 3 topics known; exploring Free fall; to review Free fall$/); assert.match(lines[4], /Empty: no topics yet/);
const top2 = mkdtempSync(join(tmpdir(), 'bb-ctx-')), w2 = createWork({ file: join(top2, 'work.json') }), cdir = join(top2, 'school'); mkdirSync(cdir); w2.open(cdir); const X = createContext(w2, 4000), pk = 'ab'.repeat(32);
try {
  assert.deepStrictEqual(X.list(), []); assert.strictEqual(X.handoff(), null); X.set(pk, { file: 'Waves: a/b.pdf', kind: 'pdf', text: 'one', topics: ['Physics > Waves'], by: 'Gemini, pro' }); X.set(pk, { text: 'two', by: 'You' });
  let [x] = X.list(); assert.deepStrictEqual([x.key, x.file, x.kind, x.topics, x.by, x.text], [pk, 'Waves: a/b.pdf', 'pdf', ['Physics > Waves'], 'You', 'two']); assert.strictEqual(X.find('cd'.repeat(32), 'Waves: a/b.pdf', 'pdf').key, pk, 'a changed PDF lost its context');
  X.set(fileKey('notes/plan.md'), { file: 'notes/plan.md', kind: 'file' }); assert.ok(existsSync(join(cdir, 'brain', 'context', 'plan.md'))); assert.throws(() => X.set(pk, { text: 'x'.repeat(4001) }), /at most 4000/);
  writeFileSync(join(cdir, 'brain', 'context', 'hand.md'), 'typed in another program'); assert.ok(X.list().some(x => x.file === 'hand' && x.text === 'typed in another program')); X.setHandoff('## Next\nx', 'Claude Code, opus'); assert.deepStrictEqual([X.handoff().text, X.handoff().by], ['## Next\nx', 'Claude Code, opus']);
  const B = createBrain(w2, join(top2, 'brain.json')); B.use(); B.create({ name: 'Context', topics: [] }); assert.ok(existsSync(join(cdir, 'brain', 'Context module', 'module.json'))); assert.strictEqual(B.list().length, 1);
} finally { w2.stop(); rmSync(top2, { recursive: true, force: true }); }
console.log('brain ok');
