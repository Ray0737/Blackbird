// The AI's notes, in Settings: one for every chat, and one for each PDF, design and kind of chat. Yours to change; saved as you type.
import { dropdown, toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// root = the section in Settings; names = the notes that belong to no file: { key: name }
export function createNotes(root, names) {
  const sel = root.querySelector('select'), said = root.querySelector('.nsaved'), box = k => root.querySelector(`[data-k="${k}"]`), wait = new Map(); dropdown(sel);
  let key = null, max = 4000, turn = 0;
  const save = async k => { const w = wait.get(k); if (!w) return; clearTimeout(w.t); wait.delete(k); try { await bb.setNotes(w.key, box(k).value); said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); } };
  const flush = () => Promise.all([...wait.keys()].map(save));
  const later = k => { said.textContent = ''; clearTimeout(wait.get(k)?.t); wait.set(k, { key: k === 'about' ? 'about' : key, t: setTimeout(() => save(k), 500) }); };
  async function load() { const n = ++turn, o = await bb.notes(key); if (n !== turn) return; max = o.max; for (const k of ['about', 'here']) { box(k).maxLength = max; if (!wait.has(k)) box(k).value = o[k]; } } // what you are typing is never replaced
  root.addEventListener('input', e => { if (e.target.dataset.k) later(e.target.dataset.k); });
  root.addEventListener('click', e => { const k = e.target.closest('[data-clear]')?.dataset.clear; if (k) { box(k).value = ''; later(k); } });
  sel.addEventListener('change', async () => { const to = sel.value; await flush(); key = to; said.textContent = ''; await load(); });
  bb.onNotes(() => { if (root.closest('dialog').open) load(); });
  root.closest('dialog').addEventListener('close', flush);
  // now = what is open in the app, listed first even when it has no notes yet: { key, name }
  return { async show(now) {
    await flush(); key = now.key; said.textContent = '';
    const list = [now, ...(await bb.noteList()).filter(n => n.key !== now.key).map(n => ({ key: n.key, name: names[n.key] ?? (n.name || 'No name') }))];
    sel.innerHTML = list.map(n => `<option value="${esc(n.key)}">${esc(n.name)}</option>`).join(''); sel.value = key; sel.dd.paint(); await load();
  } };
}
