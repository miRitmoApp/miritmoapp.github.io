// Cuentas de gastos y suscripciones.
import { get, update } from '../core/store.js';
import { daysInMonth, diffDays, startOfDay, key } from '../core/dates.js';
import { uid } from '../core/dom.js';

/** Próxima fecha de cobro (si el día no existe en ese mes, el último día del mes). */
export function nextCharge(sub, from = new Date()) {
  const today = startOfDay(from);
  const at = (y, m) => new Date(y, m, Math.min(sub.day, daysInMonth(y, m)));
  if (sub.cycle === 'yearly') {
    let d = at(today.getFullYear(), sub.month ?? 0);
    if (d < today) d = at(today.getFullYear() + 1, sub.month ?? 0);
    return d;
  }
  let d = at(today.getFullYear(), today.getMonth());
  if (d < today) d = at(today.getFullYear(), today.getMonth() + 1);
  return d;
}

export const monthlyCost = (s) => (s.cycle === 'yearly' ? s.price / 12 : s.price);
export const subsMonthlyTotal = () => get().subs.reduce((a, s) => a + monthlyCost(s), 0);
export const subsYearlyTotal = () => get().subs.reduce((a, s) => a + (s.cycle === 'yearly' ? s.price : s.price * 12), 0);

export function upcomingCharges(days = 7) {
  return get().subs
    .map((s) => { const d = nextCharge(s); return { s, date: d, inDays: diffDays(new Date(), d) }; })
    .filter((x) => x.inDays <= days)
    .sort((a, b) => a.date - b.date);
}

export const remindDays = () => get().settings.remindDays ?? 2;
export const isDueSoon = (s) => diffDays(new Date(), nextCharge(s)) <= remindDays();

export function expensesIn(y, m) {
  const p = `${y}-${String(m + 1).padStart(2, '0')}`;
  return get().expenses.filter((e) => e.date.startsWith(p)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}
export const sum = (list) => Math.round(list.reduce((a, e) => a + e.amount, 0) * 100) / 100;

export function byCategory(list) {
  const cats = get().categories;
  const map = new Map();
  for (const e of list) map.set(e.categoryId, (map.get(e.categoryId) || 0) + e.amount);
  return [...map.entries()].map(([id, total]) => ({ cat: cats.find((c) => c.id === id) || { id, name: 'Sin categoría', icon: 'dots' }, total })).sort((a, b) => b.total - a.total);
}

export const category = (id) => get().categories.find((c) => c.id === id) || { id, name: 'Sin categoría', icon: 'dots' };

export function saveExpense(data) {
  update((s) => {
    if (data.id) Object.assign(s.expenses.find((x) => x.id === data.id) || {}, data);
    else s.expenses.push({ id: uid(), note: '', createdAt: new Date().toISOString(), date: key(new Date()), ...data });
  });
}
export function removeExpense(id) {
  const idx = get().expenses.findIndex((x) => x.id === id); const snap = get().expenses[idx];
  if (idx < 0) return () => {}; // ya no existe: no se borra otro por error
  update((s) => s.expenses.splice(idx, 1));
  return () => update((s) => s.expenses.splice(idx, 0, snap));
}

export function saveSub(data) {
  let id = data.id;
  update((s) => {
    if (id) Object.assign(s.subs.find((x) => x.id === id) || {}, data);
    else { id = uid(); s.subs.push({ id, note: '', cycle: 'monthly', month: 0, gEventId: null, createdAt: new Date().toISOString(), ...data }); }
  });
  return get().subs.find((x) => x.id === id);
}
export function removeSub(id) {
  const idx = get().subs.findIndex((x) => x.id === id); const snap = get().subs[idx];
  if (idx < 0) return { snap: null, undo: () => {} };
  update((s) => s.subs.splice(idx, 1));
  return { snap, undo: () => update((s) => s.subs.splice(idx, 0, snap)) };
}
