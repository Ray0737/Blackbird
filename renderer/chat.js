// One chat on screen, like the VS Code Claude panel: your messages as bubbles on the right, replies as markdown,
// the AI's tool steps folded into one "N steps" line, model + effort pickers, Send that turns into Stop.
import { createBird } from './bird.js';
import { md } from './md.js';
import { dropdown, icon, toast } from './ui.js';

const EFFORTS = ['low', 'medium', 'high'];
// the AI picker: one list of "engine:model" for every engine that can run here (app.js fills it from bb.ai())
let AI = [['claude:sonnet', 'Claude Code · Sonnet']];
const all = new Set();
export const aiNow = () => { const v = localStorage.getItem('bb-ai'), s = AI.some(a => a[0] === v) ? v : AI[0]?.[0] ?? '', i = s.indexOf(':'); return { engine: s.slice(0, i), model: s.slice(i + 1) }; }; // the one that is picked
// what the AI may open without asking; main keeps to it (src/reach.js), and every chat shows the same
const PERMIT = [['auto', 'Auto', 'Opens websites by itself, asks for folders'], ['remember', 'Remember', 'Asks once and keeps your answer'], ['ask', 'Ask', 'Asks again after a restart']];
export const permitNow = () => { const v = localStorage.getItem('bb-permit'); return PERMIT.some(p => p[0] === v) ? v : 'auto'; };
export const setEngines = list => { AI = list; all.forEach(c => c.fill()); };
// the work folder, shown under every message box; onPlace('open' | 'close') changes it
let place = '', placeDo = () => {};
export const setPlace = (name, go) => { place = name || ''; if (go) placeDo = go; all.forEach(c => c.where()); };
// [button, what it says for you; '' = only close]
const WHERE = () => document.documentElement.lang === 'th'
  ? [['ใส่ปฏิทิน', 'ใส่แผนนี้ในปฏิทินของฉัน'], ['ใส่สมอง', 'ใส่แผนนี้ในสมอง (Brain) ของฉัน'], ['ใส่ทั้งสองที่', 'ใส่แผนนี้ทั้งในปฏิทินและในสมอง (Brain) ของฉัน'], ['ยังไม่ใส่', '']]
  : [['Add to Calendar', 'Add this plan to my calendar'], ['Add to Brain', 'Add this plan to my Brain'], ['Add to both', 'Add this plan to my calendar and my Brain'], ['Not now', '']];
