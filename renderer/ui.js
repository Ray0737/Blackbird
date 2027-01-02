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
export const closeMenu = () => { if (openMenu) { openMenu.menu.remove(); openMenu.btn.setAttribute('aria-expanded', 'false'); openMenu = null; } };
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

// a short note at the bottom of the window: Notification, or with bad = true Error (something failed, red), with bad = 'warn' Caution (yellow). It goes after 6 s or on click.
let toastT = 0;
export function toast(text, bad = false) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.onclick = () => t.remove(); }
  (document.querySelector('dialog[open]') || document.body).append(t);
  const warn = bad === 'warn', is = document.createElement('b'), says = document.createElement('span'); is.textContent = warn ? 'Caution:' : bad ? 'Error:' : 'Notification:'; says.textContent = text;
  t.replaceChildren(is, ' ', says); t.classList.toggle('bad', !!bad && !warn); t.classList.toggle('warn', warn);
  clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 6000);
}

// the key of a shortcut, on any keyboard layout: with Thai on, Ctrl+S says ห, so the place of the key decides
const CODES = { Minus: '-', Equal: '=', Backslash: '\\', Slash: '/', Comma: ',', Period: '.' };
export const keyOf = e => { const k = e.key.toLowerCase(); return /^[\x00-\x7f]+$/.test(k) ? k : e.code?.match(/^(?:Key|Digit)(.)$/)?.[1].toLowerCase() ?? CODES[e.code] ?? k; };

// turn a <select> into our dropdown; ico = optional icon name shown before the value; also = more selects in the same menu, under its own list, each named by its aria-label (a disabled one is left out)
export function dropdown(sel, ico, also = []) {
  const extra = () => also.filter(s => !s.disabled), said = s => s.selectedOptions[0]?.textContent ?? ''; for (const s of also) s.hidden = true;
  if (sel.dd) return sel.dd;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'dd'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', sel.getAttribute('aria-label') || '');
  const paint = () => { btn.innerHTML = `${ico ? icon(ico) : ''}<span>${escT(said(sel))}</span>${extra().map(s => `<span class="als">${escT(said(s))}</span>`).join('')}${icon('down', 'chev')}`; };
  sel.hidden = true; sel.after(btn); paint();
  sel.addEventListener('change', paint);

  function pick(v, s = sel) { closeMenu(); if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } paint(); btn.focus(); }
  function open() {
    if (openMenu?.btn === btn) return closeMenu();
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'ddmenu'; menu.setAttribute('role', 'listbox');
    // options with data-group come in two steps: first the groups (data-group over data-from), then that group's own (data-name over data-about)
    const list = [...sel.options].filter(o => !o.hidden), groups = [...new Map(list.filter(o => o.dataset.group).map(o => [o.dataset.group, o.dataset.from]))], mine = sel.selectedOptions[0]?.dataset.group;
    const row = (attr, on, name, about, go = '') => `<button type="button" role="option" ${attr} aria-selected="${on}" class="${on ? 'on' : ''}">${icon('check', 'tick')}<span>${escT(name)}</span>${about ? `<small>${escT(about)}</small>` : ''}${go}</button>`;
    menu.classList.toggle('two', !!groups.length || !!also.length); const one = g => g?.startsWith('\0') ? also[+g.slice(1)] : null; // \0n = the nth of also
    function show(g, from) { // g = the group to look into, null = the groups; from = the group just left
      const s = one(g);
      menu.innerHTML = s ? `<button type="button" class="ddb" data-back aria-label="Back">${icon('prev')}<span>${escT(s.getAttribute('aria-label'))}</span></button>` + [...s.options].map(o => row(`data-v="${escT(o.value)}"`, o.selected, o.textContent, o.dataset.about)).join('') : (groups.length && g === null ? groups.map(([n, about]) => row(`data-g="${escT(n)}"`, n === mine, n, about, icon('next', 'go'))).join('')
        : (g ? `<button type="button" class="ddb" data-back aria-label="Back">${icon('prev')}<span>${escT(g)}</span></button>` : '') + list.filter(o => !g || o.dataset.group === g).map(o => row(`data-v="${escT(o.value)}"`, o.selected, o.dataset.name || o.textContent, o.dataset.about)).join('')) + (g === null ? extra().map((s, i) => `<button type="button" role="option" data-s="${also.indexOf(s)}" class="${i ? '' : 'sep'}" aria-selected="false"><span>${escT(s.getAttribute('aria-label'))}</span><small>${escT(said(s))}</small>${icon('next', 'go')}</button>`).join('') : '');
      const r = btn.getBoundingClientRect(); menu.style.maxHeight = `min(60vh, ${Math.max(r.top, innerHeight - r.bottom) - 16}px)`; const h = menu.offsetHeight; // never longer than the room it has
      menu.style.minWidth = s ? '' : r.width + 'px';
      menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = (r.bottom + h + 16 > innerHeight ? r.top - h - 8 : r.bottom + 8) + 'px'; // flip up near the bottom edge
      ([...menu.children].find(b => from && (b.dataset.g === from || '\0' + b.dataset.s === from)) || menu.querySelector('.on') || menu.querySelector('[data-v],[data-g]'))?.focus(); menu.now = g;
    }
    const back = () => show(null, menu.now);
    (btn.closest('dialog[open]') || document.body).append(menu); // inside a modal popup, or it sits under it
    menu.onmousemove = e => { const o = e.target.closest('button'); if (o && o !== document.activeElement) o.focus({ preventScroll: true }); }; // one row lit, by the mouse or the keys
    menu.onclick = e => { const o = e.target.closest('button'); if (!o) return; if ('back' in o.dataset) back(); else if ('g' in o.dataset) show(o.dataset.g); else if (o.dataset.s) show('\0' + o.dataset.s); else pick(o.dataset.v, one(menu.now) ?? sel); };
    menu.onkeydown = e => {
      const items = [...menu.children], at = document.activeElement, i = items.indexOf(at);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
      else if (e.key === 'ArrowRight' && (at.dataset.g || at.dataset.s)) { e.preventDefault(); at.click(); }
      else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && menu.now) { e.preventDefault(); back(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); btn.focus(); }
    };
    openMenu = { menu, btn }; btn.setAttribute('aria-expanded', 'true'); show(null);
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
    el.style.top = Math.max(4, r.bottom + 8 + h > innerHeight - 8 ? r.top - h - 8 : r.bottom + 8) + 'px';
  };
  return { el, place, close };
}

