// «Tu semana»: un anillo por día (de lunes a domingo) que se llena con las tareas hechas.
// Tocando un día se ven sus tareas y se pueden marcar las que se quedaron sin apuntar. «Resumen» abre la semana entera:
// tareas, eventos, gastos, sueño y rutinas, con flechas para ver las anteriores.
import { h, haptic, fill } from '../core/dom.js';
import { get, subscribe } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { ring, empty, art } from '../ui/widgets.js';
import { openSheet } from '../ui/sheet.js';
import { key, todayKey, fromKey, addDays, diffDays, weekKey, weekdayName, DOW_SHORT, relDay, dayMonth, dayShortMonth } from '../core/dates.js';
import { money, percent } from '../core/format.js';
import { locale } from '../core/i18n.js';
import * as Tasks from '../domain/tasks.js';
import * as Week from '../domain/week.js';
import { hm } from '../domain/sleep.js';

/* ---------- En Inicio ---------- */

function weekLine({ tasks: { done, total, full } }) {
  if (!total) return 'Tus anillos se llenan al completar tareas';
  if (full === 7) return 'Semana perfecta. Todos los anillos cerrados';
  if (full) return `${full} ${full === 1 ? 'día completo' : 'días completos'} · ${done} de ${total} tareas`;
  return `${done} de ${total} tareas esta semana`;
}

/** Los siete anillos. Se toca un día para ver sus tareas. still: sin volver a llenarlos desde cero. */
const rings = (days, still = false) => h('div', { class: 'wk-rings' }, ...days.map((x) => h('button', {
  class: `wk-day ${x.isToday ? 'is-today' : ''} ${x.future ? 'is-future' : ''} ${x.full ? 'is-full' : ''} ${!x.future && !x.total ? 'is-empty' : ''}`,
  'aria-label': `${relDay(x.d, { withDate: true })}: ${x.future ? 'aún no ha llegado' : x.total ? `${x.done} de ${x.total} tareas` : 'sin tareas'}`,
  disabled: x.future,
  onclick: () => { haptic(); openDay(x.k); },
},
  ring(x.total ? x.done / x.total : 0, { size: 36, stroke: 4, label: x.full ? icon('check') : null, animateFrom: still && x.total ? x.done / x.total : 0 }),
  h('span', { class: 'wk-dow' }, DOW_SHORT[(x.d.getDay() + 6) % 7]))));

