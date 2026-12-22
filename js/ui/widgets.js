// Piezas reutilizables de interfaz.
import { h, svg, haptic } from '../core/dom.js';
import { icon } from './icons.js';

/** Control segmentado tipo iOS con indicador deslizante. Con value null no hay nada elegido todavía. */
export function segmented(options, value, onChange) {
  const thumb = h('div', { class: 'thumb' });
  const wrap = h('div', { class: 'segmented', role: 'tablist' }, thumb);
  const idx = value == null ? -1 : Math.max(0, options.findIndex((o) => o.value === value));
  options.forEach((o, i) => wrap.append(h('button', {
    'aria-pressed': String(i === idx), role: 'tab',
    onclick: () => { if (o.value === value) return; value = o.value; haptic(); place(i); setTimeout(() => onChange(o.value), 0); },
  }, o.label)));
  const place = (i) => {
    thumb.style.opacity = i < 0 ? '0' : '';
    thumb.style.width = `calc((100% - 6px) / ${options.length})`;
    thumb.style.transform = `translateX(${Math.max(0, i) * 100}%)`;
    [...wrap.querySelectorAll('button')].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  };
  place(idx);
  return wrap;
}

/** Anillo de progreso: el logo de Ritmo convertido en dato. */
export function ring(progress, { size = 64, stroke = 6, label, animateFrom = 0 } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const bar = svg('circle', { class: 'bar', cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': c * (1 - animateFrom) });
  const el = h('div', { class: 'ring', style: { width: `${size}px`, height: `${size}px` } },
    svg('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}` },
      svg('circle', { class: 'track', cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': Math.max(1.5, stroke * 0.4) }),
      bar),
    label ? h('div', { class: 'ring-label' }, label) : null);
  const p = Math.max(0, Math.min(1, progress));
  requestAnimationFrame(() => requestAnimationFrame(() => bar.setAttribute('stroke-dashoffset', p === 0 ? c : c * (1 - p))));
  if (p === 0) bar.style.opacity = '0';
  return el;
}

export function empty({ art, title, text, action, onAction, compact }) {
  return h('div', { class: `empty ${compact ? 'compact' : ''}` },
    art ? h('div', { class: 'empty-art' }, art) : null,
    h('div', { class: 'h3' }, title),
    text ? h('p', null, text) : null,
    action ? h('button', { class: 'btn btn-secondary', onclick: onAction }, action) : null);
}

/** Ilustraciones mínimas de línea para los estados vacíos. */
export function art(name) {
  const s = svg('svg', { viewBox: '0 0 72 72', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const A = {
    tasks: '<circle cx="36" cy="36" r="26" stroke-dasharray="4 5"/><path d="m26 36.5 7 7 13-14"/>',
    calendar: '<rect x="12" y="16" width="48" height="42" rx="8"/><path d="M12 28h48M24 10v10M48 10v10"/><circle cx="36" cy="43" r="3" fill="currentColor"/>',
    money: '<rect x="10" y="20" width="52" height="34" rx="7"/><circle cx="36" cy="37" r="7"/><path d="M18 28v.01M54 46v.01"/>',
    subs: '<circle cx="36" cy="36" r="24"/><path d="M36 22v14l9 6"/><path d="M36 6v4M36 62v4" stroke-dasharray="1 4"/>',
    room: '<path d="M10 56V38a6 6 0 0 1 6-6h40a6 6 0 0 1 6 6v18M10 48h52M18 32v-8a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v8"/>',
    ideas: '<path d="M36 10a17 17 0 0 0-10 30.8V48h20v-7.2A17 17 0 0 0 36 10zM28 56h16M31 63h10"/>',
    done: '<circle cx="36" cy="36" r="26"/><path d="m25 37 8 8 15-17"/>',
  };
  s.innerHTML = A[name] || A.tasks;
  return s;
}

export const sectionTitle = (text, end) => h('div', { class: 'section-title' }, h('span', null, text), end || null);

export function pageHead({ eyebrow, title, actions }) {
  return h('div', { class: 'page-head' },
    h('div', null, eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null, h('h1', { class: 'h1' }, title)),
    actions ? h('div', { style: { display: 'flex', gap: '4px', marginRight: '-8px' } }, actions) : null);
}

export function fab(label, onClick, ico = 'plus', extra = '') {
  return h('button', { class: `fab ${label ? '' : 'round'} ${extra}`, 'aria-label': label || (ico === 'mic' ? 'Dictar' : 'Añadir'), onclick: (e) => { haptic(); onClick(e); } }, icon(ico), label ? h('span', null, label) : null);
}

export function switchEl(checked, onChange) {
  return h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked, onchange: (e) => { haptic(); onChange(e.target.checked); } }), h('span'));
}
