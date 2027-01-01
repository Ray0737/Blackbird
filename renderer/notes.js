// The AI's notes, in a popup: one for every chat, one for the document, design or kind of chat you are in. Yours to change; saved as you type.
import { toast } from './ui.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let now = null; // the open popup's { key, load }
bb.onNotes(key => { if (now) now.load(key); });

// name = what the second note is about, e.g. This PDF
export async function openNotes(key, name) {
  if (now) return; const d = document.createElement('dialog'); d.className = 'pop notespop'; d.setAttribute('aria-label', 'Notes');
  const part = (k, t, p, hint) => `<div class="nh"><h2>${t}</h2><button type="button" class="link" data-clear="${k}">Clear</button></div><p>${p}</p><textarea data-k="${k}" rows="7" aria-label="${t}" spellcheck="false" placeholder="${hint}"></textarea>`;
  d.innerHTML = `<form method="dialog"><h1>Notes</h1><p class="lead">What the AI keeps in mind. It updates them as you work, and you can change anything.</p>
    ${part('about', 'About you', 'Read in every chat: how you like things, and your weak topics from quizzes.', 'Nothing noted yet')}${part('here', esc(name), 'Like a handoff: what is done, what was decided and what comes next.', 'Nothing noted yet')}
    <div class="row end"><span class="nsaved" aria-live="polite"></span><span class="grow"></span><button class="btn primary" value="">Done</button></div></form>`;
  const box = k => d.querySelector(`[data-k="${k}"]`), wait = new Map(), said = d.querySelector('.nsaved');
  const save = async k => { if (!wait.has(k)) return; clearTimeout(wait.get(k)); wait.delete(k); try { await bb.setNotes(k === 'about' ? 'about' : key, box(k).value); said.textContent = 'Saved'; } catch (e) { toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); } };
  const later = k => { said.textContent = ''; clearTimeout(wait.get(k)); wait.set(k, setTimeout(() => save(k), 500)); };
  const load = async () => { const n = await bb.notes(key); for (const k of ['about', 'here']) { box(k).maxLength = n.max; if (!wait.has(k)) box(k).value = n[k]; } }; // what you are typing is never replaced
  now = { key, load }; await load(); document.body.append(d); d.showModal(); d.querySelector('.btn.primary').focus();
  d.oninput = e => { if (e.target.dataset.k) later(e.target.dataset.k); };
  d.onclick = e => { const k = e.target.closest('[data-clear]')?.dataset.clear; if (k) { box(k).value = ''; later(k); } };
  d.addEventListener('close', async () => { now = null; await Promise.all([...wait.keys()].map(save)); d.remove(); }, { once: true });
}
