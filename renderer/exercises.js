// Exercises: every quiz and set of flashcards the AI made in a chat, with scores, and the cards that are due again.
// The same player runs in the chat and here. Sets change only in this file; saved on every change. The rules are in study.js.
import { ask, icon } from './ui.js';
import { addMissed, dueOf, isRight, makeSet, mark, MISSED, readSets } from './study.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICO = { quiz: 'exam', cards: 'cards' };
const day = at => new Date(at).toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
const count = s => s.type === 'quiz' ? `${s.items.length} question${s.items.length === 1 ? '' : 's'}` : `${s.items.length} card${s.items.length === 1 ? '' : 's'}`;

// openSource(src, page): show the PDF page a question came from. onDone(set, text, { right, total, missed }): a quiz is finished; text tells its chat how it went
export function createExercises({ main, openSource, onDone = () => {} }) {
  const sets = []; let on = false, playing = null; // playing = the player's own close, while one is open here
  const ready = bb.sets().then(l => { sets.push(...readSets(l)); paint(); drawAll(); });
  const save = () => bb.saveSets(sets), get = id => sets.find(s => s.id === id);
  const inChat = new Set(); // the cards drawn in chats: { el, id, title }

  async function make(type, args, from, src, topic) { // topic = { m, t } of the Brain: its quiz says how well you know it
    await ready; const s = makeSet(type, args ?? {}, { id: crypto.randomUUID().slice(0, 8), from, src, now: Date.now() });
    if (topic) s.topic = topic; sets.push(s); await save(); paint(); return s;
  }

  // ---- a quiz, like an exam paper: every question down one page, answers you can change until Submit, then all of it is marked where it stands
  let papers = 0; // the same quiz can be open in its chat and here
  let settle = null; // saves the result of the quiz that was just marked. It waits while a typed answer can still be counted as right by hand
  addEventListener('pagehide', () => settle?.()); document.addEventListener('pointerdown', e => { if (settle && !e.target.closest('.play')) settle(); });
  function exam(el, { set, close }) {
    const list = set.items, given = list.map(() => ''), ok = list.map(() => false); let done = false, warned = false;
    const box = document.createElement('div'); box.className = 'play exam'; box.tabIndex = -1; el.replaceChildren(box);
    const id = `q${++papers}-`, left = () => given.filter(v => !v).length, qs = () => [...box.querySelectorAll('.q')], start = () => { given.fill(''); done = warned = false; draw(); box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); };
    const choice = (q, n) => (c, k) => `<label class="opt${done ? c === q.answer ? ' good' : given[n] === c ? ' bad' : '' : ''}"><input type="radio" name="${id}${n}" data-c="${k}"${given[n] === c ? ' checked' : ''}${done ? ' disabled' : ''}><span>${'ABCDEF'[k]}</span><b class="pt">${esc(c)}</b></label>`;
    const note = (q, n) => !done ? '' : `<div class="pwhy">${q.choices ? '' : ok[n] ? '<p class="good">Right</p>' : `<p class="good pt">${esc(q.answer)}</p>`}${q.why && !ok[n] ? `<p class="pt">${esc(q.why)}</p>` : ''}${set.src && q.page || settle && !q.choices && given[n] && !ok[n] ? `<div class="row">${set.src && q.page ? `<button type="button" class="link" data-p="src" data-n="${n}">Page ${q.page}</button>` : ''}${settle && !q.choices && given[n] && !ok[n] ? `<button type="button" class="link" data-p="count" data-n="${n}">Count it as right</button>` : ''}</div>` : ''}</div>`;
    const foot = () => done ? '<span class="grow"></span><button type="button" class="btn" data-p="again">Try again</button><button type="button" class="btn primary" data-p="close">Done</button>'
      : `<span class="pn" aria-live="polite">${warned && left() ? `${left()} left blank. Press Submit again to finish.` : `${list.length - left()} of ${list.length} answered`}</span><span class="grow"></span><button type="button" class="btn primary" data-p="submit">Submit</button>`;
    function draw() {
      const right = ok.filter(Boolean).length;
      box.innerHTML = `<header class="xh"><div><h1 class="pt">${esc(set.title)}</h1><p>${done ? `<span class="xr">${right} of ${list.length} right</span>` : count(set)}</p></div><button type="button" class="btn ghost sq sm" data-p="close" title="Close" aria-label="Close">${icon('x')}</button></header>
        <ol>${list.map((q, n) => `<li class="q" data-n="${n}"><span class="qn">${n + 1})</span><div><p class="pq pt" id="${id}t${n}">${esc(q.q)}</p>${q.choices ? `<div class="opts" role="radiogroup" aria-labelledby="${id}t${n}">${q.choices.map(choice(q, n)).join('')}</div>` : `<input class="sin${done ? ok[n] ? ' good' : ' bad' : ''}" autocomplete="off" spellcheck="false" maxlength="600" placeholder="${done ? '' : 'Your answer'}" aria-labelledby="${id}t${n}" value="${esc(given[n])}"${done ? ' disabled' : ''}>`}${note(q, n)}</div></li>`).join('')}</ol><div class="row pfoot">${foot()}</div>`;
    }
    const answer = (n, v) => { given[n] = v; box.querySelector('.pfoot').innerHTML = foot(); };
    const go = n => { const q = qs()[n]; if (!q) return box.querySelector('[data-p="submit"]').focus(); (q.querySelector('.sin') ?? q.querySelector('input:checked') ?? q.querySelector('input')).focus({ preventScroll: true }); q.scrollIntoView({ block: 'nearest' }); };
    function submit() {
      if (left() && !warned) { warned = true; box.querySelector('.pfoot').innerHTML = foot(); return go(given.findIndex(v => !v)); }
      list.forEach((q, n) => { ok[n] = q.choices ? given[n] === q.answer : isRight(q, given[n]); }); done = true; settle?.();
      const mine = settle = () => { if (settle === mine) settle = null; finish(); box.querySelectorAll('[data-p="count"]').forEach(b => b.remove()); };
      if (!list.some((q, n) => !q.choices && given[n] && !ok[n])) settle(); draw(); box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' });
    }
    function finish() {
      const now = Date.now(), missed = list.filter((q, n) => !ok[n]), total = list.length, right = total - missed.length;
      set.runs.push({ at: now, right, total }); set.runs = set.runs.slice(-50);
      if (missed.length) { addMissed(sets, set, missed, now); bb.weak(missed.map(q => topic(set.title, q.q)), []); }
      save(); onDone(set, `The user just took your quiz "${set.title}": ${right} of ${total} right.${missed.length ? ' They missed: ' + missed.map(q => q.q.slice(0, 160)).join(' | ') : ''}`, { right, total, missed: missed.map(q => q.q) }); drawAll(); if (on && !playing) paint();
    }
    box.onchange = e => { const n = e.target.closest('.q')?.dataset.n; if (n && e.target.dataset.c) answer(+n, list[n].choices[e.target.dataset.c]); };
    box.oninput = e => { if (e.target.matches('.sin')) answer(+e.target.closest('.q').dataset.n, e.target.value.trim()); };
    box.onclick = e => {
      const b = e.target.closest('[data-p]'), p = b?.dataset.p, n = b?.dataset.n;
      if (p === 'submit') submit(); else if (p === 'close') { settle?.(); close(); } else if (p === 'again') { settle?.(); start(); } else if (p === 'src') openSource(set.src, list[n].page);
      else if (p === 'count') { ok[n] = true; if (!list.some((q, k) => !q.choices && given[k] && !ok[k])) settle?.(); draw(); }
    };
    // keys: 1 to 6 or A to F answer the question you are on and go to the next, the arrows change an answer, Enter leaves a typed one
    box.onkeydown = e => {
      if (done || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const at = e.target.closest('.q')?.dataset.n, k = e.key.toLowerCase(), stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.target.matches('.sin')) { if (k === 'enter') { stop(); go(+at + 1); } return; }
      const n = at === undefined ? given.findIndex(v => !v) : +at, c = '123456'.includes(k) ? +k - 1 : 'abcdef'.indexOf(k), b = n >= 0 && qs()[n].querySelectorAll('.opt input')[c]; if (b) { stop(); b.checked = true; answer(n, list[n].choices[c]); go(n + 1); }
    };
    start();
  }

  // ---- flashcards: one at a time. cards = [{ set, card }]; close() goes back
  function play(el, { set, cards, close }) {
    if (set?.type === 'quiz') return exam(el, { set, close });
    const list = cards.slice(), missed = []; let i = 0, shown = false;
    const box = document.createElement('div'); box.className = 'play'; box.tabIndex = -1; el.replaceChildren(box); const srcOf = ({ set, card }) => card.src ?? set.src;
    function draw() {
      if (i >= list.length) return end(); const { set: s, card } = list[i];
      requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
      box.innerHTML = `<div class="phead"><span class="pn">${i + 1} / ${list.length}</span>${s.id === MISSED ? '<small>Missed questions</small>' : `<small class="pt">${esc(s.title)}</small>`}<span class="grow"></span><button type="button" class="btn ghost sq sm" data-p="close" title="Close" aria-label="Close">${icon('x')}</button></div><i class="pbar"><i style="width:${i / list.length * 100}%"></i></i>
        <button type="button" class="fcard${shown ? ' back' : ''}" data-p="flip" aria-label="${shown ? 'Back' : 'Front'}"><span class="pt">${esc(card.front)}</span>${shown ? `<span class="fback pt">${esc(card.back)}</span>` : ''}</button>
        <div class="row pfoot">${shown && srcOf(list[i]) && card.page ? `<button type="button" class="link" data-p="src">Page ${card.page}</button>` : ''}<span class="grow"></span>${shown ? '<button type="button" class="btn" data-p="no">Forgot</button><button type="button" class="btn primary" data-p="yes">Knew it</button>' : '<button type="button" class="btn primary" data-p="flip">Show the answer</button>'}</div>`;
      box.focus();
    }
    function rate(knew) {
      if (!shown) return; const { set: s, card } = list[i], at = s.items.findIndex(c => c.id === card.id);
      if (at >= 0) s.items[at] = mark(s.items[at], knew, Date.now());
      if (knew) { if (s.id === MISSED && s.items[at]?.box >= 2) bb.weak([], [topic(card.from, card.front)]); } else list.push(list[i]); // a forgotten card comes round again before the end
      if (!knew && !missed.includes(card.id)) missed.push(card.id);
      save(); i++; shown = false; draw();
    }
    function end() {
      box.innerHTML = `<div class="pend"><h2>All done</h2><p>${missed.length ? `${missed.length} forgotten, they come back sooner.` : 'You knew every one.'}</p><div class="row"><button type="button" class="btn primary" data-p="close">Done</button></div></div>`;
      box.querySelector('.btn.primary').focus(); drawAll(); if (on && !playing) paint();
    }
    box.onclick = e => {
      const p = e.target.closest('[data-p]')?.dataset.p;
      if (p === 'flip') { shown = !shown; draw(); } else if (p === 'yes' || p === 'no') rate(p === 'yes'); else if (p === 'src') openSource(srcOf(list[i]), list[i].card.page); else if (p === 'close') close();
    };
    // keys: Space or Enter turns a card, then 1 = forgot and 2 = knew it
    box.onkeydown = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || i >= list.length) return; const k = e.key;
      if (!shown && (k === ' ' || k === 'Enter') && !e.target.closest('.btn')) { e.preventDefault(); e.stopPropagation(); shown = true; draw(); } else if (shown && (k === '1' || k === '2')) { e.preventDefault(); e.stopPropagation(); rate(k === '2'); }
    };
    draw();
  }
  const topic = (title, q) => `${title}: ${q}`;

  // ---- in a chat: a small card with Start, and the player in its place while it runs
  function card(el, it) {
    const s = get(it.id), best = s?.type === 'quiz' && s.runs.length ? Math.max(...s.runs.map(r => r.right)) : null;
    el.innerHTML = `<div class="scard">${icon(ICO[it.type] ?? 'cards')}<div><b class="pt">${esc(s?.title ?? it.title)}</b><small>${s ? `<span>${count(s)}</span>${best === null ? '' : ` · <span>best ${best} of ${s.items.length}</span>`}` : 'Deleted'}</small></div><span class="grow"></span>${s ? `<button type="button" class="btn primary" data-s="go">${best === null ? 'Start' : 'Again'}</button>` : ''}</div>`;
    el.querySelector('[data-s]')?.addEventListener('click', () => { el.playing = true; play(el, { set: s, cards: s.items.map(c => ({ set: s, card: c })), close: () => { el.playing = false; card(el, it); } }); });
  }
  function draw(el, it) { inChat.add({ el, it }); card(el, it); }
  const drawAll = () => { for (const x of inChat) if (!x.el.isConnected) inChat.delete(x); else if (!x.el.playing) card(x.el, x.it); };

  // ---- the view, like the list of chats in Claude Code: what is due in a box, then one line for each set, what is still to do first
  main.innerHTML = `<div class="mbar bbar"></div><div class="cal exs"></div>`;
  const bar = main.querySelector('.bbar'), box = main.querySelector('.exs'), TABS = { all: 'All', quiz: 'Quizzes', cards: 'Flashcards' }; let tab = 'all';
  const dueIn = s => s.type === 'cards' ? s.items.filter(c => c.due <= Date.now()).length : 0, todo = s => s.type === 'quiz' ? !s.runs.length : dueIn(s) > 0;
  const name = s => `<span${s.id === MISSED ? '' : ' class="pt"'}>${esc(s.title)}</span>`;
  const row = s => {
    const due = dueIn(s), last = s.runs.at(-1), info = s.type === 'quiz' ? last ? `last ${last.right} of ${last.total}` : '' : due ? `${due} to review` : '';
    return `<div class="exrow" data-id="${esc(s.id)}"><button type="button" class="exgo">${icon(ICO[s.type])}<span class="exn">${name(s)}${s.src ? `<small class="pt">${esc(s.src.name)}</small>` : ''}</span><small>${info}</small><small>${count(s)}</small><small>${day(s.at)}</small></button><button type="button" class="btn ghost sq sm" data-x="del" title="Delete" aria-label="Delete">${icon('trash')}</button></div>`;
  };
  function paint() {
    if (!on || playing) return; bar.innerHTML = '';
    const due = dueOf(sets, Date.now()), l = sets.filter(s => tab === 'all' || s.type === tab).reverse(), sec = (title, l) => l.length ? `<h2>${title}</h2>${l.map(row).join('')}` : '';
    const top = !sets.length ? ['Nothing to practise yet', 'Ask for an explanation in a chat in Notebook, then press Quiz me or Flashcards.', `<button type="button" class="btn primary" data-x="chat">Start a chat</button>`]
      : due.length ? [`${due.length} card${due.length === 1 ? '' : 's'} to review`, 'Cards you forget come back sooner, the ones you know come back later.', '<button type="button" class="btn primary" data-x="due">Review</button>'] : ['Nothing to review now', 'Cards come back here when it is time to see them again.', ''];
    box.innerHTML = `<header class="bhd"><h1>Exercises</h1>${sets.length ? `<div class="btabs" role="tablist">${Object.entries(TABS).map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-x="tab" data-v="${k}">${n}</button>`).join('')}</div>` : ''}</header>
      ${tab === 'quiz' ? '' : `<div class="exdue"><div><b>${top[0]}</b><p>${top[1]}</p></div>${top[2]}</div>`}<div class="exlist">${sec('To do', l.filter(todo))}${sec('Done', l.filter(s => !todo(s))) || (l.length || !sets.length ? '' : `<p class="exnone">${tab === 'quiz' ? 'No quizzes yet' : 'No flashcards yet'}</p>`)}</div>`;
  }
  const run = o => { // the player in place of the list, with the way back in the bar
    playing = () => { playing = null; paint(); }; bar.innerHTML = `<button type="button" class="bcr">${o.set?.type === 'quiz' ? icon('prev') : ''}<span>Exercises</span></button>${o.set?.type === 'quiz' ? '' : `${icon('next', 'bsep')}<b>${o.set ? name(o.set) : 'Review'}</b>`}`; bar.querySelector('button').onclick = playing;
    const el = document.createElement('div'); box.replaceChildren(el); play(el, { ...o, close: playing });
  };
  box.addEventListener('click', async e => {
    if (playing) return; const x = e.target.closest('[data-x]')?.dataset.x, s = get(e.target.closest('.exrow')?.dataset.id);
    if (x === 'due') return run({ cards: dueOf(sets, Date.now()) });
    if (x === 'chat') return openSource(null);
    if (x === 'tab') { tab = e.target.closest('[data-v]').dataset.v; paint(); return box.querySelector(`[data-v="${tab}"]`).focus(); }
    if (x === 'del' && s) { if (await ask({ title: s.type === 'quiz' ? 'Delete this quiz' : 'Delete these flashcards', text: `<b class="pt">${esc(s.title)}</b> will be deleted. This can't be undone.`, ok: 'Delete', danger: true })) { sets.splice(sets.indexOf(s), 1); save(); paint(); drawAll(); } return; }
    if (s && s.items.length) run({ set: s, cards: s.items.map(c => ({ set: s, card: c })) });
  });
  return { ready, make, draw, get sets() { return sets; }, paint, show(v) { if (on !== v) settle?.(); on = v; if (v) paint(); }, home() { playing?.(); } };
}
