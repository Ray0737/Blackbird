// Markdown for chat replies: paragraphs, line breaks, headings, nested and numbered lists, [ ] tasks, tables, > quotes, --- lines,
// ``` code, **bold**, *italic*, ~~struck~~, `code` and web links.
// Everything is escaped, and only http(s) addresses become links (chat.js opens them in the browser), so a reply can never inject HTML or a script.
export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (url, label) => `<a href="${esc(url)}" title="${esc(url)}">${label}</a>`;
function inline(s) {
  const held = [], hold = h => `\0${held.push(h) - 1}\0`; // finished pieces wait here, so * or _ inside code and addresses stays as written
  const marks = t => esc(t)
    .replace(/\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/g, '<b><i>$1</i></b>')
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*(?=\S)([^*]+?)(?<=\S)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '<s>$1</s>');
  const back = h => h.replace(/\0(\d+)\0/g, (m, i) => back(held[i]));
  return back(marks(s.replace(/(`+)(.+?)\1(?!`)/g, (m, q, c) => hold(`<code>${esc(q.length > 1 ? c.trim() : c)}</code>`))
    .replace(/\[([^\[\]]+)\]\((https?:\/\/(?:[^\s()\0]|\([^\s()\0]*\))+)\)/g, (m, t, u) => hold(link(u, marks(t))))
    .replace(/https?:\/\/[^\s<>"\0|]+/g, u => { const end = u.match(/[.,;:!?*'\]]*$/)[0] || (/\)$/.test(u) && !u.includes('(') ? ')' : ''), a = u.slice(0, u.length - end.length); return hold(link(a, esc(a))) + end; })));
}

const ITEM = /^(\s*)([-*+•]|\d{1,9}[.)])\s+(.*)/, FENCE = /^\s*(```+|~~~+)/, HR = /^\s*([-*_])(?:\s*\1){2,}\s*$/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/, QUOTE = /^\s{0,3}>\s?/;
const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/; // the |---|:--:| line under a table's head
const pad = l => l.match(/^\s*/)[0].length;
const cells = l => l.trim().replace(/^\||(?<!\\)\|$/g, '').replace(/`[^`]*`/g, c => c.replace(/(?<!\\)\|/g, '\\|')).split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const cell = c => c.split(/<br\s*\/?>/i).map(inline).join('<br>'); // the only tag models use, for a second line in a cell

// x = what a lesson adds (lesson.js): fence(language, lines) and quote(lines, draw) give their own HTML, or null for the usual
function blocks(lines, deep = 0, x = null) {
  const out = []; let para = [];
  const flush = () => { if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], f = l.match(FENCE), h = l.match(HEAD), it = l.match(ITEM);
    if (f) {
      flush(); const code = [], n = pad(l);
      while (++i < lines.length && !lines[i].trim().startsWith(f[1])) code.push(lines[i].slice(Math.min(n, pad(lines[i]))));
      out.push(x?.fence(l.trim().slice(f[1].length).trim().toLowerCase(), code) ?? `<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (!l.trim()) flush();
    else if (HR.test(l)) { flush(); out.push('<hr>'); }
    else if (h) { flush(); const n = Math.min(3, h[1].length); out.push(`<h${n}>${inline(h[2])}</h${n}>`); }
    else if (l.includes('|') && lines[i + 1]?.includes('-') && RULE.test(lines[i + 1]) && cells(l).length === cells(lines[i + 1]).length && (cells(l).length > 1 || /^\s*\|/.test(l))) {
      flush(); const head = cells(l), side = cells(lines[++i]).map(c => /^:-+:$/.test(c) ? ' class="mid"' : /-:$/.test(c) ? ' class="end"' : ''), rows = [];
      while (lines[i + 1]?.trim() && lines[i + 1].includes('|')) rows.push(cells(lines[++i]));
      const row = (r, t) => `<tr>${head.map((_, k) => `<${t}${side[k]}>${cell(r[k] ?? '')}</${t}>`).join('')}</tr>`;
      out.push(`<div class="tw"><table><thead>${row(head, 'th')}</thead><tbody>${rows.map(r => row(r, 'td')).join('')}</tbody></table></div>`);
    } else if (QUOTE.test(l) && deep < 20) {
      flush(); const q = [l]; while (QUOTE.test(lines[i + 1] ?? '')) q.push(lines[++i]);
      const inner = q.map(s => s.replace(QUOTE, '')), draw = ls => blocks(ls, deep + 1, x);
      out.push(x?.quote(inner, draw) ?? `<blockquote>${draw(inner)}</blockquote>`);
    } else if (it && deep < 20) {
      // one list: items of the same kind at this depth; what is indented more belongs to the item above it, also after an empty line
      flush(); const n = it[1].length, ol = /\d/.test(it[2]), items = []; let first = it[2].slice(0, -1);
      for (; i < lines.length; i++) {
        const m = lines[i].match(ITEM);
        if (m && m[1].length <= n + 1 && !HR.test(lines[i])) { if (/\d/.test(m[2]) !== ol || m[1].length < n) break; items.push([m[3]]); }
        else if (lines[i].trim() ? pad(lines[i]) > n + 1 : lines.slice(i).find(x => x.trim())?.match(/^\s*/)[0].length > n + 1) items.at(-1).push(lines[i]);
        else if (lines[i].trim() || !lines.slice(i).find(x => x.trim())?.match(ITEM)) break;
      }
      i--;
      out.push(`<${ol ? `ol${first !== '1' ? ` start="${+first}"` : ''}` : 'ul'}>${items.map(([t, ...more]) => {
        const k = t.match(/^\[([ xX])\]\s+(.*)/), by = Math.min(...more.filter(x => x.trim()).map(pad));
        const html = blocks([k ? k[2] : t, ...more.map(l => l.slice(by))], deep + 1, x).replace(/^<p>(.*?)<\/p>/s, '$1');
        return `<li${k ? ` class="tk${k[1] === ' ' ? '' : ' on'}"` : ''}>${html}</li>`;
      }).join('')}</${ol ? 'ol' : 'ul'}>`);
    } else para.push(l);
  }
  flush();
  return out.join('');
}
export const md = (src, x) => { if (x) x.inline = inline; return blocks(String(src).replace(/\r|\0/g, '').replace(/\t/g, '    ').split('\n'), 0, x ?? null); };
