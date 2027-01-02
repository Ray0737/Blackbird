// Exercises: every quiz and set of flashcards the AI made in a chat, with scores, and the cards that are due again.
// The same player runs in the chat and here. Sets change only in this file; saved on every change. The rules are in study.js.
import { ask, askMany, icon, SELECT, selecting } from './ui.js';
import { aiNow } from './chat.js';
import { addMissed, dueOf, isRight, keepRuns, makeSet, mark, MISSED, readSets } from './study.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICO = { quiz: 'exam', cards: 'cards' };
const day = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
const count = s => s.type === 'quiz' ? `${s.items.length} question${s.items.length === 1 ? '' : 's'}` : `${s.items.length} card${s.items.length === 1 ? '' : 's'}`;

// openSource(src, page): show the PDF page a question came from. onDone(set, text, { right, total, missed }): a quiz is finished; text tells its chat how it went
// onExport(set, button): the export button. later = forgotten cards come back another day, which an exported page (src/webpage.js runs this same file) cannot do
export function createExercises({ main, openSource, onDone = () => {}, onExport = () => {}, later = true }) {
  const sets = []; let on = false, playing = null; // playing = the player's own close, while one is open here
  const ready = bb.sets().then(l => { sets.push(...readSets(l)); paint(); drawAll(); });
  const save = () => bb.saveSets(sets), get = id => sets.find(s => s.id === id);
  const inChat = new Set(); // the cards drawn in chats: { el, id, title }

  async function make(type, args, from, src, topic) { // topic = { m, t } of the Brain: its quiz says how well you know it
    await ready; const s = makeSet(type, args ?? {}, { id: crypto.randomUUID().slice(0, 8), from, src, now: Date.now() });
    if (topic) s.topic = topic; sets.push(s); await save(); paint(); return s;
  }

  // ---- a quiz, like College Board's Bluebook: one question at a time, a bookmark to come back to, choices you can cross out, a map of the questions, a page to check your work, and a clock you start yourself.
  // After Submit every question is down one page, marked. The key marks at once, then the AI checks the written answers and has the last word; without an AI the key's marks stay
  let papers = 0; // the same quiz can be open in its chat and here
  let settle = null; // saves the result of the quiz that was just marked. It waits for the AI (busy), and while a written answer can still be counted as right by hand
  const settled = () => { if (!settle?.busy) settle?.(); };
  addEventListener('pagehide', () => settle?.()); document.addEventListener('pointerdown', e => { if (settle && !e.target.closest('.play')) settled(); });
  const clock = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0'); return `${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`; };
  // every run is logged the moment it has a score, with its answers, and kept up to date from there. keepRuns in study.js drops the oldest, never a saved one
  const logRun = s => { const r = { at: Date.now(), right: 0, total: 0 }; s.runs.push(r); keepRuns(s); return r; };
  const when = at => new Date(at).toLocaleString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const pastRuns = (s, on, busy) => s.runs.length ? `<div class="tries"><h2>Past runs</h2><small>${s.type === 'quiz' ? 'The last 5 are kept. Save one to keep it for good.' : 'The last 3 are kept. Save one to keep it for good.'}</small>${s.runs.map((r, n) => `<div class="try${r === on ? ' on' : ''}"><button type="button" class="trygo" data-p="run" data-n="${n}"${r === on ? ' aria-current="true"' : ''}${busy ? ' disabled' : ''}><span class="pt">${when(r.at)}</span><span>${r.ms ? clock(r.ms) : ''}</span><span>${r.right} of ${r.total} right</span></button><button type="button" class="link" data-p="keep" data-n="${n}" aria-pressed="${!!r.saved}">${r.saved ? 'Saved' : 'Save run'}</button></div>`).reverse().join('')}</div>` : '';
  const keepRun = (s, b) => { const r = s.runs[b.dataset.n]; if (r.saved) delete r.saved; else r.saved = true; save(); b.textContent = r.saved ? 'Saved' : 'Save run'; b.setAttribute('aria-pressed', !!r.saved); };
  const noDetail = '<p class="nodet">The answers of this run were not kept, only its score.</p>';
  // the clock of a quiz or a round of cards, in its box: it runs only after you start it, can be paused, and stop() gives the time
  function timer(box) {
    let ms = 0, from = 0; const time = () => ms + (from ? Date.now() - from : 0), stop = () => { ms = time(); from = 0; return ms; };
    const html = () => `<div class="xtime"><span class="qtime" role="timer">${clock(time())}</span><button type="button" class="btn" data-p="time">${from ? 'Pause' : ms ? 'Resume' : 'Start timer'}</button></div>`;
    const tick = setInterval(() => { if (!box.isConnected) return clearInterval(tick); const t = from && box.querySelector('.qtime'); if (t) t.textContent = clock(time()); }, 500);
    return { html, stop, time, reset() { ms = from = 0; }, press() { if (from) stop(); else from = Date.now(); box.querySelector('.xtime').outerHTML = html(); box.querySelector('[data-p="time"]').focus(); } };
  }
  function exam(el, { set, close, look }) { // look = a past run to open instead of a new try
    const list = set.items, last = list.length, given = list.map(() => ''), ok = list.map(() => false), flag = list.map(() => false), out = list.map(() => new Set()); let why, done, at, map, busy, failed, ms, run, past; // at = the question on screen, last = the page to check your work; ms = the time it took
    const box = document.createElement('div'); box.className = 'play exam'; box.tabIndex = -1; el.replaceChildren(box);
    const id = `q${++papers}-`, left = () => given.filter(v => !v).length, tm = timer(box), show = () => { draw(); box.scrollIntoView({ block: 'start' }); };
    const start = () => { given.fill(''); ok.fill(false); flag.fill(false); out.forEach(o => o.clear()); why = []; done = map = busy = failed = false; at = ms = 0; tm.reset(); show(); focus(); };
    const choice = (q, n) => (c, k) => `<label class="opt${done ? c === q.answer ? ' good' : given[n] === c ? ' bad' : '' : out[n].has(k) ? ' out' : ''}"><input type="radio" name="${id}${n}" data-c="${k}"${given[n] === c ? ' checked' : ''}${done ? ' disabled' : ''}><span>${'ABCDEF'[k]}</span><b class="pt">${esc(c)}</b>${done ? '' : `<button type="button" class="btn ghost sq sm" data-p="cross" data-n="${k}" title="${out[n].has(k) ? 'Put it back' : 'Cross it out'}" aria-label="${out[n].has(k) ? 'Put it back' : 'Cross it out'}">${icon(out[n].has(k) ? 'undo' : 'x')}</button>`}</label>`;
    const byHand = n => settle && !busy && !list[n].choices && given[n] && !ok[n];
    const wait = n => busy && !list[n].choices && given[n], state = n => wait(n) ? ['', 'Checking'] : ok[n] ? ['good', 'Right'] : given[n] ? ['bad', 'Wrong'] : ['', 'Not answered'], tally = () => { Object.assign(run, { right: ok.filter(Boolean).length, given: [...given], ok: [...ok], why: list.map((q, n) => why[n] ?? '') }); save(); };
    const view = r => { settle?.(); list.forEach((q, n) => { given[n] = r.given?.[n] ?? ''; ok[n] = !!r.ok?.[n]; }); why = r.why ?? []; ms = r.ms ?? 0; run = r; done = past = true; busy = failed = map = false; show(); box.focus({ preventScroll: true }); };
    const note = (q, n) => `<div class="pwhy">${ok[n] || wait(n) ? '' : `${why[n] ? `<p class="pt">${esc(why[n])}</p>` : ''}${q.choices ? '' : `<div class="pans"><small>Correct answer</small><p class="pt">${esc(q.answer)}</p></div>`}${q.why ? `<p class="pt">${esc(q.why)}</p>` : ''}`}${set.src && q.page || byHand(n) ? `<div class="row">${set.src && q.page ? `<button type="button" class="link" data-p="src" data-n="${n}">Page ${q.page}</button>` : ''}${byHand(n) ? `<button type="button" class="link" data-p="count" data-n="${n}">Count it as right</button>` : ''}</div>` : ''}</div>`;
    const item = (q, n) => `<li class="q" data-n="${n}"><div class="qbar"><span class="qn">${n + 1}</span>${done ? `<span class="qst ${state(n)[0]}">${state(n)[1]}</span>` : `<button type="button" class="qflag" data-p="flag" aria-pressed="${flag[n]}">${icon(flag[n] ? 'flagged' : 'flag')}<span>Mark for review</span></button>`}</div><p class="pq pt" id="${id}t${n}">${esc(q.q)}</p>${q.choices ? `<div class="opts" role="radiogroup" aria-labelledby="${id}t${n}">${q.choices.map(choice(q, n)).join('')}</div>`
      : done && !given[n] ? '' : `<textarea class="sin${done && !wait(n) ? ok[n] ? ' good' : ' bad' : ''}" rows="${done ? 1 : 3}" autocomplete="off" spellcheck="false" maxlength="2000" placeholder="${done ? '' : 'Your answer'}" aria-labelledby="${id}t${n}"${done ? ' disabled' : ''}>${esc(given[n])}</textarea>`}${done ? note(q, n) : ''}</li>`;
    const grid = () => `<div class="qgrid">${list.map((q, n) => `<button type="button" class="qg${given[n] ? ' on' : ''}${n === at ? ' here' : ''}" data-p="go" data-n="${n}" aria-label="Question ${n + 1}, ${given[n] ? 'answered' : 'blank'}">${n + 1}${flag[n] ? icon('flagged') : ''}</button>`).join('')}</div><div class="qkey"><span><i></i><span>Blank</span></span><span><i class="on"></i><span>Answered</span></span><span>${icon('flagged')}<span>Marked for review</span></span></div>`;
    const btn = (p, label, main) => `<button type="button" class="btn${main ? ' primary' : ''}" data-p="${p}"${busy && p === 'again' ? ' disabled' : ''}>${label}</button>`;
    const foot = () => done ? `<span class="grow"></span>${btn('again', 'Try again')}${btn('close', 'Done', true)}`
      : at === last ? `<span class="pn">${last - left()} of ${last} answered</span><span class="grow"></span>${btn('back', 'Back')}${btn('submit', 'Submit', true)}`
      : `${map ? `<div class="qmap">${grid()}</div>` : ''}<button type="button" class="btn qat" data-p="map" aria-expanded="${map}"><span>Question ${at + 1} of ${last}</span>${icon('down')}</button><span class="grow"></span>${at ? btn('back', 'Back') : ''}${btn('next', 'Next', true)}`;
    const feet = () => { box.querySelector('.pfoot').innerHTML = foot(); };
    function draw() {
      box.innerHTML = `<header class="xh"><div><h1 class="pt">${esc(set.title)}</h1><p>${done ? `${busy ? '' : `<span class="xr">${run.right} of ${run.total} right</span>`}${past ? `<span class="pt">${when(run.at)}</span>` : ''}${ms ? `<span class="xt">${clock(ms)}</span>` : ''}${busy ? '<span aria-live="polite">The AI is checking your written answers</span>' : failed ? '<span>The AI could not check, so the written answers are marked by the key</span>' : ''}` : count(set)}</p></div>${done ? '' : tm.html()}<button type="button" class="btn ghost sq sm" data-p="close" title="Close" aria-label="Close">${icon('x')}</button></header>
        ${!done && at === last ? `<div class="qcheck"><h2>Check your work</h2><p>Press a number to go back to its question.</p>${grid()}</div>` : done && !run.given ? noDetail + pastRuns(set, run) : `<ol>${done ? list.map(item).join('') : item(list[at], at)}</ol>${done ? pastRuns(set, run, busy) : ''}`}<div class="row pfoot">${foot()}</div>`;
    }
    const focus = () => (box.querySelector('.sin:enabled') ?? box).focus({ preventScroll: true });
    const go = n => { at = Math.max(0, Math.min(last, n)); map = false; show(); focus(); };
    const answer = (n, v) => { given[n] = v; if (map) feet(); };
    function cross(k) { // crossing out the answer you picked takes it away too
      const o = out[at], c = list[at].choices[k]; if (!o.delete(k)) { o.add(k); if (given[at] === c) given[at] = ''; } draw(); box.querySelectorAll('.opt .btn')[k].focus({ preventScroll: true });
    }
    async function submit() {
      ms = tm.stop(); list.forEach((q, n) => { ok[n] = q.choices ? given[n] === q.answer : isRight(q, given[n]); }); done = true; settle?.();
      past = false; run = logRun(set); run.total = last; if (ms) run.ms = ms; tally();
      const mine = settle = () => { if (settle === mine) settle = null; finish(); if (!busy) box.querySelectorAll('[data-p="count"]').forEach(b => b.remove()); };
      const written = list.map((q, n) => n).filter(n => !list[n].choices && given[n]); busy = mine.busy = written.length > 0;
      if (!busy) settle(); show(); box.focus({ preventScroll: true }); if (!busy) return;
      const marks = await bb.grade(written.map(n => ({ q: list[n].q, answer: list[n].answer, accept: list[n].accept, given: given[n] })), aiNow()).catch(() => null);
      busy = mine.busy = false; failed = !marks; if (settle !== mine) { if (box.isConnected && done) draw(); return; } // it was saved with the key's marks while the AI was still reading
      marks?.forEach((m, i) => { if (m) { ok[written[i]] = m.right; why[written[i]] = m.why; } }); tally();
      if (!box.isConnected || !box.offsetParent || written.every(n => ok[n])) settle(); const had = box.contains(document.activeElement); draw(); if (had) box.focus({ preventScroll: true });
    }
    function finish() {
      const now = Date.now(), missed = list.filter((q, n) => !ok[n]), total = last, right = total - missed.length;
      if (missed.length) { addMissed(sets, set, missed, now); bb.weak(missed.map(q => topic(set.title, q.q)), []); }
      save(); onDone(set, `The user just took your quiz "${set.title}": ${right} of ${total} right${ms ? `, in ${clock(ms)}` : ''}.${missed.length ? ' They missed: ' + missed.map(q => q.q.slice(0, 160)).join(' | ') : ''}`, { right, total, missed: missed.map(q => q.q) }); drawAll(); if (on && !playing) paint();
    }
    box.onchange = e => { const k = e.target.dataset.c; if (k === undefined) return; if (out[at].has(+k)) { out[at].delete(+k); const l = e.target.closest('.opt'), b = l.querySelector('.btn'); l.classList.remove('out'); b.innerHTML = icon('x'); b.title = 'Cross it out'; b.ariaLabel = 'Cross it out'; } answer(at, list[at].choices[k]); };
    box.oninput = e => { if (e.target.matches('.sin')) answer(at, e.target.value.trim()); };
    box.onclick = e => {
      const b = e.target.closest('[data-p]'), p = b?.dataset.p, n = b?.dataset.n;
      if (map && p !== 'map' && !e.target.closest('.qmap')) { map = false; if (!p) feet(); }
      if (p === 'submit') submit(); else if (p === 'close') { settled(); close(); } else if (p === 'again') { settle?.(); start(); } else if (p === 'src') openSource(set.src, list[n].page);
      else if (p === 'next') go(at + 1); else if (p === 'back') go(at - 1); else if (p === 'go') go(+n); else if (p === 'cross') { e.preventDefault(); cross(+n); }
      else if (p === 'map') { map = !map; feet(); box.querySelector('.qat').focus(); } else if (p === 'flag') { flag[at] = !flag[at]; b.setAttribute('aria-pressed', flag[at]); b.querySelector('use').setAttribute('href', flag[at] ? '#i-flagged' : '#i-flag'); feet(); }
      else if (p === 'time') tm.press(); else if (p === 'run') view(set.runs[n]); else if (p === 'keep') keepRun(set, b);
      else if (p === 'count') { ok[n] = true; why[n] = ''; tally(); if (!list.some((q, k) => byHand(k))) settle?.(); draw(); }
    };
    // keys: 1 to 6 or A to F pick an answer, Enter or the right arrow is Next, the left arrow is Back. In a written answer Enter is Next too, Shift+Enter a new line
    box.onkeydown = e => {
      if (done || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const k = e.key.toLowerCase(), stop = () => { e.preventDefault(); e.stopPropagation(); }, typing = e.target.matches('.sin');
      if (k === 'escape' && map) { stop(); map = false; feet(); return box.querySelector('.qat').focus(); }
      if (at === last || e.target.closest('button') && k === 'enter') return;
      if (k === 'enter' && !e.shiftKey) { stop(); return go(at + 1); } if (typing) return;
      if (e.target === box && (k === 'arrowright' || k === 'arrowleft')) { stop(); return go(at + (k === 'arrowright' ? 1 : -1)); }
      const c = k.length !== 1 ? -1 : '123456'.includes(k) ? +k - 1 : 'abcdef'.indexOf(k), b = c >= 0 && box.querySelectorAll('.opt input')[c]; if (b) { stop(); b.click(); }
    };
    if (look) view(look); else start();
  }

  // ---- flashcards: one at a time. cards = [{ set, card }]; close() goes back
  function play(el, { set, cards, close, look }) {
    if (set?.type === 'quiz') return exam(el, { set, close, look });
    const list = cards.slice(), missed = []; let i = 0, shown = false, skipped = 0; const rounds = new Map(); // set -> this round: { run, st: card id -> 'yes' | 'no' | 'skip' }
    function log(s, card, how) { // a card forgotten once stays forgotten; a round of only skips is no run
      const g = rounds.get(s) ?? { run: null, st: new Map() }; rounds.set(s, g); if (how === 'no' || !g.st.has(card.id) || g.st.get(card.id) === 'skip') g.st.set(card.id, how);
      if (how !== 'skip') g.run ??= logRun(s); if (!g.run) return; const l = [...g.st.values()].filter(v => v !== 'skip'); Object.assign(g.run, { right: l.filter(v => v === 'yes').length, total: l.length, cards: [...g.st] });
      if (tm.time() && rounds.size === 1) g.run.ms = tm.time(); else for (const x of rounds.values()) delete x.run?.ms; // one clock over several sets is no set's own time
    }
    const box = document.createElement('div'); box.className = 'play'; box.tabIndex = -1; el.replaceChildren(box); const tm = timer(box), srcOf = ({ set, card }) => card.src ?? set.src;
    function draw() {
      if (i >= list.length) return end(); const { set: s, card } = list[i];
      requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
      box.innerHTML = `<div class="phead"><span class="pn">${i + 1} / ${list.length}</span>${s.id === MISSED ? '<small>Missed questions</small>' : `<small class="pt">${esc(s.title)}</small>`}<span class="grow"></span>${tm.html()}<button type="button" class="btn ghost sq sm" data-p="close" title="Close" aria-label="Close">${icon('x')}</button></div><i class="pbar"><i style="width:${i / list.length * 100}%"></i></i>
        <button type="button" class="fcard${shown ? ' back' : ''}" data-p="flip" aria-label="${shown ? 'Back' : 'Front'}"><span class="pt">${esc(card.front)}</span>${shown ? `<span class="fback pt">${esc(card.back)}</span>` : ''}</button>
        <div class="row pfoot">${shown && srcOf(list[i]) && card.page ? `<button type="button" class="link" data-p="src">Page ${card.page}</button>` : ''}<button type="button" class="btn" data-p="skip">Skip</button><span class="grow"></span>${shown ? '<button type="button" class="btn" data-p="no">Forgot</button><button type="button" class="btn primary" data-p="yes">Knew it</button>' : '<button type="button" class="btn primary" data-p="flip">Show the answer</button>'}</div>`;
      box.focus();
    }
    function rate(knew) {
      if (!shown) return; const { set: s, card } = list[i], at = s.items.findIndex(c => c.id === card.id);
      if (at >= 0) s.items[at] = mark(s.items[at], knew, Date.now());
      if (knew) { if (s.id === MISSED && s.items[at]?.box >= 2) bb.weak([], [topic(card.from, card.front)]); } else list.push(list[i]); // a forgotten card comes round again before the end
      if (!knew && !missed.includes(card.id)) missed.push(card.id);
      log(s, card, knew ? 'yes' : 'no');
      save(); i++; shown = false; draw();
    }
    const skip = () => { const { set: s, card } = list[i]; log(s, card, 'skip'); save(); skipped++; i++; shown = false; draw(); }; // it stays as it was: still due, in the same box
    const detail = r => { const l = (r.cards ?? []).map(([id, how]) => [set.items.find(c => c.id === id), how]).filter(([c]) => c); return l.length ? `<ol class="crun">${l.map(([c, how]) => `<li><span class="pt">${esc(c.front)}</span><span class="pt">${esc(c.back)}</span><small class="qst${how === 'yes' ? ' good' : how === 'no' ? ' bad' : ''}">${{ yes: 'Knew it', no: 'Forgot', skip: 'Skipped' }[how]}</small></li>`).join('')}</ol>` : noDetail; };
    function view(r) { // a past run of these cards
      box.innerHTML = `<div class="pend"><h2 class="pt">${esc(set.title)}</h2><p class="xline"><span>${r.right} of ${r.total} right</span>${r.ms ? `<span class="xt">${clock(r.ms)}</span>` : ''}<span class="pt">${when(r.at)}</span></p>${detail(r)}${pastRuns(set, r)}<div class="row"><button type="button" class="btn primary" data-p="close">Done</button></div></div>`; box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' });
    }
    function end() {
      const ms = tm.stop(), mine = set && rounds.get(set)?.run; if (mine && ms) { mine.ms = ms; save(); }
      box.innerHTML = `<div class="pend"><h2>All done</h2>${missed.length ? `<p>${missed.length} forgotten${later ? ', they come back sooner' : ''}.</p>` : skipped ? '' : '<p>You knew every one.</p>'}${skipped ? `<p>${skipped} skipped${later ? ', still to review' : ''}.</p>` : ''}${ms ? `<p class="xt">${clock(ms)}</p>` : ''}${mine ? detail(mine) : ''}${set ? pastRuns(set, mine) : ''}<div class="row"><button type="button" class="btn primary" data-p="close">Done</button></div></div>`;
      box.querySelector('.btn.primary').focus(); drawAll(); if (on && !playing) paint();
    }
    box.onclick = e => {
      const b = e.target.closest('[data-p]'), p = b?.dataset.p; if (p === 'run') return view(set.runs[b.dataset.n]); if (p === 'keep') return keepRun(set, b);
      if (p === 'flip') { shown = !shown; draw(); } else if (p === 'yes' || p === 'no') rate(p === 'yes'); else if (p === 'skip') skip(); else if (p === 'time') tm.press(); else if (p === 'src') openSource(srcOf(list[i]), list[i].card.page); else if (p === 'close') close();
    };
    // keys: Space or Enter turns a card, then 1 = forgot and 2 = knew it; the right arrow skips it
    box.onkeydown = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || i >= list.length) return; const k = e.key;
      if (k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); return skip(); }
      if (!shown && (k === ' ' || k === 'Enter') && !e.target.closest('.btn')) { e.preventDefault(); e.stopPropagation(); shown = true; draw(); } else if (shown && (k === '1' || k === '2')) { e.preventDefault(); e.stopPropagation(); rate(k === '2'); }
    };
    if (look) { i = list.length; view(look); } else draw();
  }
  const topic = (title, q) => `${title}: ${q}`;

  // ---- in a chat: a small card with Start, and the player in its place while it runs
  function card(el, it) {
    const s = get(it.id), best = s?.type === 'quiz' && s.runs.length ? Math.max(s.best ?? 0, ...s.runs.map(r => r.right)) : null; // best = the best of the runs that were dropped
    el.innerHTML = `<div class="scard">${icon(ICO[it.type] ?? 'cards')}<div><b class="pt">${esc(s?.title ?? it.title)}</b><small>${s ? `<span>${count(s)}</span>${best === null ? '' : ` · <span>best ${best} of ${s.items.length}</span>`}` : 'Deleted'}</small></div><span class="grow"></span>${s ? `<button type="button" class="btn primary" data-s="go">${best === null ? 'Start' : 'Again'}</button>` : ''}</div>`;
    el.querySelector('[data-s]')?.addEventListener('click', () => { el.playing = true; play(el, { set: s, cards: s.items.map(c => ({ set: s, card: c })), close: () => { el.playing = false; card(el, it); } }); });
  }
  function draw(el, it) { inChat.add({ el, it }); card(el, it); }
  const drawAll = () => { for (const x of inChat) if (!x.el.isConnected) inChat.delete(x); else if (!x.el.playing) card(x.el, x.it); };

  // ---- the view, like the list of chats in Claude Code: what is due in a box, then one line for each set, what is still to do first
  main.innerHTML = `<div class="mbar bbar"></div><div class="cal exs"></div>`;
  const bar = main.querySelector('.bbar'), box = main.querySelector('.exs'), TABS = { all: 'All', quiz: 'Quizzes', cards: 'Flashcards', log: 'Log' }; let tab = 'all';
  const toBin = l => bb.binPut(l.filter(Boolean).map(s => ({ kind: 'set', title: s.title, data: s })));
  // runs in the Log are `set|when`
  async function dropRuns(ids) {
    const l = ids.map(id => { const [sid, at] = id.split('|'), s = get(sid); return { s, r: s?.runs.find(r => r.at === +at) }; }).filter(x => x.r); await bb.binPut(l.map(({ s, r }) => ({ kind: 'run', title: `${s.title}, ${r.right} / ${r.total}`, data: { set: s.id, run: r } })));
    for (const { s, r } of l) s.runs = s.runs.filter(x => x !== r); await save(); paint(); drawAll();
  }
  const unselect = selecting(box, [['Delete', async ids => { if (tab === 'log') { if (await askMany(ids.length, 'runs go to the recycle bin.')) await dropRuns(ids); return; } if (!await askMany(ids.length, 'exercises go to the recycle bin.')) return; await toBin(ids.map(get)); sets.splice(0, sets.length, ...sets.filter(s => !ids.includes(s.id))); await save(); paint(); drawAll(); }, true]]);
  const dueIn = s => s.type === 'cards' ? s.items.filter(c => c.due <= Date.now()).length : 0, todo = s => s.type === 'quiz' ? !s.runs.length : dueIn(s) > 0;
  const name = s => `<span${s.id === MISSED ? '' : ' class="pt"'}>${esc(s.title)}</span>`;
  const row = s => {
    const due = dueIn(s), last = s.runs.at(-1), info = due ? `${due} to review` : last ? `last ${last.right} of ${last.total}` : '';
    return `<div class="exrow" data-id="${esc(s.id)}" data-sel="${esc(s.id)}"><button type="button" class="exgo">${icon(ICO[s.type])}<span class="exn">${name(s)}${s.src ? `<small class="pt">${esc(s.src.name)}</small>` : ''}</span><small>${info}</small><small>${count(s)}</small><small>${day(s.at)}</small></button>${s.runs.length ? `<button type="button" class="btn ghost sq sm" data-x="runs" title="Past runs" aria-label="Past runs">${icon('hist')}</button>` : ''}<button type="button" class="btn ghost sq sm" data-x="web" title="Export as a web page" aria-label="Export as a web page">${icon('export')}</button><button type="button" class="btn ghost sq sm" data-x="del" title="Delete" aria-label="Delete">${icon('trash')}</button></div>`;
  };
  // the Log tab: every kept run of every set, the newest first, under its day
  const logRows = () => {
    const l = sets.flatMap(s => s.runs.map((r, n) => ({ s, r, n }))).sort((a, b) => b.r.at - a.r.at); let d = '';
    return l.map(({ s, r, n }) => `${day(r.at) === d ? '' : `<h2 class="pt">${d = day(r.at)}</h2>`}<div class="exrow" data-id="${esc(s.id)}" data-sel="${esc(s.id)}|${r.at}"><button type="button" class="exgo" data-x="look" data-n="${n}">${icon(ICO[s.type])}<span class="exn">${name(s)}${r.saved ? '<small>Saved</small>' : ''}</span><small>${r.right} of ${r.total} right</small><small>${r.ms ? clock(r.ms) : ''}</small><small>${new Date(r.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small></button><button type="button" class="btn ghost sq sm" data-x="delrun" title="Delete" aria-label="Delete">${icon('trash')}</button></div>`).join('') || '<p class="exnone">No runs yet. Finish a quiz or a round of flashcards and it is logged here.</p>';
  };
  function paint() {
    if (!on || playing) return; bar.innerHTML = '';
    const due = dueOf(sets, Date.now()), l = sets.filter(s => tab === 'all' || s.type === tab).reverse(), sec = (title, l) => l.length ? `<h2>${title}</h2>${l.map(row).join('')}` : '';
    const top = !sets.length ? ['Nothing to practise yet', 'Ask for an explanation in a chat in Notebook, then press Quiz me or Flashcards.', `<button type="button" class="btn primary" data-x="chat">Start a chat</button>`]
      : due.length ? [`${due.length} card${due.length === 1 ? '' : 's'} to review`, 'Cards you forget come back sooner, the ones you know come back later.', '<button type="button" class="btn primary" data-x="due">Review</button>'] : ['Nothing to review now', 'Cards come back here when it is time to see them again.', ''];
    box.innerHTML = `<header class="bhd"><h1>Exercises</h1>${sets.length ? `${tab === 'log' && !sets.some(s => s.runs.length) ? '' : SELECT}<div class="btabs" role="tablist">${Object.entries(TABS).map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-x="tab" data-v="${k}">${n}</button>`).join('')}</div>` : ''}</header>
      ${tab === 'quiz' || tab === 'log' ? '' : `<div class="exdue"><div><b>${top[0]}</b><p>${top[1]}</p></div>${top[2]}</div>`}<div class="exlist">${tab === 'log' ? logRows() : sec('To do', l.filter(todo))}${tab === 'log' ? '' : sec('Done', l.filter(s => !todo(s))) || (l.length || !sets.length ? '' : `<p class="exnone">${tab === 'quiz' ? 'No quizzes yet' : 'No flashcards yet'}</p>`)}</div>`;
  }
  const run = o => { // the player in place of the list, with the way back in the bar
    playing = () => { playing = null; paint(); }; unselect(); bar.innerHTML = `<button type="button" class="bcr">${o.set?.type === 'quiz' ? icon('prev') : ''}<span>Exercises</span></button>${o.set?.type === 'quiz' ? '' : `${icon('next', 'bsep')}<b>${o.set ? name(o.set) : 'Review'}</b>`}`; bar.querySelector('button').onclick = playing;
    const el = document.createElement('div'); box.replaceChildren(el); play(el, { ...o, close: playing });
  };
  box.addEventListener('click', async e => {
    if (playing) return; const x = e.target.closest('[data-x]')?.dataset.x, s = get(e.target.closest('.exrow')?.dataset.id);
    if (x === 'due') return run({ cards: dueOf(sets, Date.now()) });
    if (x === 'chat') return openSource(null);
    if (x === 'look' && s) return run({ set: s, cards: [], look: s.runs[e.target.closest('[data-n]').dataset.n] });
    if (x === 'delrun') { if (await ask({ title: 'Delete this run', text: `<b class="pt">${esc(s.title)}</b> <span>goes to the recycle bin.</span>`, ok: 'Delete', danger: true })) await dropRuns([e.target.closest('.exrow').dataset.sel]); return; }
    if (x === 'tab') { unselect(); tab = e.target.closest('[data-v]').dataset.v; paint(); return box.querySelector(`[data-v="${tab}"]`).focus(); }
    if (x === 'runs' && s) return run({ set: s, cards: [], look: s.runs.at(-1) });
    if (x === 'web' && s) return onExport(s, e.target.closest('[data-x]'));
    if (x === 'del' && s) { if (await ask({ title: s.type === 'quiz' ? 'Delete this quiz' : 'Delete these flashcards', text: `<b class="pt">${esc(s.title)}</b> <span>goes to the recycle bin.</span>`, ok: 'Delete', danger: true })) { await toBin([s]); sets.splice(sets.indexOf(s), 1); save(); paint(); drawAll(); } return; }
    start(s);
  });
  const start = s => s?.items.length && run({ set: s, cards: s.items.map(c => ({ set: s, card: c })) });
  return { async open(id) { await ready; playing?.(); start(get(id)); }, // from the search
    async putBack(s) { await ready; const [x] = readSets([s]); if (x && !get(x.id)) { sets.push(x); await save(); paint(); drawAll(); } }, // from the recycle bin
    async putBackRun({ set, run }) { await ready; const s = get(set); if (!s) throw new Error('Its quiz or flashcards were deleted. Restore those first.'); if (!s.runs.some(r => r.at === run.at)) { s.runs.push(run); s.runs.sort((a, b) => a.at - b.at); await save(); paint(); drawAll(); } },
    ready, make, draw, get sets() { return sets; }, paint, show(v) { if (on !== v) settled(); on = v; if (v) paint(); else unselect(); }, home() { playing?.(); } };
}
