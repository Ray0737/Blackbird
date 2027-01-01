// History: every past chat from every part of the app, newest first. A chat whose PDF or design is gone can still be read here.
import { createChat } from './chat.js';
import { icon } from './ui.js';
import { PLAN_KEY } from './plans.js';
import { TUTOR_KEY } from './study.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = h => h.key === TUTOR_KEY ? ['chat', 'Chat'] : h.key === PLAN_KEY ? ['cal', 'Calendar'] : h.kind === 'design' ? ['design', h.name || 'Design'] : ['page', h.name || 'PDF'];

// open(h) -> false when it cannot be opened any more
export function createHistory({ main, open }) {
  let on = false, list = [], n = 0;
  main.innerHTML = `<div class="mbar"><button type="button" class="btn ghost sq" data-h="back" title="Back" aria-label="Back" hidden>${icon('prev')}</button><b class="ht">History</b></div><div class="cal hist"><label class="hsearch">${icon('search')}<input type="search" placeholder="Search chats…" aria-label="Search chats" spellcheck="false"></label><div class="hrows"></div></div><div class="hread" hidden></div>`;
  const q = s => main.querySelector(s), input = q('input');
  const reader = createChat(q('.hread'), { send() {}, stop() {}, pick() {}, fresh() {}, settings() {} }); reader.el.classList.add('ro');
  const day = at => { const th = document.documentElement.lang === 'th', d = new Date(at), a = new Date(); a.setHours(0, 0, 0, 0); return at >= +a ? 'Today' : at >= a - 864e5 ? 'Yesterday' : d.toLocaleDateString(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  function draw() {
    const w = input.value.trim().toLowerCase(), hit = list.map((h, i) => [h, i]).filter(([h]) => !w || `${h.title} ${KIND(h)[1]}`.toLowerCase().includes(w)); let last = '';
    q('.hrows').innerHTML = hit.map(([h, i]) => { const d = day(h.at), [ico, name] = KIND(h), own = ico === 'chat' || ico === 'cal'; const head = d === last ? '' : `<h2>${d}</h2>`; last = d;
      return `${head}<button type="button" class="hrow" data-i="${i}">${icon(ico)}<span class="pt">${esc(h.title)}</span><small${own ? '' : ' class="pt"'}>${esc(name)}</small></button>`; }).join('') || `<p class="none">${list.length ? 'No chat matches' : 'No chats yet'}</p>`;
  }
  const back = () => { q('.hread').hidden = q('[data-h="back"]').hidden = true; q('.hist').hidden = false; q('.ht').textContent = 'History'; q('.ht').classList.remove('pt'); };
  async function load() { const k = ++n, l = await bb.history(); if (k === n) { list = l; draw(); } }
  input.oninput = draw;
  main.addEventListener('click', async e => {
    if (e.target.closest('[data-h="back"]')) return back();
    const h = list[e.target.closest('.hrow')?.dataset.i]; if (!h) return;
    const own = h.key === TUTOR_KEY || h.key === PLAN_KEY; if ((own || !h.gone) && await open(h) !== false) return; // the app's own chats have no file to lose
    reader.load(await bb.chatLog(h.kind, h.key, h.cid)); q('.ht').classList.add('pt'); q('.ht').textContent = h.title; // the title is the user's own words
    q('.hist').hidden = true; q('.hread').hidden = q('[data-h="back"]').hidden = false;
    const why = document.createElement('p'); why.className = 'gone'; why.textContent = h.kind === 'design' ? 'Its design or folder is not open here any more, so you can read this chat but not go on with it.' : 'Its PDF was moved, changed or deleted, so you can read this chat but not go on with it.'; reader.el.querySelector('.gone')?.remove(); reader.el.append(why);
  });
  return { show(v) { if (v && !on) { back(); load(); } on = v; }, load };
}
