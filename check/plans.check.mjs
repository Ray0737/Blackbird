// Self-check for the Calendar's days and plans: node check/plans.check.mjs
import assert from 'node:assert';
import { addDays, checkPlan, daysTo, isDay, nextDay, sortPlans, studyPlan, yearOf } from '../renderer/plans.js';

assert.ok(isDay('2028-02-29') && !isDay('2027-02-29') && !isDay('2027-13-01') && !isDay('2570-01-01') && !isDay('1/2/2027'));
assert.strictEqual(addDays('2027-12-31', 1), '2028-01-01'); assert.strictEqual(daysTo('2027-01-01', '2028-01-01'), 365);

const y = (date, o) => ({ id: date, title: date, date, time: '', note: '', yearly: true, ...o });
assert.strictEqual(nextDay(y('2020-03-05'), '2027-03-05'), '2027-03-05'); assert.strictEqual(nextDay(y('2020-03-05'), '2027-03-06'), '2028-03-05');
assert.strictEqual(nextDay(y('2029-03-05'), '2027-03-06'), '2029-03-05', 'not before its first day');
assert.strictEqual(nextDay(y('2024-02-29'), '2027-01-01'), '2027-03-01'); assert.strictEqual(nextDay(y('2020-03-05', { yearly: false }), '2027-01-01'), '2020-03-05');

const now = new Date(2027, 0, 1, 10, 0), list = [y('2026-12-30', { yearly: false }), y('2027-01-01', { yearly: false }), y('2027-01-02', { yearly: false, time: '08:00' }), y('2027-01-01', { id: 'late', yearly: false, time: '11:00' }), y('2020-01-01', { id: 'ny' })];
let s = sortPlans(list, now);
assert.strictEqual(s.next.p.id, 'late', 'the next one still to start, not the whole-day one'); assert.strictEqual(s.past.length, 1); assert.strictEqual(s.coming.length, 4); assert.strictEqual(s.coming.at(-1).left, 1);
assert.strictEqual(sortPlans([list[4]], now).next.day, '2028-01-01', 'a yearly plan that is today counts to next year');
assert.strictEqual(sortPlans([], now).next, null);

const cells = yearOf([...list, y('2020-12-29', { id: 'twice' })], now);
assert.strictEqual(cells.length, 371); assert.strictEqual(cells[0].day, '2026-12-27', 'Sunday of this week');
assert.strictEqual(cells[5].day, '2027-01-01'); assert.strictEqual(cells[5].plans.length, 3);
assert.strictEqual(cells.filter(c => c.plans.some(p => p.id === 'twice')).length, 2, 'a yearly plan shows twice when both days are in view');

const p = checkPlan({ title: '  Physics   exam ', date: '2027-01-15', time: '09:00' });
assert.deepStrictEqual(p, { title: 'Physics exam', date: '2027-01-15', time: '09:00', note: '', yearly: false, kind: 'other', tasks: [] });
assert.strictEqual(checkPlan({ kind: 'competition' }, p).kind, 'competition'); assert.strictEqual(checkPlan({ title: 'x' }, checkPlan({ kind: 'school' }, p)).kind, 'school', 'kept by other changes');
const t = checkPlan({ tasks: [{ text: '  Book  it ', done: true }, { text: ' ' }, { text: 'Pay' }] }, p);
assert.deepStrictEqual(t.tasks, [{ text: 'Book it', done: true }, { text: 'Pay', done: false }]); assert.strictEqual(checkPlan({ note: 'x' }, t).tasks.length, 2, 'other changes keep the checklist'); assert.deepStrictEqual(p.tasks, []);
assert.strictEqual(checkPlan({ time: '' }, p).time, ''); assert.strictEqual(checkPlan({ date: '2027-01-16' }, p).title, 'Physics exam');
for (const bad of [{ title: ' ' }, { date: '2570-01-15' }, { date: '2027-02-30' }, { time: '9am' }, { time: '24:00' }, { note: 'x'.repeat(2001) }, { tasks: 'a' }, { kind: 'red' }, { kind: 'toString' }, { tasks: Array(51).fill({ text: 'a' }) }]) assert.throws(() => checkPlan(bad, p));
{ // a study plan: every topic once before the exam, known ones only in the review, review days last, only on the days chosen
  const ex = { id: 'e', title: 'Exam' }, l = studyPlan({ exam: ex, date: '2027-02-15', start: '2027-02-01', topics: ['A', 'a ', 'B', 'C', { title: 'D', known: true }, ' '] }), learn = l.filter(p => p.title.startsWith('Study')), again = l.filter(p => p.title.startsWith('Review'));
  assert.deepStrictEqual(learn.flatMap(p => p.tasks.map(t => t.text)), ['A', 'B', 'C']); assert.deepStrictEqual([...new Set(again.flatMap(p => p.tasks.map(t => t.text)))].sort(), ['A', 'B', 'C', 'D']); assert.ok(l.every(p => p.date >= '2027-02-01' && p.date < '2027-02-15' && checkPlan(p).exam === 'e')); assert.ok(learn.at(-1).date < again[0].date); assert.strictEqual(again.at(-1).date > '2027-02-11', true);
  const many = studyPlan({ exam: ex, date: '2027-02-15', start: '2027-02-01', days: [6, 0], topics: Array.from({ length: 30 }, (_, i) => 'T' + i) }); assert.ok(many.every(p => [0, 6].includes(new Date(p.date).getUTCDay()))); assert.strictEqual(many.filter(p => p.title.startsWith('Study')).flatMap(p => p.tasks).length, 30);
  assert.throws(() => studyPlan({ exam: ex, date: '2027-02-01', start: '2027-02-01', topics: ['A'] }), /no day/); assert.throws(() => studyPlan({ exam: ex, date: '2027-02-15', start: '2027-02-01', topics: [] }), /topic/); assert.throws(() => studyPlan({ exam: ex, date: '2027-02-03', start: '2027-02-01', topics: Array.from({ length: 200 }, (_, i) => 'T' + i) }), /Too many/); }
console.log('plans ok');
