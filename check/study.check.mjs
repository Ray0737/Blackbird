// Self-check for quizzes, flashcards and the weak topics in the notes: node check/study.check.mjs
import assert from 'node:assert';
import { addMissed, checkQuiz, dueOf, isRight, keepRuns, makeSet, mark, MISSED, readSets, weakTopics } from '../renderer/study.js';

const now = Date.UTC(2027, 0, 2), DAY = 864e5;
const quiz = makeSet('quiz', { title: ' Cells ', questions: [{ q: 'Which makes energy?', choices: ['Nucleus', 'Mitochondria'], answer: 'mitochondria', why: 'It does respiration', page: 2 }, { q: 'Water?', answer: 'H2O', accept: ['water'] }] }, { id: 'a', src: { key: 'k', name: 'bio.pdf' }, now });
assert.strictEqual(quiz.title, 'Cells'); assert.strictEqual(quiz.items[0].answer, 'Mitochondria', 'the answer is the choice as written'); assert.strictEqual(quiz.items[0].page, 2);
assert.throws(() => checkQuiz([{ q: 'x', choices: ['a', 'b'], answer: 'c' }]), /one of its choices/); assert.throws(() => checkQuiz([{ q: 'x', choices: ['a', 'a '], answer: 'a' }]), /different choices/);
assert.strictEqual(checkQuiz([{ q: 'x', choices: ['12', '"12"'], answer: '"12"' }])[0].answer, '"12"'); assert.throws(() => checkQuiz([{ q: 'x', choices: ['Age: 16', 'age:16'], answer: 'Age:16' }]), /word for word/);
assert.throws(() => checkQuiz([]), /1 to 30/); assert.throws(() => checkQuiz([{ q: '', answer: 'x' }]), /question 1: q/); assert.throws(() => makeSet('cards', { title: 'x', cards: [{ front: 'a' }] }, { id: 'b', now }), /card 1: back/);
assert.ok(isRight(quiz.items[1], ' h2o. ') && isRight(quiz.items[1], 'Water') && !isRight(quiz.items[1], '') && !isRight({ answer: '3.5' }, '35') && !isRight({ answer: '-4' }, '4') && isRight({ answer: 'การหายใจ' }, 'การ หายใจ'));

// runs: the last 5 or 3 stay, a saved one always does, and the best score is not lost
{ const s = { type: 'quiz', runs: [9, 7, 1, 2, 3, 4, 5].map((right, i) => ({ right, ...(i === 1 ? { saved: true } : {}) })) }; keepRuns(s); assert.deepStrictEqual(s.runs.map(r => r.right), [7, 1, 2, 3, 4, 5]); assert.strictEqual(s.best, 9); const c = { type: 'cards', runs: [1, 2, 3, 4].map(right => ({ right })) }; keepRuns(c); assert.deepStrictEqual(c.runs.map(r => r.right), [2, 3, 4]); }
// known cards go further away each time; a forgotten one starts again
const cards = makeSet('cards', { title: 'Words', cards: [{ front: 'cat', back: 'แมว' }, { front: 'dog', back: 'หมา' }] }, { id: 'b', now });
let c = cards.items[0]; assert.strictEqual(dueOf([quiz, cards], now).length, 2);
c = mark(c, true, now); assert.strictEqual(c.due, now + DAY); c = mark(c, true, now); assert.strictEqual(c.due, now + 3 * DAY); for (let i = 0; i < 9; i++) c = mark(c, true, now); assert.strictEqual(c.due, now + 30 * DAY);
c = mark(c, false, now); assert.deepStrictEqual([c.box, c.due], [0, now + 6e5]);

// what you got wrong becomes one card each, and missing it again never doubles it
const sets = [quiz, cards]; addMissed(sets, quiz, [quiz.items[0]], now); addMissed(sets, quiz, quiz.items, now + 1);
const m = sets.find(s => s.id === MISSED); assert.strictEqual(sets.length, 3); assert.strictEqual(m.items.length, 2); assert.match(m.items[0].back, /^Mitochondria\n\nIt does/); assert.deepStrictEqual([m.items[0].page, m.items[0].src.name, m.items[1].page], [2, 'bio.pdf', undefined]);
assert.strictEqual(new Set(m.items.map(i => i.id)).size, 2); assert.strictEqual(readSets(JSON.parse(JSON.stringify([...sets, null, { id: 1 }, { id: 'x', type: 'evil' }]))).length, 3); assert.deepStrictEqual(readSets({}), []);

// the weak topics keep to their own part of the notes
let t = weakTopics('Likes short answers', ['Cells: energy']); assert.strictEqual(t, 'Likes short answers\n\n## Weak topics\n- Cells: energy');
t = weakTopics(t + '\n\n## Next\nChapter 4', ['Optics', 'Cells: energy']); assert.strictEqual(t, 'Likes short answers\n\n## Weak topics\n- Optics\n- Cells: energy\n\n## Next\nChapter 4');
assert.strictEqual(weakTopics(t, [], ['Optics', 'Cells: energy']), 'Likes short answers\n\n## Next\nChapter 4'); assert.strictEqual(weakTopics('', [], ['x']), '');
assert.strictEqual(weakTopics('', Array.from({ length: 30 }, (_, i) => 't' + i)).split('\n').length, 21);
console.log('study ok');
