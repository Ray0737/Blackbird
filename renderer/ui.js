// Our own controls instead of the browser's: a dropdown that wraps a hidden <select> (so .value and onchange keep
// working everywhere), and a popup for questions. Keyboard: arrows move, Enter picks, Esc closes.

export const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// the sections of the sidebar fold: .sec[data-sec] with an h2 on top; what is folded is remembered
const SHUT = 'bb-shut'; let shut; try { shut = new Set(JSON.parse(localStorage.getItem(SHUT)) ?? []); } catch { shut = new Set(); }
export const foldBtn = k => `<button type="button" class="fold" data-fold="${k}" aria-expanded="${!shut.has(k)}" title="Fold or unfold" aria-label="Fold or unfold">${icon('down')}</button>`;
export const isShut = k => shut.has(k);
export function paintFolds() {
  for (const s of document.querySelectorAll('.sec')) s.classList.toggle('shut', shut.has(s.dataset.sec));
  for (const b of document.querySelectorAll('[data-fold]')) b.setAttribute('aria-expanded', !shut.has(b.dataset.fold));
}
addEventListener('click', e => {
  const h = e.target.closest?.('.sec>h2,.shead'), k = e.target.closest?.('[data-fold]')?.dataset.fold ?? (h && !e.target.closest('button') ? h.querySelector('[data-fold]:not([hidden])')?.dataset.fold : null); if (!k) return;
  if (!shut.delete(k)) shut.add(k); localStorage.setItem(SHUT, JSON.stringify([...shut])); paintFolds();
});

const escT = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let openMenu = null;
const closeMenu = () => { if (openMenu) { openMenu.menu.remove(); openMenu.btn.setAttribute('aria-expanded', 'false'); openMenu = null; } };
addEventListener('pointerdown', e => { if (openMenu && !openMenu.menu.contains(e.target) && !openMenu.btn.contains(e.target)) closeMenu(); }, true);
addEventListener('resize', closeMenu);
addEventListener('blur', closeMenu);

// ponytail: one tooltip bubble for every [title], like Claude desktop's. While hovered the title moves to data-tip so the
// browser's own tooltip stays hidden; it goes back on leave (unless the app wrote a new title meanwhile).
const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
let tipEl = null, tipT = 0;
function hideTip() {
  clearTimeout(tipT); tip.hidden = true;
  if (tipEl && !tipEl.hasAttribute('title')) tipEl.setAttribute('title', tipEl.dataset.tip);
  if (tipEl) delete tipEl.dataset.tip;
  tipEl = null;
}
addEventListener('mouseover', e => {
  const el = e.target.closest?.('[title],[data-tip]'); if (el === tipEl) return;
  hideTip(); if (!el?.title) return;
  tipEl = el; el.dataset.tip = el.title; el.removeAttribute('title');
  tipT = setTimeout(() => {
    if (!el.isConnected) return hideTip();
    (el.closest('dialog[open]') || document.body).append(tip);
    tip.textContent = el.dataset.tip; tip.hidden = false; tip.classList.toggle('day', !!el.dataset.day); // a Calendar square: the date, then a line for each plan
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    const y = r.top - t.height - 6 >= 4 ? r.top - t.height - 6 : r.bottom + 6; // above, or below when no room
    tip.style.left = Math.max(4, Math.min(innerWidth - t.width - 4, r.left + r.width / 2 - t.width / 2)) + 'px';
    tip.style.top = y + 'px';
  }, el.dataset.day ? 0 : 350);
});
addEventListener('mouseout', e => { if (tipEl && !tipEl.contains(e.relatedTarget)) hideTip(); });
addEventListener('pointerdown', hideTip, true);
addEventListener('keydown', hideTip, true);
addEventListener('blur', hideTip);

// a short note at the bottom of the window; bad = red (something failed). It goes after 6 s or on click.
let toastT = 0;
export function toast(text, bad = false) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.onclick = () => t.remove(); }
  (document.querySelector('dialog[open]') || document.body).append(t);
  t.textContent = text; t.classList.toggle('bad', bad);
  clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 6000);
}

