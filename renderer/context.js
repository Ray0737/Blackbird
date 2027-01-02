// The Context page of the Brain: HANDOFF.md, which the AI in every chat reads, and the context of each file, for whichever model works on it next (src/context.js).
// Yours to change; saved as you type.
import { toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), MAX = 4000, HAND = 'handoff';
const GROUPS = [['Files', ['pdf', 'design', 'file']], ['On the map', ['module']], ['Other', ['chat', 'calendar']]], OWN = { chat: 'Chats without a file', calendar: 'Calendar' };
// each box: its part of the file, its label, what to write, an example
const PARTS = [['working', 'What are you working on?', 'Your subjects or the project, and when it is due.', 'e.g. Science fair report on sound waves, due 20 January'], ['decided', 'What is decided?', 'Things the AI should not ask again.', 'e.g. The report is in Thai, with short sentences'], ['next', 'What comes next?', 'The first thing first.', 'e.g. Finish the part on wave speed, then the slides']];
export const handFields = (h, only = PARTS.length) => PARTS.slice(0, only).map(([k, n, what, eg]) => `<div class="fld"><label for="hf-${k}">${n}</label><p>${what}</p><textarea id="hf-${k}" data-s="${k}" rows="2" maxlength="${MAX}" spellcheck="false" placeholder="${eg}">${esc(h?.[k] ?? '')}</textarea></div>`).join('');
const gist = t => { const l = t.split('\n').map(x => x.replace(/^[\s#*-]+/, '').trim()).filter(Boolean); return l.find(x => /^(next|ต่อไป|ถัดไป)/i.test(x)) ?? l[0] ?? ''; }; // where it was left, if it says so

// onLink(entry) goes to the map to change the topics a file is about
export function createContextPage(root, { onLink }) {
  let data = { ok: false, handoff: {}, now: [], list: [] }, id = HAND, shown = '', listed = ''; const wait = new Map(); // a box being typed in -> its timer
  root.innerHTML = '<nav class="kxl" aria-label="Context"></nav><div class="kxe"></div>'; const nav = root.querySelector('.kxl'), pane = root.querySelector('.kxe');
  const ago = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }), of = k => data.list.find(x => x.key === k);
  async function save(b) {
    clearTimeout(wait.get(b)); wait.delete(b); const s = b.dataset.s, said = pane.querySelector('.nsaved');
    try { await (s ? bb.setHandoff({ [s]: b.value }) : bb.setNotes(b.dataset.key, b.value)); if (said && pane.contains(b)) said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
  }
  const flush = () => Promise.all([...wait.keys()].map(save));
  pane.addEventListener('input', e => { const b = e.target; if (!b.matches('textarea')) return; pane.querySelector('.nsaved').textContent = ''; clearTimeout(wait.get(b)); wait.set(b, setTimeout(() => save(b), 500)); });
  const by = x => x.at && (x.text || x.working || x.decided || x.next || x.rest) ? `<p class="kxb"><span>Last written by</span> <span class="${x.by === 'You' ? '' : 'pt'}">${esc(x.by || 'AI')}</span><span class="pt">, ${ago(x.at)}</span></p>` : '<p class="kxb">Nobody has written here yet</p>';
  function paint() {
    if (id !== HAND && !of(id)) id = HAND; const x = of(id), h = data.handoff;
    const row = (k, name, own, sub) => `<button type="button" class="kxi${k === id ? ' on' : ''}" data-k="${esc(k)}"><span class="${own ? '' : 'pt'}">${esc(name)}</span><small class="pt">${esc(sub) || '…'}</small></button>`;
    const rows = `<h2>Everything</h2>${row(HAND, 'HANDOFF.md', false, h.next || h.working)}` + GROUPS.map(([n, k]) => { const l = data.list.filter(x => k.includes(x.kind)); return l.length ? `<h2>${n}</h2>${l.map(x => row(x.key, OWN[x.kind] ?? (x.name || 'No name'), OWN[x.kind] || !x.name, gist(x.text))).join('')}` : ''; }).join(''); if (rows !== listed) nav.innerHTML = listed = rows; // a list that is redrawn under the pointer loses the click
    const end = '<div class="rbar"><span class="grow"></span><span class="nsaved" aria-live="polite"></span></div>', isFile = x && ['pdf', 'design', 'file'].includes(x.kind);
    const html = !x ? `<h1>Handoff</h1><p class="kxw">The same page for every AI model, in every chat here. They read it before they answer and update it when the work moves.</p>${by(h)}<div class="kxg"><div>${handFields(h)}${end}</div>
        <div class="kxn"><h2>Right now</h2><p class="bsub">From your Calendar, Exercises and map. Every chat gets this too.</p><ul class="pt">${data.now.map(l => `<li>${esc(l)}</li>`).join('')}</ul>${h.rest ? `<h2>Also in the file</h2><p class="pt kxo">${esc(h.rest)}</p>` : ''}</div></div>`
      : `<h1${OWN[x.kind] || !x.name ? '' : ' class="pt"'}>${esc(OWN[x.kind] ?? (x.name || 'No name'))}</h1><p class="kxw">What the next AI model needs to know to go on with this.</p>${by(x)}${isFile && data.ok ? `<p class="kxr"><span>Topics:</span> ${x.topics.length ? `<span class="pt">${x.topics.map(esc).join(', ')}</span>` : '<span>none yet</span>'} <button type="button" class="link" data-link>Change on the map</button></p>` : ''}
        <div class="fld"><label for="cxText">Context</label><p>What it is, what is done and what comes next.</p><textarea id="cxText" data-key="${esc(x.key)}" rows="10" maxlength="${MAX}" spellcheck="false" placeholder="What it is:&#10;Done:&#10;Next:">${esc(x.text)}</textarea></div>${end}`;
    if (html !== shown && !wait.size && !(pane.contains(document.activeElement) && document.activeElement.matches('textarea'))) { shown = html; pane.innerHTML = html; } // what you are typing is never replaced
  }
  async function pick(k) { await flush(); document.activeElement?.blur?.(); id = k; paint(); }
  root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) return pick(b.dataset.k); if (e.target.closest('[data-link]')) onLink(of(id)); });
  return { set(d) { data = d; paint(); }, pick, flush };
}
