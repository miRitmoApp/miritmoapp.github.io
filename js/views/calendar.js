// Calendario: tu mes de un vistazo y la agenda del día que elijas.
import { h, haptic } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { empty, art, fab, sectionTitle } from '../ui/widgets.js';
import { key, isoDow, addDays, addMonths, monthName, dayMonth, relDay, hhmm, DOW_SHORT } from '../core/dates.js';
import * as Events from '../domain/events.js';
import * as G from '../services/google.js';
import { openEventForm, openDictation } from './event-sheet.js';
import { openSettings } from './settings.js';

let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selected = new Date();
const fetched = new Set();

function ensure(y, m, force) {
  const k = `${y}-${m}`;
  if (!force && fetched.has(k)) return;
  fetched.add(k);
  Events.refreshMonth(y, m);
}

export default {
  id: 'calendar', label: 'Calendario', icon: 'calendar', title: 'Calendario',
  onResume(ctx) { fetched.clear(); ctx.rerender(); },
  render(ctx) {
    ensure(month.getFullYear(), month.getMonth(), ctx.first);
    ctx.setFab(fab('Evento', () => openEventForm({ date: selected })), fab(null, () => openDictation(), 'mic', 'fab-2 round'));
    const now = new Date();
    const onToday = key(selected) === key(now) && month.getMonth() === now.getMonth() && month.getFullYear() === now.getFullYear();
    const go = (delta) => { month = addMonths(month, delta); haptic(); ctx.rerender(); };

    const grid = monthGrid(ctx);
    swipeMonths(grid, go);

    return h('div', { class: ctx.first ? 'stagger' : '' },
      h('div', { class: 'page-head' },
        h('div', null, h('div', { class: 'eyebrow' }, month.getFullYear()), h('h1', { class: 'h1' }, monthName(month))),
        h('div', { class: 'cal-nav' },
          !onToday ? h('button', { class: 'btn btn-secondary today-btn', onclick: () => { month = new Date(now.getFullYear(), now.getMonth(), 1); selected = now; haptic(); ctx.rerender(); } }, 'Hoy') : null,
          h('button', { class: 'icon-btn filled', 'aria-label': 'Mes anterior', onclick: () => go(-1) }, icon('left')),
          h('button', { class: 'icon-btn filled', 'aria-label': 'Mes siguiente', onclick: () => go(1) }, icon('right')))),
      googleBanner(),
      grid,
      dayAgenda());
  },
};

function monthGrid(ctx) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = addDays(first, -(isoDow(first) - 1));
  const todayK = key(new Date()), selK = key(selected);
  const weeks = Math.ceil((isoDow(first) - 1 + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7);
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i); const k = key(d);
    const inMonth = d.getMonth() === month.getMonth();
    const n = inMonth ? Events.on(d).length : 0;
    cells.push(h('button', {
      class: `cal-day ${inMonth ? '' : 'out'} ${k === todayK ? 'today' : ''} ${k === selK ? 'sel' : ''}`,
      'aria-label': dayMonth(d), 'aria-pressed': String(k === selK),
      onclick: () => { if (!inMonth) month = new Date(d.getFullYear(), d.getMonth(), 1); selected = d; haptic(); ctx.rerender(); },
    }, h('span', { class: 'num' }, d.getDate()), h('i', { class: 'dots' }, ...Array.from({ length: Math.min(n, 3) }, () => h('b')))));
  }
  return h('div', { class: 'cal' },
    h('div', { class: 'cal-dow' }, ...DOW_SHORT.map((d) => h('span', null, d))),
    h('div', { class: 'cal-grid' }, ...cells));
}

function swipeMonths(el, go) {
  let x0 = 0, y0 = 0;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  });
}

function dayAgenda() {
  const evs = Events.on(selected);
  const label = relDay(selected);
  const title = ['Hoy', 'Mañana', 'Ayer'].includes(label) ? `${label} · ${dayMonth(selected)}` : `${label} ${dayMonth(selected)}`.replace(/^(\w+) (\d)/, '$1, $2');
  return h('div', { class: 'section' },
    sectionTitle(title, evs.length ? h('span', null, `${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}`) : null),
    evs.length
      ? h('div', { class: 'list' }, ...evs.map((e) => h('div', { class: 'row tappable event-row', onclick: () => openEventForm({ event: e }) },
          h('div', { class: 'ev-time num' }, e.allDay ? h('span', null, 'Todo', h('br'), 'el día') : [h('b', null, hhmm(e.start)), h('span', null, hhmm(e.end))]),
          h('div', { class: 'ev-bar' }),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, e.title),
            e.location ? h('div', { class: 'row-sub' }, icon('pin'), h('span', null, e.location)) : null,
            e.source === 'local' && Events.googleOn() ? h('div', { class: 'row-sub' }, h('span', null, 'Solo en Ritmo')) : null))))
      : h('div', { class: 'card' }, empty({ title: 'Día libre', text: 'No tienes nada este día.', action: 'Añadir evento', onAction: () => openEventForm({ date: selected }), compact: true })));
}

function googleBanner() {
  if (!G.isConfigured() || !G.wasConnected()) {
    return h('button', { class: 'card banner', onclick: () => openSettings('google') },
      h('div', { class: 'row-ico' }, icon('google')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Conecta Google Calendar'), h('div', { class: 'row-sub' }, 'Verás aquí tus eventos y podrás crear nuevos')),
      icon('right', 'banner-chev'));
  }
  if (Events.status.state === 'needs-auth' || Events.status.state === 'error') {
    return h('button', { class: 'card banner', onclick: () => Events.refreshMonth(month.getFullYear(), month.getMonth(), { interactive: true }) },
      h('div', { class: 'row-ico' }, icon('sync')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, Events.status.state === 'needs-auth' ? 'Toca para actualizar' : 'No se pudo cargar Google'), h('div', { class: 'row-sub' }, Events.status.message || 'Google pide confirmar de nuevo')),
      icon('right', 'banner-chev'));
  }
  return null;
}
