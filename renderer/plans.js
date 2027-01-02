// Plans and days for the Calendar: no page, no files, so check/plans.check.mjs can run it alone.
// A plan is { id, title, date: 'YYYY-MM-DD', time: 'HH:MM' or '', note, yearly, kind, tasks: [{ text, done }], exam (only a study day: the id of the plan it is for) }. Days are counted in UTC, so a clock change never loses one.
export const PLAN_KEY = 'ca1e0da5'; // the Calendar's own chat key, where a PDF has its hash
// what a plan is about: its name and colour (Catppuccin Mocha, and the site's blue for the rest)
export const KINDS = { admission: ['University', '#f38ba8'], competition: ['Competition', '#a6e3a1'], exam: ['School exam', '#cba6f7'], school: ['Assignment', '#f9e2af'], work: ['Work', '#94e2d5'], study: ['Study plan', '#f5c2e7'], other: ['Other', '#8fb8e0'] };
const pad = n => String(n).padStart(2, '0'), DAY = 864e5;
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const str = t => new Date(t).toISOString().slice(0, 10);
export const dayOf = now => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const timeOf = now => `${pad(now.getHours())}:${pad(now.getMinutes())}`;
export const isDay = s => /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(utc(s)) && str(utc(s)) === s;
export const addDays = (s, n) => str(utc(s) + n * DAY);
export const daysTo = (from, to) => Math.round((utc(to) - utc(from)) / DAY);
// the next time it happens, from day on; the last time for one that is over. 29 February falls on 1 March in other years
export function nextDay(p, day) {
  if (!p.yearly || p.date >= day) return p.date;
  const at = y => str(utc(y + p.date.slice(4))), y = +day.slice(0, 4);
  return at(y) >= day ? at(y) : at(y + 1);
}
const startOf = (p, day) => new Date(`${day}T${p.time || '00:00'}:00`);
const order = (a, b) => a.day.localeCompare(b.day) || (a.p.time || '').localeCompare(b.p.time || '') || a.p.title.localeCompare(b.p.title);
// { next: nearest one that has not started, coming: today and later, past: newest first }, each as { p, day, left, at }
export function sortPlans(plans, now) {
  const today = dayOf(now), all = plans.map(p => { const day = nextDay(p, today); return { p, day, left: daysTo(today, day), at: startOf(p, day) }; }).sort(order);
  // a yearly plan that started earlier today counts down to next year's
  const ahead = all.map(x => { if (x.at > now || !x.p.yearly) return x; const day = nextDay(x.p, addDays(today, 1)); return { ...x, day, at: startOf(x.p, day) }; });
  return { next: ahead.filter(x => x.at > now).sort((a, b) => a.at - b.at)[0] ?? null, coming: all.filter(x => x.left >= 0), past: all.filter(x => x.left < 0).reverse() };
}
// 53 weeks from this week's Sunday: [{ day, plans }], Sunday first
export function yearOf(plans, now) {
  const today = dayOf(now), start = addDays(today, -now.getDay()), cells = Array.from({ length: 371 }, (_, i) => ({ day: addDays(start, i), plans: [] }));
  for (const p of plans) for (let d = nextDay(p, start); ;) {
    const i = daysTo(start, d); if (i < 0 || i >= 371) break;
    cells[i].plans.push(p); if (!p.yearly) break; d = nextDay(p, addDays(d, 1));
  }
  return cells;
}
// the days to study before an exam: what is not known yet is spread from start on, in the order given; the last fifth of the days (7 at most) goes over everything again.
// topics: [{ title, known }], days = the weekdays you study (0 = Sunday). -> plans for checkPlan
export function studyPlan({ exam, date, topics, start, days = [0, 1, 2, 3, 4, 5, 6], th = false }) {
  const open = [], seen = new Set(); for (let d = start; d < date; d = addDays(d, 1)) if (days.includes(new Date(utc(d)).getUTCDay())) open.push(d);
  if (!open.length) throw new Error('There is no day to study before it: choose an earlier start or more days');
  const all = topics.map(t => ({ title: String(t?.title ?? t ?? '').replace(/\s+/g, ' ').trim().slice(0, 150), known: t?.known === true })).filter(t => t.title && !seen.has(t.title.toLowerCase()) && seen.add(t.title.toLowerCase()));
  if (!all.length) throw new Error('Choose at least one topic'); if (all.length > 300) throw new Error('at most 300 topics');
  const again = open.length < 3 ? 0 : Math.min(7, all.length, Math.max(1, Math.round(open.length / 5))), fresh = all.filter(t => !t.known || !again);
  const spread = (list, on, name) => { const n = Math.min(list.length, on.length); return Array.from({ length: n }, (_, i) => { const l = list.slice(Math.floor(i * list.length / n), Math.floor((i + 1) * list.length / n)); return { title: name(l).slice(0, 200), date: on[Math.floor(i * on.length / n)], kind: 'study', note: `${th ? 'สำหรับ' : 'For'} ${exam.title}`, exam: exam.id, tasks: l.map(t => ({ text: t.title, done: false })) }; }); };
  const out = [...spread(fresh, open.slice(0, open.length - again), l => l.length === 1 ? `${th ? 'อ่าน' : 'Study'} ${l[0].title}` : th ? `อ่าน ${l.length} เรื่อง` : `Study ${l.length} topics`), ...(again ? spread(all, open.slice(-again), () => `${th ? 'ทบทวน' : 'Review for'} ${exam.title}`) : [])];
  if (out.some(p => p.tasks.length > 50)) throw new Error('Too many topics for so few days: choose fewer topics or more days'); return out;
}
// what the popup or the AI sends, put on a plan (or an empty one); a wrong value throws words the AI can act on
export function checkPlan(c, base = { title: '', date: '', time: '', note: '', yearly: false, kind: 'other' }) {
  const p = { ...base, tasks: base.tasks ?? [] };
  if (c.title !== undefined) p.title = String(c.title).replace(/\s+/g, ' ').trim();
  if (c.date !== undefined) p.date = String(c.date);
  if (c.time !== undefined) p.time = String(c.time ?? '');
  if (c.note !== undefined) p.note = String(c.note ?? '').trim();
  if (c.yearly !== undefined) p.yearly = c.yearly === true;
  if (/^[\w-]{1,40}$/.test(c.exam ?? '')) p.exam = c.exam;
  p.kind = c.kind ?? base.kind ?? 'other';
  if (!Object.hasOwn(KINDS, p.kind)) throw new Error(`kind must be one of ${Object.keys(KINDS).join(', ')}, got ${p.kind}`);
  if (c.tasks !== undefined) {
    if (!Array.isArray(c.tasks)) throw new Error('tasks must be a list of { text, done }');
    p.tasks = c.tasks.map(t => ({ text: String(t?.text ?? '').replace(/\s+/g, ' ').trim(), done: t?.done === true })).filter(t => t.text);
    if (p.tasks.length > 50 || p.tasks.some(t => t.text.length > 300)) throw new Error('at most 50 tasks of 300 characters each');
  }
  if (!p.title || p.title.length > 200) throw new Error('title must be 1 to 200 characters');
  if (!isDay(p.date)) throw new Error(`date must be a real day as YYYY-MM-DD in the common era (Thai year 2570 = 2027), got ${p.date || 'nothing'}`);
  if (p.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)) throw new Error(`time must be HH:MM in 24 hours, or empty for the whole day, got ${p.time}`);
  if (p.note.length > 2000) throw new Error('note must be at most 2000 characters');
  return p;
}
