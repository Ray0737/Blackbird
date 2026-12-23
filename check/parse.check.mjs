// Self-check for the stream-json parser: node check/parse.check.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseLine } from '../src/parse.js';

// a real recorded turn (claude 2.1.295): init, rate limit, one reply, result
const rec = readFileSync(new URL('rec1.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).flatMap(parseLine);
assert.deepStrictEqual(rec, [
  { kind: 'init', session: 'f6547407-badb-4b68-8002-8ad9028952c7' },
  { kind: 'text', text: 'Hello there, friend!' },
  { kind: 'done', ok: true },
]);

const line = o => JSON.stringify(o);
// a tool call, a thinking block (hidden) and text in one assistant message
assert.deepStrictEqual(parseLine(line({ type: 'assistant', message: { content: [
  { type: 'thinking', thinking: 'hmm' },
  { type: 'text', text: 'Placing it.' },
  { type: 'tool_use', id: 't1', name: 'mcp__doc__write_line', input: { page: 1 } },
] } })), [{ kind: 'text', text: 'Placing it.' }, { kind: 'tool', id: 't1', name: 'mcp__doc__write_line', input: { page: 1 } }]);
// tool results come back in a user message
assert.deepStrictEqual(parseLine(line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'off the page' }] } })),
  [{ kind: 'toolResult', id: 't1', ok: false }]);
assert.deepStrictEqual(parseLine(line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't2', content: 'ok' }] } })),
  [{ kind: 'toolResult', id: 't2', ok: true }]);
// a failed turn
assert.deepStrictEqual(parseLine(line({ type: 'result', subtype: 'error_during_execution', is_error: true })), [{ kind: 'done', ok: false, error: 'Claude could not finish (error_during_execution).' }]);
assert.deepStrictEqual(parseLine(line({ type: 'result', subtype: 'success', is_error: true, result: 'Credit balance is too low' })), [{ kind: 'done', ok: false, error: 'Credit balance is too low' }]);
// junk and unknown lines give nothing
for (const l of ['garbage', '', '{"type":"rate_limit_event"}', '{"type":"system","subtype":"hook_started"}', 'null', '[]']) assert.deepStrictEqual(parseLine(l), [], l);

console.log('parse ok');
