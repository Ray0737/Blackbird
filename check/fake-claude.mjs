// A stand-in for the claude CLI in check/study-ui.mjs: it reads the message, calls Blackbird's real MCP server, and answers in
// stream-json. What it does depends on a word in the message, so no model and no login are needed.
import { appendFileSync } from 'node:fs';
const arg = n => process.argv[process.argv.indexOf(n) + 1];
if (!process.argv.includes('--mcp-config')) { // marking written answers: no tools, and right only when it says chlorophyll
  let s = ''; for await (const d of process.stdin) s += d; const l = JSON.parse(JSON.parse(s).message.content);
  for (const o of [{ type: 'assistant', message: { content: [{ type: 'text', text: JSON.stringify(l.map(x => ({ n: x.n, right: /chlorophyll/i.test(x.answer), why: 'Name the pigment.' }))) }] } }, { type: 'result', subtype: 'success', is_error: false }]) process.stdout.write(JSON.stringify(o) + '\n');
  process.exit();
}
const { url, headers } = JSON.parse(arg('--mcp-config')).mcpServers.doc;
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
const brain = /module "/.test(t), LESSON = `> [!aha] A swing is always being pulled back to the middle, and the farther it goes, the harder it is pulled.

## Something that keeps coming back

Push a child on a swing once and let go. They pass the middle, slow down, stop, and come back. Nothing new is added: the pull toward the middle does all the work.

> [!compare] A spring is a very fair friend. Walk 2 steps away and it pulls you back twice as hard as when you walked 1.

| On the swing | In physics | Unit |
|---|---|---|
| how far from the middle | displacement x | m |
| the farthest it gets | amplitude A | m |
| one full trip, there and back | period T | s |

## The one formula to keep

\`\`\`math
F = −k x
T = 2π √(m / k)
\`\`\`

The minus sign says the force points back to the middle.

> [!warn] The period does not depend on the amplitude. A bigger swing is faster too, so it takes the same time.

### Case 1: a 0.5 kg block on a spring, k = 200 N/m

\`\`\`math
T = 2π √(0.5 kg / 200 N/m)
T = 2π × 0.05 s = 0.31 s
\`\`\`

## Try it

1. The mass is made 4 times bigger. What happens to T?
2. Where is the block moving fastest?

> [!more] Answers
> 1. T doubles, since √4 = 2.
> 2. In the middle, where x = 0.

## Quick recap

| Idea | Rule |
|---|---|
| pull back | F = −k x |
| one trip | T = 2π √(m / k) |`;
if (/write the handoff/.test(t)) { await call('brain_info'); await new Promise(r => setTimeout(r, 400)); await call('save_notes', { handoff: { working: 'Science fair report on waves, due 20 January', next: 'Finish the waves handout\nThen quiz on wave speed' } }); say('The handoff is up to date.');
} else if (/suggest related topics/.test(t)) { await call('suggest_links', { links: [{ subject: 'Math', title: 'Square roots', why: 'The period has one' }] }); say('One more to look at.');
} else if (/write the context/.test(t)) {
  if (/, a pdf/.test(t)) await call('page_text', { page: 1 }); else await call('read_file', { path: 'notes/plan.md' });
  await call('brain_info'); const r = await call('save_notes', { here: 'What it is: a two page handout on waves.\nDone: read through once.\nNext: try the exercises on page 2.', topics: ['Physics M.5 > Wave speed', 'standing waves', 'Cooking'], handoff: { next: 'Finish the waves handout' } });
  say('Its context is written. ' + r.result.content[0].text);
} else if (/what is this file/.test(t)) { say('CTX ' + (await call('read_context', { name: 'Waves handout.pdf' })).result.content[0].text);
} else if (brain && /explore more: nothing/.test(t)) { say('Tell me what you want to know about it first.');
} else if (brain && /explore more/.test(t)) {
  await call('brain_info'); await new Promise(r => setTimeout(r, 400));
  await call('add_topics', { topics: /topic "/.test(t) ? [{ title: 'Hooke\u2019s law' }, { title: 'Period and amplitude' }, { title: 'Energy in a swing' }, { title: 'Wave speed' }] : [
    { title: 'Simple harmonic motion', part: 'Oscillation' }, { title: 'Springs and pendulums', part: 'Oscillation' }, { title: 'Wave speed', part: 'Waves' }, { title: 'Standing waves', part: 'Waves' }, { title: 'Sound level', part: 'Sound' }, { title: 'Doppler effect', part: 'Sound' }] });
  if (!/topic "/.test(t)) await call('suggest_links', { links: [{ topic: 'Simple harmonic motion', subject: 'Math', title: 'Trigonometry', why: 'Sine describes the swing' }, { topic: 'Cooking', subject: 'Math', title: 'Area', why: 'x' }] });
  say('They are on your map.');
} else if (brain && /write the lesson/.test(t)) {
  await call('read_topic'); await call('write_lesson', { summary: 'Why a swing always comes back to the middle, and how long one trip takes.', text: LESSON }); say('Look at the swing first, then the formula will make sense.');
} else if (brain && /quiz me/.test(t)) {
  await call('read_topic'); await call('make_quiz', { title: 'Simple harmonic motion', questions: [
    { q: 'The mass on a spring is made 4 times bigger. What happens to the period?', choices: ['It halves', 'It doubles', 'It stays the same', 'It is 4 times longer'], answer: 'It doubles', why: 'T goes with the square root of m, and √4 = 2.' },
    { q: 'Where is the block moving fastest?', choices: ['At the ends', 'In the middle', 'Halfway out'], answer: 'In the middle', why: 'All the energy is in the motion there, since x = 0.' },
    { q: 'What does the minus sign in F = −k x say?', choices: ['The force is small', 'The force points back to the middle', 'The spring is weak'], answer: 'The force points back to the middle', why: 'F and x always point opposite ways.' },
    { q: 'You let go from twice as far out. What happens to the period?', choices: ['It doubles', 'It halves', 'It stays the same'], answer: 'It stays the same', why: 'The period does not depend on the amplitude.' },
    { q: 'What is the unit of k?', choices: ['N/m', 'N m', 'kg/s'], answer: 'N/m', why: 'Force for each metre.' }] });
  await call('save_notes', { here: 'Done: the lesson on simple harmonic motion, one quiz.\nNext: springs and pendulums.' }); say('Five questions on the whole topic.');
} else if (brain && /swing/.test(t)) { say('Because something always pulls it back to the middle.\n\nThink of a stretched rubber band: the farther you pull, the harder it pulls back. A swing works the same way, with **gravity** doing the pulling.\n\nWhere do you think the pull is strongest, at the end or in the middle?');
} else if (/what do i know/.test(t)) { say('INFO ' + (await call('brain_info')).result.content[0].text);
} else if (/quiz me/.test(t)) {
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
