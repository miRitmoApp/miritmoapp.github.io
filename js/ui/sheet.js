// Hoja que sube desde abajo, como en iOS. Se cierra tocando fuera, con la X o arrastrando hacia abajo.
import { h } from '../core/dom.js';
import { icon } from './icons.js';

const layer = () => document.getElementById('layer');
const stack = [];

export function openSheet({ title, body, foot, onClose, initialFocus } = {}) {
  const scrim = h('div', { class: 'scrim' });
  const bodyEl = h('div', { class: 'sheet-body' }, body);
  const head = h('div', { class: 'sheet-head' },
    h('div', { class: 'sheet-title' }, title || ''),
    h('button', { class: 'icon-btn filled', 'aria-label': 'Cerrar', onclick: () => close() }, icon('close')));
  const grab = h('div', { class: 'sheet-grab' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' },
    grab, head, bodyEl, foot ? h('div', { class: 'sheet-foot' }, foot) : null);

  let closed = false;
  function close(reason) {
    if (closed) return; closed = true;
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    sheet.classList.remove('open'); scrim.classList.remove('open');
    const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
    setTimeout(() => { sheet.remove(); scrim.remove(); if (!stack.length) { document.body.style.overflow = ''; window.dispatchEvent(new Event('ritmo:sheets-closed')); } }, 420);
    onClose && onClose(reason);
  }

  scrim.addEventListener('click', () => close('scrim'));
  dragToDismiss(sheet, [grab, head], bodyEl, () => close('drag'));

  layer().append(scrim, sheet);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('open'); sheet.classList.add('open'); }));
  if (initialFocus) setTimeout(() => { const el = sheet.querySelector(initialFocus); el && el.focus(); }, 380);

  const api = { el: sheet, body: bodyEl, close, setTitle: (t) => (head.firstChild.textContent = t) };
  stack.push(api);
  return api;
}

export const closeTopSheet = () => { const s = stack[stack.length - 1]; if (s) { s.close('back'); return true; } return false; };

function dragToDismiss(sheet, handles, scroller, onDismiss) {
  let startY = 0, dy = 0, active = false, fromBody = false;
  const start = (e, isBody) => {
    if (isBody && scroller.scrollTop > 0) return;
    active = true; fromBody = isBody; startY = e.touches[0].clientY; dy = 0;
  };
  const move = (e) => {
    if (!active) return;
    dy = e.touches[0].clientY - startY;
    if (fromBody && dy < 0) { active = false; return; }
    if (dy > 0) {
      if (fromBody && e.cancelable) e.preventDefault();
      sheet.classList.add('dragging');
      sheet.style.transform = `translateY(${dy}px)`;
    }
  };
  const end = () => {
    if (!active) return; active = false;
    sheet.classList.remove('dragging'); sheet.style.transform = '';
    if (dy > 110) onDismiss();
  };
  handles.forEach((hd) => hd.addEventListener('touchstart', (e) => start(e, false), { passive: true }));
  scroller.addEventListener('touchstart', (e) => start(e, true), { passive: true });
  sheet.addEventListener('touchmove', move, { passive: false });
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

// Mantiene la hoja por encima del teclado del iPhone.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', kb > 60 ? `${kb}px` : '0px');
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}

/** Pregunta de confirmación. Devuelve una promesa con true / false. */
export function confirmSheet({ title, message, confirmLabel = 'Borrar', danger = true }) {
  return new Promise((resolve) => {
    let answered = false;
    const s = openSheet({
      title: '',
      body: h('div', { class: 'confirm-msg' }, h('div', { class: 'h3' }, title), message ? h('p', { class: 'muted caption' }, message) : null),
      foot: [
        h('button', { class: `btn btn-block ${danger ? 'btn-danger' : 'btn-primary'}`, onclick: () => { answered = true; resolve(true); s.close(); } }, confirmLabel),
        h('button', { class: 'btn btn-block btn-ghost', onclick: () => s.close() }, 'Cancelar'),
      ],
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}
