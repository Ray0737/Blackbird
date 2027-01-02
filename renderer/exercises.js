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

  // ---- the player: one question or card at a time in el. list = [{ set, card }] for cards; close() goes back
  function play(el, { set, cards, close }) {
    const quiz = set?.type === 'quiz', list = quiz ? set.items.slice() : cards.slice(), total = list.length, missed = []; let i = 0, right = 0, shown = false;
    const box = document.createElement('div'); box.className = 'play'; box.tabIndex = -1; el.replaceChildren(box);
    const src = () => { const x = quiz ? list[i] : list[i].card, s = quiz ? set.src : x.src ?? list[i].set.src; return s && x.page ? `<button type="button" class="link" data-p="src">Page ${x.page}</button>` : ''; };
    const foot = (more = '') => `<div class="row pfoot"><span class="pn">${Math.min(i + 1, list.length)} / ${list.length}</span>${shown ? src() : ''}<span class="grow"></span>${more}<button type="button" class="btn ghost sq" data-p="close" title="Close" aria-label="Close">${icon('x')}</button></div>`;
    const bar = () => `<i class="pbar"><i style="width:${i / list.length * 100}%"></i></i>`;
    function draw() {
      if (i >= list.length) return end();
      requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
      if (quiz) {
        const q = list[i];
        box.innerHTML = `${bar()}<p class="pq pt">${esc(q.q)}</p>${q.choices ? `<div class="opts" role="group">${q.choices.map((c, n) => `<button type="button" class="opt" data-c="${n}"><span>${'ABCDEF'[n]}</span><b class="pt">${esc(c)}</b></button>`).join('')}</div>`
          : `<div class="short"><input class="sin" autocomplete="off" spellcheck="false" maxlength="600" placeholder="Your answer" aria-label="Your answer"></div>`}<div class="pwhy" aria-live="polite"></div>${foot(q.choices ? '' : '<button type="button" class="btn primary" data-p="check">Check</button>')}`;
        box.querySelector('.sin')?.focus(); if (q.choices) box.focus();
      } else {
        const { card } = list[i];
        box.innerHTML = `${bar()}<button type="button" class="fcard${shown ? ' back' : ''}" data-p="flip" aria-label="${shown ? 'Back' : 'Front'}"><span class="pt">${esc(shown ? card.back : card.front)}</span>${shown ? `<small class="pt">${esc(card.front)}</small>` : ''}</button>
          ${foot(shown ? '<button type="button" class="btn" data-p="no">Forgot</button><button type="button" class="btn primary" data-p="yes">Knew it</button>' : '<button type="button" class="btn primary" data-p="flip">Show the answer</button>')}`;
        box.focus();
      }
    }
    // the answer is in: what was right, why, and on to the next. A short answer in other words can be counted by hand
    function answered(ok, given, n) {
      const q = list[i]; shown = true; if (ok) right++; else missed.push(q);
      box.querySelectorAll('.opt').forEach((b, k) => { b.disabled = true; b.classList.toggle('good', q.choices[k] === q.answer); b.classList.toggle('bad', !ok && k === n); });
      const s = box.querySelector('.sin'); if (s) s.disabled = true;
      box.querySelector('.pwhy').innerHTML = `<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right' : 'Not quite'}</p>${ok && q.choices ? '' : q.choices ? '' : `<p class="pt">${esc(q.answer)}</p>`}${q.why && !ok ? `<p class="pt">${esc(q.why)}</p>` : ''}`;
      box.querySelector('.pfoot').outerHTML = foot(`${!ok && !q.choices && given ? '<button type="button" class="btn" data-p="count">Count it as right</button>' : ''}<button type="button" class="btn primary" data-p="next">${i + 1 < list.length ? 'Next' : 'Finish'}</button>`);
      box.querySelector('[data-p="next"]').focus();
    }
    const step = () => { i++; shown = false; draw(); };
    const check = () => { const v = box.querySelector('.sin')?.value.trim(); if (v && !shown) answered(isRight(list[i], v), v); };
    function rate(knew) {
      if (!shown) return; const { set: s, card } = list[i], at = s.items.findIndex(c => c.id === card.id);
      if (at >= 0) s.items[at] = mark(s.items[at], knew, Date.now());
      if (knew) { right++; if (s.id === MISSED && s.items[at]?.box >= 2) bb.weak([], [topic(card.from, card.front)]); } else list.push(list[i]); // a forgotten card comes round again before the end
      if (!knew && !missed.includes(card.id)) missed.push(card.id);
      save(); step();
    }
    function end() {
      const now = Date.now();
      if (quiz) {
        set.runs.push({ at: now, right, total }); set.runs = set.runs.slice(-50);
        if (missed.length) { addMissed(sets, set, missed, now); bb.weak(missed.map(q => topic(set.title, q.q)), []); }
        save(); onDone(set, `The user just took your quiz "${set.title}": ${right} of ${total} right.${missed.length ? ' They missed: ' + missed.map(q => q.q.slice(0, 160)).join(' | ') : ''}`, { right, total, missed: missed.map(q => q.q) });
      }
      box.innerHTML = `<div class="pend"><h2>${quiz ? `${right} of ${total} right` : 'All done'}</h2><p>${quiz ? missed.length ? 'What you missed is now in Missed questions, and comes back soon.' : 'Nothing missed.' : missed.length ? `${missed.length} forgotten, they come back sooner.` : 'You knew every one.'}</p>
        <div class="row">${quiz ? '<button type="button" class="btn" data-p="again">Try again</button>' : ''}<button type="button" class="btn primary" data-p="close">Done</button></div></div>`;
      box.querySelector('.btn.primary').focus(); drawAll(); if (on && !playing) paint();
    }
    box.onclick = e => {
      const c = e.target.closest('.opt'), p = e.target.closest('[data-p]')?.dataset.p;
      if (c && !shown) { const n = +c.dataset.c; return answered(list[i].choices[n] === list[i].answer, '', n); }
      if (p === 'check') check(); else if (p === 'next') step(); else if (p === 'flip') { shown = !shown; draw(); } else if (p === 'yes' || p === 'no') rate(p === 'yes');
      else if (p === 'count') { missed.pop(); right++; step(); } else if (p === 'src') { const x = quiz ? list[i] : list[i].card; openSource(quiz ? set.src : x.src ?? list[i].set.src, x.page); }
      else if (p === 'again') { i = right = 0; missed.length = 0; shown = false; draw(); } else if (p === 'close') close();
    };
    // keys: 1 to 6 or A to F pick an answer, Enter goes on, Space turns a card, then 1 = forgot and 2 = knew it
    box.onkeydown = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const typing = e.target.matches('input'), k = e.key.toLowerCase(), stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (typing) { if (k === 'enter') { stop(); check(); } return; }
      if (i >= list.length) return;
      if (quiz && !shown && list[i].choices) { const n = '123456'.includes(k) ? +k - 1 : 'abcdef'.indexOf(k), b = box.querySelectorAll('.opt')[n]; if (b) { stop(); b.click(); } }
      if (!quiz && !shown && (k === ' ' || k === 'enter') && !e.target.closest('.btn')) { stop(); shown = true; draw(); } else if (!quiz && shown && (k === '1' || k === '2')) { stop(); rate(k === '2'); }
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

  // ---- the view: what is due, then every set
  main.innerHTML = `<div class="mbar"><b>Exercises</b></div><div class="cal exs"></div>`;
  const box = main.querySelector('.exs');
  const row = s => {
    const due = s.type === 'cards' ? s.items.filter(c => c.due <= Date.now()).length : 0, last = s.runs.at(-1), best = s.runs.length ? Math.max(...s.runs.map(r => r.right)) : 0;
    const info = [count(s), s.type === 'quiz' ? last ? `last ${last.right} of ${last.total}` : 'Not taken yet' : due ? `${due} to review` : '', last && s.runs.length > 1 ? `best ${best}` : ''].filter(Boolean);
    return `<div class="exrow" data-id="${esc(s.id)}"><button type="button" class="exgo">${icon(ICO[s.type])}<span class="pb"><span${s.id === MISSED ? '' : ' class="pt"'}>${esc(s.title)}</span><small>${info.map(t => `<span>${t}</span>`).join('')}${s.src ? `<span class="pt">${esc(s.src.name)}</span>` : ''}</small></span><span class="pl">${day(s.at)}</span></button><button type="button" class="btn ghost sq" data-x="del" title="Delete" aria-label="Delete">${icon('trash')}</button></div>`;
  };
  function paint() {
    if (!on || playing) return;
    const due = dueOf(sets, Date.now()), q = sets.filter(s => s.type === 'quiz').reverse(), c = sets.filter(s => s.type === 'cards').reverse();
    const sec = (name, l) => l.length ? `<h2>${name}</h2>${l.map(row).join('')}` : '';
    box.innerHTML = !sets.length ? `<div class="cdown"><h1>Nothing to practise yet</h1><p>Ask for an explanation in a chat in Notebook, then press Quiz me or Flashcards.</p></div><button type="button" class="btn" data-x="chat">${icon('chat')}Start a chat</button>`
      : `<div class="cdown"><h1>${due.length ? `${due.length} card${due.length === 1 ? '' : 's'} to review` : 'Nothing to review now'}</h1><p>${due.length ? 'Cards you forget come back sooner, the ones you know come back later.' : 'Cards come back here when it is time to see them again.'}</p></div>${due.length ? '<button type="button" class="btn primary" data-x="due">Review</button>' : ''}<div class="exlist">${sec('Quizzes', q)}${sec('Flashcards', c)}</div>`;
  }
  const run = o => { playing = () => { playing = null; paint(); }; play(box, { ...o, close: playing }); };
  box.addEventListener('click', async e => {
    if (playing) return; const x = e.target.closest('[data-x]')?.dataset.x, s = get(e.target.closest('.exrow')?.dataset.id);
    if (x === 'due') return run({ cards: dueOf(sets, Date.now()) });
    if (x === 'chat') return openSource(null);
    if (x === 'del' && s) { if (await ask({ title: s.type === 'quiz' ? 'Delete this quiz' : 'Delete these flashcards', text: `<b class="pt">${esc(s.title)}</b> will be deleted. This can't be undone.`, ok: 'Delete', danger: true })) { sets.splice(sets.indexOf(s), 1); save(); paint(); drawAll(); } return; }
    if (s && s.items.length) run({ set: s, cards: s.items.map(c => ({ set: s, card: c })) });
  });
  return { ready, make, draw, get sets() { return sets; }, paint, show(v) { on = v; if (v) paint(); }, home() { playing?.(); } };
}
