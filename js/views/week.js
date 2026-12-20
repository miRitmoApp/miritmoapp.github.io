// «Tu semana»: un anillo por día (de lunes a domingo) que se llena con las tareas hechas.
// Tocando un día se ven sus tareas y se pueden marcar las que se quedaron sin apuntar.
import { h, haptic, fill } from '../core/dom.js';
import { get, subscribe } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { ring } from '../ui/widgets.js';
import { openSheet } from '../ui/sheet.js';
import { key, todayKey, fromKey, addDays, weekKey, DOW_SHORT, relDay, dayMonth } from '../core/dates.js';
import * as Tasks from '../domain/tasks.js';

/** Los 7 días de la semana actual con su progreso. */
export function weekDays(ref = new Date()) {
  const monday = fromKey(weekKey(ref));
  const today = todayKey();
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i), k = key(d);
    const future = k > today;
    const st = future ? { done: 0, total: 0 } : Tasks.dayStats(k);
    return { d, k, future, isToday: k === today, ...st, full: st.total > 0 && st.done === st.total };
  });
}

function weekLine(days) {
  const past = days.filter((x) => !x.future);
  const full = past.filter((x) => x.full).length;
  const done = past.reduce((a, x) => a + x.done, 0), total = past.reduce((a, x) => a + x.total, 0);
  if (!total) return 'Tus anillos se llenan al completar tareas';
  if (full === 7) return 'Semana perfecta. Todos los anillos cerrados';
  if (full) return `${full} ${full === 1 ? 'día completo' : 'días completos'} · ${done} de ${total} tareas`;
  return `${done} de ${total} tareas esta semana`;
}

export function weekCard() {
  const days = weekDays();
  return h('section', { class: 'card week-card' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Tu semana'), h('span', { class: 'small muted week-line' }, weekLine(days))),
    h('div', { class: 'week-rings' }, ...days.map((x) => h('button', {
      class: `week-day ${x.isToday ? 'is-today' : ''} ${x.future ? 'is-future' : ''} ${x.full ? 'is-full' : ''} ${!x.future && !x.total ? 'is-empty' : ''}`,
      'aria-label': `${relDay(x.d, { withDate: true })}: ${x.future ? 'aún no ha llegado' : x.total ? `${x.done} de ${x.total} tareas` : 'sin tareas'}`,
      disabled: x.future,
      onclick: () => { haptic(); openDay(x.k); },
    },
      ring(x.total ? x.done / x.total : 0, { size: 36, stroke: 4, label: x.full ? icon('check') : null }),
      h('span', { class: 'week-dow' }, DOW_SHORT[(x.d.getDay() + 6) % 7])))));
}

/** Las tareas de un día. En días pasados también se pueden marcar (por si se olvidó). */
function openDay(k) {
  const body = h('div', { class: 'week-sheet' });
  const d = fromKey(k);
  const sh = openSheet({ title: relDay(d) === 'Hoy' ? `Hoy · ${dayMonth(d)}` : `${relDay(d, { withDate: true })}`, body, onClose: () => off() });
  const off = subscribe(() => draw());

  function list() {
    // Mismo criterio que dayStats: rutinas que tocaban y puntuales de ese día
    if (k === todayKey()) return Tasks.forDay(k).map((x) => ({ t: x.t, done: x.done }));
    const doneIds = get().completions[k] || [];
    return get().tasks.flatMap((t) => {
      if (Tasks.isRoutine(t)) return Tasks.appliesOn(t, k) ? [{ t, done: doneIds.includes(t.id) }] : [];
      const on = t.date ? t.date === k : !!(t.done && t.doneAt && key(new Date(t.doneAt)) === k);
      return on ? [{ t, done: !!t.done }] : [];
    }).sort((a, b) => a.done - b.done);
  }

  function draw() {
    const l = list();
    const done = l.filter((x) => x.done).length;
    fill(body,
      h('div', { class: 'week-sheet-head' },
        ring(l.length ? done / l.length : 0, { size: 64, stroke: 7, label: h('span', { class: 'num small' }, l.length ? `${Math.round((done / l.length) * 100)}%` : '—') }),
        h('div', null, h('div', { class: 'h3 num' }, l.length ? `${done} de ${l.length} hechas` : 'Sin tareas'),
          h('div', { class: 'small muted' }, !l.length ? 'Ese día no tenías nada apuntado' : done === l.length ? 'Día completo' : k === todayKey() ? 'Aún estás a tiempo' : '¿Hiciste alguna y no la marcaste? Tócala'))),
      l.length ? h('div', { class: 'list' }, ...l.map(({ t, done: isDone }) => h('button', { class: `row tappable week-task ${isDone ? 'is-done' : ''}`,
        'aria-pressed': String(isDone),
        onclick: () => { haptic(isDone ? 6 : 12); Tasks.toggle(t.id, k); } },
        h('span', { class: 'week-check' }, icon('check')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, t.title), Tasks.isRoutine(t) ? h('div', { class: 'row-sub' }, icon('repeat'), h('span', null, Tasks.repeatLabel(t.repeat))) : null)))) : null);
  }
  draw();
  return sh;
}
