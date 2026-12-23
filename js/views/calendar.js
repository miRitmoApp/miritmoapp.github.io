// Calendario: tu mes de un vistazo y la agenda del día que elijas.
import { h, haptic } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { empty, art, fab, sectionTitle } from '../ui/widgets.js';
import { key, fromKey, isoDow, addDays, addMonths, monthName, dayMonth, relDay, hhmm, DOW_SHORT } from '../core/dates.js';
import * as Events from '../domain/events.js';
import * as Tasks from '../domain/tasks.js';
import { subscribe } from '../core/store.js';
import * as G from '../services/google.js';
import { openEventForm, offlineNote } from './event-sheet.js';
import { openRit } from './rit.js';
import { taskRow, openTaskForm } from './tasks.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { fill } from '../core/dom.js';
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
    ctx.setFab(fab('Evento', () => openEventForm({ date: selected })), fab(null, () => openRit({ prefer: 'event' }), 'mic', 'fab-2 round'));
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
      offlineNote(month) || googleBanner(),
      grid,
      dayAgenda(),
      h('button', { class: 'card banner series-link', onclick: () => openBulkDelete() },
        h('div', { class: 'row-ico' }, icon('trash')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Borrar eventos'), h('div', { class: 'row-sub' }, 'Elige días o un mes entero y vacíalos de golpe')),
        icon('right', 'banner-chev')));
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
    const n = inMonth ? Events.on(d).length : 0, tasks = inMonth ? Tasks.single(k).length : 0, solid = Math.min(n, tasks ? 2 : 3);
    cells.push(h('button', {
      class: `cal-day ${inMonth ? '' : 'out'} ${k === todayK ? 'today' : ''} ${k === selK ? 'sel' : ''}`,
      'aria-label': dayMonth(d), 'aria-pressed': String(k === selK),
      onclick: () => { if (!inMonth) month = new Date(d.getFullYear(), d.getMonth(), 1); selected = d; haptic(); ctx.rerender(); },
    }, h('span', { class: 'num' }, d.getDate()), h('i', { class: 'dots' }, ...Array.from({ length: solid }, () => h('b')), ...Array.from({ length: Math.min(tasks, 3 - solid) }, () => h('b', { class: 'task' })))));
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
  const evs = Events.on(selected), k = key(selected), tasks = Tasks.forDay(k), future = k > key(new Date());
  const label = relDay(selected);
  const title = ['Hoy', 'Mañana', 'Ayer'].includes(label) ? `${label} · ${dayMonth(selected)}` : `${label} ${dayMonth(selected)}`.replace(/^(\w+) (\d)/, '$1, $2');
  return h('div', { class: 'section' },
    sectionTitle(title, evs.length ? h('span', { class: 'day-count' }, `${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}`) : null),
    evs.length
      ? h('div', { class: 'list' }, ...evs.map((e) => h('div', { class: 'row tappable event-row', onclick: () => openEventForm({ event: e }) },
          h('div', { class: 'ev-time num' }, e.allDay ? h('span', null, 'Todo el día') : [h('b', null, hhmm(e.start)), h('span', null, hhmm(e.end))]),
          h('div', { class: 'ev-bar' }),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap', 'data-no-i18n': true }, e.title),
            e.location ? h('div', { class: 'row-sub' }, icon('pin'), h('span', null, e.location)) : null,
            e.source === 'local' && Events.googleOn() ? h('div', { class: 'row-sub' }, h('span', null, 'Solo en Ritmo')) : null,
            e.source === 'pending' ? h('div', { class: 'row-sub' }, icon('sync'), h('span', null, 'Se subirá a Google al volver la conexión')) : null))))
      : tasks.length ? null : h('div', { class: 'card' }, empty({ title: 'Día libre', text: 'No tienes nada este día.', action: 'Añadir evento', onAction: () => openEventForm({ date: selected }), compact: true })),
    // Las rutinas de días que aún no han llegado se ven, pero no se pueden marcar
    tasks.length ? [
      h('div', { class: 'day-tasks' }, sectionTitle(`Tareas · ${tasks.length}`, h('button', { class: 'link-btn', style: { padding: 0 }, onclick: () => openTaskForm({ date: k }) }, icon('plus'), 'Añadir'))),
      h('div', { class: 'list' }, ...tasks.map((x) => taskRow(x, { day: k, showCheck: !(future && Tasks.isRoutine(x.t)) })))]
      : k >= key(new Date()) ? h('button', { class: 'link-btn day-add', onclick: () => openTaskForm({ date: k }) }, icon('plus'), 'Añadir tarea') : null);
}

