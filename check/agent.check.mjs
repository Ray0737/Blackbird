// Self-check for the agent runner and the per-PDF store: node check/agent.check.mjs
import assert from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTurn, findClaude, findCli } from '../src/agent.js';
import { parseOc, ocError } from '../src/parse.js';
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

  // OpenCode: the message goes as an argument (stdin stays empty); an error event ends the turn and the process,
  // which would otherwise sit there (the 60 s timer would hold this check open if it were not killed)
  const ocHang = join(dir, 'oc.mjs');
  writeFileSync(ocHang, `console.log(JSON.stringify({ type: 'step_start', sessionID: 'ses_x', part: {} })); console.log(JSON.stringify({ type: 'error', error: { data: { message: 'Free usage limit reached' } } })); setTimeout(() => {}, 60000);`);
  const t0 = Date.now();
  const oc = await new Promise(res => { const items = []; runTurn({ cmd: process.execPath, args: [ocHang], text: null, parse: parseOc, label: 'OpenCode', onItem: i => { items.push(i); if (i.kind === 'done') res(items); } }); });
  assert.deepStrictEqual(oc, [{ kind: 'init', session: 'ses_x' }, { kind: 'done', ok: false, error: 'Free usage limit reached' }]);
  const ocDead = join(dir, 'ocd.mjs'); writeFileSync(ocDead, `process.stderr.write('boom\\n'); process.exit(2);`);
  const od = await new Promise(res => runTurn({ cmd: process.execPath, args: [ocDead], text: null, parse: parseOc, label: 'OpenCode', onItem: i => i.kind === 'done' && res(i) }));
  assert.strictEqual(od.error, 'OpenCode stopped: boom');
  assert.ok(findCli('opencode', join(dir, 'nothing')) === null);
  // OpenCode's quota and network errors only reach its log (stderr), then it waits: the log line ends the turn
  const ocLog = join(dir, 'ocl.mjs');
  writeFileSync(ocLog, `process.stderr.write('timestamp=x level=INFO message=loop\\ntimestamp=x level=ERROR run=1 message="stream error" providerID=opencode error.error="AI_APICallError: Free usage limit reached" more=1\\n'); setTimeout(() => {}, 60000);`);
  const ol = await new Promise(res => runTurn({ cmd: process.execPath, args: [ocLog], text: null, parse: parseOc, label: 'OpenCode', errLine: ocError, onItem: i => i.kind === 'done' && res(i) }));
  assert.deepStrictEqual(ol, { kind: 'done', ok: false, error: 'OpenCode: AI_APICallError: Free usage limit reached' });
  // and total silence gives up after idle ms
  const t1 = Date.now(), quiet = await new Promise(res => runTurn({ cmd: process.execPath, args: [slow], text: null, parse: parseOc, label: 'OpenCode', idle: 300, onItem: i => i.kind === 'done' && res(i) }));
  assert.match(quiet.error, /no answer/); assert.ok(Date.now() - t1 < 5000);

  // findClaude: a claude.exe on PATH wins; a claude.cmd shim points to its exe
  const p1 = join(dir, 'p1'), p2 = join(dir, 'p2'), exe = join(p2, 'node_modules', 'cc', 'claude.exe');
  mkdirSync(p1); mkdirSync(join(p2, 'node_modules', 'cc'), { recursive: true });
  writeFileSync(exe, ''); writeFileSync(join(p2, 'claude.cmd'), '@ECHO off\r\n"%dp0%\\node_modules\\cc\\claude.exe"   %*\r\n');
  assert.strictEqual(findClaude([p1, p2].join(';')), exe);
  writeFileSync(join(p1, 'claude.exe'), '');
  assert.strictEqual(findClaude([p1, p2].join(';')), join(p1, 'claude.exe'));
  assert.strictEqual(findClaude(join(dir, 'nothing')), null);

  // API keys: kept encrypted (the fake cipher below just reverses), never handed back to the page, '' removes one
  const cipher = { available: () => true, encrypt: t => Buffer.from([...t].reverse().join('')), decrypt: b => [...b.toString()].reverse().join('') };
  const ks = createStore({ dataDir: join(dir, 'kdata'), downloads: dir, cipher });
  assert.deepStrictEqual(ks.aiSettings(), { anthropic: false, openai: false, gemini: false, openaiBase: 'https://api.openai.com/v1', openaiModels: [] });
  ks.setAi({ anthropicKey: 'sk-ant-SECRET', openaiBase: 'http://localhost:11434/v1', openaiModels: ['llama3', ' ', 'qwen'] });
  assert.deepStrictEqual(ks.aiSettings(), { anthropic: true, openai: false, gemini: false, openaiBase: 'http://localhost:11434/v1', openaiModels: ['llama3', 'qwen'] });
  assert.ok(!readFileSync(join(dir, 'kdata', 'ai.json'), 'utf8').includes('SECRET'), 'the key is on disk in the clear');
  assert.strictEqual(createStore({ dataDir: join(dir, 'kdata'), downloads: dir, cipher }).secret('anthropic'), 'sk-ant-SECRET');
  ks.setAi({ anthropicKey: '' }); assert.strictEqual(ks.secret('anthropic'), null);
  ks.setAi({ geminiKey: 'AIzaSECRET' }); assert.ok(ks.aiSettings().gemini); assert.strictEqual(ks.secret('gemini'), 'AIzaSECRET');
  assert.throws(() => ks.setAi({ openaiBase: 'file:///etc' }), /http/);
  assert.throws(() => createStore({ dataDir: join(dir, 'k2'), downloads: dir, cipher: { available: () => false } }).setAi({ openaiKey: 'x' }), /encrypt/);

  // store: lines per PDF survive, handwriting = remembered file, else newest Downloads/my-handwriting*.json
  const dl = join(dir, 'Downloads'); mkdirSync(dl);
  const st = createStore({ dataDir: join(dir, 'data'), downloads: dl });
  assert.deepStrictEqual(st.loadState('abcdef12'), { lines: [], chats: [], cid: null });
  const chats = [{ cid: 'a', sid: 's1', title: 'hi', at: 1, log: [{ kind: 'you', text: 'hi' }, { kind: 'done', ok: true }] }];
  st.saveState('abcdef12', { lines: [{ id: 'L1' }], chats, cid: 'a' }); // chats have their own files: a PDF's state keeps its lines only
  assert.deepStrictEqual(createStore({ dataDir: join(dir, 'data'), downloads: dl }).loadState('abcdef12'), { lines: [{ id: 'L1' }], chats: [], cid: null });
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
  // recent PDFs: newest first, no repeats, a missing file is marked, only listed paths can be reopened
  const pa = join(dir, 'a.pdf'), pb = join(dir, 'b.pdf'); writeFileSync(pa, 'x'); writeFileSync(pb, 'y');
  assert.deepStrictEqual(st.recent(), []);
  st.addRecent(pa, 'abcdef12'); st.addRecent(pb, 'abcdef34'); st.addRecent(pa, 'abcdef12');
  assert.deepStrictEqual(st.recent().map(r => [r.name, r.lines, r.gone]), [['a.pdf', 1, false], ['b.pdf', 0, false]]);
  rmSync(pb); assert.strictEqual(st.recent()[1].gone, true);
  assert.ok(st.isRecent(pa)); assert.ok(!st.isRecent(join(dir, 'other.pdf')));
  st.forgetRecent(pb); assert.deepStrictEqual(st.recent().map(r => r.name), ['a.pdf']);
  for (let i = 0; i < 20; i++) st.addRecent(join(dir, i + '.pdf'), 'abcdef12');
  assert.strictEqual(st.recent().length, 12, 'keeps the 12 newest');
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('agent ok');
