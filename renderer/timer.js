// Timer: a Pomodoro clock that keeps going in every view, with a notification when it is time to rest or to come back.
// The rules are in pomo.js; the alarm itself is set in main.js, because a hidden page is slowed down.
import { icon, toast } from './ui.js';
import { after, checkPlan, fresh, leftOf, LIMITS, pause, show, start } from './pomo.js';

const KEY = 'bb-timer', NAMES = { study: 'Study', short: 'Short break', long: 'Long break' };
const tr = s => document.documentElement.lang === 'th' ? bbPrefs.tr(s) : s; // the notification is outside the page, so it is translated here

export function createTimer({ main, badge }) {
  let plan; try { plan = checkPlan(JSON.parse(localStorage.getItem(KEY))); } catch { plan = checkPlan(); }
  let c = fresh(plan), on = false, was = ''; const keep = () => localStorage.setItem(KEY, JSON.stringify(plan));
  const today = () => new Date().toLocaleDateString('sv'), done = () => { try { const d = JSON.parse(localStorage.getItem('bb-timer-day')); return d.day === today() ? d : { day: today(), n: 0 }; } catch { return { day: today(), n: 0 }; } };
  const words = p => p.phase === 'study' ? ['Back to work', `Round ${p.round} starts now.`] : [p.phase === 'long' ? 'Time for a long break' : 'Time for a break', `Rest for ${plan[p.phase]} minutes.`];

  main.innerHTML = `<div class="mbar"><b>Timer</b></div><div class="cal tim"><div class="clock"><div class="seg" role="radiogroup" aria-label="Timer">${Object.entries(NAMES).map(([k, n]) => `<button type="button" role="radio" data-ph="${k}">${n}</button>`).join('')}</div><h1 role="timer"></h1><p class="rnd"></p>
      <div class="row"><button type="button" class="btn primary" data-t="go"></button><button type="button" class="btn" data-t="skip">Skip</button><button type="button" class="btn ghost" data-t="reset">Start over</button></div><p class="tday"></p></div>
    <div class="tset"><h2>Lengths</h2><div class="setlist">${[['study', 'Study', 'min'], ['short', 'Short break', 'min'], ['long', 'Long break', 'min'], ['rounds', 'Rounds before a long break', '']].map(([k, n, u]) => `<label class="sr"><span class="st">${n}</span><input class="val" type="number" data-k="${k}" min="${LIMITS[k][0]}" max="${LIMITS[k][1]}" aria-label="${n}"><span class="unit">${u}</span></label>`).join('')}</div>
      <h2>Reminders</h2><div class="setlist">${[['next', 'Start the next part by itself', 'Off: it waits for you to press Start.'], ['notify', 'Notify me when a part ends', 'Also when Blackbird is behind other windows.'], ['away', 'Remind me to come back', 'While studying, when you stop using Blackbird for this long.']].map(([k, n, p]) => `<div class="sr"><div class="st"><b>${n}</b><p>${p}</p></div>${k === 'away' ? `<input class="val" type="number" data-k="awayMin" min="${LIMITS.awayMin[0]}" max="${LIMITS.awayMin[1]}" aria-label="Minutes away"><span class="unit">min</span>` : ''}<button type="button" class="toggle" role="switch" data-sw="${k}" aria-label="${n}"><i class="sw"></i></button></div>`).join('')}</div></div></div>`;
  const q = s => main.querySelector(s);

  // what main.js has to know: when this part ends, and whether to watch for you leaving
  function arm() {
    if (c.end === null) { bb.alarm(null); bb.watchAway(0); return; }
    const [title, body] = words(after(c, plan)); bb.alarm({ at: c.end, ...(plan.notify ? { title: tr(title), body: tr(body) } : {}) });
    if (plan.away && c.phase === 'study') bb.watchAway(plan.awayMin, tr('Still studying?'), tr('Your timer is running. Come back when you are ready.')); else bb.watchAway(0);
  }
  function set(next) { c = next; arm(); paint(); }
  function ended() { // a part ran out: count it, go on
    if (c.phase === 'study') { const d = done(); d.n++; localStorage.setItem('bb-timer-day', JSON.stringify(d)); }
    const n = after(c, plan); toast(words(n)[0]); set(plan.next ? start(n, Date.now()) : n);
  }
  function tick() {
    const now = Date.now(); if (c.end !== null && now >= c.end) return ended();
    const t = show(leftOf(c, now)), b = c.end === null ? '' : t; if (badge.textContent !== b) badge.textContent = b;
    if (on && was !== t) { was = t; q('h1').textContent = t; }
  }
  function paint() {
    was = ''; tick(); if (!on) return;
    main.querySelectorAll('[data-ph]').forEach(b => { b.classList.toggle('on', b.dataset.ph === c.phase); b.setAttribute('aria-checked', b.dataset.ph === c.phase); });
    q('.rnd').textContent = `Round ${c.round} of ${plan.rounds}`; q('[data-t="go"]').textContent = c.end !== null ? 'Pause' : c.left < plan[c.phase] * 6e4 ? 'Go on' : 'Start';
    const n = done().n; q('.tday').textContent = n ? `${n} done today` : '';
    for (const i of main.querySelectorAll('[data-k]')) if (i !== document.activeElement) i.value = plan[i.dataset.k];
    for (const s of main.querySelectorAll('[data-sw]')) { s.classList.toggle('on', plan[s.dataset.sw]); s.setAttribute('aria-checked', plan[s.dataset.sw]); }
  }
  main.addEventListener('click', e => {
    const t = e.target.closest('[data-t]')?.dataset.t, ph = e.target.closest('[data-ph]')?.dataset.ph, sw = e.target.closest('[data-sw]')?.dataset.sw, now = Date.now();
    if (t === 'go') set(c.end === null ? start(c, now) : pause(c, now)); else if (t === 'skip') { const n = after(c, plan); set(c.end === null ? n : start(n, now)); }
    else if (t === 'reset') set(fresh(plan)); else if (ph && ph !== c.phase) set(fresh(plan, ph, c.round)); else if (sw) { plan[sw] = !plan[sw]; keep(); arm(); paint(); }
  });
  main.addEventListener('change', e => {
    const k = e.target.dataset.k; if (!k) return; const old = plan[k]; plan = checkPlan({ ...plan, [k]: e.target.value || old }); e.target.value = plan[k]; keep();
    if (k === c.phase && c.end === null && c.left === old * 6e4) c = fresh(plan, c.phase, c.round); // not begun yet: the new length counts at once
    arm(); paint();
  });
  main.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.val')) e.target.blur(); });
  bb.onAlarm(() => tick()); bb.onAway(() => toast('Still studying? Your timer is running.'));
  setInterval(tick, 250);
  return { paint, show(v) { on = v; if (v) paint(); }, get state() { return { c, plan }; } };
}
