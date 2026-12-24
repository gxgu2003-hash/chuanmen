// The sheet that slides in (right side on a computer, bottom on a phone), and small form pieces.
import { h, toast } from './dom.js';

const sheet = document.getElementById('sheet'), box = document.getElementById('sheet-body'), title = document.getElementById('sheet-title');
let onClose = null;
export function openSheet(name, content, { closed = null } = {}) {
  const prev = onClose; onClose = closed; prev && prev();
  title.textContent = name; box.replaceChildren(...[content].flat().filter(Boolean)); box.scrollTop = 0; sheet.hidden = false;
}
export function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; box.replaceChildren(); const f = onClose; onClose = null; f && f(); }
document.getElementById('sheet-x').addEventListener('click', closeSheet);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

export const field = (label, el, hint) => h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
export const input = (value = '', attrs = {}) => { const el = h('input', { type: 'text', autocomplete: 'off', ...attrs }); el.value = value ?? ''; return el; };
export const area = (value = '', attrs = {}) => { const el = h('textarea', { rows: 4, ...attrs }); el.value = value ?? ''; return el; };
export const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick }, label);
// Range slider with its value shown.
export function slider(value, min, max, step, unit, oninput) {
  const out = h('output', {}, value + unit), el = h('input', { type: 'range', min, max, step });
  el.value = value; el.addEventListener('input', () => { out.textContent = el.value + unit; oninput && oninput(+el.value); });
  return { el: h('div', { class: 'slider' }, el, out), get: () => +el.value };
}
// Run a save: button waits, errors are shown, nothing is lost.
export async function busy(button, fn) {
  if (button.disabled) return; button.disabled = true;
  try { return await fn(); } catch (e) { console.error(e); toast(e.message || '出错了', 4500); } finally { button.disabled = false; }
}
// Two-tap confirm instead of a browser pop-up.
export function sureBtn(label, sure, run) {
  let armed = 0; const b = btn(label, () => { if (Date.now() - armed < 4000) return busy(b, run); armed = Date.now(); b.textContent = sure; setTimeout(() => { b.textContent = label; }, 4000); }, 'danger');
  return b;
}
