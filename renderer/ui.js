// Our own controls instead of the browser's: a dropdown that wraps a hidden <select> (so .value and onchange keep
// working everywhere), and a popup for questions. Keyboard: arrows move, Enter picks, Esc closes.

export const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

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
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    const y = r.top - t.height - 6 >= 4 ? r.top - t.height - 6 : r.bottom + 6; // above, or below when no room
    tip.style.left = Math.max(4, Math.min(innerWidth - t.width - 4, r.left + r.width / 2 - t.width / 2)) + 'px';
    tip.style.top = y + 'px';
  }, 350);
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

// turn a <select> into our dropdown; ico = optional icon name shown before the value
export function dropdown(sel, ico) {
  if (sel.dd) return sel.dd;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'dd'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', sel.getAttribute('aria-label') || '');
  const paint = () => { btn.innerHTML = `${ico ? icon(ico) : ''}<span>${sel.selectedOptions[0]?.textContent ?? ''}</span>${icon('down', 'chev')}`; };
  sel.hidden = true; sel.after(btn); paint();
  sel.addEventListener('change', paint);

  function pick(v) { closeMenu(); if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); } paint(); btn.focus(); }
  function open() {
    if (openMenu?.btn === btn) return closeMenu();
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'ddmenu'; menu.setAttribute('role', 'listbox');
    menu.innerHTML = [...sel.options].map(o => `<button type="button" role="option" data-v="${o.value}" aria-selected="${o.selected}" class="${o.selected ? 'on' : ''}">${icon('check', 'tick')}<span>${o.textContent}</span></button>`).join('');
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

// a small menu under a button: menu(btn, [{ v, name, icon }]) -> pick(v)
export function menu(btn, items, pick) {
  if (openMenu?.btn === btn) return closeMenu();
  closeMenu();
  const m = document.createElement('div'); m.className = 'ddmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map(o => `<button type="button" role="menuitem" data-v="${o.v}">${icon(o.icon)}<span>${o.name}</span></button>`).join('');
  document.body.append(m);
  const r = btn.getBoundingClientRect(); m.style.minWidth = r.width + 'px';
  m.style.left = Math.max(4, Math.min(r.left, innerWidth - m.offsetWidth - 10)) + 'px'; m.style.top = r.bottom + 4 + 'px';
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
