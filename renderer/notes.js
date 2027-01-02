// What the AI knows about you, in Settings. What it knows about each file is in the Brain (context.js). Yours to change; saved as you type.
import { toast } from './ui.js';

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
