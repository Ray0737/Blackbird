// Settings, Developer: put an exported quiz on the user's own GitHub Pages. The sign-in is the one Git already has on this PC
// (Git Credential Manager opens the browser when there is none), so Blackbird never sees a password and keeps no token: it asks Git each time.
// That login can reach every repo of the account, so the limit is here: only the repo REPO is ever read or written, and only its .html pages.
// Nothing here is a tool of the AI. The page asks the user before each publish.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findCli } from './agent.js';

export const REPO = 'blackbird-quizzes';
const API = 'https://api.github.com', PAGE = /^[a-z0-9-]{1,80}\.html$/, HOST = 'protocol=https\nhost=github.com\n';
export const pageName = (title, id) => { // one set keeps one address, so publishing again updates the same link
  const s = String(title).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, ''), i = String(id).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20); return `${s || 'quiz'}-${i || '0'}.html`;
};
// Git itself, also when it was installed after Blackbird started
const findGit = () => findCli('git') ?? [process.env.ProgramFiles, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs')].filter(Boolean).map(d => join(d, 'Git', 'cmd', 'git.exe')).find(existsSync) ?? null;
// cwd = Blackbird's own folder, so no other folder's git config is read. window = Git may open the browser to sign in
function runGit(args, { input = '', window = false, cwd } = {}) {
  const exe = findGit(); if (!exe) return Promise.resolve(null);
  const { GIT_ASKPASS, SSH_ASKPASS, GIT_DIR, ...env } = process.env;
  return new Promise(res => {
    const p = execFile(exe, ['-c', 'core.askPass=', ...args], { cwd, windowsHide: true, timeout: window ? 300000 : 15000, env: { ...env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: window ? 'auto' : 'never' } }, (e, out) => res({ ok: !e, out: String(out).trim() }));
    p.stdin.on('error', () => {}); p.stdin.end(input);
  });
}

export function createGitHub({ file, cwd, run = runGit, get = (...a) => fetch(...a), pause = ms => new Promise(r => setTimeout(r, ms)) }) {
  let now = {}; try { now = JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch {} // { login, id, user (the name Git keeps the login under), pages: { path: { set, title, url, at } } }
  const save = () => { writeFileSync(file + '.tmp', JSON.stringify(now)); renameSync(file + '.tmp', file); };
  const git = (args, o) => run(args, { ...o, cwd }), here = () => `/repos/${now.login}/${REPO}`;
  async function login(window, user) {
    const r = await git(['credential', 'fill'], { input: `${HOST}${user ? `username=${user}\n` : ''}\n`, window }); if (!r) throw new Error('Git is not installed on this PC');
    const o = Object.fromEntries(r.out.split('\n').map(l => l.trim()).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    if (!r.ok || !o.password) throw new Error(window ? 'The sign-in was not finished' : 'Git has no GitHub login now. Sign in again in Settings, Developer'); return o;
  }
  // one call to GitHub; none = these answers come back as null instead of an error
  async function call(token, path, { method = 'GET', body, none = [] } = {}) {
    let r; try { r = await get(API + path, { method, redirect: 'error', signal: AbortSignal.timeout(20000), headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'user-agent': 'Blackbird', 'x-github-api-version': '2022-11-28', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
    catch { throw new Error('GitHub could not be reached. Check the internet and try again'); }
    if (none.includes(r.status)) return null; const o = await r.json().catch(() => ({})); if (r.ok) return o;
    throw Object.assign(new Error(r.status === 401 ? 'GitHub refused the login that Git has. Sign out in Settings, Developer, then sign in again' : r.status === 403 && r.headers?.get?.('x-ratelimit-remaining') === '0' ? 'GitHub asks to wait a while before the next try' : `GitHub said no: ${o.message ?? r.status}`), { status: r.status });
  }
  // commits carry GitHub's no-reply address: the repo is public, and the account's own email may not be
  const by = () => { const p = { name: now.login, email: `${now.id}+${now.login}@users.noreply.github.com` }; return { author: p, committer: p }; };
  async function put(t, path, text, message, fresh) {
    for (let i = 0; ; i++) try { const old = await call(t, `${here()}/contents/${path}`, { none: [404] }); return await call(t, `${here()}/contents/${path}`, { method: 'PUT', body: { message, content: Buffer.from(text).toString('base64'), ...(old?.sha ? { sha: old.sha } : {}), ...by() } }); }
    catch (e) { if (i >= (fresh ? 5 : 1) || ![404, 409].includes(e.status)) throw e; await pause(1000); } // a repo made a moment ago is not ready at once
  }
  const need = () => { if (!now.login) throw new Error('Sign in to GitHub first, in Settings, Developer'); };
  return {
    now: () => ({ login: now.login ?? null, repo: REPO, pages: Object.entries(now.pages ?? {}).map(([path, p]) => ({ path, ...p })) }), // no network, no login read
    async signIn() {
      let c = await login(true), me;
      try { me = await call(c.password, '/user'); } catch (e) { // an old login that GitHub no longer takes: Git forgets it, as it does itself on a push, and asks once more
        if (e.status !== 401) throw e; await git(['credential', 'reject'], { input: `${HOST}username=${c.username ?? ''}\npassword=${c.password}\n\n` }); c = await login(true); me = await call(c.password, '/user');
      }
      await git(['credential', 'approve'], { input: `${HOST}username=${c.username ?? ''}\npassword=${c.password}\n\n` }); // now that it works, Git keeps it
      now = { ...(now.login === me.login ? now : {}), login: me.login, id: me.id, user: c.username }; save(); return now.login;
    },
    signOut() { now = {}; rmSync(file, { force: true }); },
    // everything Settings shows. Before the sign-in only what Git on this PC says
    async status() {
      const v = await git(['--version']), conf = async k => (await git(['config', '--global', '--get', k]))?.out || null, o = { git: v?.ok ? v.out.replace(/^git version /, '') : null, login: now.login ?? null, repo: null, pages: null, list: [] };
      if (!o.git) return o; [o.name, o.email, o.helper] = await Promise.all([conf('user.name'), conf('user.email'), git(['config', '--get', 'credential.helper']).then(r => r?.out || null)]); if (!now.login) return o;
      try {
        const t = (await login(false, now.user)).password; await call(t, '/user'); o.works = true;
        const r = await call(t, here(), { none: [404] }); if (!r) return o; o.repo = { url: r.html_url, private: !!r.private };
        const [p, l] = await Promise.all([call(t, `${here()}/pages`, { none: [404] }), call(t, `${here()}/contents/`, { none: [404] })]); if (p) o.pages = { status: p.status ?? null, url: p.html_url };
        o.list = (Array.isArray(l) ? l : []).filter(f => f.type === 'file' && PAGE.test(f.name)).map(f => ({ path: f.name, title: now.pages?.[f.name]?.title ?? f.name, url: p ? new URL(f.name, p.html_url).href : null }));
      } catch (e) { o.error = e.message; } return o;
    },
    // -> { url, off }: off = the page where the user turns GitHub Pages on, when the login may not do it
    async publish(set, html) {
      need(); const t = (await login(false, now.user)).password, path = pageName(set.title, set.id); let r = await call(t, here(), { none: [404] }), fresh = !r;
      if (fresh) { r = await call(t, '/user/repos', { method: 'POST', body: { name: REPO, description: 'Quizzes and flashcards made with Blackbird', private: false, auto_init: true, has_issues: false, has_projects: false, has_wiki: false } }); await put(t, '.nojekyll', '\n', 'Serve the pages as they are', true); }
      await put(t, path, html, `Publish ${set.title}`.slice(0, 120), fresh);
      let p = await call(t, `${here()}/pages`, { none: [404] }), off = null;
      if (!p) try { p = await call(t, `${here()}/pages`, { method: 'POST', body: { build_type: 'legacy', source: { branch: r.default_branch ?? 'main', path: '/' } } }); } catch (e) { if (![403, 404, 409, 422].includes(e.status)) throw e; p = await call(t, `${here()}/pages`, { none: [403, 404] }); if (!p) off = `https://github.com/${now.login}/${REPO}/settings/pages`; }
      const url = new URL(path, p?.html_url ?? `https://${now.login.toLowerCase()}.github.io/${REPO}/`).href;
      now.pages = { ...now.pages, [path]: { set: set.id, title: set.title, url, at: Date.now() } }; save(); return { url, off };
    },
    async unpublish(path) {
      need(); if (!PAGE.test(path)) throw new Error('That is not a page from Blackbird'); const t = (await login(false, now.user)).password, f = await call(t, `${here()}/contents/${path}`, { none: [404] });
      if (f) await call(t, `${here()}/contents/${path}`, { method: 'DELETE', body: { message: `Take ${path} down`, sha: f.sha, ...by() } });
      if (now.pages) delete now.pages[path]; save();
    },
  };
}
