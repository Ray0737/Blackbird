// The AI's notes. What it knows about you is in Settings (createNotes); how far each file, chat and module is, is in the Brain (createProgress).
// Yours to change; saved as you type.
import { icon, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MAX = 4000, why = e => toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);

// boxes that save half a second after you stop typing. key(box) = whose notes it holds; said(box) = where "Saved" goes
function saver(root, key, said) {
  const wait = new Map(); // textarea -> its timer
  const save = async b => { if (!wait.has(b)) return; clearTimeout(wait.get(b)); wait.delete(b); try { await bb.setNotes(key(b), b.value); said(b).textContent = 'Saved'; } catch (e) { why(e); } };
  const later = b => { said(b).textContent = ''; clearTimeout(wait.get(b)); wait.set(b, setTimeout(() => save(b), 500)); };
  root.addEventListener('input', e => { if (e.target.matches('textarea')) later(e.target); });
  return { later, busy: b => wait.has(b), flush: () => Promise.all([...wait.keys()].map(save)) };
}

// root = the section in Settings
export function createNotes(root) {
  const box = root.querySelector('textarea'), s = saver(root, () => 'about', () => root.querySelector('.nsaved')), d = root.closest('dialog'); box.maxLength = MAX;
  const load = async () => { const { about } = await bb.notes(); if (!s.busy(box)) box.value = about; }; // what you are typing is never replaced
  root.addEventListener('click', e => { if (e.target.closest('[data-clear]')) { box.value = ''; s.later(box); } });
  bb.onNotes(() => { if (d.open) load(); }); d.addEventListener('close', s.flush);
  return { async show() { await s.flush(); root.querySelector('.nsaved').textContent = ''; await load(); } };
}

// root = a section in the Brain; nameOf(key) = the name of notes that belong to no file, or nothing
export function createProgress(root, nameOf) {
  root.innerHTML = '<h2>Progress notes</h2><p class="bsub">What the AI wrote down for each file, chat and module: what is done, what was decided and what comes next. You can change anything.</p><div class="pns"></div>';
  const rows = root.querySelector('.pns'), s = saver(rows, b => b.dataset.key, b => b.parentElement.querySelector('.nsaved')); let on = false, turn = 0;
  const ago = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
  const gist = t => { const l = t.split('\n').map(x => x.replace(/^[\s#*-]+/, '').trim()).filter(Boolean); return l.find(x => /^(next|ต่อไป|ถัดไป)\b/i.test(x)) ?? l[0] ?? ''; }; // where you left off, if it says so
  async function load() {
    const n = ++turn, list = await bb.noteList(); if (n !== turn || rows.contains(document.activeElement) && document.activeElement.matches('textarea')) return; // you are typing in one: leave them
    await s.flush(); const open = new Set([...rows.querySelectorAll('details[open]')].map(d => d.dataset.key));
    rows.innerHTML = list.map(x => { const own = nameOf(x.key); return `<details class="pn1" data-key="${esc(x.key)}"${open.has(x.key) ? ' open' : ''}><summary>${icon('next')}<span class="pname${own?.own ? '' : ' pt'}">${esc(own?.name ?? (x.name || 'No name'))}</span><small class="pt">${esc(gist(x.text))}</small><span class="pl">${ago(x.at)}</span></summary>
      <textarea data-key="${esc(x.key)}" rows="4" maxlength="${MAX}" spellcheck="false" aria-label="Progress notes">${esc(x.text)}</textarea><div class="rbar"><button type="button" class="link" data-clear>Clear</button><span class="grow"></span><span class="nsaved" aria-live="polite"></span></div></details>`; }).join('') || '<p class="bsub">Nothing noted yet. The AI adds notes here as you work.</p>';
  }
  rows.addEventListener('click', e => { if (!e.target.closest('[data-clear]')) return; const b = e.target.closest('details').querySelector('textarea'); b.value = ''; s.later(b); });
  bb.onNotes(() => { if (on) load(); });
  return { show(v) { if (v) load(); else if (on) s.flush(); on = v; }, flush: s.flush };
}
