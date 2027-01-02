// Settings, Developer: what Git on this PC and GitHub say, and the quizzes that are online. And the export of a quiz or a set of cards:
// a web page as one file for everyone, or on GitHub Pages once signed in. Only a button here ever publishes; the AI has no tool for it.
import { ask, icon, menu, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = e => String(e?.message ?? e).replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '');
const copy = (t, says) => navigator.clipboard.writeText(t).then(() => toast(says));

export function createDeveloper(el) {
  let turn = 0;
  const row = (name, about, v, pt = true) => `<div class="sr"><div class="st"><b>${name}</b>${about ? `<p>${about}</p>` : ''}</div>${v.startsWith('<') ? v : `<span class="v${pt ? ' pt' : ''}">${v}</span>`}</div>`;
  const btn = (d, name, ico, more = '') => `<button class="btn soft${more}" type="button" data-d="${d}">${icon(ico)}${name}</button>`, link = (url, name) => `<button class="link" type="button" data-url="${esc(url)}">${name}</button>`;
  const head = '<h2 class="ph" id="set-dev">Developer</h2><p class="rnote">Put your quizzes and flashcards on your own GitHub Pages, as a link for anyone.</p>';
  function draw(o) {
    const on = o.login, none = s => row(...s, 'Not set', false), part = (t, rows) => `<h2 class="ph sub">${t}</h2><div class="setlist">${rows}</div>`;
    el.innerHTML = head + part('Git on this PC', (o.git ? row('Git', '', esc(o.git)) + [['Name', '', o.name], ['Email', '', o.email], ['Login helper', 'Keeps your GitHub login.', o.helper]].map(([n, a, v]) => v ? row(n, a, esc(v)) : none([n, a])).join('') : row('Git', 'Needed to sign in. Install it, then press Refresh.', btn('get', 'Get Git', 'export'))))
      + (o.git ? part('GitHub', row('Account', on ? 'Signing out here leaves Git on this PC signed in.' : 'Opens GitHub in your browser if Git is not signed in yet.', on ? `<span class="v pt">${esc(on)}</span>${btn('out', 'Sign out', 'x')}` : btn('in', 'Sign in', 'plug'))
        + (on ? row('Login', '', o.works ? 'Works' : 'Does not work', false) + (o.works && !o.error ? row('Repo', o.repo ? '' : 'Made when you publish the first time.', o.repo ? link(o.repo.url, 'blackbird-quizzes') : 'Not made yet', false) + (o.repo ? row('Who can see it', '', o.repo.private ? 'Only you' : 'Everyone', false) + row('GitHub Pages', '', o.pages ? { built: 'Online', building: 'Updating', errored: 'The last update failed' }[o.pages.status] ?? 'Waiting for the first update' : 'Off', false) : '') : '') : '')) : '')
      + (o.error ? `<p class="err">${esc(o.error)}</p>` : '')
      + (on && o.works && !o.error ? part('Online now', o.list.map(p => `<div class="sr"><div class="st"><b class="pt">${esc(p.title)}</b></div>${p.url ? link(p.url, 'Open') : ''}<button class="btn soft danger" type="button" data-d="down" data-p="${esc(p.path)}" data-t="${esc(p.title)}">${icon('trash')}Take down</button></div>`).join('') || '<div class="sr"><div class="st"><p>Nothing yet. In Exercises, press the export button on a quiz.</p></div></div>') : '')
      + `<div class="row end">${btn('again', 'Refresh', 'refresh')}</div>`;
  }
  async function paint() { const n = ++turn; if (!el.childElementCount) el.innerHTML = head + '<p class="rnote">Asking Git…</p>'; const o = await bb.gitStatus().catch(e => ({ git: '?', login: null, list: [], error: plain(e) })); if (n === turn) draw(o); }
  el.onclick = async e => {
    const b = e.target.closest('button'), d = b?.dataset.d; if (!b) return; if (b.dataset.url) return bb.openLink(b.dataset.url); if (d === 'get') return bb.openLink('https://git-scm.com/downloads/win');
    if (d === 'down' && !await ask({ title: 'Take this page down', text: `<b class="pt">${esc(b.dataset.t)}</b> <span>goes offline. Old versions stay in the history of the repo.</span>`, ok: 'Take down', danger: true })) return;
    b.disabled = true; if (d === 'in') b.lastChild.textContent = 'Finish in your browser';
    try { if (d === 'in') await bb.gitSignIn(); else if (d === 'out') await bb.gitSignOut(); else if (d === 'down') await bb.gitDown(b.dataset.p); } catch (x) { toast(plain(x), true); } await paint();
  };
  const lang = () => document.documentElement.lang, leftOut = n => n ? ` ${n} written question${n === 1 ? '' : 's'} left out.` : '';
  async function saveFile(s) { try { const r = await bb.webSave(s.id, lang()); if (r) toast(`Saved as a web page.${leftOut(r.left)}`); } catch (e) { toast(plain(e), true); } }
  async function publish(s, repo) {
    const n = s.type === 'quiz' ? s.items.filter(q => !q.choices).length : 0;
    if (!await ask({ title: 'Put this online', text: `<b class="pt">${esc(s.title)}</b> <span>and its answers go in ${repo}, a public repo in your GitHub account. Anyone can see them.</span>${n ? ` <span>Only the multiple choice questions go along.</span>` : ''}`, ok: 'Publish' })) return;
    toast('Publishing…');
    try { const r = await bb.gitPublish(s.id, lang()); if (r.off) { if (await ask({ title: 'One step left', text: 'The page is in your repo, but GitHub Pages is still off. On the page that opens, pick the branch main and press Save.', ok: 'Open GitHub' })) bb.openLink(r.off); } else await copy(r.url, 'Online in about a minute. The link is copied.'); } catch (e) { toast(plain(e), true); }
  }
  return { paint, async exportSet(s, b) { // the export button of a quiz or a set of cards
    if (s.type === 'quiz' && !s.items.some(q => q.choices?.length)) return toast('Only multiple choice questions go on a web page, and this quiz has none', 'warn');
    const now = await bb.gitNow(); if (!now.login) return saveFile(s); const up = now.pages.find(p => p.set === s.id);
    menu(b, [{ v: 'file', name: 'Save as a web page', icon: 'save' }, { v: 'web', name: up ? 'Publish again' : 'Publish to GitHub', icon: 'globe' }, ...(up ? [{ v: 'link', name: 'Copy the link', icon: 'link' }] : [])], v => v === 'file' ? saveFile(s) : v === 'web' ? publish(s, now.repo) : copy(up.url, 'The link is copied.'));
  } };
}
