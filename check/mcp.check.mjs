// Self-check for the MCP JSON-RPC handler: node check/mcp.check.mjs
import assert from 'node:assert';
import { handleRpc, TOOLS, DESIGN_TOOLS } from '../src/mcp.js';

const calls = [];
const call = async (name, args) => {
  calls.push([name, args]);
  if (name === 'page_image') return { image: 'iVBOR' };
  if (name === 'delete_line') throw new Error('No line with id x');
  return { id: 'L1', missing: [] };
};
const rpc = (method, params, id = 1) => handleRpc({ jsonrpc: '2.0', id, method, params }, call);

const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude' } });
assert.strictEqual(init.result.protocolVersion, '2025-06-18');
assert.deepStrictEqual(init.result.capabilities, { tools: {} });
assert.strictEqual(init.result.serverInfo.name, 'blackbird');
assert.strictEqual(await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, call), null);

const list = await rpc('tools/list');
assert.deepStrictEqual(list.result.tools.map(t => t.name), ['doc_info', 'page_text', 'page_image', 'write_line', 'edit_line', 'delete_line', 'draw', 'find_files', 'read_file', 'make_quiz', 'make_cards', 'save_notes']);
assert.ok(TOOLS.every(t => t.description && t.inputSchema?.type === 'object'));
assert.ok(TOOLS.find(t => t.name === 'write_line').inputSchema.properties.spacing, 'no spacing on write_line');

const w = await rpc('tools/call', { name: 'write_line', arguments: { page: 1, x: 50, y: 80, text: '4' } }, 7);
assert.strictEqual(w.id, 7);
assert.deepStrictEqual(w.result, { content: [{ type: 'text', text: '{"id":"L1","missing":[]}' }] });
assert.deepStrictEqual(calls.at(-1), ['write_line', { page: 1, x: 50, y: 80, text: '4' }]);

const img = await rpc('tools/call', { name: 'page_image', arguments: { page: 1 } });
assert.deepStrictEqual(img.result.content, [{ type: 'image', data: 'iVBOR', mimeType: 'image/png' }]);

const bad = await rpc('tools/call', { name: 'delete_line', arguments: { id: 'x' } });
assert.deepStrictEqual(bad.result, { content: [{ type: 'text', text: 'No line with id x' }], isError: true });

const unknownTool = await rpc('tools/call', { name: 'rm_rf', arguments: {} });
assert.strictEqual(unknownTool.result.isError, true);
assert.strictEqual(calls.at(-1)[0], 'delete_line', 'unknown tool reached the document');

assert.strictEqual((await rpc('resources/list')).error.code, -32601);
assert.strictEqual((await rpc('ping')).result && typeof (await rpc('ping')).result, 'object');
// a design chat lists and runs only the design tools, and a PDF chat cannot call them
const drpc = (method, params) => handleRpc({ jsonrpc: '2.0', id: 9, method, params }, call, DESIGN_TOOLS);
assert.deepStrictEqual((await drpc('tools/list')).result.tools.map(t => t.name), ['design_info', 'add_page', 'edit_page', 'delete_page', 'move_page', 'set_design', 'page_image', 'list_images', 'see_image', 'find_files', 'read_file', 'export_design', 'save_notes']);
assert.strictEqual((await drpc('tools/call', { name: 'write_line', arguments: { page: 1 } })).result.isError, true);
assert.strictEqual((await rpc('tools/call', { name: 'add_page', arguments: { layout: 'cover' } })).result.isError, true);
assert.notStrictEqual(calls.at(-1)[0], 'add_page', 'a PDF chat ran a design tool');
console.log('mcp ok');
