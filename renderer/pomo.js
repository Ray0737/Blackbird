// The Pomodoro clock's rules: no page, so check/pomo.check.mjs can run it alone.
// A clock is { phase: 'study' | 'short' | 'long', round, left (ms), end (when it runs out, null while paused) }.
export const PLAN = { study: 25, short: 5, long: 15, rounds: 4, next: true, notify: true, away: true, awayMin: 5 };
export const LIMITS = { study: [1, 180], short: [1, 60], long: [1, 120], rounds: [1, 12], awayMin: [1, 60] };
export function checkPlan(p) {
  const out = { ...PLAN };
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) { const v = Math.round(Number(p?.[k])); if (Number.isFinite(v) && v) out[k] = Math.min(hi, Math.max(lo, v)); }
  for (const k of ['next', 'notify', 'away']) if (typeof p?.[k] === 'boolean') out[k] = p[k];
  return out;
}
const MIN = 6e4;
export const fresh = (plan, phase = 'study', round = 1) => ({ phase, round, left: plan[phase] * MIN, end: null });
export const leftOf = (c, now) => c.end === null ? c.left : Math.max(0, c.end - now);
export const start = (c, now) => c.end !== null ? c : { ...c, end: now + c.left };
export const pause = (c, now) => ({ ...c, left: leftOf(c, now), end: null });
// what comes after this one: a break after studying (a long one after the last round), then the next round
export function after(c, plan) {
  if (c.phase === 'study') return fresh(plan, c.round >= plan.rounds ? 'long' : 'short', c.round);
  return fresh(plan, 'study', c.phase === 'long' ? 1 : c.round + 1);
}
export const show = ms => { const s = Math.ceil(ms / 1000), two = n => String(n).padStart(2, '0'); return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
