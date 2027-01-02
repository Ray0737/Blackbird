// A web page as plain text for the AI: headings, lists, tables and links, without the menus. DOMParser runs no script and loads nothing.
const DROP = 'script,style,noscript,template,svg,iframe,nav,footer,form,button,dialog,[hidden],[aria-hidden="true"]';
const BLOCK = /^(P|DIV|SECTION|ARTICLE|MAIN|HEADER|UL|OL|TABLE|TR|BLOCKQUOTE|PRE|FIGURE|DL|DT|DD|H[1-6]|LI|BR|HR)$/, MOST = 80000;
export function webText(html, url) {
  const d = new DOMParser().parseFromString(html, 'text/html'), title = d.title.replace(/\s+/g, ' ').trim(); for (const x of d.querySelectorAll(DROP)) x.remove();
  const size = e => e?.textContent.trim().length ?? 0, main = d.querySelector('main,[role="main"]') ?? d.querySelector('article'), root = size(main) > 200 ? main : d.body;
  let out = '';
  (function walk(n, pre) {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { out += pre ? c.data : c.data.replace(/\s+/g, ' '); continue; } if (c.nodeType !== 1) continue;
      const t = c.tagName, b = BLOCK.test(t); if (b && !out.endsWith('\n')) out += '\n';
      if (/^H[1-6]$/.test(t)) out += '\n' + '#'.repeat(+t[1]) + ' '; if (t === 'LI') out += '- '; if (t === 'IMG' && c.alt) out += `[picture: ${c.alt}]`;
      const from = out.length; walk(c, pre || t === 'PRE');
      if (t === 'A') { let to; try { to = new URL(c.getAttribute('href') ?? '', url); } catch {} const s = out.slice(from).replace(/\s+/g, ' ').trim(); if (s && to && /^https?:$/.test(to.protocol) && to.href.split('#')[0] !== url.split('#')[0]) out = out.slice(0, from) + `[${s}](${to.href})`; }
      if (/^T[DH]$/.test(t)) out += ' | '; if (b) out += '\n';
    }
  })(root, false);
  out = out.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+(?=\S)/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { url, title, text: out.slice(0, MOST), ...(out.length > MOST ? { note: `Only the first ${MOST} characters of ${out.length}` } : out ? {} : { note: 'The page has no text of its own: it is probably drawn by a script' }) };
}
