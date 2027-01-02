// Self-check for the chats: node check/chats.check.mjs. Old ones are copied out of their PDF's or design's file once, with that file linked
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';
import { chatTools } from '../src/mcp.js';

const dir = mkdtempSync(join(tmpdir(), 'bb-chats-')), pdf = 'ab'.repeat(32), des = 'c'.repeat(32), far = 'd'.repeat(32);
try {
  for (const d of ['docs', 'designs', 'design-chats']) mkdirSync(join(dir, d));
  const put = (f, o) => writeFileSync(join(dir, f), JSON.stringify(o)), chat = (cid, at, text, more = {}) => ({ cid, at, title: text, sid: 's-' + cid, log: [{ kind: 'you', text }], ...more });
  put(`docs/${pdf}.json`, { name: 'Biology.pdf', path: '/x/Biology.pdf', lines: [{ id: 'L1' }], chats: [chat('a', 1, 'one'), chat('b', 5, 'two', { engine: 'gemini' }), { cid: 'e', title: 'empty', log: [] }], cid: 'b' });
  put('docs/f11e5c4a.json', { lines: [], chats: [chat('a', 2, 'no file')] }); put('docs/ca1e0da5.json', { lines: [], chats: [chat('p', 3, 'a plan')] });
  put(`designs/${des}.json`, { name: 'Deck', pages: [], chats: [chat('a', 4, 'deck')] }); put(`design-chats/${far}.json`, { name: 'In a folder', chats: [chat('a', 6, 'folder deck')] });
  const s = createStore({ dataDir: dir, downloads: dir });
  // before the copy is done, saving a PDF's lines keeps its chats
  s.saveState(pdf, { name: 'Biology.pdf', path: '/x/Biology.pdf', lines: [] }); assert.strictEqual(JSON.parse(readFileSync(join(dir, `docs/${pdf}.json`))).chats.length, 3);
  assert.strictEqual(s.moveChats(), 5); assert.strictEqual(s.moveChats(), 0, 'it runs once');
  const h = s.history(); assert.deepStrictEqual(h.map(c => [c.title, c.plan ? 'plan' : c.files.map(f => `${f.kind}:${f.name}`).join()]), [['folder deck', 'design:In a folder'], ['two', 'pdf:Biology.pdf'], ['deck', 'design:Deck'], ['a plan', 'plan'], ['no file', ''], ['one', 'pdf:Biology.pdf']]);
  const two = s.loadChat(h[1].id); assert.deepStrictEqual([two.sid, two.engine, two.on, two.files[0].key, two.log[0].text], ['s-b', 'gemini', pdf, pdf, 'two'], 'the session or the words were lost');
  // a copy that was cut short starts over without doubles and without writing over a chat that went on
  s.saveChat(h[1].id, { ...two, log: [...two.log, { kind: 'text', text: 'more' }] }); rmSync(join(dir, 'chats', 'moved.json')); rmSync(join(dir, 'chats', h[2].id + '.json'));
  assert.strictEqual(s.moveChats(), 1); assert.strictEqual(s.loadChat(h[1].id).log.length, 2); assert.strictEqual(readdirSync(join(dir, 'chats')).length, 6);
  // a chat holds both kinds of file; anything else in the list is left out
  s.saveChat(h[1].id, { ...two, files: [{ kind: 'pdf', key: pdf, name: 'B' }, { kind: 'design', key: des, name: 'D' }, { kind: 'exe', key: pdf }, { kind: 'pdf', key: '../../x' }] }); assert.strictEqual(s.loadChat(h[1].id).files.length, 2);
  assert.throws(() => s.loadChat('../x'), /bad chat id/); assert.strictEqual(s.loadChat('0'.repeat(32)), null); s.saveState(pdf, { lines: [] }); assert.ok(!('chats' in JSON.parse(readFileSync(join(dir, `docs/${pdf}.json`)))));
  // one list of tools, no name twice; the PDF's only with a PDF
  for (const t of [chatTools(true), chatTools(false)]) assert.strictEqual(new Set(t.map(x => x.name)).size, t.length); assert.ok(chatTools(true).some(t => t.name === 'write_line') && !chatTools(false).some(t => t.name === 'write_line') && chatTools(false).some(t => t.name === 'new_design'));
  assert.ok(existsSync(join(dir, `designs/${des}.json`))); console.log('chats ok');
} finally { rmSync(dir, { recursive: true, force: true }); }
