// Our own controls instead of the browser's: a dropdown that wraps a hidden <select> (so .value and onchange keep
// working everywhere), and a popup for questions. Keyboard: arrows move, Enter picks, Esc closes.

export const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

let openMenu = null;
const closeMenu = () => { if (openMenu) { openMenu.menu.remove(); openMenu.btn.setAttribute('aria-expanded', 'false'); openMenu = null; } };
addEventListener('pointerdown', e => { if (openMenu && !openMenu.menu.contains(e.target) && !openMenu.btn.contains(e.target)) closeMenu(); }, true);
addEventListener('resize', closeMenu);
addEventListener('blur', closeMenu);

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
    document.body.append(menu);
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

// a popup question: ask({ title, text, ok, cancel, danger }) -> Promise<boolean>
export function ask({ title, text = '', ok = 'OK', cancel = 'Cancel', danger = false }) {
  const d = document.createElement('dialog');
  d.className = 'pop' + (danger ? ' danger' : '');
  d.innerHTML = `<form method="dialog"><div class="pophead">${icon(danger ? 'alert' : 'info')}<span>${title}</span></div>
    <p>${text}</p>${danger ? `<div class="popwarn">${icon('alert')}This can't be undone.</div>` : ''}<div class="row end"><button class="btn" value="">${cancel}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" value="ok">${ok}</button></div></form>`;
  document.body.append(d); d.showModal();
  return new Promise(res => d.addEventListener('close', () => { res(d.returnValue === 'ok'); d.remove(); }, { once: true }));
}
