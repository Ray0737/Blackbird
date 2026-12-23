// Self-check for the localhost MCP endpoint: node check/server.check.mjs
import assert from 'node:assert';
import { startServer } from '../src/server.js';

const calls = [];
const s = await startServer({ token: 'tok', call: async (key, name, args) => { calls.push([key, name, args]); if (key === 'deadbeef') throw new Error('That document is no longer open'); return { ok: 1 }; } });
const url = k => `http://127.0.0.1:${s.port}/mcp/${k}`;
const post = (k, body, token = 'tok') => fetch(url(k), { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: typeof body === 'string' ? body : JSON.stringify(body) });
try {
  assert.strictEqual((await post('abcdef12', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'wrong')).status, 401);
  assert.strictEqual((await fetch(`http://127.0.0.1:${s.port}/other`, { method: 'POST' })).status, 404);
  assert.strictEqual((await post('../x', { id: 1 })).status, 404);
  assert.strictEqual((await fetch(url('abcdef12'), { headers: { authorization: 'Bearer tok' } })).status, 405);
  assert.strictEqual((await post('abcdef12', 'not json')).status, 400);
  assert.strictEqual((await post('abcdef12', 'x'.repeat(2e6))).status, 413);
  assert.strictEqual((await post('abcdef12', { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const r = await post('abcdef12', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'doc_info', arguments: {} } });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual((await r.json()).result.content, [{ type: 'text', text: '{"ok":1}' }]);
  assert.deepStrictEqual(calls.at(-1), ['abcdef12', 'doc_info', {}]);
  // a tool call for a closed tab: a tool error, the server keeps going
  const gone = await (await post('deadbeef', { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'doc_info', arguments: {} } })).json();
  assert.deepStrictEqual(gone.result, { content: [{ type: 'text', text: 'That document is no longer open' }], isError: true });
  assert.strictEqual((await post('abcdef12', { jsonrpc: '2.0', id: 5, method: 'ping' })).status, 200);
} finally { s.close(); }
console.log('server ok');