/* ---------- Borrar eventos: eliges días (o un mes entero) y se vacían de golpe ---------- */
const dayTitle = (d) => { const l = relDay(d); return ['Hoy', 'Mañana', 'Ayer'].includes(l) ? `${l} · ${dayMonth(d)}` : `${l} ${dayMonth(d)}`; };

function openBulkDelete() {
  let view = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Set();         // días elegidos (AAAA-MM-DD)
  const skip = new Set();         // eventos que se desmarcan
  let busy = false;
  const body = h('div', { class: 'bulk' });
  const go = h('button', { class: 'btn btn-danger btn-block', disabled: true });
  const sh = openSheet({ title: 'Borrar eventos', body, foot: [go], onClose: () => off() });
  const off = subscribe(() => draw());

  const monthDays = () => { const n = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate(); return Array.from({ length: n }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1)); };
  const picked = () => {
    const seen = new Map();
    [...days].sort().forEach((k) => Events.on(fromKey(k)).forEach((e) => { if (!seen.has(e.id)) seen.set(e.id, { ...e, day: k }); }));
    return [...seen.values()];
  };
  const load = () => { Events.refreshMonth(view.getFullYear(), view.getMonth()).then(draw); };

  function draw() {
    if (busy) return;
    const y = sh.body.scrollTop;
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = addDays(first, -(isoDow(first) - 1));
    const weeks = Math.ceil((isoDow(first) - 1 + monthDays().length) / 7);
    const all = monthDays().every((d) => days.has(key(d)));
    const cells = Array.from({ length: weeks * 7 }, (_, i) => {
      const d = addDays(start, i), k = key(d), inMonth = d.getMonth() === view.getMonth();
      if (!inMonth) return h('span', { class: 'cal-day out' });
      const n = Events.on(d).length;
      return h('button', { class: `cal-day ${days.has(k) ? 'pick' : ''}`, 'aria-pressed': String(days.has(k)), 'aria-label': `${dayMonth(d)}, ${n} ${n === 1 ? 'evento' : 'eventos'}`,
        onclick: () => { days.has(k) ? days.delete(k) : days.add(k); haptic(); draw(); } },
        h('span', { class: 'num' }, d.getDate()), h('i', { class: 'dots' }, ...Array.from({ length: Math.min(n, 3) }, () => h('b'))));
    });
    const list = picked();
    const chosen = list.filter((e) => !skip.has(e.id));
    go.textContent = chosen.length ? `Borrar ${chosen.length} ${chosen.length === 1 ? 'evento' : 'eventos'}` : 'Elige qué borrar';
    go.disabled = !chosen.length;
    const byDay = new Map(); list.forEach((e) => { if (!byDay.has(e.day)) byDay.set(e.day, []); byDay.get(e.day).push(e); });
    fill(body,
      h('p', { class: 'small muted', style: { margin: '0 4px 14px' } }, 'Toca los días que quieras vaciar, o elige el mes entero. Abajo verás lo que se va a borrar.'),
      h('div', { class: 'bulk-head' },
        h('button', { class: 'icon-btn filled', 'aria-label': 'Mes anterior', onclick: () => { view = addMonths(view, -1); haptic(); draw(); load(); } }, icon('left')),
        h('div', { class: 'bulk-month' }, `${monthName(view)} ${view.getFullYear()}`),
        h('button', { class: 'icon-btn filled', 'aria-label': 'Mes siguiente', onclick: () => { view = addMonths(view, 1); haptic(); draw(); load(); } }, icon('right'))),
      h('div', { class: 'cal bulk-cal' }, h('div', { class: 'cal-dow' }, ...DOW_SHORT.map((d) => h('span', null, d))), h('div', { class: 'cal-grid' }, ...cells)),
      h('div', { class: 'bulk-tools' },
        h('button', { class: `chip ${all ? 'on' : ''}`, 'aria-pressed': String(all), onclick: () => { monthDays().forEach((d) => (all ? days.delete(key(d)) : days.add(key(d)))); haptic(); draw(); } }, all ? 'Quitar el mes' : 'Todo el mes'),
        days.size ? h('button', { class: 'link-btn', onclick: () => { days.clear(); skip.clear(); haptic(); draw(); } }, 'Quitar todo') : null),
      days.size && !list.length ? h('div', { class: 'card' }, empty({ title: 'Nada que borrar', text: 'Los días elegidos no tienen eventos.', compact: true })) : null,
      ...[...byDay.entries()].map(([k, evs]) => h('div', { class: 'bulk-day' },
        h('div', { class: 'section-title' }, dayTitle(fromKey(k))),
        h('div', { class: 'list' }, ...evs.map((e) => h('button', { class: `row tappable bulk-ev ${skip.has(e.id) ? 'off' : ''}`, 'aria-pressed': String(!skip.has(e.id)),
          onclick: () => { skip.has(e.id) ? skip.delete(e.id) : skip.add(e.id); haptic(); draw(); } },
          h('span', { class: 'bulk-check' }, icon('check')),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap', 'data-no-i18n': true }, e.title), h('div', { class: 'row-sub' }, h('span', null, e.allDay ? 'Todo el día' : `${hhmm(e.start)} – ${hhmm(e.end)}`), e.recurring ? h('span', null, ' · se repite') : null))))))));
    sh.body.scrollTop = y;
  }

  go.onclick = async () => {
    const list = picked().filter((e) => !skip.has(e.id));
    if (!list.length) return;
    const g = list.filter((e) => e.source === 'google').length;
    if (!(await confirmSheet({ title: `¿Borrar ${list.length} ${list.length === 1 ? 'evento' : 'eventos'}?`, message: g ? 'También se borrarán de Google Calendar y no se pueden recuperar.' : 'No se pueden recuperar.', confirmLabel: 'Borrar' }))) return;
    busy = true; go.disabled = true;
    const failed = await Events.removeMany(list, (n, t) => { go.textContent = `Borrando ${n} de ${t}…`; });
    busy = false; haptic(14);
    sh.close();
    toast(failed ? `Borrados ${list.length - failed}. ${failed} no se pudieron borrar` : `${list.length} ${list.length === 1 ? 'evento borrado' : 'eventos borrados'}`, { ico: failed ? undefined : 'check' });
  };
  draw(); load();
}

function googleBanner() {
  if (!G.isConfigured() || !G.wasConnected()) {
    return h('button', { class: 'card banner', onclick: () => openSettings('google') },
      h('div', { class: 'row-ico' }, icon('google')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Conecta tu calendario'), h('div', { class: 'row-sub' }, 'Google Calendar y el del teléfono, todo junto')),
      icon('right', 'banner-chev'));
  }
  if ((Events.status.state === 'needs-auth' || Events.status.state === 'error') && navigator.onLine) {
    return h('button', { class: 'card banner', onclick: () => Events.refreshMonth(month.getFullYear(), month.getMonth(), { interactive: true }) },
      h('div', { class: 'row-ico' }, icon('sync')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, Events.status.state === 'needs-auth' ? 'Toca para actualizar' : 'No se pudo cargar Google'), h('div', { class: 'row-sub' }, Events.status.message || 'Google pide confirmar de nuevo')),
      icon('right', 'banner-chev'));
  }
  return null;
}
