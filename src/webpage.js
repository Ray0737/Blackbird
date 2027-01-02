// Export as web page: one quiz or one set of flashcards as a single .html file that needs no internet.
// The page runs the app's own player (renderer/exercises.js, study.js, style.css), so it looks and works the same and stays that way.
// A page has no AI to check written answers, so only multiple choice questions go along.
// ponytail: the whole style.css goes in (about 100 KB) instead of picking rules; upgrade = a trimmed sheet, if the size ever matters
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// what of a set may leave this PC: the questions and the answers. Scores, the PDF's name, the chat and the topic stay. left = written questions that do not go along
export function webSet(s) {
  const items = s.type === 'cards' ? s.items.map(c => ({ id: String(c.id), front: c.front, back: c.back, box: 0, due: 0 })) : s.items.filter(q => q.choices?.length).map(q => ({ id: String(q.id), q: q.q, choices: q.choices, answer: q.answer, why: q.why ?? '' }));
  if (!items.length) throw new Error(s.type === 'quiz' ? 'Only multiple choice questions go on a web page, and this quiz has none' : 'This set has no cards');
  return { set: { id: String(s.id), type: s.type, title: s.title, at: s.at, items, runs: [] }, left: s.items.length - items.length };
}

// dir = the renderer folder
export function webPage(set, { dir, lang = 'en' }) {
  const read = f => readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n'), code = f => read(f).replace(/^import .*$/gm, '').replace(/^export (?=const|function|async)/gm, '');
  const player = code('exercises.js'), names = new Set([...player.matchAll(/'([a-z]+)'/g)].map(m => m[1]));
  const icons = [...read('index.html').matchAll(/<symbol id="i-([a-z]+)".*?<\/symbol>/gs)].filter(m => names.has(m[1])).map(m => m[0]).join('');
  const css = read('style.css').replace(/^@font-face.*$/gm, ''), font = readFileSync(join(dir, 'fonts', 'lineseedsansth_rg.woff2')).toString('base64');
  const th = lang === 'th', words = th ? `try { localStorage.setItem('bb-lang', 'th'); } catch {}\n${read('prefs.js')}\n` : '';
  // what the player asks the app for: the set, with its runs kept in this browser. The rest has nothing to do here
  const js = `${words}const SET = ${JSON.stringify(set).replace(/</g, '\\u003c')}, KEY = 'bb-set-' + SET.id;
const icon = (name, cls = '') => \`<svg class="i \${cls}" aria-hidden="true"><use href="#i-\${name}"/></svg>\`, SELECT = '', selecting = () => () => {}, aiNow = () => null;
const kept = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(o?.runs) ? o : {}; } catch { return {}; } };
const bb = { sets: async () => [{ ...SET, ...kept() }], saveSets: async l => { const { runs, best } = l.find(s => s.id === SET.id); try { localStorage.setItem(KEY, JSON.stringify({ runs, best })); } catch {} }, weak() {}, grade: async () => null, binPut: async () => {} };
${code('study.js')}
${player}
const ex = createExercises({ main: document.createElement('div'), openSource() {}, later: false });
ex.ready.then(() => ex.draw(document.getElementById('set'), SET));
`.replace(/<\/(?=script)/gi, '<\\/');
  const sha = createHash('sha256').update(js).digest('base64');
  return `<!DOCTYPE html>
<html lang="${th ? 'th' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${sha}'; style-src 'unsafe-inline'; font-src data:; img-src data:">
<title>${esc(set.title)}</title>
<style>@font-face{font-family:"LINE Seed";src:url(data:font/woff2;base64,${font}) format("woff2")}
${css}
body{display:block;height:100dvh}.cal.exs{height:100%}.exs>div:not(:has(>.play)){display:grid;align-content:center;min-height:100%;max-width:560px}.exs .xh [data-p=close]{display:inline-flex}
@media (max-width:640px){.cal.exs{padding:20px 14px;scrollbar-gutter:auto}}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${icons}</defs></svg>
<div class="cal exs"><div id="set"></div></div>
<script type="module">${js}</script>
</body>
</html>
`;
}
