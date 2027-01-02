// A stand-in for the claude CLI in check/study-ui.mjs: it reads the message, calls Blackbird's real MCP server, and answers in
// stream-json. What it does depends on a word in the message, so no model and no login are needed.
import { appendFileSync } from 'node:fs';
const arg = n => process.argv[process.argv.indexOf(n) + 1], { url, headers } = JSON.parse(arg('--mcp-config')).mcpServers.doc;
let inp = ''; for await (const d of process.stdin) inp += d;
const c = JSON.parse(inp).message.content, text = typeof c === 'string' ? c : c.find(b => b.type === 'text').text, out = o => process.stdout.write(JSON.stringify(o) + '\n');
if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({ text, prompt: arg('--append-system-prompt'), key: url.split('/').pop() }) + '\n');
let n = 0;
const rpc = async (method, params) => (await (await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json());
const say = t => out({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } });
const call = async (name, args = {}) => {
  const id = 't' + ++n; out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'mcp__doc__' + name, input: args }] } });
  const r = (await rpc('tools/call', { name, arguments: args })), bad = !!(r.error || r.result?.isError); out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: bad }] } });
  if (bad) say(`FAILED ${name}: ${JSON.stringify(r.error ?? r.result.content)}`); return r;
};
out({ type: 'system', subtype: 'init', session_id: '11111111-2222-4333-8444-555555555555' });
const t = text.toLowerCase();
if (/quiz me/.test(t)) {
  await call('make_quiz', { title: 'Photosynthesis', questions: [
    { q: 'What do plants take in from the air to make sugar?', choices: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'], answer: 'Carbon dioxide', why: 'The carbon in the sugar comes from carbon dioxide.', page: 1 },
    { q: 'Which part of the leaf catches the light?', answer: 'chlorophyll', accept: ['the chlorophyll'], why: 'Chlorophyll is the green pigment that absorbs light.', page: 1 },
    { q: 'What gas do plants give off?', choices: ['Oxygen', 'Carbon dioxide', 'Methane'], answer: 'Oxygen', why: 'Water is split and oxygen is left over.' }] });
  await call('save_notes', { about: 'Studies biology, M.5. Likes short examples first.', here: 'Done: what photosynthesis is, one quiz.\nNext: the light reactions.' });
  say('Here are 3 questions on that.');
} else if (/flashcards/.test(t)) {
  await call('make_cards', { title: 'Parts of a leaf', cards: [{ front: 'Stomata', back: 'Small openings that let gases in and out' }, { front: 'Chloroplast', back: 'Where photosynthesis happens' }, { front: 'Xylem', back: 'Carries water up from the roots' }] });
  say('3 cards, one fact each.');
} else if (/write .* on the pdf/.test(t)) {
  await call('write_line', { page: 1, x: 60, y: 300, text: 'sugar' }); say('Written.');
} else if (/change the title/.test(t)) {
  await call('edit_page', { page: 1, change: [{ id: 'text', text: 'New title' }] }); await call('see_page', { page: 1 }); say('Done.');
} else if (/slides|poster|post /.test(t)) {
  if (/this pdf/.test(t)) await call('page_text', { page: 1 });
  const made = await call('new_design', { name: 'Plastic', format: /poster/.test(t) ? 'poster' : 'slides' }); if (!made.result.content[0].text.includes('# Designing')) say('FAILED: no word on how to design');
  await call('design_info');
  await call('set_design', { name: 'Plastic in the sea', format: /poster/.test(t) ? 'poster' : 'slides', theme: { paper: '#f6f1e7', ink: '#14324a', accent: '#d9572b', dots: ['#d9572b', '#2b8a9e', '#e3b23c'] } });
  await call('add_page', { start: 'statement' }); await call('add_page', { start: 'cards' });
  say('Two pages are ready. I picked a warm paper colour with dark blue text. Tell me what to change.');
} else {
  say('**Photosynthesis** is how a plant makes its own food from light.\n\nThink of a leaf as a small kitchen. Water comes up from the roots, carbon dioxide comes in from the air, and sunlight is the heat on the stove. The plant cooks them into sugar, which it uses to grow, and it gives off oxygen as the steam.\n\nSo: water + carbon dioxide + light gives sugar + oxygen.');
}
out({ type: 'result', subtype: 'success', is_error: false });
