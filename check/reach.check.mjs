// What the AI may reach outside the work folder: nothing before a yes, never the places with keys, never an address on this PC or the home network.
import assert from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';
import { createReach, isPrivate, isSecret } from '../src/reach.js';

for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', '::', '::ffff:127.0.0.1', '::ffff:192.168.1.1', 'fe80::1', 'fd00::1', 'not an ip']) assert.ok(isPrivate(ip), ip);
for (const ip of ['8.8.8.8', '140.82.112.3', '172.32.0.1', '2606:4700::1111']) assert.ok(!isPrivate(ip), ip);
for (const n of ['.env', '.env.local', 'id_rsa', 'a.pem', 'my passwords.txt', 'credentials.json', 'service-account.json']) assert.ok(isSecret(n), n);
for (const n of ['notes.md', 'password theory.pdf', 'keyboard.txt', 'secret history.txt']) assert.ok(!isSecret(n), n);

const home = mkdtempSync(join(process.cwd(), 'reach-check-')); // not in the temp folder, which is in AppData
try {
  const at = (...p) => join(home, ...p), put = (...p) => { mkdirSync(join(at(...p), '..'), { recursive: true }); writeFileSync(at(...p), 'text of ' + p.at(-1)); };
  for (const p of [['Documents', 'a.md'], ['Documents', 'deep', 'b.txt'], ['Documents', '.env'], ['.ssh', 'id_rsa'], ['AppData', 'x.json'], ['bb', 'ai.json'], ['Downloads', 'c.txt']]) put(...p);
  writeFileSync(at('Documents', 'd.bin'), Buffer.from([1, 0, 2])); writeFileSync(at('Documents', 'e.PDF'), '%PDF');
  const r = createReach({ home, dataDir: at('bb'), places: { Documents: at('Documents'), Gone: at('gone') } });
  assert.deepStrictEqual(r.list().places, { Documents: at('Documents') });
  const n = r.read(at('Documents', 'a.md')).need; assert.deepStrictEqual([n.kind, n.name, n.what, n.wide], ['folder', at('Documents'), 'a.md', false]); assert.ok(r.list(at('Documents')).need); assert.ok(r.find(at('Documents'), 'b').need);
  r.allow(n.id); assert.strictEqual(r.read(at('Documents', 'a.md')).text, 'text of a.md'); assert.strictEqual(r.read('"~/Documents/deep/b.txt"').text, 'text of b.txt'); assert.strictEqual(r.read(at('Documents', 'e.PDF')).type, 'pdf');
  assert.deepStrictEqual(r.list(at('Documents')), { folder: at('Documents'), folders: ['deep'], files: ['a.md', 'd.bin', 'e.PDF'] }); assert.deepStrictEqual(r.find(at('Documents'), 'B.TX').files, [at('Documents', 'deep', 'b.txt')]);
  assert.throws(() => r.read(at('Documents', 'd.bin')), /not a text file/); assert.ok(r.read(at('Downloads', 'c.txt')).need, 'a yes for one folder opened another');
  // the home folder: its names, not what is below
  const h = r.list(home).need; assert.ok(h.wide); r.allow(h.id); assert.deepStrictEqual(r.list(home).folders, ['bb', 'Documents', 'Downloads'].filter(x => x !== 'bb')); assert.ok(r.read(at('Downloads', 'c.txt')).need); assert.throws(() => r.find(home, 'a'), /too much/);
  // closed for good, also through a link and after a yes
  for (const p of [['Documents', '.env'], ['.ssh', 'id_rsa'], ['AppData', 'x.json'], ['bb', 'ai.json'], ['Documents', '..', '.ssh', 'id_rsa']]) assert.throws(() => r.read(home + '/' + p.join('/')), /keeps that place closed/, p.join('/'));
  symlinkSync(at('.ssh'), at('Documents', 'way'), 'junction'); assert.throws(() => r.read(at('Documents', 'way', 'id_rsa')), /keeps that place closed/);
  symlinkSync(at('Downloads'), at('Documents', 'down'), 'junction'); assert.ok(r.read(at('Documents', 'down', 'c.txt')).need, 'a link led out of the folder');
  for (const p of ['\\\\server\\share\\x.txt', '//server/share/x.txt', '\\\\?\\C:\\x', 'notes/a.md', at('Documents', 'a.md') + ':x']) assert.throws(() => r.read(p), /not a full path|nothing at/, p);
  if (process.platform === 'win32') assert.throws(() => r.list(parse(home).root + 'Windows'), /keeps that place closed/);
  r.clear(); assert.ok(r.read(at('Documents', 'a.md')).need);

  // the web: asked first, except for an address the user wrote
  for (const u of ['http://127.0.0.1/', 'http://localhost/', 'http://2130706433/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://192.168.1.1/', 'http://router.local/', 'file:///C:/x', 'javascript:1', 'https://a:b@c.com/', 'https://c.com:8080/']) await assert.rejects(r.page(u), /stays closed|Only plain/, u);
  assert.deepStrictEqual((await r.page('github.com/Ray0737/Blackbird')).need, { id: 'site:github.com', kind: 'site', name: 'github.com', what: 'https://github.com/Ray0737/Blackbird', kept: false });
  assert.strictEqual((await r.page('https://github.com/a/b/blob/main/README.md')).need.what, 'https://raw.githubusercontent.com/a/b/main/README.md');
  // one address the user wrote opens that page only
  r.allow('site:no.invalid'); await assert.rejects(r.page('http://no.invalid/'), /could not be reached/);
  r.said('look at https://no.invalid/x, please'); r.clear(); r.said('look at https://no.invalid/x, please'); await assert.rejects(r.page('https://no.invalid/x'), /could not be reached/); assert.ok((await r.page('https://no.invalid/y')).need, 'the whole site opened for one address');
  // Remember is kept in a file, counts only on Remember, and can be taken back; Auto opens sites, never folders or addresses at home
  const file = at('reach.json'), make = m => { const x = createReach({ home, dataDir: at('bb'), places: {}, file }); x.setMode(m); return x; }, doc = at('Documents', 'a.md'), one = make('remember'); one.allow(one.read(doc).need.id); one.allow('site:no.invalid');
  const two = make('remember'); assert.ok(two.read(doc).text); await assert.rejects(two.page('https://no.invalid/'), /could not be reached/); assert.ok(make('ask').read(doc).need); two.forget('dir:' + at('Documents')); assert.ok(two.read(doc).need); assert.deepStrictEqual(make('ask').kept(), ['site:no.invalid']);
  const auto = make('auto'); await assert.rejects(auto.page('https://other.invalid/'), /could not be reached/); assert.ok(auto.read(doc).need); await assert.rejects(auto.page('http://192.168.1.1/'), /stays closed/);
} finally { rmSync(home, { recursive: true, force: true }); }
console.log('ok');
