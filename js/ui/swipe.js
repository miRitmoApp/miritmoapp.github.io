// Deslizar a la izquierda para borrar (como en Mail o Recordatorios).
import { h, haptic } from '../core/dom.js';
import { icon } from './icons.js';

export function swipeable(row, onDelete, { label = 'Borrar' } = {}) {
  const action = h('div', { class: 'swipe-action' }, icon('trash'), label);
  const wrap = h('div', { class: 'swipe' }, action, row);
  let x0 = 0, y0 = 0, dx = 0, dragging = false, decided = false, horizontal = false, w = 0, armed = false;

  row.addEventListener('touchstart', (e) => {
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; dragging = true; decided = false; horizontal = false; armed = false;
    w = wrap.offsetWidth; row.style.transition = 'none';
  }, { passive: true });

  row.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!decided && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { decided = true; horizontal = Math.abs(mx) > Math.abs(my) && mx < 0; }
    if (!horizontal) return;
    if (e.cancelable) e.preventDefault();
    wrap.classList.add('is-swiping');
    dx = Math.min(0, mx);
    const resist = dx < -w * 0.6 ? -w * 0.6 + (dx + w * 0.6) * 0.35 : dx;
    row.style.transform = `translateX(${resist}px)`;
    const nowArmed = dx < -w * 0.38;
    if (nowArmed !== armed) { armed = nowArmed; haptic(10); action.style.opacity = armed ? '1' : '.85'; }
  }, { passive: false });

  const end = () => {
    if (!dragging) return; dragging = false;
    row.style.transition = 'transform 320ms cubic-bezier(.32,.72,0,1)';
    if (horizontal && armed) {
      row.style.transform = `translateX(-${w}px)`;
      wrap.style.height = `${wrap.offsetHeight}px`;
      setTimeout(() => { wrap.classList.add('removing'); setTimeout(() => onDelete(), 300); }, 160);
    } else { row.style.transform = ''; setTimeout(() => wrap.classList.remove('is-swiping'), 320); }
    if (horizontal) { row.dataset.swiped = '1'; setTimeout(() => delete row.dataset.swiped, 50); }
  };
  row.addEventListener('touchend', end);
  row.addEventListener('touchcancel', end);
  return wrap;
}
