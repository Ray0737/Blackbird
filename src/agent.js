// One chat turn = one claude CLI process: send the message as stream-json on stdin, read items until it exits.
// ponytail: one CLI process per turn, resumed by session id; upgrade = keep one process open per tab if start-up lag bothers
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { parseLine } from './parse.js';

// claude.exe on PATH, or the exe an npm claude.cmd shim calls. null = Claude Code is not installed.
export function findClaude(pathVar = process.env.PATH || '') {
  for (const dir of pathVar.split(delimiter).filter(Boolean)) {
    const exe = join(dir, 'claude.exe');
    if (existsSync(exe)) return exe;
    const cmd = join(dir, 'claude.cmd');
    if (existsSync(cmd)) {
      const m = readFileSync(cmd, 'utf8').match(/"%dp0%\\([^"]+\.exe)"/);
      if (m && existsSync(join(dir, m[1]))) return join(dir, m[1]);
    }
  }
  return null;
}

// onItem gets every parsed item and exactly one { kind: 'done' } at the end, whatever happens
export function runTurn({ cmd, args, text, onItem, env, cwd }) {
  let done = false, stopped = false, buf = '', lastErr = '';
  const finish = item => { if (!done) { done = true; onItem(item); } };
  const p = spawn(cmd, args, { env: env ?? process.env, cwd, windowsHide: true });
  const feed = line => { for (const it of parseLine(line)) it.kind === 'done' ? finish(it) : !done && onItem(it); };
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', d => { buf += d; const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(feed); });
  p.stderr.setEncoding('utf8');
  p.stderr.on('data', d => { const l = d.split(/\r?\n/).filter(s => s.trim()).at(-1); if (l) lastErr = l.trim(); });
  p.on('error', e => finish({ kind: 'done', ok: false, error: `Could not start Claude: ${e.message}` }));
  p.on('close', code => {
    if (buf) feed(buf);
    finish(stopped ? { kind: 'done', ok: false, error: 'Stopped.' }
      : { kind: 'done', ok: false, error: `Claude stopped: ${lastErr || 'exit code ' + code}` });
  });
  p.stdin.on('error', () => {}); // the process may exit before reading
  p.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
  return { stop() { if (!done) { stopped = true; p.kill(); } } };
}
