// Two pages of the Brain. Handoff: HANDOFF.md, which the AI in every chat reads. Files: the context of each file, for whichever model works on it next (src/context.js).
// Yours to change; saved as you type.
import { icon, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), MAX = 4000;
const GROUPS = [['Files', ['pdf', 'design', 'file']], ['On the map', ['module']], ['Other', ['chat', 'calendar']]], ICONS = { pdf: 'page', design: 'make', module: 'brain', chat: 'chat', calendar: 'cal' }, OWN = { chat: 'Chats without a file', calendar: 'Calendar' };
// each box: its part of the file, its label, what to write, an example
const PARTS = [['working', 'What are you working on?', 'Your subjects or the project, and when it is due.', 'e.g. Science fair report on sound waves, due 20 January'], ['decided', 'What is decided?', 'Things the AI should not ask again.', 'e.g. The report is in Thai, with short sentences'], ['next', 'What comes next?', 'The first thing first.', 'e.g. Finish the part on wave speed, then the slides']];
// one row: what it is on the left, the box or the lines on the right
export const row = (name, what, body, id = '') => `<div class="brow"><div class="fld">${id ? `<label for="${id}">${name}</label>` : `<h2>${name}</h2>`}${what ? `<p>${what}</p>` : ''}</div><div>${body}</div></div>`;
export const handFields = (h, only = PARTS.length) => PARTS.slice(0, only).map(([k, n, what, eg]) => row(n, what, `<textarea class="bfill" id="hf-${k}" data-s="${k}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="${eg}">${esc(h?.[k] ?? '')}</textarea>`, `hf-${k}`)).join('');
const gist = t => { const l = t.split('\n').map(x => x.replace(/^[\s#*-]+/, '').trim()).filter(Boolean); return l.find(x => /^(next|ต่อไป|ถัดไป)/i.test(x)) ?? l[0] ?? ''; }; // where it was left, if it says so

// one line of what the app knows, "Calendar: nothing planned" -> its icon, its name, what it says
const NOW = { Calendar: 'cal', Exercises: 'exam', Map: 'brain' };
const nowRow = l => { const [, k, of = '', v] = l.match(/^(Calendar|Exercises|Map)(?:, (.+?))?: ([\s\S]*)$/) ?? [, '', '', l]; return `<li>${icon(NOW[k] ?? 'clock')}<span class="${of ? 'pt' : ''}">${esc(of || k || 'Today')}</span><small>${esc(k ? v : v.replace(/^Today is /, ''))}</small></li>`; };

// onLink(entry) goes to the map to change the topics a file is about; onAdd() picks files
export function createContextPage(root, { onLink, onAdd }) {
  let data = { ok: false, handoff: {}, now: [], list: [] }, view = 'hand', id = null, shown = ''; const wait = new Map(); // view = the page on screen, id = the file that is open on the Files page, null = the list. wait = a box being typed in -> its timer
  const pane = root;
  const ago = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }), of = k => data.list.find(x => x.key === k);
  async function save(b) {
    clearTimeout(wait.get(b)); wait.delete(b); const s = b.dataset.s, said = pane.querySelector('.nsaved');
    try { await (s ? bb.setHandoff({ [s]: b.value }) : bb.setNotes(b.dataset.key, b.value)); if (said && pane.contains(b)) said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
  }
  const flush = () => Promise.all([...wait.keys()].map(save));
  pane.addEventListener('input', e => { const b = e.target; if (!b.matches('textarea')) return; pane.querySelector('.nsaved').textContent = ''; clearTimeout(wait.get(b)); wait.set(b, setTimeout(() => save(b), 500)); });
  const own = x => OWN[x.kind] || !x.name, nameOf = x => OWN[x.kind] ?? (x.name || 'No name'), written = x => x.at && (x.text || x.working || x.decided || x.next || x.rest);
  // the title and the line under it, and on the right the date or a button
  const head = (title, mine, what, side) => `<header class="kxh"><div><h1${mine ? '' : ' class="pt"'}>${esc(title)}</h1><p>${what}</p></div>${side}</header>`;
  const byHTML = x => `<p class="kxb"><span class="nsaved" aria-live="polite"></span>${written(x) ? `<span>Last written by</span> <span class="${x.by === 'You' ? '' : 'pt'}">${esc(x.by || 'AI')}</span><span class="pt">, ${ago(x.at)}</span>` : '<span>Nobody has written here yet</span>'}</p>`;
  const handHTML = h => head('Handoff', true, 'The same page for every AI model, in every chat here. They read it before they answer and update it when the work moves.', byHTML(h)) + handFields(h)
    + row('Right now', 'From your Calendar, Exercises and map. Every chat gets this too.', `<ul class="blist">${data.now.map(nowRow).join('')}</ul>`) + (h.rest ? row('Also in the file', '', `<p class="pt kxo">${esc(h.rest)}</p>`) : '');
  const listHTML = () => head('Files', true, 'What each file is, what is done and what comes next. The AI fills it in as you work.', data.ok ? `<button type="button" class="btn" data-add>${icon('plus')}Add files</button>` : '')
    + (GROUPS.map(([n, k]) => { const l = data.list.filter(x => k.includes(x.kind)); return l.length ? `${n === 'Files' ? '' : `<h2>${n}</h2>`}<div class="kxl">${l.map(x => `<button type="button" class="kxi" data-k="${esc(x.key)}">${icon(ICONS[x.kind] ?? 'notes')}<div><span class="${own(x) ? '' : 'pt'}">${esc(nameOf(x))}</span>${gist(x.text) ? `<small class="pt">${esc(gist(x.text))}</small>` : '<small>No context yet</small>'}</div>${x.at ? `<time class="pt">${ago(x.at)}</time>` : ''}</button>`).join('')}</div>` : ''; }).join('') || '<p class="kxz">No files yet</p>');
  const fileHTML = x => head(nameOf(x), own(x), 'What the next AI model needs to know to go on with this.', byHTML(x))
    + row('Context', 'What it is, what is done and what comes next.', `<textarea class="bfill tall" id="cxText" data-key="${esc(x.key)}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="What it is:&#10;Done:&#10;Next:">${esc(x.text)}</textarea>`, 'cxText')
    + (['pdf', 'design', 'file'].includes(x.kind) && data.ok ? row('Topics', 'What it is about on your map.', `<ul class="blist">${x.topics.map(t => `<li>${icon('link')}<span class="pt">${esc(t.split(' > ').pop())}</span><small class="pt">${esc(t.split(' > ').slice(0, -1).join(', '))}</small></li>`).join('') || '<li class="none">No topics yet</li>'}</ul><button type="button" class="btn" data-link>Change on the map</button>`) : '')
    + '<div class="brow end"><div></div><div><button type="button" class="btn" data-all>Return to all files</button></div></div>';
  function paint() {
    const x = view === 'hand' ? null : of(id); if (!x) id = null; const html = view === 'hand' ? handHTML(data.handoff) : x ? fileHTML(x) : listHTML();
    if (html !== shown && !wait.size && !(pane.contains(document.activeElement) && document.activeElement.matches('textarea'))) { shown = html; pane.innerHTML = html; } // what you are typing is never replaced, and a list that did not change keeps its click
  }
  async function pick(k) { await flush(); if (pane.contains(document.activeElement)) document.activeElement.blur(); view = 'files'; id = k; paint(); root.parentElement.scrollTop = 0; } // null = the list
  root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) return pick(b.dataset.k); if (e.target.closest('[data-all]')) return pick(null); if (e.target.closest('[data-link]')) onLink(of(id)); if (e.target.closest('[data-add]')) onAdd(); });
  return { set(d, v) { data = d; if (v !== view && pane.contains(document.activeElement)) document.activeElement.blur(); view = v; paint(); }, pick, flush };
}
