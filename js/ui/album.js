// Álbum por semanas: cada semana su antes y su después, y lo que ha cambiado desde la primera.
// Lo usan la Habitación normal y el modo niños.
import { h, haptic } from '../core/dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { fromKey, addDays, weekKey, diffDays } from '../core/dates.js';
import * as DB from '../core/db.js';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** "14 – 20 dic", "28 dic – 3 ene" */
export function weekRange(w) {
  const a = fromKey(w), b = addDays(a, 6);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}` : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

/** "Esta semana", "La semana pasada", "Hace 3 semanas", "Hace 2 meses" */
export function weekAgo(w) {
  const n = Math.round(diffDays(fromKey(w), fromKey(weekKey())) / 7);
  if (n <= 0) return 'Esta semana';
  if (n === 1) return 'La semana pasada';
  if (n < 5) return `Hace ${n} semanas`;
  const m = Math.round(n / 4.345);
  if (m < 12) return `Hace ${m} ${m === 1 ? 'mes' : 'meses'}`;
  const y = Math.round(m / 12);
  return `Hace ${y} ${y === 1 ? 'año' : 'años'}`;
}

function photoImg(p, alt) {
  const img = h('img', { alt, draggable: false, decoding: 'async' });
  DB.blobUrl(p.id).then((u) => { if (u) { img.src = u; img.onload = () => img.classList.add('loaded'); } });
  return img;
}

/** Comparador: arrastra la línea para ver el antes y el después. */
export function compare(b, a, { left = 'Antes', right = 'Después', ratio = '3 / 4' } = {}) {
  const stage = h('div', { class: 'cmp', style: { aspectRatio: ratio } },
    photoImg(a, right), h('div', { class: 'cmp-before' }, photoImg(b, left)),
    h('span', { class: 'cmp-tag left' }, left), h('span', { class: 'cmp-tag right' }, right),
    h('div', { class: 'cmp-line' }, h('span', { class: 'cmp-knob' }, icon('left'), icon('right'))));
  stage.style.setProperty('--x', '50%');
  const set = (clientX) => { const r = stage.getBoundingClientRect(); const p = Math.max(0, Math.min(1, (clientX - r.left) / r.width)); stage.style.setProperty('--x', `${p * 100}%`); };
  let dragging = false;
  stage.addEventListener('pointerdown', (e) => { dragging = true; stage.setPointerCapture(e.pointerId); set(e.clientX); haptic(6); });
  stage.addEventListener('pointermove', (e) => { if (dragging) set(e.clientX); });
  const stop = () => { dragging = false; };
  stage.addEventListener('pointerup', stop); stage.addEventListener('pointercancel', stop);
  return stage;
}

/**
 * Álbum de semanas pasadas.
 * weeks: [{ week, before, after, count?, meta? }] de la más reciente a la más antigua (puede incluir la actual).
 * Devuelve nodos: la tarjeta "Antes y ahora" (primera foto vs. la última) y la lista de semanas.
 */
export function albumSection(weeks, { title = 'Álbum', subtitle, firstLabel } = {}) {
  const current = weekKey();
  const past = weeks.filter((w) => w.week < current && (w.before || w.after));
  const all = weeks.filter((w) => w.before || w.after);
  if (!past.length) return [];
  const oldest = all[all.length - 1], newest = all[0];
  const first = oldest.before || oldest.after;
  const last = newest.after || newest.before;
  const showJourney = first && last && first.id !== last.id && oldest.week !== newest.week;
  return [
    h('div', { class: 'album-head' },
      h('div', { class: 'album-title' }, title),
      h('div', { class: 'album-sub' }, subtitle || `${all.length} ${all.length === 1 ? 'semana' : 'semanas'} guardadas`)),
    showJourney ? h('div', { class: 'journey' },
      h('div', { class: 'journey-top' }, h('span', null, icon('sparkle')), h('span', null, firstLabel || 'Cómo ha cambiado')),
      compare(first, last, { left: weekAgo(oldest.week), right: newest.week === current ? 'Hoy' : weekAgo(newest.week), ratio: '4 / 3' })) : null,
    h('div', { class: 'album' }, ...past.map((w) => weekCard(w))),
  ];
}

function weekCard(w) {
  const thumbs = [w.before, w.after].filter(Boolean);
  return h('button', { class: 'week-card', onclick: () => openWeek(w) },
    h('div', { class: `week-thumbs n${thumbs.length}` }, ...thumbs.map((p, i) => h('div', { class: 'week-thumb' }, photoImg(p, i === 0 && w.before ? 'Antes' : 'Después'), h('span', null, p === w.before ? 'Antes' : 'Después')))),
    h('div', { class: 'week-meta' },
      h('div', { class: 'week-ago' }, weekAgo(w.week)),
      h('div', { class: 'week-range' }, `Semana del ${weekRange(w.week)}`),
      w.meta ? h('div', { class: 'week-extra' }, w.meta) : null),
    icon('right', 'week-chev'));
}

export function openWeek(w) {
  const body = [];
  if (w.before && w.after) body.push(compare(w.before, w.after), h('p', { class: 'small muted', style: { margin: '10px 4px 0', textAlign: 'center' } }, 'Desliza para comparar'));
  else [w.before, w.after].filter(Boolean).forEach((p) => body.push(h('figure', { class: 'week-full' }, photoImg(p, p === w.before ? 'Antes' : 'Después'), h('figcaption', null, p === w.before ? 'Antes' : 'Después'))));
  if (w.meta) body.push(h('p', { class: 'week-full-meta' }, w.meta));
  openSheet({ title: `${weekAgo(w.week)} · ${weekRange(w.week)}`, body });
}
