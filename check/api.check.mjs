// The API-key engines' tool loop, against a fake server: node check/api.check.mjs
import assert from 'node:assert';
import { runApi, seed } from '../src/api.js';

// a fake fetch that answers with the given bodies in turn and remembers every request
const fake = replies => {
  const sent = [];
  const fn = async (url, o) => { sent.push({ url, headers: o.headers, body: JSON.parse(o.body) }); const r = replies.shift(); return { ok: r.status === undefined, status: r.status ?? 200, json: async () => r, text: async () => JSON.stringify(r) }; };
  return { fn, sent };
};
const calls = [];
const call = async (name, args) => { calls.push([name, args]); if (name === 'page_image') return { image: 'AAAA' }; if (name === 'delete_line') throw new Error('No line with id X'); return { id: 'L1', missing: [] }; };

// Anthropic: a tool call, an image, a failing tool, then the answer
{
  const { fn, sent } = fake([
    { stop_reason: 'tool_use', content: [{ type: 'text', text: 'Looking.' }, { type: 'tool_use', id: 't1', name: 'write_line', input: { page: 1, x: 1, y: 2, text: 'hi' } }, { type: 'tool_use', id: 't2', name: 'page_image', input: { page: 1 } }, { type: 'tool_use', id: 't3', name: 'delete_line', input: { id: 'X' } }] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done.' }] },
  ]);
  const items = [], messages = [];
  await runApi({ kind: 'anthropic', key: 'sk-test', model: 'claude-sonnet-5-5', system: 'SYS', messages, text: 'go', call, onItem: i => items.push(i), fetchFn: fn });
  assert.strictEqual(sent[0].url, 'https://api.anthropic.com/v1/messages');
  assert.strictEqual(sent[0].headers['x-api-key'], 'sk-test'); assert.strictEqual(sent[0].body.system, 'SYS');
  assert.deepStrictEqual(sent[0].body.tools.map(t => t.name), ['doc_info', 'page_text', 'page_image', 'write_line', 'edit_line', 'delete_line', 'draw', 'find_files', 'read_file']);
  assert.ok(sent[0].body.tools[0].input_schema, 'Anthropic wants input_schema');
  assert.deepStrictEqual(items.map(i => i.kind), ['text', 'tool', 'toolResult', 'tool', 'toolResult', 'tool', 'toolResult', 'text', 'done']);
  assert.deepStrictEqual(items.filter(i => i.kind === 'toolResult').map(i => i.ok), [true, true, false]);
  assert.ok(items.at(-1).ok);
  const results = sent[1].body.messages.at(-1).content;
  assert.strictEqual(results[1].content[0].type, 'image'); assert.strictEqual(results[1].content[0].source.data, 'AAAA');
  assert.strictEqual(results[2].is_error, true);
  assert.strictEqual(messages.length, 4, 'history: user, assistant, tool results, assistant'); // kept for the next turn
}

// OpenAI-style: tool_calls, an image comes back as a user message after the tool messages
{
  const { fn, sent } = fake([
    { choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'page_image', arguments: '{"page":1}' } }, { id: 'c2', type: 'function', function: { name: 'write_line', arguments: 'not json' } }] } }] },
    { choices: [{ message: { role: 'assistant', content: 'Placed.' } }] },
  ]);
  const items = [], messages = [];
  await runApi({ kind: 'openai', base: 'http://localhost:11434/v1/', key: 'k', model: 'llama', system: 'SYS', messages, text: 'go', call, onItem: i => items.push(i), fetchFn: fn });
  assert.strictEqual(sent[0].url, 'http://localhost:11434/v1/chat/completions');
  assert.strictEqual(sent[0].headers.authorization, 'Bearer k');
  assert.deepStrictEqual(sent[0].body.messages[0], { role: 'system', content: 'SYS' });
  assert.strictEqual(sent[0].body.tools[3].function.name, 'write_line');
  const m = sent[1].body.messages;
  assert.deepStrictEqual(m.slice(-3).map(x => x.role), ['tool', 'tool', 'user']);
  assert.match(m.at(-2).content, /arguments/i, 'bad JSON arguments become an error the model can read');
  assert.strictEqual(m.at(-1).content[0].image_url.url, 'data:image/png;base64,AAAA');
  assert.deepStrictEqual(items.map(i => i.kind), ['tool', 'toolResult', 'tool', 'toolResult', 'text', 'done']);
}

// errors end the turn with a readable message; a stop ends it too
{
  const { fn } = fake([{ status: 401, error: { message: 'invalid x-api-key' } }]);
  const items = [];
  await runApi({ kind: 'anthropic', key: 'bad', model: 'm', system: '', messages: [], text: 'go', call, onItem: i => items.push(i), fetchFn: fn });
  assert.deepStrictEqual(items, [{ kind: 'done', ok: false, error: 'API error 401: invalid x-api-key' }]);
  const ac = new AbortController(); ac.abort(); const it2 = [];
  await runApi({ kind: 'openai', base: 'http://x/v1', key: 'k', model: 'm', system: '', messages: [], text: 'go', call, onItem: i => it2.push(i), fetchFn: async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }, signal: ac.signal });
  assert.deepStrictEqual(it2, [{ kind: 'done', ok: false, error: 'Stopped.' }]);
}

// a server that is not running: say where and why
{
  const it = [];
  await runApi({ kind: 'openai', base: 'http://127.0.0.1:9/v1', key: 'k', model: 'm', system: '', messages: [], text: 'go', call, onItem: i => it.push(i), fetchFn: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } });
  assert.deepStrictEqual(it, [{ kind: 'done', ok: false, error: 'Could not reach http://127.0.0.1:9/v1/chat/completions (ECONNREFUSED). Is the server running and the address right?' }]);
}

// a chat from before a restart: its words come back as history (tools are not replayed)
assert.deepStrictEqual(seed('anthropic', [{ kind: 'you', text: 'a' }, { kind: 'text', text: 'b' }, { kind: 'text', text: 'c' }, { kind: 'tool', id: 1 }, { kind: 'you', text: 'd' }]),
  [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b\n\nc' }, { role: 'user', content: 'd' }]);
assert.deepStrictEqual(seed('openai', [{ kind: 'text', text: 'x' }, { kind: 'you', text: 'y' }]), [{ role: 'user', content: 'y' }], 'history may not start with the assistant');
console.log('api ok');
