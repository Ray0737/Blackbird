// presets/: every file can be read, mistakes name their line, and a preset becomes a module with its topics under each other.
import assert from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBrain } from '../src/brain.js';
import { listPresets, ownId, presetIn, presetModule, readPreset } from '../src/presets.js';
import { createWork } from '../src/work.js';
import { infoOf, places } from '../renderer/brain-rules.js';

const { list, bad } = listPresets(fileURLToPath(new URL('../presets', import.meta.url)));
if (bad.length) { console.error(bad.join('\n')); throw new Error(`${bad.length} mistakes in presets/, see above\n${bad.slice(0, 5).join('\n')}`); }
assert.ok(list.length);

const top = '---\nname: A\nname_th: ก\ngroup: Other\nsource: https://a.b/\nchecked: 2027-01-03\n---\n', no = (body, re, head = top) => assert.throws(() => readPreset('a', head + body), re);
const ok = readPreset('a', top + '# P | พ | 15-17\n- Logic | ตรรก\n  - Tautology | สัจนิรันดร์ | always true\n    - Deep | ลึก\n- Sets | เซต\n'); assert.deepStrictEqual([ok.count, ok.parts[0].topics.length, ok.parts[0].topics[0].kids[0].kids[0].title.th], [4, 2, 'ลึก']);
no('# P | พ\n- A | ก\n- a | ข\n', /line 10: "a" is there twice \(line 9\)$/); no('# P | พ\n- A\n', /line 9: English and Thai/); no('# P | พ\n- A | ก\n    - B | ข\n', /line 10: two spaces/); no('- A | ก\n', /line 8: a part/); no('# P | พ | many\n- A | ก\n', /line 8: the number/); no('# P | พ\nhello\n', /line 9: a line starts/); no('# P | พ\n', /no topics/); no('# P | พ\n- A > B | ก\n', /cannot have >/);
no('# P | พ\n- A | ก\n', /group is one of/, top.replace('Other', 'PAT')); no('# P | พ\n- A | ก\n', /checked is missing/, top.replace(/checked.*\n/, '')); no('# P | พ\n' + Array.from({ length: 251 }, (_, i) => `- A${i} | ก${i}\n`).join(''), /251 topics/);

{ const own = readPreset('my-x', '---\nname: Mine\n---\n# Cells\n- Structure\n  - Membrane\n- Life | ชีวิต\n', true); assert.deepStrictEqual([own.name.th, own.count, own.parts[0].topics.map(t => t.title.th)], ['Mine', 3, ['Structure', 'ชีวิต']]); assert.throws(() => readPreset('my-x', '---\ncode: 1\n---\n# A\n- B\n', true), /name is missing/); }
assert.strictEqual(ownId('bio-1.md'), 'my-bio-1'); assert.notStrictEqual(ownId('ชีวะ ม5.md'), ownId('ฟิสิกส์ ม5.md')); for (const f of ['bio-1.md', 'ชีวะ ม5.md', 'A'.repeat(200) + '.md', '---.md']) assert.match(ownId(f), /^[a-z0-9]+(-[a-z0-9]+)*$/, f);

const dir = mkdtempSync(join(tmpdir(), 'bb-pre-')), work = createWork({ file: join(dir, 'work.json') });
try {
  const root = join(dir, 'School'); mkdirSync(root); work.open(root); const brain = createBrain(work, join(dir, 'brain.json')); brain.use();
  for (const p of list) for (const l of ['en', 'th']) {
    const x = presetModule(p, l); if (l === 'th') x.name += ' th'; const id = brain.create(x), m = brain.list().find(m => m.id === id); // both on one map, so the names must differ
    assert.strictEqual(m.topics.length, p.count, p.id); assert.strictEqual(m.preset.id, p.id); assert.strictEqual(places([m]).size, p.count + 1, `${p.id}: two topics have the same place`); assert.ok(m.topics.every(t => t.up ? !t.part : t.part), p.id);
    const i = infoOf(m, 1), names = i.topics.flatMap(t => [t.title, ...(t.unexploredUnder ?? [])]); assert.deepStrictEqual(names.sort(), m.topics.map(t => t.title).sort(), 'the AI misses a topic'); assert.ok(JSON.stringify(i).length < 16000, `${p.id} is ${JSON.stringify(i).length} long for the AI`);
  }
  const m = brain.list().find(m => m.preset.id === 'a-level-maths-1' && m.lang === 'en'), t = m.topics.find(t => t.title === 'Tautology'); assert.strictEqual(m.topics.find(x => x.id === t.up).title, 'Logic'); assert.match(t.about, /Always true/); assert.match(m.topics[0].part, /15-17 questions/);
  brain.mark(m.id, { ...t, seen: 5 }); assert.ok(infoOf(brain.list().find(x => x.id === m.id), 9).topics.some(x => x.title === 'Tautology' && x.state === 'Exploring' && x.under === 'Logic'));
  { // into Thai and back: every topic, with what the user did kept
    for (const x of brain.list()) if (x.id !== m.id) brain.drop(x.id); rmSync(join(root, 'brain'), { recursive: true }); const p = list.find(p => p.id === 'a-level-maths-1'), id = brain.create(presetModule(p, 'en')), now = () => brain.list().find(x => x.id === id), old = now(), a = old.topics.find(t => t.title === 'Tautology'), b = old.topics.find(t => t.title === 'Circles');
    brain.mark(id, { ...a, seen: 5 }); brain.edit(id, { topics: [{ id: b.id, title: 'My circles' }] }); const before = now(); brain.edit(id, presetIn(p, before, 'th')); const th = now();
    assert.deepStrictEqual([th.lang, th.name, th.topics.find(t => t.id === a.id).title, th.topics.find(t => t.id === a.id).seen, th.topics.find(t => t.id === b.id).title], ['th', p.name.th, 'สัจนิรันดร์', 5, 'My circles']); assert.strictEqual(th.topics.filter(t => !/[ก-๙]/.test(t.title)).length, 1); assert.match(th.topics[0].part, /^จำนวนและพีชคณิต · 15-17 ข้อ$/);
    brain.edit(id, presetIn(p, th, 'en')); assert.deepStrictEqual(now(), before, 'there and back');
  }
  assert.ok(!('preset' in (i => brain.list().find(x => x.id === i))(brain.create({ name: 'Plain', topics: [] }))), 'an ordinary module is not a preset');
  assert.throws(() => brain.create({ name: 'Big', topics: [{ title: 'a', kids: Array.from({ length: 300 }, (_, i) => ({ title: 'k' + i })) }] }), /too many/);
} finally { work.stop(); rmSync(dir, { recursive: true, force: true }); }
