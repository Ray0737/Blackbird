// One chat turn = one claude CLI process: send the message as stream-json on stdin, read items until it exits.
// ponytail: one CLI process per turn, resumed by session id; upgrade = keep one process open per tab if start-up lag bothers
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { parseLine } from './parse.js';

// name.exe on PATH, or the exe an npm name.cmd shim calls (claude, opencode). null = not installed.
export const findClaude = pathVar => findCli('claude', pathVar);
export function findCli(name, pathVar = process.env.PATH || '') {
  for (const dir of pathVar.split(delimiter).filter(Boolean)) {
    const exe = join(dir, name + '.exe');
    if (existsSync(exe)) return exe;
    const cmd = join(dir, name + '.cmd');
    if (existsSync(cmd)) {
      const m = readFileSync(cmd, 'utf8').match(/"%dp0%\\([^"]+\.exe)"/);
      if (m && existsSync(join(dir, m[1]))) return join(dir, m[1]);
    }
  }
  return null;
}

// onItem gets every parsed item and exactly one { kind: 'done' } at the end, whatever happens.
// text = the message for stdin (claude stream-json), or its content blocks when it has pictures; null when it went in args (OpenCode). A failed done also ends
// the process, since OpenCode waits after an error instead of exiting.
// errLine(stderr line) -> a message ends the turn as failed; idle ms of no output at all ends it too.
export function runTurn({ cmd, args, text, onItem, env, cwd, parse = parseLine, label = 'Claude', errLine, idle }) {
  let done = false, stopped = false, buf = '', lastErr = '';
  let quiet = null;
  const finish = item => { if (!done) { done = true; clearTimeout(quiet); onItem(item); } };
  const alive = () => { if (!idle || done) return; clearTimeout(quiet); quiet = setTimeout(() => { finish({ kind: 'done', ok: false, error: `${label} gave no answer for ${Math.round(idle / 1000)} s.` }); p.kill(); }, idle); };
  const p = spawn(cmd, args, { env: env ?? process.env, cwd, windowsHide: true });
  const feed = line => { for (const it of parse(line)) if (it.kind !== 'done') !done && onItem(it); else { finish(it); if (!it.ok) p.kill(); } };
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', d => { alive(); buf += d; const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(feed); });
  p.stderr.setEncoding('utf8');
  p.stderr.on('data', d => {
    alive(); const ls = d.split(/\r?\n/).filter(s => s.trim()); if (ls.length) lastErr = ls.at(-1).trim();
    for (const l of errLine ? ls : []) { const m = errLine(l); if (m) { finish({ kind: 'done', ok: false, error: `${label}: ${m}` }); p.kill(); break; } }
  });
  p.on('error', e => finish({ kind: 'done', ok: false, error: `Could not start Claude: ${e.message}` }));
  p.on('close', code => {
    if (buf) feed(buf);
    finish(stopped ? { kind: 'done', ok: false, error: 'Stopped.' }
      : { kind: 'done', ok: false, error: `${label} stopped: ${lastErr || 'exit code ' + code}` });
  });
  alive();
  p.stdin.on('error', () => {}); // the process may exit before reading
  p.stdin.end(text === null ? '' : JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
  return { stop() { if (!done) { stopped = true; p.kill(); } } };
}