// the key of a shortcut, on any keyboard layout: with Thai on, Ctrl+S says ห, so the place of the key decides
const CODES = { Minus: '-', Equal: '=', Backslash: '\\', Slash: '/', Comma: ',', Period: '.' };
export const keyOf = e => { const k = e.key.toLowerCase(); return /^[\x00-\x7f]+$/.test(k) ? k : e.code?.match(/^(?:Key|Digit)(.)$/)?.[1].toLowerCase() ?? CODES[e.code] ?? k; };

// turn a <select> into our dropdown; ico = optional icon name shown before the value
export function dropdown(sel, ico) {
  if (sel.dd) return sel.dd;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'dd'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', sel.getAttribute('aria-label') || '');
  const paint = () => { btn.innerHTML = `${ico ? icon(ico) : ''}<span>${escT(sel.selectedOptions[0]?.textContent ?? '')}</span>${icon('down', 'chev')}`; };
  sel.hidden = true; sel.after(btn); paint();
  sel.addEventListener('change', paint);

  function pick(v) { closeMenu(); if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); } paint(); btn.focus(); }
  function open() {
    if (openMenu?.btn === btn) return closeMenu();
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'ddmenu'; menu.setAttribute('role', 'listbox');
    menu.innerHTML = [...sel.options].filter(o => !o.hidden).map(o => `<button type="button" role="option" data-v="${escT(o.value)}" aria-selected="${o.selected}" class="${o.selected ? 'on' : ''}">${icon('check', 'tick')}<span>${escT(o.textContent)}</span></button>`).join('');
    (btn.closest('dialog[open]') || document.body).append(menu); // inside a modal popup, or it sits under it
    const r = btn.getBoundingClientRect(), h = menu.offsetHeight;
    menu.style.minWidth = r.width + 'px';
    menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 4) + 'px';
    menu.style.top = (r.bottom + h + 4 > innerHeight ? r.top - h - 2 : r.bottom + 2) + 'px'; // flip up near the bottom edge
    menu.onclick = e => { const o = e.target.closest('[data-v]'); if (o) pick(o.dataset.v); };
    menu.onkeydown = e => {
      const items = [...menu.children], i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); btn.focus(); }
    };
    openMenu = { menu, btn }; btn.setAttribute('aria-expanded', 'true');
    (menu.querySelector('.on') || menu.firstChild).focus();
  }
  btn.onclick = open;
  btn.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } };
  return (sel.dd = { paint });
}

// an empty popup at a button, for anything that is not a list (the Calendar's day and time): fill el, then place().
// null = it was open and this click closed it. It closes like the menus: a click elsewhere, Esc, close()
export function popup(btn, label) {
  if (openMenu?.btn === btn) { closeMenu(); return null; }
  closeMenu();
  const el = document.createElement('div'), close = () => { closeMenu(); btn.focus(); };
  el.className = 'dpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', label);
  (btn.closest('dialog[open]') || document.body).append(el); openMenu = { menu: el, btn }; btn.setAttribute('aria-expanded', 'true');
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
  const place = () => {
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(4, Math.min(r.right - w, innerWidth - w - 4)) + 'px';
    el.style.top = Math.max(4, r.bottom + 4 + h > innerHeight - 4 ? r.top - h - 4 : r.bottom + 4) + 'px';
  };
  return { el, place, close };
}

// a small menu under a button: menu(btn, [{ v, name, icon }]) -> pick(v)
export function menu(btn, items, pick) {
  if (openMenu?.btn === btn) return closeMenu();
  closeMenu();
  const m = document.createElement('div'); m.className = 'ddmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map(o => `<button type="button" role="menuitem" data-v="${o.v}">${icon(o.icon)}<span>${o.name}</span></button>`).join('');
  document.body.append(m);
  const r = btn.getBoundingClientRect(); m.style.minWidth = r.width + 'px';
  m.style.left = Math.max(4, Math.min(r.left, innerWidth - m.offsetWidth - 10)) + 'px'; m.style.top = (r.bottom + 4 + m.offsetHeight > innerHeight ? r.top - m.offsetHeight - 4 : r.bottom + 4) + 'px';
  m.onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) { closeMenu(); pick(v); } };
  m.onkeydown = e => {
    const all = [...m.children], i = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); btn.focus(); }
  };
  openMenu = { menu: m, btn }; btn.setAttribute('aria-expanded', 'true'); m.firstChild.focus();
}

