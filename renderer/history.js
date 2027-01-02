// History: every past chat, newest first, with the PDFs and designs it works with; one search over everything in Blackbird; and the recycle bin.
// A chat opens with its files; one whose file is gone still opens.
import { ask, askMany, icon, SELECT, selecting, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICO = h => h.plan ? 'cal' : h.brain ? 'brain' : !h.files.length ? 'chat' : h.files.every(f => f.kind === 'design') ? 'design' : 'page';
const names = h => h.files.map(f => f.name).join(', '), idOf = h => h.plan ? h.cid : h.id;
const OF = { plan: ['Plan', 'cal'], set: ['Exercise', 'exam'], run: ['Run', 'timer'], chat: ['Chat', 'chat'], calchat: ['Chat', 'cal'], topic: ['Topic', 'brain'], module: ['Module', 'brain'], context: ['Context', 'page'], design: ['Design', 'design'] }; // what is in the bin: its name and icon

// open(chat), go(result of the search), drop(chats) deletes them, putBack(item) brings one back from the bin
export function createHistory({ main, open, flush, drop, go, putBack }) {
  let on = false, list = [], bin = [], found = null, n = 0, tab = 'chats';
  main.innerHTML = `<div class="mbar bbar"></div><div class="cal hist"><div class="hbar"><label class="hsearch">${icon('search')}<input type="search" placeholder="Search everything…" aria-label="Search everything" title="Chats, plans, Brain topics, exercises and files (Ctrl+K)" spellcheck="false"></label></div>
    <div class="hall"><div class="btabs" role="tablist"><button type="button" role="tab" data-t="chats">Chats</button><button type="button" role="tab" data-t="bin">Recycle bin</button></div>
    <div class="hpg" data-p="chats">${SELECT}<div class="hrows"></div></div><div class="hpg" data-p="bin"><div class="hact"><button type="button" class="btn" data-empty>Empty</button>${SELECT}</div><p class="hkeep">Things you delete stay here for 30 days.</p><div class="brows"></div></div></div><div class="hfound" hidden></div></div>`;
  const q = s => main.querySelector(s), input = q('input'), cal = q('.hist'), pg = p => q(`.hpg[data-p="${p}"]`);
  const date = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const day = at => { const a = new Date(); a.setHours(0, 0, 0, 0); return at >= +a ? 'Today' : at >= a - 864e5 ? 'Yesterday' : date(at); };
  const byDay = (l, row, none) => { let last = ''; return l.map(x => { const d = day(x.at), head = d === last ? '' : `<h2>${d}</h2>`; last = d; return head + row(x); }).join('') || `<p class="none">${none}</p>`; };
  const chatRow = h => { const own = h.plan ? 'Calendar' : h.brain ? 'Brain' : h.files.length ? '' : 'Chat'; return `<button type="button" class="hrow" data-sel="${esc(idOf(h))}">${icon(ICO(h))}<span class="pt">${esc(h.title)}</span><small${own ? '' : ` class="pt" title="${esc(names(h))}"`}>${own || esc(names(h))}</small></button>`; };
  const binRow = x => `<div class="hrow bin" data-sel="${x.id}">${icon(OF[x.kind]?.[1] ?? 'page')}<span class="pt">${esc(x.title)}</span><small>${OF[x.kind]?.[0] ?? ''}</small><button type="button" class="link" data-back>Restore</button></div>`;
  const hitRow = (x, g, i) => `<button type="button" class="hrow" data-hit="${g},${i}">${icon(x.kind === 'chat' ? ICO(x.chat) : x.kind === 'plan' ? 'cal' : x.kind === 'topic' ? 'brain' : x.kind === 'set' ? x.type === 'quiz' ? 'exam' : 'cards' : x.kind === 'design' ? 'design' : x.kind === 'image' ? 'image' : 'page')}<span class="pt">${esc(x.title)}${x.text && x.text !== x.title ? `<small>${esc(x.text)}</small>` : ''}</span>${x.kind === 'plan' ? `<small class="pd">${date(x.date + 'T00:00:00')}</small>` : x.kind === 'chat' ? `<small class="pd">${date(x.chat.at)}</small>` : ''}</button>`;
  function draw() {
    const w = input.value.trim(); q('.hall').hidden = !!w; q('.hfound').hidden = !w;
    if (w) { q('.hfound').innerHTML = found === null ? '' : found.map((g, i) => `<h2>${g.name}</h2>${g.items.map((x, j) => hitRow(x, i, j)).join('')}`).join('') || `<p class="none">${w.length < 2 ? 'Type at least 2 letters' : 'Nothing has those words'}</p>`; return; }
    for (const b of main.querySelectorAll('[data-t]')) b.setAttribute('aria-selected', b.dataset.t === tab); for (const p of ['chats', 'bin']) pg(p).hidden = p !== tab;
    q('.hrows').innerHTML = byDay(list, chatRow, 'No chats yet'); q('.brows').innerHTML = byDay(bin, binRow, 'The recycle bin is empty');
    pg('chats').querySelector('.selb').hidden = !list.length; pg('bin').querySelector('.hact').hidden = !bin.length;
  }
  async function load() { const k = ++n; await flush(); const [l, b] = await Promise.all([bb.history(), bb.bin()]); if (k === n) { list = l; bin = b; draw(); } }
  let t = 0, m = 0; // m = the newest search: a slow one never draws over it
  async function search() { const k = ++m, w = input.value.trim(); if (w) { await flush(); const r = await bb.search(w); if (k !== m) return; found = r; } else found = null; draw(); }
  input.oninput = () => { stop(); clearTimeout(t); if (!input.value.trim()) return search(); draw(); t = setTimeout(search, 200); };
  async function back(ids) { let ok = 0; for (const id of ids) { const x = bin.find(x => x.id === id); if (x) try { await putBack(x); ok++; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); } } await load(); return ok; }
  async function gone(ids) { if (!await ask({ title: 'Delete for good', text: `<b>${ids.length}</b> <span>things will be gone. This can't be undone.</span>`, ok: 'Delete for good', danger: true })) return; await bb.binDrop(ids); await load(); }
  const offs = [
    selecting(pg('chats'), [['Delete', async ids => { if (!await askMany(ids.length, 'chats go to the recycle bin. Files and exercises stay.')) return; await drop(list.filter(h => ids.includes(idOf(h)))); await load(); }, true]], cal),
    selecting(pg('bin'), [['Restore', back], ['Delete for good', gone, true]], cal),
  ], stop = () => offs.forEach(f => f());
  main.addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (b) { stop(); tab = b.dataset.t; draw(); return; }
    if (e.target.closest('[data-empty]')) return gone(bin.map(x => x.id));
    const r = e.target.closest('.hrow'); if (!r) return; if (e.target.closest('[data-back]')) return back([r.dataset.sel]); if (r.matches('.bin')) return;
    if (r.dataset.hit) { const [g, i] = r.dataset.hit.split(','), x = found[g].items[i]; return x.kind === 'chat' ? open(x.chat) : go(x); }
    const h = list.find(h => idOf(h) === r.dataset.sel); if (h) open(h);
  });
  return { show(v) { if (v && !on) { load(); if (input.value.trim()) search(); } if (!v) stop(); on = v; }, load, find() { input.focus(); input.select(); } };
}
