// Self-check for moving to another PC: node check/backup.check.mjs
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeBackup, readBackup, wipeData, writeBackup } from '../src/backup.js';

const top = mkdtempSync(join(tmpdir(), 'bb-bk-')), a = join(top, 'a'), b = join(top, 'b'), id = 'a'.repeat(32);
try {
  for (const d of ['docs', 'designs', 'chats']) mkdirSync(join(a, d), { recursive: true }); mkdirSync(b);
  const put = (d, rel, o) => writeFileSync(join(d, rel), typeof o === 'string' ? o : JSON.stringify(o)), get = (d, rel) => JSON.parse(readFileSync(join(d, rel), 'utf8'));
  put(a, 'docs/abcdef12.json', { lines: [{ id: 'L1', text: 'ตอบ' }], chats: [{ cid: 'c', sid: 'old-pc', log: [{ kind: 'you', text: 'hi' }] }], cid: 'c' });
  put(a, `designs/${id}.json`, { name: 'Deck', pages: [] }); put(a, `chats/${id}.json`, { title: 'T', sid: 'new-pc', files: [{ kind: 'pdf', key: 'abcdef12', name: 'Bio.pdf' }], log: [{ kind: 'you', text: 'hi' }] }); put(a, 'docs/abcdef99.json', { lines: [{ id: 'L1' }], path: '/y.pdf' }); put(a, 'docs/ca1e0da5.json', { lines: [], chats: [{ cid: 'p', log: [] }] }); put(a, 'recent.json', [{ path: '/Bio.pdf', name: 'Bio.pdf', key: 'abcdef12' }]);
  put(a, 'plans.json', [{ id: 'p', title: 'SAT', date: '2027-03-06' }]); put(a, 'rules.md', 'Keep it plain'); put(a, 'ai.json', { anthropic: 'SECRET' }); put(a, 'docs/notes.txt', 'PRIVATE');
  put(a, 'exercises.json', [{ id: 'q', type: 'quiz', title: 'T', items: [] }]); mkdirSync(join(a, 'notes')); put(a, 'notes/about.md', 'Likes examples');
  const text = makeBackup(a, { prefs: { 'bb-lang': 'th', 'bb-last': '{}', other: 'x' }, ai: { openaiBase: 'http://127.0.0.1:11434/v1', openaiModels: ['llama3.2'], anthropic: true }, handwriting: '{"g":1}' });
  assert.ok(/new-pc/.test(text), 'the chats are in the file');
  assert.ok(!/SECRET|PRIVATE|bb-last|anthropic/.test(text), 'no keys, no stray files, no open tabs');
  const r = readBackup(text); assert.deepStrictEqual([r.count.docs, r.count.designs, r.count.plans, r.count.handwriting], [2, 1, 1, true]); assert.deepStrictEqual(r.prefs, { 'bb-lang': 'th' });
  put(b, 'plans.json', []); mkdirSync(join(b, 'docs')); put(b, 'docs/ffffffff.json', { lines: [] }); put(b, 'docs/abcdef12.json', { lines: [], chats: [{ cid: 'here' }], cid: 'here' });
  writeBackup(b, r);
  const d = get(b, 'docs/abcdef12.json'); assert.strictEqual(d.lines[0].text, 'ตอบ'); assert.deepStrictEqual([d.chats, d.cid], [[{ cid: 'here' }], 'here'], 'chats are not imported, and the ones here stay'); assert.ok(!existsSync(join(b, `chats/${id}.json`)));
  assert.strictEqual(get(b, 'plans.json')[0].title, 'SAT'); assert.strictEqual(readFileSync(join(b, 'rules.md'), 'utf8'), 'Keep it plain'); assert.deepStrictEqual(get(b, 'handwriting.json'), { g: 1 });
  assert.ok(existsSync(join(b, 'docs/ffffffff.json')), 'what the backup does not have stays');
  assert.strictEqual(get(b, 'exercises.json')[0].id, 'q'); assert.strictEqual(readFileSync(join(b, 'notes', 'about.md'), 'utf8'), 'Likes examples');
  // Delete my data: only the chats are left
  put(a, 'handwriting.json', '{"g":1}'); put(a, 'settings.json', '{}'); wipeData(a);
  for (const f of ['ai.json', 'exercises.json', 'notes/about.md', 'plans.json', 'rules.md', 'handwriting.json']) assert.ok(!existsSync(join(a, f)), f + ' is still there');
  assert.strictEqual(get(a, `chats/${id}.json`).log[0].text, 'hi'); assert.ok(!existsSync(join(a, 'designs')) && !existsSync(join(a, 'docs/abcdef99.json')), 'a design or a PDF no chat works with is still there');
  assert.deepStrictEqual(get(a, 'docs/abcdef12.json'), { lines: [], name: 'Bio.pdf', path: '/Bio.pdf' }, 'the chat cannot find its PDF again'); assert.strictEqual(get(a, 'docs/ca1e0da5.json').chats.length, 1);
  const bad = (files, re, more) => assert.throws(() => readBackup(JSON.stringify({ app: 'blackbird', backup: 1, files, ...more })), re);
  bad({ '../evil.json': '{}' }, /does not belong/); bad({ 'docs/../../x.json': '{}' }, /does not belong/); bad({ 'ai.json': '{}' }, /does not belong/); bad({ 'plans.json': '{}' }, /damaged/); bad({ 'docs/abcdef12.json': '{' }, /damaged/); bad({}, /newer/, { backup: 2 });
  assert.throws(() => readBackup('hello'), /not a Blackbird backup/); assert.throws(() => readBackup('{"glyphs":{}}'), /not a Blackbird backup/);
  console.log('backup ok');
} finally { rmSync(top, { recursive: true, force: true }); }