// a popup question: ask({ title, text, ok, cancel, danger }) -> Promise<boolean>
export function ask({ title, text = '', ok = 'OK', cancel = 'Cancel', danger = false }) {
  const d = document.createElement('dialog');
  d.className = 'pop';
  d.innerHTML = `<form method="dialog"><div class="pophead"><span>${title}</span></div>
    <p>${text}</p><div class="row end"><button class="btn" value="">${cancel}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" value="ok">${ok}</button></div></form>`;
  document.body.append(d); d.showModal();
  return new Promise(res => d.addEventListener('close', () => { res(d.returnValue === 'ok'); d.remove(); }, { once: true }));
}

// the export popup, the same in Files and Make: the type, which pages, and where it goes.
// exportPop({ title, n, at, types: [[value, label]...] | null, folder: name | null }) -> Promise<{ type, pages: [1..], ask } | null>
export function exportPop({ title = 'Export', n, at = 1, types = null, folder = null, pageList }) {
  // small and plain like Settings: one row per choice, a dropdown on the right, Export at the bottom
  const d = document.createElement('dialog'); d.className = 'pop xpop';
  const pick = (k, label, opts) => `<div class="sr"><div class="st"><b>${label}</b></div><div class="sc"><select name="${k}" aria-label="${label}">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div></div>`;
  d.innerHTML = `<form method="dialog"><h1>${title}</h1><p class="lead">${n} page${n === 1 ? '' : 's'}</p>
    <div class="setlist">${types?.length > 1 ? pick('type', 'File type', types) : ''}
    ${n > 1 ? pick('pages', 'Pages', [['all', `All ${n}`], ['this', `This page (${at})`], ['some', 'Some pages']]) + '<div class="sr xsr" hidden><div class="st"><b>Which pages</b></div><div class="sc"><input class="xsome" placeholder="e.g. 1-3, 5" aria-label="Pages to export" spellcheck="false"></div></div>' : ''}
    ${folder ? pick('where', 'Save to', [['output', `output in ${folder}`], ['ask', 'Choose where']]) : '<div class="sr"><div class="st"><b>Save to</b></div><span class="v">You pick the place next</span></div>'}</div>
    <p class="xerr" hidden></p>
    <div class="row end"><button class="btn ghost" value="">Cancel</button><button class="btn primary" value="ok">Export</button></div></form>`;
  document.body.append(d);
  const sel = k => d.querySelector(`select[name="${k}"]`), val = k => sel(k)?.value, some = d.querySelector('.xsome'), err = d.querySelector('.xerr');
  for (const s of d.querySelectorAll('select')) dropdown(s);
  sel('pages')?.addEventListener('change', () => { d.querySelector('.xsr').hidden = val('pages') !== 'some'; err.hidden = true; if (val('pages') === 'some') some.focus(); });
  const pages = () => { const v = val('pages') ?? 'all'; return v === 'all' ? Array.from({ length: n }, (_, i) => i + 1) : v === 'this' ? [at] : pageList(some.value, n); };
  d.querySelector('form').onsubmit = e => { if (e.submitter?.value === 'ok' && !pages()) { e.preventDefault(); err.textContent = `Type pages between 1 and ${n}, like 1-3, 5`; err.hidden = false; some.focus(); } };
  d.showModal();
  return new Promise(res => d.addEventListener('close', () => { res(d.returnValue === 'ok' ? { type: val('type') ?? types?.[0]?.[0] ?? 'pdf', pages: pages(), ask: !folder || val('where') === 'ask' } : null); d.remove(); }, { once: true }));
}

