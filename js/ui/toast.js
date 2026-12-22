// Avisos breves en la parte baja, con opción de "Deshacer".
import { h } from '../core/dom.js';
import { icon } from './icons.js';

let wrap, current, timer;

export function toast(message, { action, onAction, duration, ico } = {}) {
  if (!wrap) { wrap = h('div', { class: 'toast-wrap' }); document.body.append(wrap); }
  dismiss(true);
  const el = h('div', { class: `toast ${action ? '' : 'no-action'}`, role: 'status' },
    ico ? icon(ico) : null,
    h('span', null, message),
    action ? h('button', { onclick: () => { onAction && onAction(); dismiss(); } }, action) : null);
  wrap.append(el);
  current = el;
  document.body.classList.add('toasting');
  timer = setTimeout(() => dismiss(), duration || (action ? 4500 : 2200));
}

/** Quita el aviso que haya, para los de «Buscando…» cuando ya se ve el resultado. */
export const hideToast = () => dismiss();

function dismiss(instant) {
  clearTimeout(timer);
  const el = current; current = null;
  if (!el) return;
  document.body.classList.remove('toasting');
  if (instant) return el.remove();
  el.classList.add('out');
  setTimeout(() => el.remove(), 230);
}
