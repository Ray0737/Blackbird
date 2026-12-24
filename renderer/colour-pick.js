// Our own colour popup (no native dialog), like Canva's: a hex box, a colour square with a hue bar, the colours
// already in this design, and plain defaults. One popup at a time; it lives on <body>, so the page behind it can
// redraw while it stays open. Dragging previews (onInput); letting go, a swatch or a typed hex commits (onPick).
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const DEFAULTS = ['#000000', '#545454', '#737373', '#a6a6a6', '#d9d9d9', '#ffffff', '#ff3131', '#ff5757', '#ff66c4', '#cb6ce6', '#8c52ff', '#5e17eb',
  '#0097b2', '#0cc0df', '#5ce1e6', '#38b6ff', '#5271ff', '#004aad', '#00bf63', '#7ed957', '#c1ff72', '#ffde59', '#ffbd59', '#ff914d'];
const full = h => h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h;
export function hexToHsv(h) {
  const n = parseInt(full(h).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  const hue = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, mx ? d / mx : 0, mx];
}
export function hsvToHex(h, s, v) {
  const f = k => { const x = (k + h / 60) % 6; return v - v * s * Math.max(0, Math.min(x, 4 - x, 1)); };
  return '#' + [f(5), f(3), f(1)].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

let box = null, done = null;
export function closeColour() { box?.remove(); box = null; removeEventListener('pointerdown', outside, true); removeEventListener('keydown', esc, true); done?.(); done = null; }
const outside = e => { if (box && !box.contains(e.target) && !e.target.closest('[data-colour-anchor]')) closeColour(); };
const esc = e => { if (e.key === 'Escape' && box) { e.stopPropagation(); closeColour(); } };

// anchor: the element it opens beside; mine: colours already used in the design
export function pickColour(anchor, { value = '#000000', mine = [], title = 'Colour', onInput = () => {}, onPick, onReset, onRemove, onClose }) {
  closeColour(); done = onClose;
  let [h, s, v] = hexToHsv(HEX.test(value) ? value : '#000000'), now = full(HEX.test(value) ? value : '#000000').toLowerCase();
  const dots = cs => [...new Set(cs.map(c => full(c).toLowerCase()))].map(c => `<button data-pc="${c}" style="background:${c}" title="${c}" aria-label="${c}"></button>`).join('');
  box = document.createElement('div'); box.className = 'cpick'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
  box.innerHTML = `<div class="cph"><b>${title}</b><i class="cpnow"></i><input class="cphex" aria-label="Hex colour" spellcheck="false" maxlength="7"></div>
    <div class="cpsv" tabindex="0" aria-label="Colour square: drag, or use the arrow keys"><i></i></div><div class="cphue" tabindex="0" aria-label="Hue: drag, or use the arrow keys"><i></i></div>
    ${mine.length ? `<small>In this design</small><div class="cpgrid">${dots(mine)}</div>` : ''}<small>Colours</small><div class="cpgrid">${dots(DEFAULTS)}</div>
    ${onReset || onRemove ? `<div class="cpend">${onReset ? '<button class="btn sm" data-pa="reset">Reset</button>' : ''}${onRemove ? '<button class="btn sm danger" data-pa="remove">Remove</button>' : ''}</div>` : ''}`;
  document.body.append(box);
  const sv = box.querySelector('.cpsv'), hue = box.querySelector('.cphue'), hex = box.querySelector('.cphex');
  const show = (typed = false) => {
    now = hsvToHex(h, s, v); sv.style.background = `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,${hsvToHex(h, 1, 1)})`;
    sv.firstChild.style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%`; hue.firstChild.style.left = `${h / 3.6}%`;
    box.querySelector('.cpnow').style.background = now; if (!typed) hex.value = now;
    box.querySelectorAll('[data-pc]').forEach(b => b.classList.toggle('on', b.dataset.pc === now));
  };
  const set = (c, final, typed) => { [h, s, v] = hexToHsv(c); show(typed); now = full(c).toLowerCase(); (final ? onPick : onInput)(now); };
  const drag = (el, move) => el.addEventListener('pointerdown', e => {
    e.preventDefault(); el.setPointerCapture(e.pointerId); el.focus();
    const at = ev => { const r = el.getBoundingClientRect(); move(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))); show(); onInput(now); };
    at(e); el.onpointermove = at; el.onpointerup = () => { el.onpointermove = el.onpointerup = null; onPick(now); };
  });
  drag(sv, (x, y) => { s = x; v = 1 - y; }); drag(hue, x => { h = Math.min(359.9, x * 360); });
  const keys = (el, f) => el.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); f(...d.map(x => x * (e.shiftKey ? 0.1 : 0.02))); show(); onPick(now); });
  keys(sv, (dx, dy) => { s = Math.min(1, Math.max(0, s + dx)); v = Math.min(1, Math.max(0, v - dy)); }); keys(hue, dx => { h = Math.min(359.9, Math.max(0, h + dx * 360)); });
  // typing: any full hex applies at once; # is added if left out
  hex.addEventListener('input', () => { const t = hex.value.trim(), c = t.startsWith('#') ? t : '#' + t; if (HEX.test(c)) set(c, true, true); });
  hex.addEventListener('keydown', e => { if (e.key === 'Enter') { const t = hex.value.trim(), c = t.startsWith('#') ? t : '#' + t; if (HEX.test(c)) { set(c, true); closeColour(); } else hex.classList.add('bad'); } else hex.classList.remove('bad'); });
  box.addEventListener('click', e => { const c = e.target.closest('[data-pc]')?.dataset.pc; if (c) set(c, true); const a = e.target.closest('[data-pa]')?.dataset.pa; if (a === 'remove') onRemove(); if (a === 'reset') { [h, s, v] = hexToHsv(onReset()); show(); } });
  // beside the anchor, kept on screen
  const r = anchor.getBoundingClientRect(), W = box.offsetWidth, H = box.offsetHeight;
  box.style.left = `${Math.max(8, Math.min(innerWidth - W - 8, r.left))}px`;
  box.style.top = `${r.bottom + 8 + H > innerHeight - 8 ? Math.max(8, r.top - H - 8) : r.bottom + 8}px`;
  show(); hex.focus(); hex.select();
  addEventListener('pointerdown', outside, true); addEventListener('keydown', esc, true);
}
