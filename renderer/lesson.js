// A lesson in the style of the Coder chapters: the chat's markdown, plus "> [!aha]" boxes, "> [!more] Answers" that open, ```math, and the small grids.
import { esc, md } from './md.js';

const SAYS = { en: { aha: 'Aha!', compare: 'Think of it like', tip: 'Tip', warn: 'Careful', outside: 'Not from your PDF', widget: 'This diagram moves on the Coder site.', see: 'Open it there' }, th: { aha: 'อ๋อ!', compare: 'ลองนึกภาพ', tip: 'เคล็ดลับ', warn: 'ระวัง', outside: 'ไม่ได้มาจาก PDF ของคุณ', widget: 'แผนภาพนี้ขยับได้บนเว็บ Coder', see: 'เปิดดูที่นั่น' } };
const GRID = /^(terms|tgrid\d?|flow|cards|cta)$/;

// url = the chapter on the Coder site, for what only works there
export function lessonHTML(text, { lang = 'en', url = '' } = {}) {
  const say = SAYS[lang] ?? SAYS.en;
  // {mx:1 2;3 4} is a matrix inside a sentence, {#ff0000} a colour dot
  const src = String(text).replace(/\{mx:([^}]*)\}/g, (m, r) => `[${r.split(';').map(s => s.trim()).join(' ; ')}]`).replace(/\{#[0-9a-fA-F]{3,6}\}/g, '');
  const x = {
    fence(kind, lines) {
      if (kind === 'math') return `<pre class="math">${esc(lines.join('\n'))}</pre>`;
      if (kind === 'widget') return `<p class="wnote">${say.widget}${url ? ` <a href="${esc(url)}">${say.see}</a>` : ''}</p>`;
      if (!GRID.test(kind)) return null;
      const rows = lines.filter(l => l.trim()).map(l => l.split('|').map(s => s.trim())).map(r => /^(flow|cta)$/.test(kind) && r.length > 2 && /^[a-z-]+$/.test(r[0]) ? r.slice(1) : r); // those two start with an icon's name
      return `<dl class="gr">${rows.map(([t, ...d]) => `<div><dt>${x.inline(t)}</dt>${d.filter(Boolean).map(s => `<dd>${x.inline(s)}</dd>`).join('')}</div>`).join('')}</dl>`;
    },
    quote(lines, draw) {
      const m = lines[0].match(/^\[!(\w+)\]\s*(.*)/); if (!m) return null; const k = m[1].toLowerCase();
      if (k === 'more') return `<details class="more"><summary>${x.inline(m[2] || '…')}</summary><div>${draw(lines.slice(1))}</div></details>`;
      return Object.hasOwn(SAYS.en, k) ? `<div class="call ${k}"><span>${say[k]}</span>${draw([m[2], ...lines.slice(1)])}</div>` : null;
    },
  };
  return md(src, x);
}
