// Two pages of the Brain. Handoff: HANDOFF.md, which the AI in every chat reads. Files: the context of each file, for whichever model works on it next (src/context.js).
// Yours to change; saved as you type.
import { icon, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), MAX = 4000;
// the folders of the Files page, and which kinds are in each
const GROUPS = [['Your files', 'open', ['pdf', 'design', 'file']], ['Titles on your map', 'brain', ['module']], ['Chats and Calendar', 'chat', ['chat', 'calendar']]], ICONS = { pdf: 'page', design: 'make', module: 'brain', chat: 'chat', calendar: 'cal' }, OWN = { chat: 'Chats without a file', calendar: 'Calendar' };
// each box: its part of the file, its label, what to write, an example
const PARTS = [['working', 'Working on', 'Your project and when it is due.', 'e.g. Science fair report on sound waves, due 20 January'], ['decided', 'Decided', 'What the AI should not ask again.', 'e.g. The report is in Thai, with short sentences'], ['next', 'Next', 'What to do first.', 'e.g. Finish the part on wave speed, then the slides']];
// one part of a page, like in Settings: its name, a few words on what to write, then the box or the lines
export const row = (name, what, body, id = '') => `<div class="brow"><div class="fld">${id ? `<label for="${id}">${name}</label>` : `<h2>${name}</h2>`}${what ? `<p>${what}</p>` : ''}</div><div>${body}</div></div>`;
export const handFields = (h, only = PARTS.length) => PARTS.slice(0, only).map(([k, n, what, eg]) => row(n, what, `<textarea class="bfill" id="hf-${k}" data-s="${k}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="${eg}">${esc(h?.[k] ?? '')}</textarea>`, `hf-${k}`)).join('');

// full width lines: an icon, a name, and under it what it means. go = where a click leads
const line = (ic, name, body, go = '') => `<${go ? `button type="button" data-go="${go}"` : 'div'} class="bline">${icon(ic)}<div>${name}${body}</div>${go ? icon('next', 'bgo') : ''}</${go ? 'button' : 'div'}>`;
// what the app knows, "Calendar: nothing planned" -> its icon, its name, each thing it says, and the page where you change it
const NOW = { Calendar: ['cal', 'cal', 'Your plans, so the AI knows what is due.'], Exercises: ['exam', 'ex', 'Your quizzes and flashcards, so it knows what to practise.'], Map: ['brain', 'map', 'How far you are, so it does not repeat what you know.'] };
const nowRow = l => {
  const [, k, of = '', v] = l.match(/^(Calendar|Exercises|Map)(?:, (.+?))?: ([\s\S]*)$/) ?? [];
  if (!k) { const d = new Date(`${l.match(/\d{4}-\d\d-\d\d/)?.[0]}T12:00`); return line('clock', '<span>Today</span>', `<small class="pt">${isNaN(d) ? esc(l) : d.toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</small>`); }
  const [ic, go, why] = NOW[k]; return line(ic, `<span${of ? ' class="pt"' : ''}>${esc(of || k)}</span>`, `<small>${why}</small>${v.split('; ').map(x => `<small class="bval">${esc(x)}</small>`).join('')}`, go);
};

