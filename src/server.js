// The MCP endpoint the claude CLI calls: POST http://127.0.0.1:<port>/mcp/<tab key>, Bearer <token>.
// Local only, random port, random token, so other programs and web pages cannot drive the document.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { handleRpc } from './mcp.js';

const MAX = 1 << 20; // 1 MB of JSON is far more than any tool call

// call(tabKey, toolName, args) -> result; toolsFor(tabKey) -> the tool list for that chat. Resolves to { port, close() }
export function startServer({ token, call, toolsFor }) {
  const want = Buffer.from('Bearer ' + token);
  const authed = h => { const got = Buffer.from(h || ''); return got.length === want.length && timingSafeEqual(got, want); };
  const server = http.createServer((req, res) => {
    const end = (code, body) => { res.writeHead(code, body ? { 'content-type': 'application/json' } : {}); res.end(body); };
    const m = req.url.match(/^\/mcp\/([0-9a-f]{8,64})$/i);
    if (!m) return end(404);
    if (!authed(req.headers.authorization)) return end(401);
    if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return end(405); }
    let size = 0, chunks = [], over = false;
    req.on('data', c => {
      if (over) return; // drop the rest of a too-big body
      size += c.length;
      if (size > MAX) { over = true; chunks = []; res.setHeader('connection', 'close'); end(413); } else chunks.push(c);
    });
    req.on('end', async () => {
      if (over) return;
      let msg;
      try { msg = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return end(400); }
      const reply = await handleRpc(msg, (name, args) => call(m[1], name, args), toolsFor?.(m[1]));
      reply ? end(200, JSON.stringify(reply)) : end(202);
    });
  });
  return new Promise(res => server.listen(0, '127.0.0.1', () => res({ port: server.address().port, close: () => server.close() })));
}
