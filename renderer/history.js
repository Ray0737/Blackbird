// History: every past chat, newest first, with the PDFs and designs it works with. A chat opens with its files; one whose file is gone still opens.
import { icon } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICO = h => h.plan ? 'cal' : h.brain ? 'brain' : !h.files.length ? 'chat' : h.files.every(f => f.kind === 'design') ? 'design' : 'page';
const names = h => h.files.map(f => f.name).join(', ');

export function createHistory({ main, open, flush }) {
  let on = false, list = [], n = 0;
  main.innerHTML = `<div class="mbar"><b class="ht">History</b></div><div class="cal hist"><label class="hsearch">${icon('search')}<input type="search" placeholder="Search chats…" aria-label="Search chats" spellcheck="false"></label><div class="hrows"></div></div>`;
  const q = s => main.querySelector(s), input = q('input');
  const day = at => { const th = document.documentElement.lang === 'th', d = new Date(at), a = new Date(); a.setHours(0, 0, 0, 0); return at >= +a ? 'Today' : at >= a - 864e5 ? 'Yesterday' : d.toLocaleDateString(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  function draw() {
    const w = input.value.trim().toLowerCase(), hit = list.map((h, i) => [h, i]).filter(([h]) => !w || `${h.title} ${names(h)}`.toLowerCase().includes(w)); let last = '';
    q('.hrows').innerHTML = hit.map(([h, i]) => { const d = day(h.at), head = d === last ? '' : `<h2>${d}</h2>`, own = h.plan ? 'Calendar' : h.brain ? 'Brain' : h.files.length ? '' : 'Chat'; last = d;
      return `${head}<button type="button" class="hrow" data-i="${i}">${icon(ICO(h))}<span class="pt">${esc(h.title)}</span><small${own ? '' : ` class="pt" title="${esc(names(h))}"`}>${own || esc(names(h))}</small></button>`; }).join('') || `<p class="none">${list.length ? 'No chat matches' : 'No chats yet'}</p>`;
  }
  async function load() { const k = ++n; await flush(); const l = await bb.history(); if (k === n) { list = l; draw(); } }
  input.oninput = draw;
  main.addEventListener('click', e => { const h = list[e.target.closest('.hrow')?.dataset.i]; if (h) open(h); });
  return { show(v) { if (v && !on) load(); on = v; }, load };
}
