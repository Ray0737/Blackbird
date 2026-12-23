// Runs every check/*.check.mjs: npm run check
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = new URL('.', import.meta.url);
let bad = 0;
for (const f of readdirSync(here).filter(f => f.endsWith('.check.mjs')).sort()) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(f, here))], { encoding: 'utf8' });
  console.log((r.status ? 'FAIL ' : 'ok   ') + f + (r.status ? '\n' + (r.stderr || r.stdout).trim().split('\n').filter(l => /Error|expected|actual|Input/.test(l)).slice(0, 6).join('\n') : ''));
  bad += !!r.status;
}
process.exit(bad ? 1 : 0);
