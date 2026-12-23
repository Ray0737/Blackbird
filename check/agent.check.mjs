// Self-check for the agent runner and the per-PDF store: node check/agent.check.mjs
import assert from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTurn, findClaude } from '../src/agent.js';
import { createStore } from '../src/store.js';

const dir = mkdtempSync(join(tmpdir(), 'bb-'));
try {
  // a fake claude: records what it got on stdin, then replays the recorded turn
  const rec = fileURLToPath(new URL('rec1.jsonl', import.meta.url));
  const fake = join(dir, 'fake.mjs'), got = join(dir, 'stdin.txt');
  writeFileSync(fake, `import fs from 'node:fs'; let s=''; process.stdin.on('data',d=>s+=d); process.stdin.on('end',()=>{ fs.writeFileSync(${JSON.stringify(got)}, s); process.stdout.write(fs.readFileSync(${JSON.stringify(rec)})); });`);
  const run = (script, text) => new Promise(res => { const items = []; runTurn({ cmd: process.execPath, args: [script], text, onItem: i => { items.push(i); if (i.kind === 'done') res(items); } }); });

  const items = await run(fake, 'fill Q1');
  assert.deepStrictEqual(items.map(i => i.kind), ['init', 'text', 'done']);
  assert.deepStrictEqual(JSON.parse(readFileSync(got, 'utf8')), { type: 'user', message: { role: 'user', content: 'fill Q1' } });

  // a claude that dies: one done item with its last error line, never two
  const dead = join(dir, 'dead.mjs');
  writeFileSync(dead, `process.stderr.write('warming up\\nError: not logged in\\n'); process.exit(1);`);
  const d = await run(dead, 'x');
  assert.deepStrictEqual(d, [{ kind: 'done', ok: false, error: 'Claude stopped: Error: not logged in' }]);

  // stop: kills the turn, reports it once
  const slow = join(dir, 'slow.mjs');
  writeFileSync(slow, `setTimeout(() => {}, 60000);`);
  const stopped = await new Promise(res => { const t = runTurn({ cmd: process.execPath, args: [slow], text: 'x', onItem: i => i.kind === 'done' && res(i) }); setTimeout(() => t.stop(), 200); });
  assert.deepStrictEqual(stopped, { kind: 'done', ok: false, error: 'Stopped.' });

  // findClaude: a claude.exe on PATH wins; a claude.cmd shim points to its exe
  const p1 = join(dir, 'p1'), p2 = join(dir, 'p2'), exe = join(p2, 'node_modules', 'cc', 'claude.exe');
  mkdirSync(p1); mkdirSync(join(p2, 'node_modules', 'cc'), { recursive: true });
  writeFileSync(exe, ''); writeFileSync(join(p2, 'claude.cmd'), '@ECHO off\r\n"%dp0%\\node_modules\\cc\\claude.exe"   %*\r\n');
  assert.strictEqual(findClaude([p1, p2].join(';')), exe);
  writeFileSync(join(p1, 'claude.exe'), '');
  assert.strictEqual(findClaude([p1, p2].join(';')), join(p1, 'claude.exe'));
  assert.strictEqual(findClaude(join(dir, 'nothing')), null);

  // store: lines per PDF survive, handwriting = remembered file, else newest Downloads/my-handwriting*.json
  const dl = join(dir, 'Downloads'); mkdirSync(dl);
  const st = createStore({ dataDir: join(dir, 'data'), downloads: dl });
  assert.deepStrictEqual(st.loadState('abcdef12'), { lines: [], chats: [], cid: null });
  const chats = [{ cid: 'a', sid: 's1', title: 'hi', at: 1, log: [{ kind: 'you', text: 'hi' }, { kind: 'done', ok: true }] }];
  st.saveState('abcdef12', { lines: [{ id: 'L1' }], chats, cid: 'a' });
  assert.deepStrictEqual(createStore({ dataDir: join(dir, 'data'), downloads: dl }).loadState('abcdef12'), { lines: [{ id: 'L1' }], chats, cid: 'a' });
  assert.throws(() => st.loadState('../evil'), /key/);
  assert.strictEqual(st.findHandwriting(), null);
  writeFileSync(join(dl, 'my-handwriting.json'), '{"v":2,"glyphs":{}}'); utimesSync(join(dl, 'my-handwriting.json'), 1, 1);
  writeFileSync(join(dl, 'my-handwriting (1).json'), '{"v":2,"glyphs":{"a":[]}}');
  assert.deepStrictEqual(JSON.parse(st.findHandwriting().text).glyphs, { a: [] });
  const mine = join(dir, 'mine.json'); writeFileSync(mine, '{"v":1,"glyphs":{"b":[]}}');
  st.rememberHandwriting(mine);
  assert.deepStrictEqual(JSON.parse(st.findHandwriting().text).glyphs, { b: [] });
  // handwriting drawn in Blackbird is kept in its own file and wins over everything else
  st.saveHandwriting('{"v":2,"glyphs":{"c":[]}}');
  assert.deepStrictEqual(JSON.parse(st.findHandwriting().text).glyphs, { c: [] });
  assert.match(st.findHandwriting().path, /handwriting\.json$/);
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('agent ok');
