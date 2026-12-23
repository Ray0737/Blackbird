// One chat per PDF tab, like the VS Code Claude panel: your messages as bubbles on the right, replies as markdown,
// the AI's tool steps folded into one "N steps" line, model + effort pickers, Send that turns into Stop.
import { md } from './md.js';
import { dropdown, icon } from './ui.js';

const MODELS = [['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']], EFFORTS = ['low', 'medium', 'high'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NICE = { doc_info: 'Looked at the document', page_text: 'Read page', page_image: 'Looked at page', write_line: 'Wrote on page', edit_line: 'Changed a line', delete_line: 'Removed a line' };
const stepText = (name, a = {}) => {
  const n = name.replace(/^mcp__doc__/, ''), base = NICE[n] || n;
  return a.page ? `${base} ${a.page}${a.text ? ': ' + String(a.text).slice(0, 40) : ''}` : base;
};

// send(text, { model, effort }) starts a turn; stop() ends it. Returns { el, add(item) } — add() takes parse.js items.
export function createChat(parent, { send, stop }) {
  const el = document.createElement('div');
  el.style.cssText = 'display:flex;flex-direction:column;min-height:0;flex:1';
  const pick = (id, list, key, def) => `<select data-k="${key}" aria-label="${id}">${list.map(([v, t]) => `<option value="${v}"${(localStorage.getItem(key) || def) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="log"><p class="hint">Tell Claude what to write, e.g. "Answer questions 1 to 5 on page 2 in Thai."</p></div>
    <div class="box"><textarea rows="2" placeholder="Message Claude…" aria-label="Message"></textarea>
    <div class="row">${pick('Model', MODELS, 'bb-model', 'sonnet')}${pick('Effort', EFFORTS.map(e => [e, e[0].toUpperCase() + e.slice(1)]), 'bb-effort', 'medium')}<span class="grow"></span><button class="btn primary send" title="Send (Enter)">${icon('send')}Send</button></div></div>`;
  parent.append(el);
  const log = el.querySelector('.log'), ta = el.querySelector('textarea'), btn = el.querySelector('.send');
  dropdown(el.querySelector('[data-k="bb-model"]'), 'chip'); dropdown(el.querySelector('[data-k="bb-effort"]'), 'gauge');
  let busy = false, block = null, steps = null; // block = the reply being written; steps = the open steps group

  const scroll = () => { log.scrollTop = log.scrollHeight; };
  const put = (cls, html) => { log.querySelector('.hint')?.remove(); const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.append(d); scroll(); return d; };
  const setBusy = b => {
    busy = b; btn.innerHTML = b ? `${icon('stop')}Stop` : `${icon('send')}Send`; btn.className = b ? 'btn danger solid send' : 'btn primary send'; btn.title = b ? 'Stop Claude' : 'Send (Enter)';
    log.querySelector('.busy')?.remove();
    if (b) put('busy', 'Working…'); else ta.focus();
  };
  const keepBusyLast = () => { const w = log.querySelector('.busy'); if (w) { log.append(w); scroll(); } };

  function go() {
    if (busy) return stop();
    const text = ta.value.trim(); if (!text) return;
    ta.value = ''; block = steps = null;
    put('you', esc(text)); setBusy(true);
    send(text, { model: el.querySelector('[data-k="bb-model"]').value, effort: el.querySelector('[data-k="bb-effort"]').value });
  }
  btn.onclick = go;
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
  el.querySelectorAll('select').forEach(s => s.onchange = () => localStorage.setItem(s.dataset.k, s.value));

  function add(it) {
    if (it.kind === 'text') {
      if (!block) { block = put('ai', ''); block.src = ''; steps = null; }
      block.src += (block.src ? '\n\n' : '') + it.text; block.innerHTML = md(block.src);
    } else if (it.kind === 'tool') {
      if (!steps) { steps = put('steps', '<details><summary></summary><ul></ul></details>'); steps.n = 0; block = null; }
      steps.querySelector('ul').insertAdjacentHTML('beforeend', `<li data-id="${esc(it.id)}">${icon('check')}${esc(stepText(it.name, it.input))}</li>`);
      steps.querySelector('summary').innerHTML = `${icon('next')}${++steps.n} step${steps.n > 1 ? 's' : ''}`;
    } else if (it.kind === 'toolResult' && !it.ok) {
      const li = log.querySelector(`li[data-id="${CSS.escape(it.id)}"]`);
      if (li) { li.classList.add('bad'); li.querySelector('use')?.setAttribute('href', '#i-x'); }
    } else if (it.kind === 'done') {
      if (!it.ok) put('err', icon('alert') + `<span>${esc(it.error || 'Something went wrong.')}</span>`);
      setBusy(false); block = steps = null; return;
    }
    keepBusyLast();
  }
  return { el, add };
}
