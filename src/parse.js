// claude CLI stream-json output -> chat items. One stdout line in, zero or more items out.
// Items: init {session} · text {text} · tool {id,name,input} · toolResult {id,ok} · done {ok,error?}
// Thinking, rate limits, hooks and any line that is not JSON give nothing: the chat never shows raw output.
export function parseLine(line) {
  let o;
  try { o = JSON.parse(line); } catch { return []; }
  if (!o || typeof o !== 'object') return [];
  if (o.type === 'system' && o.subtype === 'init') return [{ kind: 'init', session: o.session_id }];
  const blocks = Array.isArray(o.message?.content) ? o.message.content : [];
  if (o.type === 'assistant') return blocks.flatMap(b =>
    b.type === 'text' && b.text ? [{ kind: 'text', text: b.text }]
    : b.type === 'tool_use' ? [{ kind: 'tool', id: b.id, name: b.name, input: b.input ?? {} }]
    : []);
  if (o.type === 'user') return blocks.filter(b => b.type === 'tool_result').map(b => ({ kind: 'toolResult', id: b.tool_use_id, ok: !b.is_error }));
  if (o.type === 'result') return [o.is_error || o.subtype !== 'success'
    ? { kind: 'done', ok: false, error: typeof o.result === 'string' && o.result ? o.result : `Claude could not finish (${o.subtype}).` }
    : { kind: 'done', ok: true }];
  return [];
}