// a small menu under a button: menu(btn, [{ v, name, icon }]) -> pick(v)
export function menu(btn, items, pick) {
  if (openMenu?.btn === btn) return closeMenu();
  closeMenu();
  const m = document.createElement('div'); m.className = 'ddmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map(o => `<button type="button" role="menuitem" data-v="${o.v}">${o.icon ? icon(o.icon) : ''}<span>${o.name}</span></button>`).join('');
  document.body.append(m);
  const r = btn.getBoundingClientRect(); m.style.minWidth = r.width + 'px';
  m.style.left = Math.max(4, Math.min(r.left, innerWidth - m.offsetWidth - 10)) + 'px'; m.style.top = (r.bottom + 8 + m.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - m.offsetHeight - 8) : r.bottom + 8) + 'px';
  m.onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) { closeMenu(); pick(v); } };
  m.onkeydown = e => {
    const all = [...m.children], i = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); btn.focus(); }
  };
  openMenu = { menu: m, btn }; btn.setAttribute('aria-expanded', 'true'); m.firstChild.focus();
}

// choose several rows of a list, then do one thing to all of them. root = the page's scrolling box; a row has data-sel = its id; the page draws SELECT where its button goes.
// acts = [[label, run(ids, button), danger]]. The bar with them goes under the page. Only rows you can see are ever chosen. Returns off()
// Keys: Ctrl+click starts it and adds one, Shift+click takes the range from the last one (either way), Up and Down move, with Shift they choose too; Ctrl+A all, Delete or X the red action, Ctrl+S or Esc ends it
export const SELECT = '<button type="button" class="btn selb" data-select>Select</button>';
export function selecting(root, acts, after = root) { // after = what the bar goes under
  const set = new Set(), bar = document.createElement('div'); let on = false, from = null; bar.className = 'selbar'; bar.hidden = true; after.after(bar);
  const rows = () => [...root.querySelectorAll('[data-sel]')].filter(r => r.checkVisibility());
  bar.innerHTML = `<p aria-live="polite"><span></span> <span>selected</span></p><button type="button" class="link" data-s="all">Select all</button><span class="grow"></span>${acts.map(([name, , danger], i) => `<button type="button" class="btn${danger ? ' danger' : ''}" data-s="${i}">${name}</button>`).join('')}<button type="button" class="btn primary" data-s="off">Done</button>`;
  function paint() {
    if (!on) return; const l = rows(), ids = new Set(l.map(r => r.dataset.sel)); for (const id of set) if (!ids.has(id)) set.delete(id);
    for (const r of l) { const v = set.has(r.dataset.sel); r.classList.toggle('sel', v); (r.matches('button') ? r : r.querySelector('button'))?.setAttribute('aria-pressed', v); }
    bar.querySelector('p span').textContent = set.size; for (const b of bar.querySelectorAll('[data-s]')) if (b.dataset.s in acts) b.disabled = !set.size;
  }
  function turn(v) { if (v === on) return; on = v; from = null; set.clear(); root.classList.toggle('picking', v); bar.hidden = !v; if (v) paint(); else for (const r of root.querySelectorAll('[data-sel]')) { r.classList.remove('sel'); (r.matches('button') ? r : r.querySelector('button'))?.removeAttribute('aria-pressed'); } }
  const can = () => !!root.querySelector('[data-select]'); // the page offers it now
  function range(r, add) { const l = rows(), a = Math.max(0, l.findIndex(x => x.dataset.sel === from)), b = l.indexOf(r); from = l[a].dataset.sel; if (!add) set.clear(); for (const x of l.slice(Math.min(a, b), Math.max(a, b) + 1)) set.add(x.dataset.sel); paint(); }
  function all() { const l = rows(), full = l.every(r => set.has(r.dataset.sel)); set.clear(); if (!full) l.forEach(r => set.add(r.dataset.sel)); paint(); }
  root.addEventListener('click', e => {
    if (e.target.closest('[data-select]')) { e.stopPropagation(); return turn(true); } const r = e.target.closest('[data-sel]'), many = e.ctrlKey || e.metaKey || e.shiftKey; if (!r || !on && !(many && can())) return;
    e.preventDefault(); e.stopPropagation(); turn(true); if (e.shiftKey) return range(r, e.ctrlKey || e.metaKey); from = r.dataset.sel; if (!set.delete(from)) set.add(from); paint();
  }, true);
  root.addEventListener('toggle', paint, true); new MutationObserver(paint).observe(root, { childList: true, subtree: true });
  bar.onclick = async e => { const b = e.target.closest('[data-s]'), s = b?.dataset.s; if (!b) return; if (s === 'off') return turn(false); if (s === 'all') return all(); await acts[s][1]([...set], b); paint(); };
  addEventListener('keydown', e => {
    if (openMenu || e.altKey || !root.checkVisibility() || document.querySelector('dialog[open]')) return; const k = keyOf(e), mod = e.ctrlKey || e.metaKey, typing = e.target.closest?.('input:not([type=checkbox]),textarea,select'), did = () => { e.preventDefault(); e.stopPropagation(); };
    if (on && (k === 'escape' || mod && k === 's')) return did(), turn(false); if (typing) return;
    if (mod && k === 'a' && (on || can() && rows().length)) { did(); turn(true); if (rows().some(r => !set.has(r.dataset.sel))) all(); return; }
    if (!on || mod) return;
    if (['delete', 'backspace', 'x'].includes(k)) return did(), bar.querySelector('.danger:not(:disabled)')?.click();
    if (k !== 'arrowdown' && k !== 'arrowup') return; did();
    const l = rows(), focus = l.findIndex(r => r.contains(document.activeElement)), at = focus >= 0 ? focus : l.findIndex(r => r.dataset.sel === from), r = l[Math.min(l.length - 1, Math.max(0, at + (k === 'arrowdown' ? 1 : -1)))]; if (!r) return;
    if (from === null && at >= 0) from = l[at].dataset.sel; (r.matches('button') ? r : r.querySelector('button')).focus(); if (e.shiftKey) range(r); else from = r.dataset.sel;
  }, true);
  return () => turn(false);
}
// Ctrl+S saves the popup you are in: a plan, a topic, a line
addEventListener('keydown', e => { const d = (e.ctrlKey || e.metaKey) && keyOf(e) === 's' && [...document.querySelectorAll('dialog[open]')].at(-1); if (!d) return; e.preventDefault(); e.stopPropagation(); if (d.matches('.planpop,#ed')) d.querySelector('.btn.primary:not(:disabled)')?.click(); }, true);
// the question before several things are deleted: what = their kind, in words
export const askMany = (n, what) => ask({ title: 'Delete what you selected', text: `<b>${n}</b> <span>${what}</span>`, ok: 'Delete', danger: true });

// a popup question: ask({ title, text, ok, cancel, danger, wait }) -> Promise<boolean>; wait = no answer after this many ms is a no
export function ask({ title, text = '', ok = 'OK', cancel = 'Cancel', danger = false, wait = 0 }) {
  const d = document.createElement('dialog');
  d.className = 'pop';
  d.innerHTML = `<form method="dialog"><div class="pophead"><span>${title}</span></div>
    <p>${text}</p><div class="row end"><button class="btn" value="">${cancel}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" value="ok">${ok}</button></div></form>`;
  document.body.append(d); d.showModal(); const late = wait && setTimeout(() => d.close(''), wait);
  return new Promise(res => d.addEventListener('close', () => { clearTimeout(late); res(d.returnValue === 'ok'); d.remove(); }, { once: true }));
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
export const mentionIn = (t, rel) => putIn(t, /\s/.test(rel) ? `@"${rel}"` : '@' + rel);
export function putIn(t, what) {
  const s = what + ' ', i = t.selectionStart ?? t.value.length, pre = t.value.slice(0, i), gap = pre && !/\s$/.test(pre) ? ' ' : '';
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