export function weekCard() {
  const s = Week.stats();
  return h('section', { class: 'card wk-card' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Tu semana'), h('button', { class: 'link-btn', onclick: () => { haptic(); openWeek(); } }, 'Resumen', icon('right'))),
    rings(s.days),
    h('p', { class: 'small muted wk-line' }, weekLine(s)));
}

/** El domingo por la noche y el lunes: «Tu resumen de la semana», hasta que lo abras. quiet: en claro, si ya hay otra oscura. */
export function weekReadyCard({ quiet = false } = {}) {
  const ref = Week.ready(), s = ref && Week.stats(ref);
  if (!Week.hasData(s)) return null;
  const bits = [s.tasks.total ? `${percent(s.tasks.pct)} de tareas` : null, s.events.count ? (s.events.count === 1 ? '1 evento' : `${s.events.count} eventos`) : null, s.money.count ? `${money(s.money.spent)} gastados` : null];
  return h('button', { class: `card room-mini month-mini week-ready ${quiet ? '' : 'is-closed'} tappable`, onclick: () => { haptic(); openWeek(ref); } },
    ring(s.tasks.pct || 0, { size: 40, stroke: 4 }),
    h('div', { class: 'row-main' },
      h('div', { class: 'card-title' }, 'Tu resumen de la semana'),
      h('div', { class: 'room-mini-next' }, bits.filter(Boolean).slice(0, 2).join(' · '))),
    icon('right', 'hero-chev'));
}

/* ---------- El resumen de la semana ---------- */

/** «21–27 dic» */
function range(a, b) {
  const f = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' });
  return f.formatRange && a.getFullYear() === b.getFullYear() ? f.formatRange(a, b) : `${dayShortMonth(a)} – ${dayShortMonth(b)}`;
}

/** La semana de esa fecha, con flechas para ver las anteriores. */
export function openWeek(ref = new Date()) {
  let monday = fromKey(weekKey(ref));
  const body = h('div', { class: 'month week' });
  openSheet({ title: 'Tu semana', body, onClose: () => { off(); Week.markSeen(monday0); } });
  const monday0 = monday, off = subscribe(() => draw(true));
  const go = (n) => { monday = addDays(monday, 7 * n); haptic(); draw(); Week.load(monday); };

  function draw(still = false) {
    const s = Week.stats(monday), ago = Math.round(diffDays(monday, fromKey(weekKey())) / 7);
    const nav = h('div', { class: 'month-nav' },
      h('button', { class: 'icon-btn filled', 'aria-label': 'Semana anterior', onclick: () => go(-1) }, icon('left')),
      h('div', { class: 'month-nav-t' }, h('div', { class: 'h2' }, range(monday, addDays(monday, 6))), h('div', { class: 'small muted' }, !ago ? (s.upTo === 7 ? 'Esta semana' : 'Esta semana, hasta hoy') : ago === 1 ? 'La semana pasada' : `Hace ${ago} semanas`)),
      h('button', { class: 'icon-btn filled', 'aria-label': 'Semana siguiente', disabled: !ago, onclick: () => go(1) }, icon('right')));
    if (!Week.hasData(s)) {
      fill(body, nav, empty({ art: art('calendar'), title: 'Nada apuntado esta semana', text: 'Cuando completes tareas o apuntes eventos y gastos, aquí verás cómo te ha ido.', compact: true }));
      return;
    }
    fill(body, nav, hero(s, still), h('div', { class: 'card wk-card' }, rings(s.days, still)), tiles(s), routines(s), left(s),
      h('p', { class: 'month-note small faint' }, 'Todo sale de lo que has apuntado en Ritmo: lo que no se apuntó no cuenta.'));
  }
  draw(); Week.load(monday);
}

/** Cuántas tareas has hecho y si vas mejor que la semana anterior. */
function hero({ tasks: t, upTo }, still) {
  const diff = t.before == null || !t.total ? null : t.pct - t.before;
  return h('div', { class: 'card month-hero' },
    ring(t.pct || 0, { size: 96, stroke: 9, animateFrom: still ? t.pct || 0 : 0, label: h('span', { class: 'month-pct num' }, t.total ? percent(t.pct) : '—') }),
    h('div', { class: 'hero-text' },
      h('div', { class: 'h2 num' }, t.total ? `${t.done} de ${t.total}` : 'Sin tareas'),
      h('div', { class: 'muted caption' }, t.total ? (t.total === 1 ? 'tarea hecha' : 'tareas hechas') : 'No había tareas esta semana'),
      diff == null ? null : h('div', { class: 'small muted wk-diff' }, diff > 0.03 ? `Mejor que la semana anterior (${percent(t.before)})` : diff < -0.03 ? `La semana anterior hiciste el ${percent(t.before)}` : 'Igual que la semana anterior'),
      t.full ? h('div', { class: 'month-chip' }, icon('check'), t.full === 7 ? 'Semana perfecta' : t.full === upTo && upTo > 1 ? 'Todos los días completos' : t.full === 1 ? '1 día completo' : `${t.full} días completos`) : null));
}

function tiles(s) {
  const tile = (ico, label, value, sub) => h('div', { class: 'month-tile' }, h('div', { class: 'month-tile-l' }, icon(ico), label), h('div', { class: 'month-tile-v num' }, value), sub ? h('div', { class: 'month-tile-s' }, sub) : null);
  const { events: e, money: m } = s, diff = m.before == null ? null : m.spent - m.before;
  return h('div', { class: 'month-tiles' },
    tile('calendar', 'Eventos', String(e.count), !e.count ? 'Nada en el calendario' : e.left ? (e.left === e.count ? 'Todos por venir' : e.left === 1 ? 'Queda 1' : `Quedan ${e.left}`) : e.minutes ? `${hm(e.minutes)} en total` : 'De todo el día'),
    tile('wallet', 'Gastado', money(m.spent), diff == null ? (m.top ? `Sobre todo en ${m.top.cat.name}` : 'Nada apuntado') : Math.abs(diff) < 0.5 ? 'Igual que la semana anterior' : diff > 0 ? `${money(diff)} más que la semana anterior` : `${money(-diff)} menos que la semana anterior`),
    s.sleep.nights ? tile('moon', 'Sueño', hm(s.sleep.avg), s.sleep.nights === 1 ? 'de media · 1 noche apuntada' : `de media · ${s.sleep.nights} noches apuntadas`) : null,
    tile('flame', 'Días con Ritmo', String(s.opened), `de ${s.upTo}`),
    s.roomDone ? tile('room', 'Habitación', String(s.roomDone), s.roomDone === 1 ? 'cosa terminada' : 'cosas terminadas') : null);
}

const MARK = { done: 'hecha', missed: 'sin hacer', soon: 'pendiente' };
/** Cada rutina, con un punto por día. */
function routines(s) {
  if (!s.routines.length) return null;
  return h('div', { class: 'card wk-routines' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Tus rutinas'), h('div', { class: 'wk-marks', 'aria-hidden': 'true' }, ...DOW_SHORT.map((x) => h('span', null, x)))),
    ...s.routines.slice(0, 8).map((r) => h('div', { class: 'wk-routine' },
      h('span', { class: 'wk-routine-t' }, r.t.title),
      h('div', { class: 'wk-marks', role: 'img', 'aria-label': `${r.done} de ${r.total}` }, ...r.marks.map((m) => h('span', null, h('i', { class: m ? `is-${m}` : '', title: m ? MARK[m] : null })))))));
}

/** Lo que se quedó sin hacer. Se puede marcar si al final sí se hizo. */
function left(s) {
  if (!s.left.length) return null;
  return h('div', { class: 'card wk-left' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Se quedaron sin hacer')),
    ...s.left.slice(0, 5).map((t) => h('button', { class: 'row tappable wk-task', 'aria-pressed': 'false', onclick: () => { haptic(12); Tasks.toggle(t.id); } },
      h('span', { class: 'wk-check' }, icon('check')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, t.title), h('div', { class: 'row-sub' }, weekdayName(fromKey(t.date)))))),
    s.left.length > 5 ? h('div', { class: 'small muted wk-more' }, `y ${s.left.length - 5} más`) : null);
}

/* ---------- Un día ---------- */

/** Las tareas de un día. En días pasados también se pueden marcar (por si se olvidó). */
function openDay(k) {
  const body = h('div', { class: 'wk-sheet' });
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
      h('div', { class: 'wk-sheet-head' },
        ring(l.length ? done / l.length : 0, { size: 64, stroke: 7, label: h('span', { class: 'num small' }, l.length ? `${Math.round((done / l.length) * 100)}%` : '—') }),
        h('div', null, h('div', { class: 'h3 num' }, l.length ? `${done} de ${l.length} hechas` : 'Sin tareas'),
          h('div', { class: 'small muted' }, !l.length ? 'Ese día no tenías nada apuntado' : done === l.length ? 'Día completo' : k === todayKey() ? 'Aún estás a tiempo' : '¿Hiciste alguna y no la marcaste? Tócala'))),
      l.length ? h('div', { class: 'list' }, ...l.map(({ t, done: isDone }) => h('button', { class: `row tappable wk-task ${isDone ? 'is-done' : ''}`,
        'aria-pressed': String(isDone),
        onclick: () => { haptic(isDone ? 6 : 12); Tasks.toggle(t.id, k); } },
        h('span', { class: 'wk-check' }, icon('check')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, t.title), Tasks.isRoutine(t) ? h('div', { class: 'row-sub' }, icon('repeat'), h('span', null, Tasks.repeatLabel(t.repeat))) : null)))) : null);
  }
  draw();
  return sh;
}
