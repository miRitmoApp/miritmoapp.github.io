// «Tu semana»: los números de una semana, de lunes a domingo, con lo que hay en Ritmo y en tu calendario.
// Nada se estima ni se inventa: si algo no se apuntó, no sale.
import { get, update } from '../core/store.js';
import { key, todayKey, fromKey, addDays, isoDow, weekKey } from '../core/dates.js';
import * as Tasks from './tasks.js';
import * as Money from './money.js';
import * as Sleep from './sleep.js';
import * as Events from './events.js';

/** Los 7 días de la semana de esa fecha, con su progreso. */
export function days(ref = new Date()) {
  const monday = fromKey(weekKey(ref)), today = todayKey();
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i), k = key(d), future = k > today;
    const st = future ? { done: 0, total: 0 } : Tasks.dayStats(k);
    return { d, k, future, isToday: k === today, ...st, full: st.total > 0 && st.done === st.total };
  });
}

/** Tareas hechas y totales. Una atrasada cuenta solo en su día, aunque hoy también salga en la lista. */
function count(list) {
  const l = list.filter((x) => !x.future).map((x) => (x.isToday ? Tasks.dayStats(x.k, { onlyThatDay: true }) : x));
  const done = l.reduce((n, x) => n + x.done, 0), total = l.reduce((n, x) => n + x.total, 0);
  return { done, total, pct: total ? done / total : null };
}

// Los eventos que pone Ritmo (la hora de dormir, los cobros) no son planes tuyos
const OURS = /^(?:Creado por|Created by|Créé par|Criado pelo|Creato da|Erstellt von) Ritmo/;
function eventsIn(list, now) {
  const from = list[0].d, to = addDays(list[6].d, 1), all = new Map();
  for (const x of list) for (const e of Events.on(x.d)) if (!OURS.test(e.note || '')) all.set(e.id, e);
  const l = [...all.values()], timed = l.filter((e) => !e.allDay);
  return { count: l.length, left: l.filter((e) => e.end > now).length, minutes: timed.reduce((n, e) => n + (Math.min(e.end, to) - Math.max(e.start, from)) / 60000, 0) };
}

/** Lo que se ha gastado de un día a otro, los dos incluidos. */
const spentIn = (a, b) => get().expenses.filter((e) => e.date >= a && e.date <= b);

export function stats(ref = new Date(), now = new Date()) {
  const list = days(ref), past = list.filter((x) => !x.future), upTo = past.length;
  if (!upTo) return null;
  const from = list[0].k, to = list[6].k, last = past[upTo - 1].k, inWeek = (k) => k >= from && k <= to;

  // La anterior, hasta el mismo día: se compara lo mismo con lo mismo
  const before = days(addDays(list[0].d, -7)).slice(0, upTo);
  const money = spentIn(from, last), moneyBefore = spentIn(before[0].k, before[upTo - 1].k);

  const nights = Object.entries(Sleep.state().log || {}).filter(([k]) => inWeek(k)).map(([, n]) => Sleep.duration(n.bed, n.wake));
  const routines = Tasks.routines().map((t) => {
    const marks = list.map((x) => (!Tasks.appliesOn(t, x.k) ? null : x.future ? 'soon' : Tasks.isDone(t, x.k) ? 'done' : x.isToday ? 'soon' : 'missed'));
    return { t, marks, done: marks.filter((m) => m === 'done').length, total: marks.filter((m) => m === 'done' || m === 'missed').length };
  }).filter((r) => r.total).sort((a, b) => b.done / b.total - a.done / a.total || b.total - a.total);

  return {
    days: list, isNow: list.some((x) => x.isToday), upTo,
    tasks: { ...count(list), before: count(before).pct, full: past.filter((x) => x.full).length },
    left: get().tasks.filter((t) => !Tasks.isRoutine(t) && !t.done && t.date && inWeek(t.date) && t.date < todayKey()).sort((a, b) => a.date.localeCompare(b.date)),
    routines,
    events: eventsIn(list, now),
    money: { spent: Money.sum(money), count: money.length, before: moneyBefore.length ? Money.sum(moneyBefore) : null, top: Money.byCategory(money)[0] || null },
    sleep: { nights: nights.length, avg: nights.length ? nights.reduce((a, n) => a + n, 0) / nights.length : null },
    opened: (get().streak?.days || []).filter(inWeek).length,
    roomDone: (get().room?.ideas || []).filter((x) => x.done && x.doneAt && inWeek(key(new Date(x.doneAt)))).length,
  };
}

/** ¿Hay algo que contar? */
export const hasData = (s) => !!s && !!(s.tasks.total || s.events.count || s.money.count || s.sleep.nights || s.roomDone);

/** Descarga de Google los meses de esa semana que aún no estén en el teléfono. */
export async function load(ref) {
  if (!Events.googleOn()) return;
  const m = [...new Map(days(ref).map(({ d }) => [`${d.getFullYear()}-${d.getMonth()}`, d])).values()].filter((d) => !Events.hasMonth(d.getFullYear(), d.getMonth()));
  await Promise.all(m.map((d) => Events.refreshMonth(d.getFullYear(), d.getMonth()).catch(() => {})));
}

/* ---------- El resumen de fin de semana en Inicio ---------- */

/** La semana recién terminada: desde el domingo a las 20:00 hasta que acaba el lunes, si aún no la has abierto. */
export function ready(now = new Date()) {
  const dow = isoDow(now), ref = dow === 7 && now.getHours() >= 20 ? now : dow === 1 ? addDays(now, -1) : null;
  return ref && get().settings.weekSeen !== weekKey(ref) ? ref : null;
}
export function markSeen(ref) {
  const r = ready();
  if (r && weekKey(r) === weekKey(ref)) update((s) => { s.settings.weekSeen = weekKey(ref); });
}
