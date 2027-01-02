// The API-key engines: Blackbird runs the tool loop itself. Ask the model, run the doc tools it asks for, send the
// results back, until it answers in words. kind 'anthropic' = Claude's Messages API; 'openai' = any OpenAI-style
// /chat/completions (OpenAI, OpenRouter, Gemini's OpenAI endpoint, Ollama...). Items match parse.js, so the chat
// shows them the same way. messages is the conversation so far; it is extended in place, or left as it was on failure.
import { TOOLS } from './mcp.js';

const MAX_STEPS = 40, MAX_TOKENS = 8192, MAX_WAITS = 3;

// Google's Gemini through its OpenAI-style address, with its own key. All of these have a free tier (checked 2026-12-26);
// Flash-Lite is first because its free tier allows far more requests a day, and every tool step is one request.
export const GEMINI = { base: 'https://generativelanguage.googleapis.com/v1beta/openai',
  models: [['gemini-3.5-flash-lite', '3.5 Flash-Lite', 'Light, most free use per day'], ['gemini-3.8-flash', '3.8 Flash', 'The Flash before Gemini 4'],
    ['gemini-4-hydrogen', '4 Hydrogen', 'For long coding and reasoning'], ['gemini-helium', 'Helium', 'Newest, for everyday tasks']] };

// a 429 that says when to come back: seconds to wait, or null when waiting will not help (the day's quota, or no time given)
const DAILY = /per ?day/i;
function waitFor(err) {
  const all = JSON.stringify(err ?? '');
  if (DAILY.test(all) || /limit: 0\b/.test(all)) return null;
  const s = parseFloat(all.match(/"retryDelay":"([\d.]+)s"/)?.[1] ?? all.match(/(?:retry|try again) in ([\d.]+)s\b/i)?.[1]);
  return s <= 65 ? Math.ceil(s) + 1 : null;
}
const pause = (s, signal) => new Promise((res, rej) => {
  const stop = () => { clearTimeout(t); rej(Object.assign(new Error('aborted'), { name: 'AbortError' })); };
  const t = setTimeout(() => { signal?.removeEventListener('abort', stop); res(); }, s * 1000);
  if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true });
});

export async function runApi({ kind, base, key, model, system, messages, text, images = [], call, onItem, fetchFn = fetch, signal, tools = TOOLS, sleep = pause }) {
  const start = messages.length, A = kind === 'anthropic';
  const post = async (body, waits = 0) => {
    const url = A ? 'https://api.anthropic.com/v1/messages' : base.replace(/\/+$/, '') + '/chat/completions';
    const headers = A ? { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }
      : { 'content-type': 'application/json', authorization: 'Bearer ' + key };
    let r;
    try { r = await fetchFn(url, { method: 'POST', headers, body: JSON.stringify(body), signal }); } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new Error(`Could not reach ${url} (${e.cause?.code || e.message}). Is the server running and the address right?`);
    }
    let j = await r.json().catch(() => ({}));
    if (Array.isArray(j)) j = j[0] ?? {}; // Gemini puts its errors in a list
    if (r.status === 429 && waits < MAX_WAITS) {
      const s = waitFor(j.error);
      if (s) { onItem({ kind: 'wait', seconds: s }); await sleep(s, signal); return post(body, waits + 1); }
    }
    if (!r.ok) throw new Error(`API error ${r.status}${r.status === 429 && DAILY.test(JSON.stringify(j)) ? ' (daily limit)' : ''}: ${j.error?.message || j.message || 'no details'}`);
    return j;
  };
  // run one tool: { ok, out } where out is the result or the error text; never throws
  const run = async (id, name, input, bad) => {
    onItem({ kind: 'tool', id, name, input: input ?? {} });
    let ok = true, out;
    try { if (bad) throw new Error(bad); out = await call(name, input ?? {}); } catch (e) { ok = false; out = e.message || String(e); }
    onItem({ kind: 'toolResult', id, ok });
    return { ok, out };
  };
  const asText = out => typeof out === 'string' ? out : JSON.stringify(out);

  // the new message; a turn that failed before an answer leaves a user message last, so join onto it
  const last = messages.at(-1);
  // images: base64 JPEGs that come before the words
  const pic = d => A ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d } } : { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + d } };
  const joined = last?.role === 'user' && typeof last.content === 'string', words = joined ? last.content + '\n\n' + text : text, content = images.length ? [...images.map(pic), { type: 'text', text: words }] : words;
  if (joined) last.content = content; else messages.push({ role: 'user', content });
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      if (A) {
        const r = await post({ model, max_tokens: MAX_TOKENS, system, messages, ...(tools.length ? { tools: tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) } : {}) });
        const content = r.content ?? [];
        messages.push({ role: 'assistant', content });
        for (const b of content) if (b.type === 'text' && b.text) onItem({ kind: 'text', text: b.text });
        const uses = content.filter(b => b.type === 'tool_use');
        if (r.stop_reason !== 'tool_use' || !uses.length) return onItem({ kind: 'done', ok: true });
        const results = [];
        for (const u of uses) {
          const { ok, out } = await run(u.id, u.name, u.input);
          results.push({ type: 'tool_result', tool_use_id: u.id, is_error: !ok,
            content: ok && out?.image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: out.image } }] : [{ type: 'text', text: asText(out) }] });
        }
        messages.push({ role: 'user', content: results });
      } else {
        const r = await post({ model, messages: [{ role: 'system', content: system }, ...messages], ...(tools.length ? { tools: tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } })) } : {}) }); // an empty list of tools is an error there
        const m = r.choices?.[0]?.message ?? {};
        messages.push({ role: 'assistant', content: m.content ?? null, ...(m.tool_calls?.length ? { tool_calls: m.tool_calls } : {}) });
        if (m.content) onItem({ kind: 'text', text: m.content });
        if (!m.tool_calls?.length) return onItem({ kind: 'done', ok: true });
        const pics = [];
        for (const c of m.tool_calls) {
          let args = null, bad = null;
          try { args = JSON.parse(c.function?.arguments || '{}'); } catch { bad = 'The arguments were not valid JSON; send them again as a JSON object.'; }
          const { ok, out } = await run(c.id, c.function?.name, args, bad);
          if (ok && out?.image) pics.push(out.image);
          messages.push({ role: 'tool', tool_call_id: c.id, content: ok && out?.image ? 'The page image is attached in the next message.' : asText(out) });
        }
        // tool messages cannot carry pictures here, so they follow as a user message
        if (pics.length) messages.push({ role: 'user', content: pics.map(p => ({ type: 'image_url', image_url: { url: 'data:image/png;base64,' + p } })) });
      }
    }
    messages.length = start; // ponytail: a runaway loop is cut off and forgotten; upgrade = ask the user to continue
    onItem({ kind: 'done', ok: false, error: `Stopped after ${MAX_STEPS} steps.` });
  } catch (e) {
    messages.length = start; // never keep half a turn (a tool call without its result breaks the next request)
    onItem({ kind: 'done', ok: false, error: e.name === 'AbortError' || signal?.aborted ? 'Stopped.' : e.message || String(e) });
  }
}

// a chat started before a restart: rebuild its words (not its tool steps) as history
export function seed(kind, log) {
  const out = [];
  for (const it of log) {
    const role = it.kind === 'you' ? 'user' : it.kind === 'text' ? 'assistant' : null;
    if (!role || (!out.length && role === 'assistant')) continue;
    if (out.at(-1)?.role === role) out.at(-1).content += '\n\n' + it.text; else out.push({ role, content: it.text });
  }
  return out;
}
