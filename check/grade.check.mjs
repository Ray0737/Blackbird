// The AI's marks for written answers: node check/grade.check.mjs
import assert from 'node:assert';
import { gradeText, readGrades } from '../src/grade.js';
const sent = JSON.parse(gradeText([{ q: 'What does it print?', answer: 'Age: 16', given: 'Age:16' }, { q: 'x', answer: 'y', accept: ['z'], given: 'z' }]));
assert.deepStrictEqual(sent[0], { n: 1, question: 'What does it print?', key: 'Age: 16', also: [], answer: 'Age:16' }); assert.deepStrictEqual(sent[1].also, ['z']);
// in a code fence with words around it, out of order, one missing and one without a real yes or no
const r = readGrades('Here:\n```json\n[{"n":2,"right":true,"why":"good"},{"n":1,"right":false,"why":" no space "},{"n":4,"right":"yes"}]\n```\nDone', 4);
assert.deepStrictEqual(r, [{ right: false, why: 'no space' }, { right: true, why: '' }, null, null]);
for (const bad of ['', 'Sorry', '[1, 2', '{"n":1}']) assert.throws(() => readGrades(bad, 1), /no marks/);
console.log('grade ok');
