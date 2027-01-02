// Two pages of the Brain. Handoff: HANDOFF.md, which the AI in every chat reads. Files: the context of each file, for whichever model works on it next (src/context.js).
// Yours to change; saved as you type.
import { icon, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), MAX = 4000;
const GROUPS = [['Files', ['pdf', 'design', 'file']], ['On the map', ['module']], ['Other', ['chat', 'calendar']]], ICONS = { pdf: 'page', design: 'make', module: 'brain', chat: 'chat', calendar: 'cal' }, OWN = { chat: 'Chats without a file', calendar: 'Calendar' };
// each box: its part of the file, its label, what to write, an example
const PARTS = [['working', 'What are you working on?', 'Your subjects or the project, and when it is due.', 'e.g. Science fair report on sound waves, due 20 January'], ['decided', 'What is decided?', 'Things the AI should not ask again.', 'e.g. The report is in Thai, with short sentences'], ['next', 'What comes next?', 'The first thing first.', 'e.g. Finish the part on wave speed, then the slides']];
export const handFields = (h, only = PARTS.length) => PARTS.slice(0, only).map(([k, n, what, eg]) => `<div class="fld"><label for="hf-${k}">${n}</label><p>${what}</p><textarea id="hf-${k}" data-s="${k}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="${eg}">${esc(h?.[k] ?? '')}</textarea></div>`).join('');
const gist = t => { const l = t.split('\n').map(x => x.replace(/^[\s#*-]+/, '').trim()).filter(Boolean); return l.find(x => /^(next|ต่อไป|ถัดไป)/i.test(x)) ?? l[0] ?? ''; }; // where it was left, if it says so

// one line of what the app knows, "Calendar: nothing planned" -> its icon, its name, what it says
const NOW = { Calendar: 'cal', Exercises: 'exam', Map: 'brain' };
const nowRow = l => { const [, k, of = '', v] = l.match(/^(Calendar|Exercises|Map)(?:, (.+?))?: ([\s\S]*)$/) ?? [, '', '', l]; return `<li>${icon(NOW[k] ?? 'clock')}<div>${of ? `<small class="pt">${esc(of)}</small>` : k ? `<small>${k}</small>` : '<small>Today</small>'}<span>${esc(k ? v : v.replace(/^Today is /, ''))}</span></div></li>`; };

// onLink(entry) goes to the map to change the topics a file is about; onAdd() picks files
export function createContextPage(root, { onLink, onAdd }) {
  let data = { ok: false, handoff: {}, now: [], list: [] }, view = 'hand', id = null, shown = '', listed = ''; const wait = new Map(); // view = the page on screen, id = the file on the Files page. wait = a box being typed in -> its timer
  root.innerHTML = '<nav class="kxl" aria-label="Files"></nav><div class="kxe"></div>'; const nav = root.querySelector('.kxl'), pane = root.querySelector('.kxe');
  const ago = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }), of = k => data.list.find(x => x.key === k);
  async function save(b) {
    clearTimeout(wait.get(b)); wait.delete(b); const s = b.dataset.s, said = pane.querySelector('.nsaved');
    try { await (s ? bb.setHandoff({ [s]: b.value }) : bb.setNotes(b.dataset.key, b.value)); if (said && pane.contains(b)) said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
  }
  const flush = () => Promise.all([...wait.keys()].map(save));
  pane.addEventListener('input', e => { const b = e.target; if (!b.matches('textarea')) return; pane.querySelector('.nsaved').textContent = ''; clearTimeout(wait.get(b)); wait.set(b, setTimeout(() => save(b), 500)); });
  // the title, what the page is for, and who wrote last
  const head = (title, own, what, x, more = '') => `<header class="kxh"><div><h1${own ? '' : ' class="pt"'}>${esc(title)}</h1><p>${what}</p>${more}</div><p class="kxb">${x.at && (x.text || x.working || x.decided || x.next || x.rest) ? `<span>Last written by</span> <span class="${x.by === 'You' ? '' : 'pt'}">${esc(x.by || 'AI')}</span><span class="pt">, ${ago(x.at)}</span>` : '<span>Nobody has written here yet</span>'}<span class="nsaved" aria-live="polite"></span></p></header>`;
  const handHTML = h => `${head('Handoff', true, 'The same page for every AI model, in every chat here. They read it before they answer and update it when the work moves.', h)}<div class="kxg"><div class="kxf">${handFields(h)}</div>
      <aside><section class="card"><h2>Right now</h2><p class="bsub">From your Calendar, Exercises and map. Every chat gets this too.</p><ul class="kxn">${data.now.map(nowRow).join('')}</ul></section>${h.rest ? `<section class="card"><h2>Also in the file</h2><p class="pt kxo">${esc(h.rest)}</p></section>` : ''}</aside></div>`;
  function fileHTML(x) {
    const own = OWN[x.kind] || !x.name, file = ['pdf', 'design', 'file'].includes(x.kind);
    return `${head(OWN[x.kind] ?? (x.name || 'No name'), own, 'What the next AI model needs to know to go on with this.', x, file && data.ok ? `<p class="kxr">${icon('link')}${x.topics.length ? `<span class="pt">${x.topics.map(esc).join(', ')}</span>` : '<span>No topics yet</span>'} <button type="button" class="link" data-link>Change on the map</button></p>` : '')}
      <div class="fld kxt"><label for="cxText">Context</label><p>What it is, what is done and what comes next.</p><textarea id="cxText" data-key="${esc(x.key)}" rows="3" maxlength="${MAX}" spellcheck="false" placeholder="What it is:&#10;Done:&#10;Next:">${esc(x.text)}</textarea></div>`;
  }
  function paint() {
    const hand = view === 'hand', x = hand ? null : of(id) ?? GROUPS.flatMap(([, k]) => data.list.filter(x => k.includes(x.kind)))[0]; if (!hand) id = x?.key ?? null; root.classList.toggle('two', !!x); nav.hidden = !x;
    const rows = !x ? '' : `<div class="kxa"><h2>${GROUPS[0][0]}</h2>${data.ok ? `<button type="button" class="btn ghost" data-add>${icon('plus')}Add files</button>` : ''}</div>` + GROUPS.map(([n, k], i) => { const l = data.list.filter(x => k.includes(x.kind)); return l.length ? `${i ? `<h2>${n}</h2>` : ''}${l.map(x => `<button type="button" class="kxi${x.key === id ? ' on' : ''}" data-k="${esc(x.key)}">${icon(ICONS[x.kind] ?? 'notes')}<div><span class="${OWN[x.kind] || !x.name ? '' : 'pt'}">${esc(OWN[x.kind] ?? (x.name || 'No name'))}</span>${gist(x.text) ? `<small class="pt">${esc(gist(x.text))}</small>` : '<small>No context yet</small>'}</div></button>`).join('')}` : ''; }).join('');
    if (rows !== listed) nav.innerHTML = listed = rows; // a list that is redrawn under the pointer loses the click
    const html = hand ? handHTML(data.handoff) : x ? fileHTML(x) : `<div class="kxz"><h1>No files yet</h1><p>Each file gets a page here: what it is, what is done and what comes next. The AI fills it in as you work.</p>${data.ok ? `<button type="button" class="btn primary" data-add>${icon('plus')}Add files</button>` : ''}</div>`;
    if (html !== shown && !wait.size && !(pane.contains(document.activeElement) && document.activeElement.matches('textarea'))) { shown = html; pane.innerHTML = html; } // what you are typing is never replaced
  }
  async function pick(k) { await flush(); document.activeElement?.blur?.(); view = 'files'; id = k; paint(); }
  root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) return pick(b.dataset.k); if (e.target.closest('[data-link]')) onLink(of(id)); if (e.target.closest('[data-add]')) onAdd(); });
  return { set(d, v) { data = d; if (v !== view) document.activeElement?.blur?.(); view = v; paint(); }, pick, flush };
}
