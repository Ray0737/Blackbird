// Publishing with a pretend Git and a pretend GitHub: only its own repo is touched, no token is kept, the same quiz keeps its link
import assert from 'node:assert';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGitHub, pageName } from '../src/github.js';
const dir = mkdtempSync(join(tmpdir(), 'bb-git-')), file = join(dir, 'github.json'), TOKEN = 'gho_secret';
let repo = null, pages = null, files = {}, calls = [], asked = [], noPages = false, slow = 2, good = TOKEN;
const run = async (args, { input = '', window } = {}) => { asked.push([args.join(' '), !!window, input]); const a = args.join(' '); return a === '--version' ? { ok: true, out: 'git version 2.53.0' } : a === 'credential fill' ? { ok: true, out: `protocol=https\nhost=github.com\nusername=ray\npassword=${good}` } : a === 'credential reject' ? (good = TOKEN, { ok: true, out: '' }) : a.includes('user.') ? { ok: true, out: 'x' } : { ok: a === 'credential approve', out: '' }; };
const get = async (url, { method, headers, body }) => {
  const p = url.replace('https://api.github.com', ''), b = body && JSON.parse(body), say = (status, o = {}) => ({ ok: status < 300, status, headers: new Map(), json: async () => o }); calls.push(`${method} ${p}`);
  if (headers.authorization !== 'Bearer ' + TOKEN) return say(401); if (p === '/user') return say(200, { login: 'Ray', id: 7 });
  if (p === '/user/repos') { assert.strictEqual(b.private, false); repo = { html_url: 'https://github.com/Ray/blackbird-quizzes', default_branch: 'main' }; return say(201, repo); }
  assert.ok(p.startsWith('/repos/Ray/blackbird-quizzes'), 'another repo: ' + p); if (!repo) return say(404); const rest = p.slice('/repos/Ray/blackbird-quizzes'.length);
  if (!rest) return say(200, repo); if (rest === '/pages') { if (method === 'POST') { if (noPages) return say(403); pages = { status: null, html_url: 'https://ray.github.io/blackbird-quizzes/' }; return say(201, pages); } return pages ? say(200, pages) : say(404); }
  const f = rest.replace('/contents/', ''); if (method === 'GET') return f ? files[f] ? say(200, files[f]) : say(404) : say(200, Object.keys(files).map(name => ({ name, type: 'file' })));
  assert.match(b.committer.email, /noreply/); if (method === 'DELETE') { assert.ok(b.sha); delete files[f]; return say(200); } if (slow-- > 0) return say(404); if (files[f] && b.sha !== files[f].sha) return say(409); files[f] = { sha: 's' + calls.length, text: Buffer.from(b.content, 'base64').toString() }; return say(200);
};
try {
  const make = () => createGitHub({ file, cwd: dir, run, get, pause: async () => {} }); let g = make();
  assert.strictEqual(pageName('Waves & Sound!', 'AB12cd34'), 'waves-sound-ab12cd34.html'); assert.strictEqual(pageName('คลื่น', '../x'), 'quiz-x.html');
  // before the sign-in: no network and no login is read
  let s = await g.status(); assert.deepStrictEqual([s.login, s.git, calls.length, asked.some(a => a[0].includes('credential fill'))], [null, '2.53.0', 0, false]); await assert.rejects(g.publish({ id: 'a', title: 'a' }, 'x'), /Sign in/);
  good = 'old'; assert.strictEqual(await g.signIn(), 'Ray'); assert.ok(asked.some(a => a[0] === 'credential reject')); assert.ok(!readFileSync(file, 'utf8').includes('gho_')); assert.match(asked.find(a => a[0] === 'credential approve')[2], /gho_secret/);
  g = make(); const set = { id: 'ab12cd34', title: 'คลื่น Waves' }, a = await g.publish(set, 'สวัสดี'); assert.deepStrictEqual(a, { url: 'https://ray.github.io/blackbird-quizzes/waves-ab12cd34.html', off: null }); assert.strictEqual(files['waves-ab12cd34.html'].text, 'สวัสดี');
  const b = await g.publish(set, 'two'); assert.strictEqual(b.url, a.url); assert.strictEqual(Object.keys(files).length, 2); assert.strictEqual(files['waves-ab12cd34.html'].text, 'two');
  s = await g.status(); assert.deepStrictEqual(s.list.map(x => [x.title, x.url]), [['คลื่น Waves', a.url]]); assert.ok(!JSON.stringify(s).includes('gho_')); assert.strictEqual(g.now().pages[0].set, 'ab12cd34'); assert.ok(asked.filter(a => a[1]).every(a => a[0] === 'credential fill'));
  await assert.rejects(g.unpublish('../../x'), /not a page/); await assert.rejects(g.unpublish('.nojekyll'), /not a page/); await g.unpublish('waves-ab12cd34.html'); assert.deepStrictEqual(Object.keys(files), ['.nojekyll']);
  pages = null; noPages = true; assert.match((await g.publish(set, 'x')).off, /settings\/pages$/); // the login may not turn Pages on: the user is shown where
  g.signOut(); assert.ok(!existsSync(file)); assert.strictEqual(g.now().login, null);
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('github ok');
