// «Tu mes»: el resumen de un mes con lo que has apuntado en Ritmo. Nada se estima ni se inventa:
// si algo no se apuntó, no sale. Lo único calculado (no medido) se marca como tal en la pantalla.
import { get } from '../core/store.js';
import { key, todayKey, daysInMonth } from '../core/dates.js';
import * as Tasks from './tasks.js';
import * as Money from './money.js';
import * as Sleep from './sleep.js';

const mk = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** El mes que enseñar en Inicio: los 3 primeros días, el anterior (ya cerrado); luego, el que está en curso. */
export function featured(now = new Date()) {
  if (now.getDate() <= 3) { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return { y: d.getFullYear(), m: d.getMonth(), closed: true }; }
  return { y: now.getFullYear(), m: now.getMonth(), closed: false };
}

/** ¿Hay algo apuntado en ese mes? (para no enseñar un resumen vacío) */
export function hasData(y, m) {
  const p = mk(y, m, 1).slice(0, 7);
  const s = get();
  return s.expenses.some((e) => e.date.startsWith(p)) || Object.keys(s.completions).some((k) => k.startsWith(p))
    || s.tasks.some((t) => (t.date && t.date.startsWith(p)) || (t.doneAt && t.doneAt.startsWith(p)))
    || Object.keys(Sleep.state().log || {}).some((k) => k.startsWith(p));
}

export function stats(y, m, now = new Date()) {
  const today = todayKey();
  const last = daysInMonth(y, m);
  const first = mk(y, m, 1);
  const isCurrent = first.slice(0, 7) === today.slice(0, 7);
  const upTo = isCurrent ? now.getDate() : last; // días que ya han pasado
  if (first > today) return null;

  // Tareas: día a día, como en «Tu semana»
  let done = 0, total = 0, perfect = 0, active = 0;
  const days = [];
  for (let d = 1; d <= upTo; d++) {
    const k = mk(y, m, d);
    const st = Tasks.dayStats(k);
    done += st.done; total += st.total;
    if (st.total) active++;
    if (st.total && st.done === st.total) perfect++;
    days.push({ k, ...st });
  }

  // Gastos: el mes, y el anterior hasta el mismo día (para comparar lo mismo con lo mismo)
  const list = Money.expensesIn(y, m);
  const spent = Money.sum(list);
  const pd = new Date(y, m - 1, 1);
  const prevAll = Money.expensesIn(pd.getFullYear(), pd.getMonth());
  const prevCut = mk(pd.getFullYear(), pd.getMonth(), Math.min(upTo, daysInMonth(pd.getFullYear(), pd.getMonth())));
  const prevList = isCurrent ? prevAll.filter((e) => e.date <= prevCut) : prevAll;
  const prevSpent = Money.sum(prevList);
  const cats = Money.byCategory(list);
  const budget = get().budget || 0;

  // Días que abriste Ritmo (la racha guarda los últimos 120)
  const opened = (get().streak?.days || []).filter((k) => k.startsWith(first.slice(0, 7))).length;

  // Sueño: solo las noches apuntadas
  const log = Sleep.state().log || {};
  const nights = Object.entries(log).filter(([k]) => k.startsWith(first.slice(0, 7))).map(([k, n]) => ({ k, min: Sleep.duration(n.bed, n.wake), q: n.q }));
  const sleepAvg = nights.length ? nights.reduce((a, n) => a + n.min, 0) / nights.length : null;
  const rated = nights.filter((n) => n.q);
  const sleepQ = rated.length ? rated.reduce((a, n) => a + n.q, 0) / rated.length : null;

  // Habitación: cosas terminadas ese mes
  const roomDone = (get().room?.ideas || []).filter((x) => x.done && x.doneAt && x.doneAt.slice(0, 7) === first.slice(0, 7)).length;

  return {
    y, m, isCurrent, upTo, last,
    tasks: { done, total, pct: total ? done / total : null, perfect, active, days },
    money: { spent, count: list.length, prevSpent, hasPrev: prevList.length > 0, cats, budget, subsMonthly: Money.subsMonthlyTotal() },
    opened,
    sleep: { nights: nights.length, avg: sleepAvg, q: sleepQ },
    roomDone,
  };
}
