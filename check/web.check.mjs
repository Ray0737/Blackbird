// The exported web page: nothing private goes along, only multiple choice, and the page's own rule lets its script run
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { webPage, webSet } from '../src/webpage.js';
import { checkCards, checkQuiz } from '../renderer/study.js';
const dir = fileURLToPath(new URL('../renderer', import.meta.url));
const quiz = { id: 'ab12cd34', type: 'quiz', title: 'Waves </script><b>', at: 1, from: 'PRIVATE-chat', src: { key: 'k', name: 'PRIVATE.pdf' }, topic: { m: 'PRIVATE-m' }, best: 77, runs: [{ at: 1, right: 0, total: 1, given: ['PRIVATE-answer'] }],
  items: checkQuiz([{ q: 'Which </script><script>alert(1)</script>?', choices: ['a', 'b'], answer: 'b', why: 'so', page: 3 }, { q: 'WRITTEN', answer: 'x' }]) };
const { set, left } = webSet(quiz); assert.deepStrictEqual([set.items.length, left, set.runs.length], [1, 1, 0]);
assert.throws(() => webSet({ ...quiz, items: quiz.items.slice(1) }), /multiple choice/);
const cards = webSet({ id: 'missed', type: 'cards', title: 'Missed questions', at: 1, runs: [], items: checkCards([{ front: 'f', back: 'b' }], 5).map(c => ({ ...c, src: { name: 'PRIVATE.pdf' }, from: 'PRIVATE', box: 3 })) }).set;
for (const [s, lang] of [[set, 'en'], [set, 'th'], [cards, 'en']]) {
  const html = webPage(s, { dir, lang }), js = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  for (const no of ['PRIVATE', 'WRITTEN', 'Anthropic Sans";src', '<script>alert']) assert.ok(!html.includes(no), no + ' is in the page');
  assert.strictEqual(html.match(/<\/script>/gi).length, 1); assert.ok(html.includes(`'sha256-${createHash('sha256').update(js).digest('base64')}'`)); assert.ok(!/^(import|export) /m.test(js));
  for (const [, n] of js.matchAll(/icon\('([a-z]+)'/g)) assert.ok(html.includes(`id="i-${n}"`), 'no icon ' + n);
}
console.log('web ok');
