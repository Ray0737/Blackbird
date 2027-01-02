// Two pages of the Brain. Handoff: HANDOFF.md, which the AI in every chat reads. Files: the context of each file, for whichever model works on it next (src/context.js).
// Yours to change; saved as you type.
import { icon, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), MAX = 4000;
// each section of the Files page: its name, what is in it, and which kinds
const GROUPS = [['Your files', 'PDFs, designs and notes you added. Click one to read or change what the AI knows.', ['pdf', 'design', 'file']], ['Titles on your map', 'What the AI wrote down about each title while you study.', ['module']], ['Chats and Calendar', 'What the AI keeps from chats without a file, and from your Calendar.', ['chat', 'calendar']]], ICONS = { pdf: 'page', design: 'make', module: 'brain', chat: 'chat', calendar: 'cal' }, OWN = { chat: 'Chats without a file', calendar: 'Calendar' };
// each box: its part of the file, its label, what to write, an example
const PARTS = [['working', 'Working on', 'Your project and when it is due.', 'e.g. Science fair report on sound waves, due 20 January'], ['decided', 'Decided', 'What the AI should not ask again.', 'e.g. The report is in Thai, with short sentences'], ['next', 'Next', 'What to do first.', 'e.g. Finish the part on wave speed, then the slides']];
// one part of a page, like in Settings: its name, a few words on what to write, then the box or the lines
export const row = (name, what, body, id = '') => `<div class="brow"><div class="fld">${id ? `<label for="${id}">${name}</label>` : `<h2>${name}</h2>`}${what ? `<p>${what}</p>` : ''}</div><div>${body}</div></div>`;
export const handFields = (h, only = PARTS.length) => PARTS.slice(0, only).map(([k, n, what, eg]) => row(n, what, `<textarea class="bfill" id="hf-${k}" data-s="${k}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="${eg}">${esc(h?.[k] ?? '')}</textarea>`, `hf-${k}`)).join('');
const gist = t => { const l = t.split('\n').map(x => x.replace(/^[\s#*-]+/, '').trim()).filter(Boolean); return l.find(x => /^(next|ต่อไป|ถัดไป)/i.test(x)) ?? l[0] ?? ''; }; // where it was left, if it says so

// full width lines: an icon, a name, and under it what it means. go = where a click leads
const line = (ic, name, body, go = '') => `<${go ? `button type="button" data-go="${go}"` : 'div'} class="bline">${icon(ic)}<div>${name}${body}</div>${go ? icon('next', 'bgo') : ''}</${go ? 'button' : 'div'}>`;
// what the app knows, "Calendar: nothing planned" -> its icon, its name, each thing it says, and the page where you change it
const NOW = { Calendar: ['cal', 'cal', 'Your plans, so the AI knows what is due.'], Exercises: ['exam', 'ex', 'Your quizzes and flashcards, so it knows what to practise.'], Map: ['brain', 'map', 'How far you are, so it does not repeat what you know.'] };
const nowRow = l => {
  const [, k, of = '', v] = l.match(/^(Calendar|Exercises|Map)(?:, (.+?))?: ([\s\S]*)$/) ?? [];
  if (!k) { const d = new Date(`${l.match(/\d{4}-\d\d-\d\d/)?.[0]}T12:00`); return line('clock', '<span>Today</span>', `<small class="pt">${isNaN(d) ? esc(l) : d.toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</small>`); }
  const [ic, go, why] = NOW[k]; return line(ic, `<span${of ? ' class="pt"' : ''}>${esc(of || k)}</span>`, `<small>${why}</small>${v.split('; ').map(x => `<small class="bval">${esc(x)}</small>`).join('')}`, go);
};

// onLink(entry) goes to the map to change the topics a file is about; onAdd() picks files, onWrite() lets the AI write the handoff, onGo(page) opens the Calendar, Exercises or the map
export function createContextPage(root, { onLink, onAdd, onGo, onWrite }) {
  let data = { ok: false, handoff: {}, now: [], list: [] }, view = 'hand', id = null, shown = '', writing = false; const wait = new Map(); // view = the page on screen, id = the file that is open on the Files page, null = the list. wait = a box being typed in -> its timer
  const pane = root;
  const ago = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }), of = k => data.list.find(x => x.key === k);
  async function save(b) {
    clearTimeout(wait.get(b)); wait.delete(b); const s = b.dataset.s, said = pane.querySelector('.nsaved');
    try { await (s ? bb.setHandoff({ [s]: b.value }) : bb.setNotes(b.dataset.key, b.value)); if (said && pane.contains(b)) said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
  }
  const flush = () => Promise.all([...wait.keys()].map(save));
  pane.addEventListener('input', e => { const b = e.target; if (!b.matches('textarea')) return; pane.querySelector('.nsaved').textContent = ''; clearTimeout(wait.get(b)); wait.set(b, setTimeout(() => save(b), 500)); });
  const own = x => OWN[x.kind] || !x.name, nameOf = x => OWN[x.kind] ?? (x.name || 'No name'), written = x => x.at && (x.text || x.working || x.decided || x.next || x.rest);
  // the name of the file, if it is one, and the line under it, and on the right the date or a button
  const head = (title, mine, what, side) => `<header class="kxh"><div>${title ? `<h1${mine ? '' : ' class="pt"'}>${esc(title)}</h1>` : ''}<p>${what}</p></div>${side}</header>`;
  const byHTML = x => `<p class="kxb"><span class="nsaved" aria-live="polite"></span>${written(x) ? `<span>Last written by</span> <span class="${x.by === 'You' ? '' : 'pt'}">${esc(x.by || 'AI')}</span><span class="pt">, ${ago(x.at)}</span>` : '<span>Nobody has written here yet</span>'}</p>`;
  const handHTML = h => head('', true, 'Every AI reads this before it answers. Write it yourself, or let the AI do it from your chats, files and map.', `<button type="button" class="btn" data-write${writing ? ' disabled' : ''}>${icon('spark')}${writing ? 'Writing…' : 'Let the AI write it'}</button>`) + byHTML(h) + handFields(h)
    + row('Right now', 'Every AI also gets this with each message. It fills in by itself. Click a line to change it.', `<div class="kxl">${data.now.map(nowRow).join('')}</div>`) + (h.rest ? row('Also in the file', '', `<p class="pt kxo">${esc(h.rest)}</p>`) : '');
  const listHTML = () => GROUPS.map(([n, what, k], i) => { const l = data.list.filter(x => k.includes(x.kind)); return i && !l.length ? '' : `<section class="kxs"><header><div><h2>${n}</h2><p>${what}</p></div>${!i && data.ok ? `<button type="button" class="btn" data-add>${icon('plus')}Add files</button>` : ''}</header><div class="kxl">${l.map(openRow).join('') || '<p class="kxz">No files yet</p>'}</div></section>`; }).join('');
  const fileHTML = x => `<button type="button" class="btn ghost kxback" data-all>${icon('prev')}All files</button>` + head(nameOf(x), own(x), 'What the next AI needs to know.', byHTML(x))
    + row('Context', 'What it is, what is done and what is next.', `<textarea class="bfill tall" id="cxText" data-key="${esc(x.key)}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="What it is:&#10;Done:&#10;Next:">${esc(x.text)}</textarea>`, 'cxText')
    + (['pdf', 'design', 'file'].includes(x.kind) && data.ok ? row('Topics', 'What this file is about on your map.', `<div class="bmake"><ul class="blist">${x.topics.map(t => `<li>${icon('link')}<span class="pt">${esc(t.split(' > ').pop())}</span><small class="pt">${esc(t.split(' > ').slice(0, -1).join(', '))}</small></li>`).join('') || '<li class="none">No topics yet</li>'}</ul><div class="bmf"><button type="button" class="btn" data-link>Change on the map</button></div></div>`) : '');
  function paint() {
    const x = view === 'hand' ? null : of(id); if (!x) id = null; const html = view === 'hand' ? handHTML(data.handoff) : x ? fileHTML(x) : listHTML();
    if (html !== shown && !wait.size && !(pane.contains(document.activeElement) && document.activeElement.matches('textarea'))) { shown = html; pane.innerHTML = html; } // what you are typing is never replaced, and a list that did not change keeps its click
  }
  const openRow = x => `<button type="button" class="kxi" data-k="${esc(x.key)}">${icon(ICONS[x.kind] ?? 'notes')}<div><span class="${own(x) ? '' : 'pt'}">${esc(nameOf(x))}</span>${gist(x.text) ? `<small class="pt">${esc(gist(x.text))}</small>` : '<small>No context yet</small>'}</div>${x.at ? `<time class="pt">${ago(x.at)}</time>` : ''}${icon('next', 'bgo')}</button>`;
  async function pick(k) { await flush(); if (pane.contains(document.activeElement)) document.activeElement.blur(); view = 'files'; id = k; paint(); root.parentElement.scrollTop = 0; } // null = the list
  root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) return pick(b.dataset.k); const g = e.target.closest('[data-go]'); if (g) return flush().then(() => onGo(g.dataset.go)); if (e.target.closest('[data-all]')) return pick(null); if (e.target.closest('[data-link]')) onLink(of(id)); if (e.target.closest('[data-add]')) onAdd(); if (e.target.closest('[data-write]')) flush().then(onWrite); });
  return { set(d, v, w) { data = d; writing = w; if (v !== view && pane.contains(document.activeElement)) document.activeElement.blur(); view = v; paint(); }, pick, flush };
}
