// The work folder: designs, images, rules and exports are files in it, and nothing outside it can be read or written.
import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWork, fileName } from '../src/work.js';

const top = mkdtempSync(join(tmpdir(), 'bb-work-')), dir = join(top, 'fair'); mkdirSync(dir); writeFileSync(join(top, 'secret.png'), 'no');
const seen = [], w = createWork({ file: join(top, 'work.json'), onChange: ids => seen.push(...ids) });
try {
  assert.strictEqual(w.list(), null); assert.throws(() => w.images(), /No folder is open/);
  w.open(dir);
  const d = { name: 'Fair: "2027"', format: 'poster', palette: 'sub4', theme: {}, pages: [{ layout: 'free', bg: 'paper', els: [{ id: 'a', t: 'image', src: 'images/cat.png' }, { id: 'b', t: 'image', src: '../secret.png' }] }] };
  const id = w.create(d.name, { ...d, chats: [1], assets: { x: 1 } }), file = join(dir, 'Fair 2027.blackbird.json');
  assert.ok(existsSync(file)); assert.deepStrictEqual(JSON.parse(readFileSync(file, 'utf8')), d, 'chats and picture data stay out of the file');
  assert.notStrictEqual(w.create(d.name, d), id); assert.ok(existsSync(join(dir, 'Fair 2027 2.blackbird.json')), 'a second design never replaces the first');
  assert.strictEqual(w.addImage('cat.png', Buffer.from('one')), 'images/cat.png'); assert.strictEqual(w.addImage('cat.png', Buffer.from('two')), 'images/cat 2.png'); assert.strictEqual(w.addImage('../../x.png', Buffer.from('x')), 'images/x.png');
  assert.deepStrictEqual(w.load(id).assets, { 'images/cat.png': 'data:image/png;base64,' + Buffer.from('one').toString('base64') });
  w.output('Fair.pdf', Buffer.from('pdf')); w.output('Fair.png', Buffer.from('png')); assert.deepStrictEqual(w.images(), ['images/cat 2.png', 'images/cat.png', 'images/x.png'].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), 'exports are not offered as pictures');
  for (const bad of ['../secret.png', '/etc/x.png', 'C:\\x.png', 'images/../../secret.png']) assert.throws(() => w.image(bad)); assert.throws(() => w.pathOf('../work.json'), /not in the folder/);
  let linked = true; try { symlinkSync(top, join(dir, 'out'), 'dir'); } catch { linked = false; } if (linked) assert.throws(() => w.image('out/secret.png'), /not in the folder/, 'a link out of the folder was followed');
  assert.strictEqual(w.rules(), null); w.setRules('# mine'); assert.strictEqual(readFileSync(join(dir, 'rules.md'), 'utf8'), '# mine');
  const t = readFileSync(file, 'utf8'); w.save(id, { ...d, at: 5 }); assert.strictEqual(readFileSync(file, 'utf8'), t); // nothing changed: not written
  writeFileSync(file, t.replace('sub4', 'sub1')); w.check(); assert.ok(seen.includes(id), 'a change from another program is noticed'); assert.strictEqual(w.load(id).palette, 'sub1');
  const row = w.list().files.find(f => f.id === id); assert.deepStrictEqual([row.kind, row.format, row.pages], ['design', 'poster', 1]);
  writeFileSync(join(dir, 'broken.blackbird.json'), '{'); assert.ok(w.list().files.find(f => f.rel.startsWith('broken')).bad);
  // reference files the user points at: pasted absolute or relative paths, by name, and nothing outside the folder
  mkdirSync(join(dir, 'site', 'assets'), { recursive: true }); writeFileSync(join(dir, 'site', 'assets', 'About Me.md'), '# me'); writeFileSync(join(top, 'secret.md'), 'no'); writeFileSync(join(dir, 'bin.dat'), Buffer.from([1, 0, 2]));
  for (const p of [join(dir, 'site', 'assets', 'About Me.md'), `"${join(dir, 'site', 'assets', 'About Me.md')}"`, 'site\\assets\\About Me.md', './site/assets/About Me.md', 'fair/site/assets/About Me.md']) assert.strictEqual(w.read(p).text, '# me', p);
  assert.deepStrictEqual(w.find('about me'), ['site/assets/About Me.md']); assert.deepStrictEqual(w.find('ASSETS\\about'), ['site/assets/About Me.md']);
  for (const bad of [join(top, 'secret.md'), '../secret.md', 'site/../../secret.md']) assert.throws(() => w.read(bad), /not in the (work )?folder/, bad);
  const rels = o => w.list(o).files.map(f => f.rel); assert.ok(rels([]).includes('site') && !rels([]).includes('site/assets'), 'folders start folded');
  assert.ok(rels(['site', 'site/assets']).includes('site/assets/About Me.md')); assert.ok(!rels(['site/assets']).includes('site/assets'), 'a folder inside a folded one stays hidden');
  assert.throws(() => w.read('bin.dat'), /not a text file/); assert.throws(() => w.read('nope.md'), /There is no file/); assert.match(w.read('images/cat.png').note, /see_image/);
  assert.strictEqual(fileName('a/b:c?. '), 'a b c'); assert.strictEqual(fileName('con'), 'con file'); assert.strictEqual(fileName('..'), 'design');
  // + Add a file: it moves in, never over another file; one that is in the folder already stays
  for (const d of ['x', 'y']) { mkdirSync(join(top, d)); writeFileSync(join(top, d, 'My notes.v2.txt'), d); }
  assert.deepStrictEqual(w.take(join(top, 'x', 'My notes.v2.txt')), { rel: 'My notes.v2.txt', kind: 'file', moved: true }); assert.strictEqual(w.take(join(top, 'y', 'My notes.v2.txt')).rel, 'My notes.v2 2.txt');
  assert.ok(!existsSync(join(top, 'x', 'My notes.v2.txt'))); assert.deepStrictEqual(['My notes.v2.txt', 'My notes.v2 2.txt'].map(f => readFileSync(join(dir, f), 'utf8')), ['x', 'y']);
  assert.deepStrictEqual(w.take(join(dir, 'site', 'assets', 'About Me.md')), { rel: 'site/assets/About Me.md', kind: 'file', moved: false }); assert.throws(() => w.take(join(top, 'x')), /not a file/);
  w.stop(); const again = createWork({ file: join(top, 'work.json') }); again.resume(); assert.strictEqual(again.root, dir, 'the folder opens again next time'); again.forget(); assert.strictEqual(again.root, null);
  console.log('work ok');
} finally { w.stop(); rmSync(top, { recursive: true, force: true }); }