// the work folder as a tree, like the VS Code explorer, the same in Files and Make. opened = the unfolded folders;
// on = the design shown now. Every row has @ to mention it in the chat; designs also have delete when del is set.
export function treeHTML(work, opened, { on = null, del = true } = {}) {
  const ICO = { dir: 'open', image: 'image', rules: 'rules', pdf: 'page', file: 'page' }, at = '<button data-a="mention" title="Mention in the chat" aria-label="Mention in the chat">@</button>';
  return `<h2 class="wh">${foldBtn('work')}<span class="wl">Work folder</span><span title="${escT(work.path)}">${escT(work.name)}</span><button data-a="showdir" title="Show in File Explorer" aria-label="Show in File Explorer">${icon('export')}</button><button data-a="closedir" title="Close folder" aria-label="Close folder">${icon('x')}</button></h2>`
    + (work.files.map(f => f.kind === 'design' ? `<div class="tab frow${f.id === on ? ' on' : ''}" style="--d:${f.depth}" data-id="${f.id}" data-rel="${escT(f.rel)}" data-kind="design" title="${escT(f.rel)}">${icon('design')}<span>${escT(f.title)}</span>${at}${del ? `<button data-a="del" title="Delete" aria-label="Delete ${escT(f.title)}">${icon('trash')}</button>` : ''}</div>`
      : `<div class="tab frow" style="--d:${f.depth}" data-rel="${escT(f.rel)}" data-kind="${f.kind}" title="${escT(f.rel)}"${f.kind === 'image' ? ' draggable="true"' : ''}>${icon(f.kind === 'dir' ? opened.has(f.rel) ? 'down' : 'next' : ICO[f.kind])}<span>${escT(f.name)}</span>${at}</div>`).join('') || '<p class="none">This folder is empty</p>');
}
// fold or unfold a folder of the tree: folding one also folds the folders inside it
export function toggleDir(opened, rel) { if (opened.has(rel)) { for (const d of [...opened]) if (d === rel || d.startsWith(rel + '/')) opened.delete(d); } else opened.add(rel); }
// @path into a chat box at the cursor, so the AI reads that file; quoted when it has spaces
export function mentionIn(t, rel) {
  const s = (/\s/.test(rel) ? `@"${rel}"` : '@' + rel) + ' ', i = t.selectionStart ?? t.value.length, pre = t.value.slice(0, i), gap = pre && !/\s$/.test(pre) ? ' ' : '';
  t.value = pre + gap + s + t.value.slice(t.selectionEnd ?? i); t.focus(); t.selectionStart = t.selectionEnd = (pre + gap + s).length; t.dispatchEvent(new Event('input', { bubbles: true }));
}

// text that wraps, shaped the way the user likes: 2 lines with line 2 about 3/4 of line 1; 3 lines with lines 1 and 2 alike
// and line 3 a bit shorter. It starts the box at that share of the text's one-line width and widens it a step at a time
// until the last line is short enough (words break where they break).
// ponytail: measured when called (on open, on a language change), not on every resize; text that needs 4+ lines wraps as it is
const lineWidths = el => { const r = document.createRange(); r.selectNodeContents(el); const rows = new Map(); for (const q of r.getClientRects()) { const k = Math.round(q.top); rows.set(k, (rows.get(k) ?? 0) + q.width); } return [...rows.values()]; };
export function shapeLines(els) {
  for (const el of els) {
    el.style.maxWidth = ''; const room = el.clientWidth; if (!room) continue;
    const was = el.style.whiteSpace; el.style.whiteSpace = 'nowrap'; const w = el.scrollWidth; el.style.whiteSpace = was;
    if (w <= room) continue;
    const [k, most] = w / 1.75 <= room ? [1.75, 0.8] : w / 2.8 <= room ? [2.8, 0.85] : [0, 0]; // 1 + 3/4 lines, or 1 + 1 + 4/5
    if (!k) continue;
    for (let m = Math.ceil(w / k); m <= room; m += 6) {
      el.style.maxWidth = m + 'px'; const ls = lineWidths(el);
      if (ls.length <= (k === 1.75 ? 2 : 3) && ls.at(-1) <= ls[0] * most) break;
      if (m + 6 > room) el.style.maxWidth = '';
    }
  }
}