// onLink(entry) goes to the map to change the topics a file is about; onAdd() picks files, onWrite(entry) lets the AI write the page of a file, or the handoff when it is null, onOpen(entry) shows the file itself, onGo(page) opens the Calendar, Exercises or the map
export function createContextPage(root, { onLink, onAdd, onGo, onWrite, onOpen }) {
  let data = { ok: false, handoff: {}, now: [], list: [] }, view = 'hand', id = null, shown = '', writing = () => false; /* writing(entry) = the AI is at it now */ const wait = new Map(); // view = the page on screen, id = the entry picked on the Files page. wait = a box being typed in -> its timer
  const pane = root;
  const ago = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }), of = k => data.list.find(x => x.key === k);
  async function save(b) {
    clearTimeout(wait.get(b)); wait.delete(b); const s = b.dataset.s, said = pane.querySelector('.nsaved');
    try { await (s ? bb.setHandoff({ [s]: b.value }) : bb.setNotes(b.dataset.key, b.value)); const x = !s && of(b.dataset.key); if (x) x.text = b.value; if (said && pane.contains(b)) said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
  }
  const flush = () => Promise.all([...wait.keys()].map(save));
  pane.addEventListener('input', e => { const b = e.target; if (!b.matches('textarea')) return; pane.querySelector('.nsaved').textContent = ''; clearTimeout(wait.get(b)); wait.set(b, setTimeout(() => save(b), 500)); });
  const own = x => OWN[x.kind] || !x.name, nameOf = x => OWN[x.kind] ?? (x.name || 'No name'), written = x => x.at && (x.text || x.working || x.decided || x.next || x.rest);
  // the name of the file, if it is one, and the line under it, and on the right the date or a button
  const head = (title, mine, what, side) => `<header class="kxh"><div>${title ? `<h1${mine ? '' : ' class="pt"'}>${esc(title)}</h1>` : ''}<p>${what}</p></div>${side}</header>`;
  const byHTML = x => `<p class="kxb"><span class="nsaved" aria-live="polite"></span>${written(x) ? `<span>Last written by</span> <span class="${x.by === 'You' ? '' : 'pt'}">${esc(x.by || 'AI')}</span><span class="pt">, ${ago(x.at)}</span>` : '<span>Nobody has written here yet</span>'}</p>`;
  const handHTML = h => head('', true, 'Every AI reads this before it answers. Write it yourself, or let the AI do it from your chats, files and map.', aiBtn(null, h.working || h.decided || h.next)) + byHTML(h) + handFields(h)
    + row('Right now', 'Every AI also gets this with each message. It fills in by itself. Click a line to change it.', `<div class="kxl">${data.now.map(nowRow).join('')}</div>`) + (h.rest ? row('Also in the file', '', `<p class="pt kxo">${esc(h.rest)}</p>`) : '');
  const isFile = x => ['pdf', 'design', 'file'].includes(x.kind), first = () => GROUPS.map(g => data.list.find(x => g[2].includes(x.kind))).find(Boolean);
  // the Files page: the folders on the left, and what is known about the one you picked on the right
  const treeHTML = x => `<nav class="kxn">${data.ok ? `<button type="button" class="btn" data-add>${icon('plus')}Add context file</button>` : ''}${GROUPS.map(([n, ic, k], i) => { const l = data.list.filter(y => k.includes(y.kind)); return i && !l.length ? '' : `<ul class="ftree"><li>${icon(ic)}<span>${n}</span></li>${l.map(y => `<li class="in"><button type="button" class="kxi${y === x ? ' on' : ''}" data-k="${esc(y.key)}"${y === x ? ' aria-current="true"' : ''} title="${esc(y.name || '')}">${icon(ICONS[y.kind] ?? 'notes')}<span class="${own(y) ? '' : 'pt'}">${esc(nameOf(y))}</span></button></li>`).join('') || '<li class="in none">No files yet</li>'}</ul>`; }).join('')}</nav>`;
  const filesHTML = x => `<div class="kxf">${treeHTML(x)}<article>${x ? fileHTML(x) : '<h1>Nothing here yet</h1><p class="kxz">Add a file, and every AI can read and update what is known about it here.</p>'}</article></div>`;
  // each part is the same row: its name, a line under it, and at most one button on the right
  const part = (name, what, btn = '') => `<div class="kxt"><div class="fld">${name}${what}</div>${btn}</div>`, aiBtn = (x, has) => `<button type="button" class="btn" data-write${writing(x) ? ' disabled' : ''}>${icon('spark')}${writing(x) ? 'Writing…' : has ? 'Update with AI' : 'Write with AI'}</button>`;
  const fileHTML = x => { const f = isFile(x), t = x.topics.map(t => esc(t.split(' > ').pop())).join(', ');
    return part(`<h1${own(x) ? '' : ' class="pt"'}>${esc(nameOf(x))}</h1>`, byHTML(x), f ? `<button type="button" class="btn" data-open>${icon('open')}Open file</button>` : '')
      + (f && data.ok ? part('<h2>Topics</h2>', `<p>${t ? `<span class="pt">${t}</span>` : 'Not linked to the map yet'}</p>`, `<button type="button" class="btn" data-link>${icon('link')}${t ? 'Change topics' : 'Link to topics'}</button>`) : '')
      + part('<label for="cxText">What the AI knows</label>', '<p>What it is, what is done and what is next.</p>')
      + `<textarea class="bfill tall" id="cxText" data-key="${esc(x.key)}" maxlength="${MAX}" spellcheck="false" placeholder="What it is:&#10;Done:&#10;Next:">${esc(x.text)}</textarea>${f && data.ok ? `<div class="kxe">${aiBtn(x, x.text)}</div>` : ''}`; };
  function paint() {
    const x = view === 'hand' ? null : of(id) ?? first(), html = view === 'hand' ? handHTML(data.handoff) : filesHTML(x); if (view !== 'hand') id = x?.key ?? null;
    if (html !== shown && !wait.size && !(pane.contains(document.activeElement) && document.activeElement.matches('textarea'))) { shown = html; pane.innerHTML = html; } // what you are typing is never replaced, and a list that did not change keeps its click
  }
  async function pick(k) { await flush(); if (pane.contains(document.activeElement)) document.activeElement.blur(); view = 'files'; id = k; paint(); root.parentElement.scrollTop = 0; } // null = the first one
  root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) return pick(b.dataset.k); const g = e.target.closest('[data-go]'); if (g) return flush().then(() => onGo(g.dataset.go)); if (e.target.closest('[data-open]')) return flush().then(() => onOpen(of(id))); if (e.target.closest('[data-link]')) onLink(of(id)); if (e.target.closest('[data-add]')) onAdd(); if (e.target.closest('[data-write]')) flush().then(() => onWrite(view === 'hand' ? null : of(id))); });
  return { set(d, v, w) { data = d; writing = w; if (v !== view && pane.contains(document.activeElement)) document.activeElement.blur(); view = v; paint(); }, pick, flush };
}