// a quiz or a set of cards in the chat: exercises.js draws it, set(el, item)
let drawSet = () => {};
export const onSet = f => { drawSet = f; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NICE = { doc_info: 'Looked at the document', page_text: 'Read page', page_image: 'Looked at page', see_page: 'Looked at page', new_design: 'Started a design', use_file: 'Switched to', write_line: 'Wrote on page', edit_line: 'Changed a line', delete_line: 'Removed a line', draw: 'Drew on page',
  exercises: 'Looked at your exercises', past_chats: 'Looked at your past chats', list_plans: 'Looked at your plans', add_plan: 'Added a plan', add_study_plan: 'Added a study plan', edit_plan: 'Changed a plan', delete_plan: 'Deleted a plan',
  design_info: 'Looked at the design', add_page: 'Added page', edit_page: 'Changed page', delete_page: 'Removed page', move_page: 'Moved page', set_design: 'Changed the design',
  list_images: 'Looked for images', see_image: 'Looked at an image', find_files: 'Looked for files', read_file: 'Read a file', list_folder: 'Looked in a folder', open_page: 'Opened a web page', export_design: 'Saved the files',
  make_quiz: 'Made a quiz', make_cards: 'Made flashcards', save_notes: 'Updated its notes', read_context: 'Read the context',
  brain_info: 'Looked at your Brain', read_topic: 'Read the lesson', write_lesson: 'Wrote the lesson', add_topics: 'Added topics', add_to_brain: 'Added topics', edit_brain: 'Changed your Brain', suggest_links: 'Suggested related topics' };
const stepText = (name, a = {}) => {
  const n = name.replace(/^(mcp__doc__|bb_)/, ''), base = NICE[n] || n;
  if (['new_design', 'use_file'].includes(n) && a.name) return `${base}: ${String(a.name).slice(0, 40)}`;
  if (['add_plan', 'make_quiz', 'make_cards'].includes(n) && a.title) return `${base}: ${String(a.title).slice(0, 40)}`;
  const on = n === 'open_page' ? String(a.url ?? '').replace(/^https?:\/\/(www\.)?/, '') : ['read_file', 'list_folder'].includes(n) ? String(a.path ?? '').split(/[\\/]/).filter(Boolean).pop() : ''; if (on) return `${base}: ${on.slice(0, 60)}`;
  return a.page ? `${base} ${a.page}${a.text ? ': ' + String(a.text).slice(0, 40) : ''}` : base;
};

// a picture for the AI: at most 1568 px on its long side (more is not read better) as JPEG, and a small one for the chat's log
const MAX_PICS = 5, isPic = f => f.type.startsWith('image/');
const jpeg = (im, side, q) => {
  const k = Math.min(1, side / Math.max(im.width, im.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(im.width * k)), height: Math.max(1, Math.round(im.height * k)) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q);
};
const picsHTML = (list, del) => list?.length ? `<div class="pics">${list.map((p, i) => `<span class="pic"><img src="${esc(p)}" alt="Picture ${i + 1}">${del ? `<button type="button" data-pic="${i}" title="Remove picture" aria-label="Remove picture ${i + 1}">${icon('x')}</button>` : ''}</span>`).join('')}</div>` : '';

// send(text, { engine, model, effort, images, pics }) starts a turn (images = base64 JPEGs for the AI, pics = small ones to keep in the log); stop() ends it. pick(cid) / fresh() switch chats from the history list;
// settings() opens the AI settings.
// more() lists what the + button offers: [[label, run(the + button)], ...]. loose = other chats can be opened while this one is being answered.
// home = the start page this chat is while it is empty and has the window to itself: { title, ask, note: [words, or [link, run(the link)], ...] under the box, chips: [[icon, label, run()], ...], menu: the chips go in one dropdown with this name, next to the folder }.
// next() lists what to press after an explanation: [[label, message], ...].
// Returns { el, add(item), load(items), setHist(chats, cid), say(text, pics) }. add() takes parse.js items plus { kind: 'you', text }.
// how long ago, short like the Claude Code history: now, 5m, 3h, 6d, then the date
const ago = at => { const m = (Date.now() - at) / 60000; return m < 1 ? 'now' : m < 60 ? Math.floor(m) + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : m < 43200 ? Math.floor(m / 1440) + 'd' : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
// an engine's error -> [plain words, fix]: fix 'settings' opens AI settings, 'retry' sends the last message again
export function friendly(e = '') {
  e = String(e || 'Something went wrong.');
  const R = [
    [/^Stopped\.$/, 'Stopped.', ''],
    [/Could not reach/, 'Blackbird cannot reach your AI server. Check that it is running and that the address in AI settings is right.', 'settings'],
    [/API error 40[13]|invalid.*(api[ -]?key|x-api-key)|valid API key|authentication/i, 'Your API key was refused. Check it in AI settings.', 'settings'],
    [/\(daily limit\)/, 'This model\'s limit for today is used up. Pick another model, or try again tomorrow.', 'retry'],
    [/API error 429|rate.?limit|quota|credit/i, 'Too many requests, or the account is out of credit. Wait a minute and try again.', 'retry'],
    [/API error 5\d\d|overloaded/i, 'The AI service is busy right now. Try again in a moment.', 'retry'],
    [/API error 404|model.*not.*found/i, 'That model was not found. Pick another one, or check the model names in AI settings.', 'settings'],
    [/not installed|Could not start|API key in AI settings|Pick an OpenCode model/, e, 'settings'],
    [/gave no answer|stopped: |still working/, e, 'retry'],
  ];
  for (const [re, msg, fix] of R) if (re.test(e)) return [msg, fix];
  return [e, 'retry'];
}
export function createChat(parent, { send, stop, pick: pickChat, fresh, settings, hint, more = () => [], home, next, loose }) {
  const HINT = `<p class="hint">${esc(hint ?? '')}</p>`; // what to ask, shown in an empty chat
  const el = document.createElement('div');
  const pick = (id, list, key, def) => `<select data-k="${key}" aria-label="${id}">${list.map(([v, t, about = '']) => `<option value="${v}" data-about="${about}"${(localStorage.getItem(key) || def) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="chead"><b class="ctitle">New chat</b><button class="btn ghost sq" data-a="hist" title="Chat history" aria-label="Chat history" aria-expanded="false">${icon('clock')}</button><button class="btn ghost sq" data-a="new" title="New chat" aria-label="New chat">${icon('plus')}</button><button class="btn ghost sq" data-a="ai" title="AI settings: engines and API keys" aria-label="AI settings">${icon('gear')}</button>
    <div class="hpop" hidden><div class="hsearch">${icon('search')}<input type="search" placeholder="Search chats…" aria-label="Search chats" spellcheck="false"></div><div class="hlist" role="listbox" aria-label="Chats"></div></div></div>
    <div class="log">${HINT}</div>
    ${home ? `<h1 class="ask">${esc(home.title)}</h1>` : ''}<div class="box"><div class="csel" hidden></div><div class="tray"></div><textarea rows="2" placeholder="Message Claude…" aria-label="Message"></textarea>
    <div class="row"><select class="more" aria-label="Add"></select><button type="button" class="btn ghost sq bhist" title="Chat history" aria-label="Chat history" aria-expanded="false">${icon('clock')}</button><span class="grow"></span><button class="btn primary sq send" title="Send (Enter)">${icon('send')}</button></div></div>
    <div class="under"><select class="place" aria-label="Folder"></select>${home?.menu ? `<select class="begin" aria-label="${esc(home.menu)}"></select>` : ''}<span class="grow"></span><select data-k="bb-ai" aria-label="AI and model"></select>${pick('Effort', EFFORTS.map(e => [e, e[0].toUpperCase() + e.slice(1)]), 'bb-effort', 'medium')}${pick('Permission', PERMIT, 'bb-permit', 'auto')}</div>${home && !home.menu ? `<div class="chips">${(home.chips ?? []).map(([ico, t], i) => `<button type="button" class="btn ghost" data-hc="${i}">${icon(ico)}${esc(t)}</button>`).join('')}</div>` : ''}${home?.note ? `<p class="hnote">${home.note.map((t, i) => typeof t === 'string' ? `<span>${esc(t)}</span>` : `<button type="button" class="link" data-hn="${i}">${esc(t[0])}</button>`).join(' ')}</p>` : ''}`;
  el.className = 'chatw'; parent.append(el);
  const log = el.querySelector('.log'), ta = el.querySelector('textarea'), btn = el.querySelector('.send');
  const histBtn = el.querySelector('[data-a="hist"]'), boxHist = el.querySelector('.bhist'), newBtn = el.querySelector('[data-a="new"]'), pop = el.querySelector('.hpop'), hq = pop.querySelector('input');
  let chats = [], cur = null;
  // history popup: search box over the chats, newest first; closes on a pick, a click elsewhere or Esc
  const paintHist = () => {
    const q = hq.value.trim().toLowerCase(), list = chats.slice().reverse().filter(c => !q || c.title.toLowerCase().includes(q));
    pop.querySelector('.hlist').innerHTML = list.map(c => `<button role="option" data-cid="${esc(c.cid)}" aria-selected="${c.cid === cur}"><span>${esc(c.title)}</span><small>${ago(c.at)}</small></button>`).join('') || `<p class="none">${chats.length ? 'No chat matches' : 'No chats yet'}</p>`;
  };
  let from = histBtn; // the button it was opened with: under the title, or over the message box
  const openHist = (on, by = from) => {
    from = by; pop.hidden = !on; for (const b of [histBtn, boxHist]) b.setAttribute('aria-expanded', on && b === by);
    if (on) { const up = by === boxHist; pop.classList.toggle('up', up); el.querySelector(up ? '.box' : '.chead').append(pop); hq.value = ''; paintHist(); hq.focus(); }
  };
  for (const b of [histBtn, boxHist]) b.onclick = e => { e.stopPropagation(); openHist(pop.hidden || from !== b, b); };
  pop.onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-cid]'); if (b) { openHist(false); pickChat(b.dataset.cid); } };
  hq.oninput = paintHist;
  pop.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); openHist(false); from.focus(); } };
  addEventListener('click', () => { if (!pop.hidden) openHist(false); });
  newBtn.onclick = () => fresh();
  el.querySelector('[data-a="ai"]').onclick = () => settings();
  const aiSel = el.querySelector('[data-k="bb-ai"]'); const effSel = el.querySelector('[data-k="bb-effort"]'), perSel = el.querySelector('[data-k="bb-permit"]'); dropdown(aiSel, '', [effSel, perSel]); // one button for all three
  // a dropdown used as a menu: picking runs something and the button keeps its face. After the menu's own focus, so what runs can take it
  const menu = (sel, ico, opts, run, name) => { // name = what the button says; it is not in the list
    const dd = dropdown(sel, ico), fill = () => { sel.innerHTML = (name ? `<option value="" hidden>${esc(name)}</option>` : '') + opts().map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''); sel.value = ''; dd.paint(); };
    sel.addEventListener('change', () => { const v = sel.value; setTimeout(() => { fill(); if (v) run(v); }); });
    for (const e of ['click', 'keydown']) sel.nextElementSibling.addEventListener(e, () => { if (sel.nextElementSibling.ariaExpanded !== 'true') fill(); }, true); // the list as it is now, before it opens
    fill(); return fill;
  };
  // pictures: pasted, dropped on the chat, or picked from +
  const tray = el.querySelector('.tray'); let pics = [];
  const paintPics = () => { tray.innerHTML = picsHTML(pics.map(p => p.small), true); };
  async function addPics(files) {
    for (const f of files) {
      if (pics.length >= MAX_PICS) { toast(`${MAX_PICS} pictures at a time`, 'warn'); break; }
      let im; try { im = await createImageBitmap(f); } catch { toast('That picture cannot be read', true); continue; }
      pics.push({ data: jpeg(im, 1568, 0.9).split(',')[1], small: jpeg(im, 240, 0.8) }); im.close();
    }
    paintPics(); ta.focus();
  }
  tray.onclick = e => { const b = e.target.closest('[data-pic]'); if (b) { pics.splice(+b.dataset.pic, 1); paintPics(); ta.focus(); } };
  const pickPics = () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true }); i.onchange = () => addPics(i.files); i.click(); };
  ta.addEventListener('paste', e => { const f = [...e.clipboardData.files].filter(isPic); if (f.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); addPics(f); } });
  el.addEventListener('drop', e => { const f = [...e.dataTransfer.files].filter(isPic); if (f.length) { e.preventDefault(); addPics(f); } }); // the window's own drop opens the PDFs
  const adds = () => [['Add a picture', pickPics], ...more()];
  menu(el.querySelector('.more'), 'plus', () => adds().map(([t], i) => [String(i), t]), i => adds()[i][1](el.querySelector('.more').nextElementSibling));
  if (home?.menu) menu(el.querySelector('.begin'), '', () => home.chips.map(([, t], i) => [String(i), t]), i => home.chips[i][2](), home.menu);
  const where = menu(el.querySelector('.place'), '', () => [['', place || 'No folder'], ['open', place ? 'Open another folder' : 'Open a folder'], ...(place ? [['close', 'Close folder']] : [])], v => placeDo(v));
  const fill = () => { // effort is a Claude Code setting only
    aiSel.innerHTML = AI.map(([v, t, group = '', name = t, about = '', from = '']) => `<option value="${esc(v)}" data-group="${esc(group)}" data-from="${esc(from)}" data-name="${esc(name)}" data-about="${esc(about)}">${esc(t)}</option>`).join('');
    aiSel.value = localStorage.getItem('bb-ai'); if (!aiSel.value && AI.length) aiSel.value = AI[0][0];
    effSel.disabled = !aiSel.value.startsWith('claude:'); aiSel.dd.paint();
  };
  all.add({ fill, where, permit: () => { perSel.value = permitNow(); aiSel.dd.paint(); } });
  // the mascot stands over the hint while the chat is empty: one bird per chat, put back each time the hint is
  const bird = document.createElement('button'); bird.type = 'button'; bird.className = 'bird'; bird.setAttribute('aria-label', 'Blackbird'); createBird(bird);
  const greet = () => log.querySelector('.hint')?.prepend(bird); greet();
  // the start page: a question over the box, and what you can begin with under it. style.css shows it only while .blank has the window to itself
  const blank = () => { if (!home) return; const b = !!log.querySelector('.hint'); el.classList.toggle('blank', b); ta.placeholder = b ? home.ask : 'Message Claude…'; };
  if (home) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'bird hbird' }); b.setAttribute('aria-label', 'Blackbird'); el.querySelector('.box').prepend(b); createBird(b);
    el.addEventListener('click', e => { const h = e.target.closest('[data-hn],[data-hc]'); if (h) 'hn' in h.dataset ? home.note[h.dataset.hn][1](h) : home.chips[h.dataset.hc][2](h); });
    blank();
  }
  let busy = false, block = null, steps = null, lastText = '', lastPics = []; // block = the reply being written; steps = the open steps group; lastText = for Try again

  const scroll = () => { log.scrollTop = log.scrollHeight; };
  const put = (cls, html) => { if (log.querySelector('.hint')) { log.querySelector('.hint').remove(); blank(); } const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.append(d); scroll(); return d; };
  const setBusy = b => {
    busy = b; btn.innerHTML = icon(b ? 'stop' : 'send'); btn.className = b ? 'btn danger solid sq send' : 'btn primary sq send'; btn.title = b ? 'Stop Claude' : 'Send (Enter)';
    log.querySelector('.busy')?.remove();
    if (!loose) { newBtn.disabled = histBtn.disabled = boxHist.disabled = b; if (b) openHist(false); } // one chat at a time while Claude works
    if (b) put('busy', 'Working…'); else if (el.offsetParent && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) ta.focus();
  };
  const keepBusyLast = () => { const w = log.querySelector('.busy'); if (w) { log.append(w); scroll(); } };

  function go() {
    if (busy) return stop();
    const typed = ta.value.trim(), text = typed || (pics.length ? 'Here is a picture.' : ''); if (!text) return;
    ta.value = '';
    if (!aiSel.value) { ta.value = typed; return fail('No AI is set up yet.', 'settings'); }
    log.querySelector('.next')?.remove(); said = 0; did = false;
    const [engine, ...m] = aiSel.value.split(':');
    send(text, { engine, model: m.join(':'), effort: el.querySelector('[data-k="bb-effort"]').value, ...(pics.length && { images: pics.map(p => p.data), pics: pics.map(p => p.small) }) });
    add({ kind: 'you', text, pics: pics.map(p => p.small) }); lastPics = pics; pics = []; paintPics(); setBusy(true);
  }
  btn.onclick = go;
  const say = (text, p = []) => { if (busy) return false; ta.value = text; pics = p; paintPics(); go(); return true; };
  // after an explanation (words, and nothing written or made): what to do next, as links under it
  let said = 0, did = false;
  let asks = false; // the AI wrote a plan and called ask_where: the buttons are where it can go
  const offer = () => {
    log.querySelector('.next')?.remove(); const l = asks ? WHERE() : next && !did && said >= 160 ? next() : null; asks = false; if (!l) return;
    const d = put('next', l.map(([t], i) => `<button type="button" class="link" data-n="${i}">${esc(t)}</button>`).join('')); d.onclick = e => { const n = e.target.closest('[data-n]')?.dataset.n; if (n) l[n][1] ? say(l[n][1]) : d.remove(); };
  };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
  el.querySelectorAll('select[data-k]').forEach(s => s.onchange = () => { localStorage.setItem(s.dataset.k, s.value); effSel.disabled = !aiSel.value.startsWith('claude:'); aiSel.dd.paint(); if (s === perSel) { bb.reachMode(s.value); all.forEach(c => c.permit()); } });
  fill();

  function add(it) {
    const w = log.querySelector('.busy'); // a free API's per-minute limit: say why nothing happens
    if (it.kind === 'wait') { if (w) w.textContent = `Waiting ${it.seconds} s for the API's limit…`; return; }
    if (w) w.textContent = 'Working…';
    if (it.kind === 'you') { said = 0; did = asks = false; log.querySelector('.next')?.remove(); put('you', picsHTML(it.pics) + esc(it.text)); block = steps = null; lastText = it.text; lastPics = []; }
    else if (it.kind === 'text') {
      said += it.text.length; if (!block) { block = put('ai', ''); block.src = ''; steps = null; }
      block.src += (block.src ? '\n\n' : '') + it.text; block.innerHTML = md(block.src) + `<button type="button" class="btn ghost sq copy" title="Copy" aria-label="Copy">${icon('copy')}</button>`;
    } else if (it.kind === 'set') { did = true; drawSet(put('set', ''), it); block = steps = null;
    } else if (it.kind === 'tool' && /ask_where$/.test(it.name)) { asks = true;
    } else if (it.kind === 'tool') {
      if (/write_lesson|add_topics|add_to_brain|edit_brain|suggest_links|write_line|edit_line|delete_line|draw$|new_design|set_design|(add|edit|delete|move)_page/.test(it.name)) did = true;
      if (!steps) { steps = put('steps', '<details><summary></summary><ul></ul></details>'); steps.n = 0; block = null; }
      steps.querySelector('ul').insertAdjacentHTML('beforeend', `<li data-id="${esc(it.id)}">${icon('check')}${esc(stepText(it.name, it.input))}</li>`);
      steps.querySelector('summary').innerHTML = `${icon('next')}${++steps.n} step${steps.n > 1 ? 's' : ''}`;
    } else if (it.kind === 'toolResult' && !it.ok) {
      const li = log.querySelector(`li[data-id="${CSS.escape(it.id)}"]`);
      if (li) { li.classList.add('bad'); li.querySelector('use')?.setAttribute('href', '#i-x'); }
    } else if (it.kind === 'done') {
      if (!it.ok) { const [msg, fix] = friendly(it.error); msg === 'Stopped.' ? put('stopped', 'Stopped.') : fail(msg, fix, msg === it.error ? '' : it.error); }
      setBusy(false); block = steps = null; if (it.ok) offer(); return;
    }
    keepBusyLast();
  }
  log.addEventListener('click', async e => { const a = e.target.closest('.ai a'); if (a) { e.preventDefault(); return bb.openLink(a.getAttribute('href')); } const b = e.target.closest('.copy'); if (!b) return; await navigator.clipboard.writeText(b.parentElement.src); b.innerHTML = icon('check'); setTimeout(() => { b.innerHTML = icon('copy'); }, 1500); });
  // a failed turn: what went wrong in plain words, a button that fixes it, and the raw message underneath
  function fail(msg, fix, raw = '') {
    const d = put('err', `${icon('alert')}<div><span>${esc(msg)}</span>${raw ? `<small>${esc(raw)}</small>` : ''}${fix ? `<button class="btn sm soft">${fix === 'settings' ? 'Open AI settings' : 'Try again'}</button>` : ''}</div>`);
    const b = d.querySelector('button'); if (b) b.onclick = () => { if (fix === 'settings') settings(); else if (!busy && lastText) { ta.value = lastText; pics = lastPics; go(); } };
  }
  const load = items => { log.innerHTML = HINT; greet(); blank(); block = steps = null; items.forEach(add); scroll(); };
  const setHist = (list, cid) => {
    chats = list; cur = cid;
    const t = el.querySelector('.ctitle'); t.textContent = chats.find(c => c.cid === cid)?.title || 'New chat'; t.title = t.textContent;
    if (!pop.hidden) paintHist();
  };
  const picked = t => { const c = el.querySelector('.csel'); c.hidden = !t; c.textContent = t; }; // what is picked on the page beside the chat
  return { el, add, load, setHist, addPics, say, picked, get busy() { return busy; }, get blank() { return !!log.querySelector('.hint'); }, get box() { return ta; } };
}
