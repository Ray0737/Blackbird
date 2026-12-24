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
const NICE = { doc_info: 'Looked at the document', page_text: 'Read page', page_image: 'Looked at page', write_line: 'Wrote on page', edit_line: 'Changed a line', delete_line: 'Removed a line', draw: 'Drew on page' };
const stepText = (name, a = {}) => {
  const n = name.replace(/^(mcp__doc__|bb_)/, ''), base = NICE[n] || n;
  return a.page ? `${base} ${a.page}${a.text ? ': ' + String(a.text).slice(0, 40) : ''}` : base;
};

// send(text, { engine, model, effort }) starts a turn; stop() ends it. pick(cid) / fresh() switch chats from the history list;
// settings() opens the AI settings.
// Returns { el, add(item), load(items), setHist(chats, cid) }. add() takes parse.js items plus { kind: 'you', text }.
const HINT = '<p class="hint">Tell Claude what to write, e.g. "Answer questions 1 to 5 on page 2 in Thai."</p>';
// how long ago, short like the Claude Code history: now, 5m, 3h, 6d, then the date
const ago = at => { const m = (Date.now() - at) / 60000; return m < 1 ? 'now' : m < 60 ? Math.floor(m) + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : m < 43200 ? Math.floor(m / 1440) + 'd' : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
export function createChat(parent, { send, stop, pick: pickChat, fresh, settings }) {
  const el = document.createElement('div');
  el.style.cssText = 'display:flex;flex-direction:column;min-height:0;flex:1';
  const pick = (id, list, key, def) => `<select data-k="${key}" aria-label="${id}">${list.map(([v, t]) => `<option value="${v}"${(localStorage.getItem(key) || def) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="chead"><b class="ctitle">New chat</b><button class="btn ghost sq" data-a="hist" title="Chat history" aria-label="Chat history" aria-expanded="false">${icon('clock')}</button><button class="btn ghost sq" data-a="new" title="New chat" aria-label="New chat">${icon('plus')}</button><button class="btn ghost sq" data-a="ai" title="AI settings: engines and API keys" aria-label="AI settings">${icon('gear')}</button>
    <div class="hpop" hidden><div class="hsearch">${icon('search')}<input type="search" placeholder="Search chats…" aria-label="Search chats" spellcheck="false"></div><div class="hlist" role="listbox" aria-label="Chats"></div></div></div>
    <div class="log">${HINT}</div>
    <div class="box"><textarea rows="2" placeholder="Message Claude…" aria-label="Message"></textarea>
    <div class="row"><select data-k="bb-ai" aria-label="AI and model"></select>${pick('Effort', EFFORTS.map(e => [e, e[0].toUpperCase() + e.slice(1)]), 'bb-effort', 'medium')}<span class="grow"></span><button class="btn primary send" title="Send (Enter)">${icon('send')}Send</button></div></div>`;
  parent.append(el);
  const log = el.querySelector('.log'), ta = el.querySelector('textarea'), btn = el.querySelector('.send');
  const histBtn = el.querySelector('[data-a="hist"]'), newBtn = el.querySelector('[data-a="new"]'), pop = el.querySelector('.hpop'), hq = pop.querySelector('input');
  let chats = [], cur = null;
  // history popup: search box over the chats, newest first; closes on a pick, a click elsewhere or Esc
  const paintHist = () => {
    const q = hq.value.trim().toLowerCase(), list = chats.slice().reverse().filter(c => !q || c.title.toLowerCase().includes(q));
    pop.querySelector('.hlist').innerHTML = list.map(c => `<button role="option" data-cid="${esc(c.cid)}" aria-selected="${c.cid === cur}"><span>${esc(c.title)}</span><small>${ago(c.at)}</small></button>`).join('') || `<p class="none">${chats.length ? 'No chat matches' : 'No chats yet'}</p>`;
  };
  const openHist = on => { pop.hidden = !on; histBtn.setAttribute('aria-expanded', on); if (on) { hq.value = ''; paintHist(); hq.focus(); } };
  histBtn.onclick = e => { e.stopPropagation(); openHist(pop.hidden); };
  pop.onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-cid]'); if (b) { openHist(false); pickChat(b.dataset.cid); } };
  hq.oninput = paintHist;
  pop.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); openHist(false); histBtn.focus(); } };
  addEventListener('click', () => { if (!pop.hidden) openHist(false); });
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
    newBtn.disabled = histBtn.disabled = b; if (b) openHist(false); // one chat at a time while Claude works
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
  const setHist = (list, cid) => {
    chats = list; cur = cid;
    const t = el.querySelector('.ctitle'); t.textContent = chats.find(c => c.cid === cid)?.title || 'New chat'; t.title = t.textContent;
    if (!pop.hidden) paintHist();
  };
  return { el, add, load, setHist };
}
