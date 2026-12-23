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

// OpenCode `run --format json` output -> the same items. Its first step carries the session id; a step that ends
// for any reason but calling tools ends the turn. An error event ends it too (OpenCode then waits, so the caller kills it).
export function parseOc(line) {
  let o;
  try { o = JSON.parse(line); } catch { return []; }
  const p = o?.part ?? {};
  if (o?.type === 'step_start' && o.sessionID) return [{ kind: 'init', session: o.sessionID }];
  if (o?.type === 'text' && p.text) return [{ kind: 'text', text: p.text }];
  if (o?.type === 'tool_use' && p.callID) return [{ kind: 'tool', id: p.callID, name: p.tool ?? '', input: p.state?.input ?? {} }, { kind: 'toolResult', id: p.callID, ok: p.state?.status !== 'error' }];
  if (o?.type === 'step_finish') return p.reason === 'tool-calls' ? [] : [{ kind: 'done', ok: true }];
  if (o?.type === 'error') return [{ kind: 'done', ok: false, error: o.error?.data?.message || o.error?.message || o.error?.name || 'OpenCode could not finish.' }];
  return [];
}

// an OpenCode log line (stderr, --print-logs) that means the turn failed -> the message, else null
export const ocError = line => /level=ERROR\b/.test(line) ? (line.match(/error\.error="([^"]+)"/)?.[1] || line.match(/message="([^"]+)"/)?.[1] || 'something went wrong') : null;
