// One chat per PDF tab, like the VS Code Claude panel: your messages as bubbles on the right, replies as markdown,
// the AI's tool steps folded into one "N steps" line, model + effort pickers, Send that turns into Stop.
import { md } from './md.js';
import { dropdown, icon } from './ui.js';

const EFFORTS = ['low', 'medium', 'high'];
// the AI picker: one list of "engine:model" for every engine that can run here (app.js fills it from bb.ai())
let AI = [['claude:sonnet', 'Claude Code · Sonnet']];
const all = new Set();
export const setEngines = list => { AI = list; all.forEach(c => c.fill()); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NICE = { doc_info: 'Looked at the document', page_text: 'Read page', page_image: 'Looked at page', write_line: 'Wrote on page', edit_line: 'Changed a line', delete_line: 'Removed a line' };
const stepText = (name, a = {}) => {
  const n = name.replace(/^(mcp__doc__|bb_)/, ''), base = NICE[n] || n;
  return a.page ? `${base} ${a.page}${a.text ? ': ' + String(a.text).slice(0, 40) : ''}` : base;
};

// send(text, { engine, model, effort }) starts a turn; stop() ends it. pick(cid) / fresh() switch chats from the history list;
// settings() opens the AI settings.
// Returns { el, add(item), load(items), setHist(chats, cid) }. add() takes parse.js items plus { kind: 'you', text }.
const HINT = '<p class="hint">Tell Claude what to write, e.g. "Answer questions 1 to 5 on page 2 in Thai."</p>';
const when = at => new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function createChat(parent, { send, stop, pick: pickChat, fresh, settings }) {
  const el = document.createElement('div');
  el.style.cssText = 'display:flex;flex-direction:column;min-height:0;flex:1';
  const pick = (id, list, key, def) => `<select data-k="${key}" aria-label="${id}">${list.map(([v, t]) => `<option value="${v}"${(localStorage.getItem(key) || def) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="chead"><select data-k="hist" aria-label="Chat history"></select><button class="btn" data-a="new" title="Start a new chat">${icon('plus')}New chat</button><button class="btn sq" data-a="ai" title="AI settings: engines and API keys" aria-label="AI settings">${icon('gear')}</button></div>
    <div class="log">${HINT}</div>
    <div class="box"><textarea rows="2" placeholder="Message Claude…" aria-label="Message"></textarea>
    <div class="row"><select data-k="bb-ai" aria-label="AI and model"></select>${pick('Effort', EFFORTS.map(e => [e, e[0].toUpperCase() + e.slice(1)]), 'bb-effort', 'medium')}<span class="grow"></span><button class="btn primary send" title="Send (Enter)">${icon('send')}Send</button></div></div>`;
  parent.append(el);
  const log = el.querySelector('.log'), ta = el.querySelector('textarea'), btn = el.querySelector('.send');
  const hist = el.querySelector('[data-k="hist"]'), newBtn = el.querySelector('[data-a="new"]');
  dropdown(hist, 'clock');
  hist.onchange = () => pickChat(hist.value);
  newBtn.onclick = () => fresh();
  el.querySelector('[data-a="ai"]').onclick = () => settings();
  const aiSel = el.querySelector('[data-k="bb-ai"]'); dropdown(aiSel, 'chip');
  const fill = () => { // effort is a Claude Code setting only
    aiSel.innerHTML = AI.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
    aiSel.value = localStorage.getItem('bb-ai'); if (!aiSel.value && AI.length) aiSel.value = AI[0][0];
    aiSel.dd.paint(); effortBtn().hidden = !aiSel.value.startsWith('claude:');
  };
  const effortBtn = () => el.querySelector('[data-k="bb-effort"]').nextElementSibling;
  all.add({ fill }); dropdown(el.querySelector('[data-k="bb-effort"]'), 'gauge');
  let busy = false, block = null, steps = null; // block = the reply being written; steps = the open steps group

  const scroll = () => { log.scrollTop = log.scrollHeight; };
  const put = (cls, html) => { log.querySelector('.hint')?.remove(); const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.append(d); scroll(); return d; };
  const setBusy = b => {
    busy = b; btn.innerHTML = b ? `${icon('stop')}Stop` : `${icon('send')}Send`; btn.className = b ? 'btn danger solid send' : 'btn primary send'; btn.title = b ? 'Stop Claude' : 'Send (Enter)';
    log.querySelector('.busy')?.remove();
    newBtn.disabled = hist.nextElementSibling.disabled = b; // one chat at a time while Claude works
    if (b) put('busy', 'Working…'); else ta.focus();
  };
  const keepBusyLast = () => { const w = log.querySelector('.busy'); if (w) { log.append(w); scroll(); } };

  function go() {
    if (busy) return stop();
    const text = ta.value.trim(); if (!text) return;
    ta.value = '';
    if (!aiSel.value) { put('err', icon('alert') + '<span>No AI is set up yet: open AI settings (the gear above).</span>'); return; }
    const [engine, ...m] = aiSel.value.split(':');
    send(text, { engine, model: m.join(':'), effort: el.querySelector('[data-k="bb-effort"]').value });
    add({ kind: 'you', text }); setBusy(true);
  }
  btn.onclick = go;
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
  el.querySelectorAll('.row select').forEach(s => s.onchange = () => { localStorage.setItem(s.dataset.k, s.value); if (s === aiSel) effortBtn().hidden = !s.value.startsWith('claude:'); });
  fill();

  function add(it) {
    if (it.kind === 'you') { put('you', esc(it.text)); block = steps = null; }
    else if (it.kind === 'text') {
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
  const load = items => { log.innerHTML = HINT; block = steps = null; items.forEach(add); scroll(); };
  const setHist = (chats, cid) => {
    hist.innerHTML = (cid ? '' : '<option value="">New chat</option>') + chats.slice().reverse()
      .map(c => `<option value="${esc(c.cid)}">${esc(c.title)} · ${when(c.at)}</option>`).join('');
    hist.value = cid || ''; hist.dd.paint();
  };
  return { el, add, load, setHist };
}
