// Self-check for the Pomodoro clock: node check/pomo.check.mjs
import assert from 'node:assert';
import { after, checkPlan, fresh, leftOf, pause, PLAN, show, start } from '../renderer/pomo.js';

const now = 1e12, MIN = 6e4;
assert.deepStrictEqual(checkPlan({ study: 500, short: -3, long: 'x', rounds: 2.4, next: false, notify: 1 }), { ...PLAN, study: 180, short: 1, rounds: 2, next: false }); assert.deepStrictEqual(checkPlan(null), PLAN);
let c = fresh(PLAN); assert.strictEqual(leftOf(c, now), 25 * MIN);
c = start(c, now); assert.strictEqual(leftOf(c, now + 5 * MIN), 20 * MIN); assert.strictEqual(start(c, now + 9), c, 'starting twice changes nothing');
c = pause(c, now + 5 * MIN); assert.strictEqual(leftOf(c, now + 99 * MIN), 20 * MIN, 'a paused clock waits'); c = start(c, now + 60 * MIN); assert.strictEqual(leftOf(c, now + 200 * MIN), 0);
const seen = []; c = fresh(PLAN); for (let i = 0; i < 9; i++) { seen.push(c.phase[0] + c.round); c = after(c, PLAN); } assert.deepStrictEqual(seen, ['s1', 's1', 's2', 's2', 's3', 's3', 's4', 'l4', 's1'], 'a long break after the fourth round, then from the start');
assert.deepStrictEqual([show(25 * MIN), show(900), show(0), show(90 * MIN)], ['25:00', '00:01', '00:00', '1:30:00']);
console.log('pomo ok');
