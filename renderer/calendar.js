// Calendar: the next year as squares (coloured by what the plan is about; two kinds on a day share the square), a countdown to the next plan, every plan below,
// and its own chat. Plans change only through put() and drop(), for the AI and the popup alike; saved on every change.
import { createChat } from './chat.js';
import { ask, icon, popup } from './ui.js';
import { addDays, checkPlan, dayOf, daysTo, isDay, KINDS, nextDay, PLAN_KEY, sortPlans, timeOf, yearOf } from './plans.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (day, o) => new Date(day + 'T00:00:00').toLocaleDateString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', o);
const kindsOf = l => Object.keys(KINDS).filter(k => l.some(p => p.kind === k));
// one colour, or equal slanted stripes of each
const fill = ks => `background:${ks.length > 1 ? `linear-gradient(135deg,${ks.map((k, i) => `${KINDS[k][1]} ${i * 100 / ks.length}% ${(i + 1) * 100 / ks.length}%`).join(',')})` : KINDS[ks[0]][1]}`;
const dot = k => `<i class="kdot" style="${fill([k])}"></i>`;
const LONG = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
const away = n => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 0 ? `in ${n} days` : n === -1 ? 'Yesterday' : `${-n} days ago`;

export function createPlanner({ main, chatBox, settings, files, notes }) {
  const plans = [];
  // nothing is written before the saved plans are read: a failed read must never end in an empty file
  const ready = bb.plans().then(l => { plans.push(...l.flatMap(p => { try { return [{ id: p.id, ...checkPlan(p) }]; } catch { return []; } })); paint(); });
  let on = false, today = '', next = null, pastOpen = false;
  const unfolded = new Map(); // plan id -> its checklist is open or not, once you have clicked it
  const done = () => { paint(); return bb.savePlans(plans); };
  const find = id => { const i = plans.findIndex(p => p.id === id); if (i < 0) throw new Error(`No plan with id ${id}: call list_plans`); return i; };
  async function put(c, id) {
    await ready;
    if (id) { const i = find(id); plans[i] = checkPlan(c, plans[i]); await done(); return plans[i]; }
    const p = { id: crypto.randomUUID().slice(0, 8), ...checkPlan(c) }; plans.push(p); await done(); return p;
  }
  async function drop(id) { await ready; plans.splice(find(id), 1); await done(); return { removed: id }; }

  main.innerHTML = `<div class="mbar"><b>Calendar</b><button class="btn ghost sq" data-a="new" title="New plan" aria-label="New plan">${icon('plus')}</button></div><div class="cal"></div>`;
  const box = main.querySelector('.cal');
  // a checklist under its plan: how far it is, then the tasks to tick; the nearest unfinished one starts open
  const list = (p, open) => p.tasks.length ? `<details class="tasks" data-id="${esc(p.id)}"${open ? ' open' : ''}><summary>${icon('next')}<span>${p.tasks.filter(t => t.done).length} of ${p.tasks.length} done</span></summary>${p.tasks.map((t, i) => `<label class="task"><input type="checkbox" data-n="${i}"${t.done ? ' checked' : ''}><span class="pt">${esc(t.text)}</span></label>`).join('')}</details>` : '';
  const row = ({ p, day, left }) => `<button class="plan" data-id="${esc(p.id)}"><span class="pd">${fmt(day, LONG)}</span><span class="pb"><span class="ptl" title="${KINDS[p.kind][0]}">${dot(p.kind)}<span class="pt">${esc(p.title)}</span></span>${p.time || p.yearly || p.note ? `<small>${p.time ? `<span>${p.time}</span>` : ''}${p.yearly ? '<span>Every year</span>' : ''}${p.note ? `<span class="pt">${esc(p.note)}</span>` : ''}</small>` : ''}</span><span class="pl">${away(left)}</span></button>${list(p, unfolded.get(p.id) ?? p.id === first)}`;
  let first = null;
  function paint() {
    if (!on) return;
    const now = new Date(), s = sortPlans(plans, now), cells = yearOf(plans, now); today = dayOf(now); next = s.next;
    first = s.coming.find(x => x.p.tasks.some(t => !t.done))?.p.id;
    const weeks = Array.from({ length: 53 }, (_, w) => {
      // a month's name stands over the first week that has its 1st; not at the far right, where it would be cut off
      const first = cells.slice(w * 7, w * 7 + 7).find(c => c.day.endsWith('-01')) ?? (w ? null : cells[now.getDay()]);
      const month = first && w < 52 ? fmt(first.day, { month: 'short' }) : '';
      return `<div data-m="${month}">${cells.slice(w * 7, w * 7 + 7).map((c, d) => {
        // the hover: the date, then a line for each plan
        const t = [fmt(c.day, LONG), ...(c.plans.length ? c.plans.map(p => `${p.time ? p.time + ' ' : ''}${p.title}`).sort() : [document.documentElement.lang === 'th' ? 'ไม่มีแผน' : 'No plans'])].join('\n');
        return `<button tabindex="-1" data-day="${c.day}"${!w && d % 2 ? ` data-w="${fmt(c.day, { weekday: 'short' })}"` : ''} class="${c.plans.length ? 'has' : ''}${c.day === today ? ' now' : ''}"${c.plans.length ? ` style="${fill(kindsOf(c.plans))}"` : ''} title="${esc(t)}" aria-label="${esc(t)}"></button>`;
      }).join('')}</div>`;
    });
    box.innerHTML = `<div class="cdown">${next ? `<h1 role="timer"></h1><p><span>until</span> <span class="pt">${esc(next.p.title)}</span></p>` : '<h1>Nothing planned yet</h1><p>Click a day, or ask in the chat</p>'}</div>
      <div class="yearw"><div class="year">${weeks.join('')}</div></div>${plans.length ? `<div class="legend">${kindsOf(plans).map(k => `<span>${dot(k)}<span>${KINDS[k][0]}</span></span>`).join('')}</div>` : ''}
      <div class="plans">${s.coming.map(row).join('')}</div>${s.past.length ? `<details class="plans"${pastOpen ? ' open' : ''}><summary>${icon('next')}<span>Past</span></summary>${s.past.map(row).join('')}</details>` : ''}`;
    box.querySelector('details.plans')?.addEventListener('toggle', e => { if (e.target === e.currentTarget) pastOpen = e.target.open; });
    tick();
  }
  function tick() {
    if (!on) return;
    const now = new Date(); if (dayOf(now) !== today || (next && next.at <= now)) return paint(); // midnight, or it has started
    if (!next) return;
    const s = Math.ceil((next.at - now) / 1000), d = Math.floor(s / 86400), two = n => String(n).padStart(2, '0');
    box.querySelector('.cdown h1').textContent = `${d ? `${d} day${d > 1 ? 's' : ''} ` : ''}${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  }
  setInterval(tick, 1000);
  box.addEventListener('click', e => { const d = e.target.closest('.tasks summary')?.parentElement; if (d) unfolded.set(d.dataset.id, !d.open); });
  box.addEventListener('change', e => {
    const n = e.target.dataset.n, id = e.target.closest('.tasks')?.dataset.id; if (!id) return;
    unfolded.set(id, true); // ticking the last one does not fold it under your hand
    const p = plans[find(id)]; put({ tasks: p.tasks.map((t, i) => i === +n ? { ...t, done: e.target.checked } : t) }, id);
    setTimeout(() => box.querySelector(`.tasks[data-id="${CSS.escape(id)}"] [data-n="${n}"]`)?.focus()); // painted again: the keyboard stays where it was
  });

  // one popup to add and to change a plan: the name, then a row each for the day, the time and every year, its kind, a checklist, then a note; laid out like the Contact popup of about me 3
  function edit(p, first = dayOf(new Date())) {
    const d = document.createElement('dialog'), v = { date: p?.date ?? first, time: p?.time ?? '', yearly: !!p?.yearly };
    d.className = 'pop planpop'; d.setAttribute('aria-label', p ? 'Edit plan' : 'New plan');
    const line = (a, ico, name, end, more = '') => `<button type="button" class="prow" data-a="${a}" ${more}>${icon(ico)}<span>${name}</span>${end}</button>`;
    d.innerHTML = `<form method="dialog"><div class="phead"><h1>${p ? 'Edit plan' : 'New plan'}</h1><button class="btn ghost sq" type="button" data-a="no" aria-label="Close">${icon('x')}</button></div>
      <input name="title" maxlength="200" placeholder="What is it?" aria-label="Title" autocomplete="off" value="${esc(p?.title ?? '')}">
      <h2>When</h2><div class="prows">${line('date', 'cal', 'Date', '<b class="pd"></b>', 'aria-haspopup="dialog"')}${line('time', 'clock', 'Time', '<b></b>', 'aria-haspopup="dialog"')}${line('yearly', 'refresh', 'Every year', '<i class="sw"></i>', 'role="switch"')}</div>
      <h2>Type</h2><div class="kinds" role="radiogroup" aria-label="Type">${Object.entries(KINDS).map(([k, [n]]) => `<label><input type="radio" name="kind" value="${k}"${k === (p?.kind ?? 'other') ? ' checked' : ''}>${dot(k)}<span>${n}</span></label>`).join('')}</div>
      <h2>Checklist</h2><div class="tedit" role="group" aria-label="Checklist"></div>
      <h2>Note</h2><textarea name="note" rows="5" maxlength="2000" placeholder="Add a note" aria-label="Note">${esc(p?.note ?? '')}</textarea>
      <div class="row end">${p ? '<button class="btn danger" type="button" data-a="del">Delete</button>' : ''}<span class="grow"></span><button class="btn primary" value="ok">Save</button></div></form>`;
    // the checklist: an empty line always waits at the end; Enter goes on to the next, Backspace in an empty one goes back
    const tl = d.querySelector('.tedit');
    const addT = (t = { text: '', done: false }, before = null) => {
      const r = document.createElement('div'); r.className = 'task';
      r.innerHTML = `<input type="checkbox" aria-label="Done"${t.done ? ' checked' : ''}><input class="tt" maxlength="300" placeholder="Add a task" aria-label="Task" autocomplete="off" value="${esc(t.text)}"><button type="button" class="btn ghost sq" data-t title="Remove task" aria-label="Remove task">${icon('x')}</button>`;
      tl.insertBefore(r, before); return r;
    };
    const tail = () => { if (!tl.lastChild || tl.lastChild.querySelector('.tt').value) addT(); };
    p?.tasks.forEach(t => addT(t)); tail(); tl.oninput = tail;
    tl.onkeydown = e => {
      const r = e.target.closest('.task'), t = e.target.closest('.tt'); if (!t || e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); if (t.value) (r.nextSibling.querySelector('.tt').value ? addT(undefined, r.nextSibling) : r.nextSibling).querySelector('.tt').focus(); }
      else if (e.key === 'Backspace' && !t.value && r.previousSibling) { e.preventDefault(); const back = r.previousSibling.querySelector('.tt'); if (r.nextSibling) r.remove(); back.focus(); }
    };
    tl.onclick = e => { const r = e.target.closest('[data-t]')?.closest('.task'); if (r) { const near = r.nextSibling; r.remove(); tail(); (near ?? tl.lastChild).querySelector('.tt').focus(); } };
    const tasks = () => [...tl.children].map(r => ({ text: r.querySelector('.tt').value, done: r.firstChild.checked }));
    const q = s => d.querySelector(s), name = q('[name=title]'), rowOf = a => q(`.prow[data-a=${a}]`);
    const show = () => {
      rowOf('date').dataset.v = v.date; rowOf('date').lastChild.textContent = fmt(v.date, LONG);
      rowOf('time').dataset.v = v.time; rowOf('time').lastChild.textContent = v.time || 'All day';
      rowOf('yearly').classList.toggle('on', v.yearly); rowOf('yearly').setAttribute('aria-checked', v.yearly);
      q('.btn.primary').disabled = !name.value.trim();
    };
    const all = () => ({ ...v, title: name.value, kind: q('[name=kind]:checked').value, tasks: tasks().filter(t => t.text), note: q('[name=note]').value }), before = JSON.stringify(all());
    document.body.append(d); d.showModal(); name.oninput = show; show(); name.focus();
    // a press outside closes it, unless something you wrote would be lost
    d.onpointerdown = e => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) && JSON.stringify(all()) === before) d.close(''); };
    d.onclick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'no') d.close('');
      else if (a === 'date') pickDay(rowOf('date'), v.date, x => { v.date = x; show(); });
      else if (a === 'time') pickTime(rowOf('time'), v.time, x => { v.time = x; show(); });
      else if (a === 'yearly') { v.yearly = !v.yearly; show(); }
      else if (a === 'del' && await ask({ title: 'Delete this plan', text: `<b class="pt">${esc(p.title)}</b> will be deleted. This can't be undone.`, ok: 'Delete plan', danger: true })) { d.close(''); drop(p.id); }
    };
    d.addEventListener('close', () => { d.remove(); if (d.returnValue === 'ok' && name.value.trim()) put(all(), p?.id); }, { once: true });
  }
  // a month to pick a day from: arrows move, PageUp and PageDown change the month, a blue dot = there are plans
  function pickDay(btn, day, done) {
    const box = popup(btn, 'Date'); if (!box) return;
    let at = day; const now = dayOf(new Date());
    const jump = n => { const [y, m, d] = at.split('-').map(Number), last = new Date(y, m - 1 + n + 1, 0); return dayOf(new Date(last.getFullYear(), last.getMonth(), Math.min(d, last.getDate()))); };
    const has = d => plans.some(p => p.date === d || (p.yearly && d > p.date && d.slice(5) === p.date.slice(5)));
    const go = (to, focus) => {
      if (!isDay(to)) return; at = to; const one = at.slice(0, 8) + '01', start = addDays(one, -new Date(one + 'T00:00:00').getDay()), days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
      box.el.innerHTML = `<div class="dhead"><span>${fmt(at, { month: 'long', year: 'numeric' })}</span><button type="button" class="btn ghost sq" data-m="-1" title="Previous month" aria-label="Previous month">${icon('prev')}</button><button type="button" class="btn ghost sq" data-m="1" title="Next month" aria-label="Next month">${icon('next')}</button></div>
        <div class="dgrid">${days.slice(0, 7).map(d => `<small>${fmt(d, { weekday: 'short' })}</small>`).join('')}${days.map(d => `<button type="button" data-d="${d}" tabindex="${d === at ? 0 : -1}" class="${d.slice(0, 7) === at.slice(0, 7) ? '' : 'far'}${d === day ? ' on' : ''}${d === now ? ' now' : ''}${has(d) ? ' has' : ''}" aria-label="${fmt(d, LONG)}">${+d.slice(8)}</button>`).join('')}</div>
        <button type="button" class="btn ghost dwide" data-d="${now}">Today</button>`;
      if (focus) box.el.querySelector(`.dgrid [data-d="${at}"]`).focus();
    };
    go(at, true); box.place();
    box.el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { go(jump(+b.dataset.m)); box.el.querySelector(`[data-m="${b.dataset.m}"]`).focus(); } else { done(b.dataset.d); box.close(); } };
    box.el.addEventListener('keydown', e => {
      const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], m = { PageUp: -1, PageDown: 1 }[e.key];
      if ((n || m) && e.target.closest('.dgrid')) { e.preventDefault(); go(n ? addDays(at, n) : jump(m), true); }
    });
  }
  // the hour, then the minute (which closes it); All day takes the time away
  function pickTime(btn, time, done) {
    const box = popup(btn, 'Time'); if (!box) return;
    let [h, m] = time ? time.split(':') : ['', ''];
    const nums = (n, step) => Array.from({ length: n }, (_, i) => String(i * step).padStart(2, '0'));
    const cells = (k, list, now) => list.map(x => `<button type="button" data-${k}="${x}"${x === now ? ' class="on"' : ''}>${k === 'n' ? ':' : ''}${x}</button>`).join('');
    const draw = () => { box.el.innerHTML = `<div class="dhead"><span>Hour</span></div><div class="tgrid">${cells('h', nums(24, 1), h)}</div><div class="dhead"><span>Minute</span></div><div class="tgrid">${cells('n', nums(12, 5), m)}</div><button type="button" class="btn ghost dwide" data-all>All day</button>`; };
    draw(); box.place(); box.el.querySelector('.on, [data-h="09"]').focus();
    box.el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('all' in b.dataset) { done(''); return box.close(); }
      if (b.dataset.h) { h = b.dataset.h; m ||= '00'; done(`${h}:${m}`); draw(); return box.el.querySelector(`[data-h="${h}"]`).focus(); }
      done(`${h || '09'}:${b.dataset.n}`); box.close();
    };
  }
  main.addEventListener('click', e => {
    const day = e.target.closest('[data-day]')?.dataset.day, id = e.target.closest('.plan')?.dataset.id;
    if (e.target.closest('[data-a="new"]')) edit(); else if (day) edit(null, day); else if (id) edit(plans[find(id)]);
  });

  // ---- its chat: kept like a PDF's, under its own key
  let chats = [], cid = null, turn = null, engine = '';
  let saveT = 0; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => bb.saveState(PLAN_KEY, { lines: [], chats, cid }), 300); };
  const now = () => chats.find(c => c.cid === cid), open = id => { cid = id; chat.load(now()?.log ?? []); chat.setHist(chats, cid); };
  const chat = createChat(chatBox, {
    notes,
    hint: 'Say what is coming, e.g. "Physics exam on 15 January at 9", or paste a picture of your timetable.',
    send: (text, opts) => {
      let c = now(); if (!c) { c = { cid: Date.now().toString(36), sid: null, title: text.replace(/\s+/g, ' ').slice(0, 48), at: Date.now(), log: [] }; chats.push(c); cid = c.cid; }
      const past = c.log.slice(); c.log.push({ kind: 'you', text, pics: opts.pics }); c.at = Date.now(); turn = c; engine = opts.engine; save(); chat.setHist(chats, cid);
      return bb.send(PLAN_KEY, text, { ...opts, session: (c.engine ?? 'claude') === opts.engine ? c.sid : null, past });
    },
    stop: () => bb.stop(PLAN_KEY), settings, pick: id => { open(id); save(); }, fresh: () => { open(null); save(); },
    more: () => [['New plan', () => edit()]],
  });
  open(null); chat.el.remove();
  const loaded = bb.loadState(PLAN_KEY).then(st => { chats = [...st.chats, ...chats]; if (!cid && chats.some(c => c.cid === st.cid)) open(st.cid); else chat.setHist(chats, cid); });

  // a screenshot pasted anywhere in the Calendar goes to its chat
  addEventListener('paste', e => { if (!on || e.target.closest?.('input,textarea,dialog')) return; const f = [...e.clipboardData.files].filter(f => f.type.startsWith('image/')); if (f.length) { e.preventDefault(); chat.addPics(f); } });

  const TOOLS = {
    list_plans: () => { const t = new Date(), day = dayOf(t); return { today: day, weekday: t.toLocaleDateString('en-GB', { weekday: 'long' }), time: timeOf(t), plans: plans.map(p => { const n = nextDay(p, day); return { ...p, next: n, in_days: daysTo(day, n) }; }) }; },
    add_plan: a => put(a), edit_plan: ({ id, ...c }) => put(c, String(id)), delete_plan: a => drop(String(a.id)), ...files,
  };
  return {
    chat,
    async pick(id) { await loaded; if (turn) return turn.cid === id; open(id); save(); return true; }, // from History
    show(v) { if (v !== on) { on = v; if (v) { chatBox.append(chat.el); const l = chat.el.querySelector('.log'); l.scrollTop = l.scrollHeight; } else chat.el.remove(); } if (v) paint(); }, // in the page only while it shows,
    paint,
    async tool(name, args) { if (!Object.hasOwn(TOOLS, name)) throw new Error(`${name} is not a calendar tool`); await ready; return TOOLS[name](args ?? {}); },
    item(item) {
      if (item.kind === 'init') { if (turn && item.session) { turn.sid = item.session; turn.engine = engine; } } else if (item.kind !== 'wait') turn?.log.push(item);
      if (item.kind === 'done') turn = null;
      save(); chat.add(item);
    },
  };
}
