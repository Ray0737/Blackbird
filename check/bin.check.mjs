// Self-check for the recycle bin and the search: node check/bin.check.mjs
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBin, KEEP } from '../src/bin.js';
import { searchAll } from '../src/search.js';

const dir = mkdtempSync(join(tmpdir(), 'bb-bin-'));
try {
  const b = createBin(join(dir, 'bin')), f = join(dir, 'a', 'x.md'), sub = join(dir, 'a', 'mod'); mkdirSync(sub, { recursive: true }); writeFileSync(f, 'one'); writeFileSync(join(sub, 'y.md'), 'two');
  assert.deepStrictEqual(b.list(), []);
  b.put([{ kind: 'module', title: 'Physics', data: { a: 1 }, files: [f, sub, join(dir, 'not here')] }], 1000); b.put([{ kind: 'plan', title: 'Exam', data: { id: 'p' } }], 2000);
  assert.deepStrictEqual(b.list().map(x => x.title), ['Exam', 'Physics']); const id = b.list()[1].id;
  assert.throws(() => b.back(id), /in its place already/); assert.strictEqual(readFileSync(f, 'utf8'), 'one');
  rmSync(join(dir, 'a'), { recursive: true }); assert.deepStrictEqual(b.back(id), { kind: 'module', title: 'Physics', data: { a: 1 } }); assert.strictEqual(readFileSync(f, 'utf8'), 'one'); assert.strictEqual(readFileSync(join(sub, 'y.md'), 'utf8'), 'two');
  assert.strictEqual(b.list().length, 2, 'it stays until drop'); b.drop([id, '../../a']); assert.ok(!existsSync(join(dir, 'bin', id)) && existsSync(f)); assert.throws(() => b.back(id), /not in the recycle bin/);
  b.tidy(2000 + KEEP); assert.strictEqual(b.list().length, 1); b.tidy(2001 + KEEP); assert.strictEqual(b.list().length, 0); assert.deepStrictEqual(readdirSync(join(dir, 'bin')), ['index.json']);
  writeFileSync(join(dir, 'bin', 'index.json'), '{broken'); assert.deepStrictEqual(b.list(), []);
} finally { rmSync(dir, { recursive: true, force: true }); }

const all = { chats: [{ id: 'c', title: 'Homework', files: [{ name: 'Waves.pdf' }], log: [{ kind: 'you', text: 'what is  a\nwave' }, { kind: 'tool', text: 'secret' }] }], plans: [{ id: 'p', title: 'Exam', date: '2027-01-01', note: 'bring a pen', tasks: [{ text: 'Waves again' }] }],
  mods: [{ id: 'm', name: 'Physics', topics: [{ id: 't', title: 'Sound' }, { id: 'u', title: 'Waves' }] }], read: (m, t) => t === 't' ? { lesson: 'x '.repeat(200) + 'a wave moves ' + 'y '.repeat(200) } : {}, sets: [{ id: 's', type: 'quiz', title: 'Quiz', items: [{ q: 'What is a WAVE?' }] }], files: [{ kind: 'pdf', rel: 'notes/wave.pdf' }, { kind: 'text', rel: 'brain/wave.md' }], designs: [{ id: 'd', name: 'Wave deck' }] };
const r = searchAll(' Wave ', all); assert.deepStrictEqual(r.map(g => [g.name, g.items.map(x => x.title)]), [['Chats', ['Homework']], ['Calendar', ['Exam']], ['Brain', ['Waves', 'Sound']], ['Exercises', ['Quiz']], ['Files', ['Wave deck', 'wave.pdf']]]);
assert.strictEqual(r[0].items[0].text, 'what is a wave'); assert.ok(!r[0].items[0].chat.log, 'the whole chat does not go to the page'); assert.match(r[2].items[1].text, /^….*a wave moves.*…$/);
assert.deepStrictEqual(searchAll('secret', all), []); assert.deepStrictEqual(searchAll('w', all), []); assert.deepStrictEqual(searchAll('.*', all), []);
console.log('bin and search ok');
