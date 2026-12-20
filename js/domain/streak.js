// Racha 🔥 del modo normal: cuenta los días seguidos que abres Ritmo.
// Si un día no entras, vuelve a empezar. Los días en que además terminas todas tus tareas se marcan como «perfectos».
import { get, update } from '../core/store.js';
import { todayKey, key, fromKey, addDays, diffDays } from '../core/dates.js';
import * as Tasks from './tasks.js';

export const MILESTONES = [
  { at: 3, name: 'Calentando' },
  { at: 7, name: 'Una semana' },
  { at: 14, name: 'Dos semanas' },
  { at: 30, name: 'Un mes' },
  { at: 50, name: 'Cincuenta' },
  { at: 100, name: 'Cien días' },
  { at: 200, name: 'Doscientos' },
  { at: 365, name: 'Un año' },
];
export const milestoneAt = (n) => MILESTONES.find((m) => m.at === n) || null;
export const nextMilestone = (n) => MILESTONES.find((m) => m.at > n) || { at: Math.ceil((n + 1) / 100) * 100, name: `${Math.ceil((n + 1) / 100) * 100} días` };

const raw = () => ({ count: 0, best: 0, last: null, days: [], ...(get().streak || {}) });

/** La racha tal y como se ve hoy (si ayer no entraste, ya está a 0). */
export function streakInfo() {
  const st = raw();
  const today = todayKey();
  const gap = st.last ? diffDays(fromKey(st.last), fromKey(today)) : null;
  const count = gap === 0 || gap === 1 ? st.count : 0;
  return { count, best: Math.max(st.best || 0, count), today: st.last === today, days: st.days || [], next: nextMilestone(count) };
}

/** Apunta el día de hoy. Devuelve { count, isNew, restarted, milestone } (isNew = primera vez que entras hoy). */
export function checkIn() {
  const st = raw();
  const today = todayKey();
  if (st.last === today) return { count: st.count, isNew: false };
  const gap = st.last ? diffDays(fromKey(st.last), fromKey(today)) : null;
  const restarted = gap != null && gap > 1 && st.count > 1 ? st.count : 0;
  const count = gap === 1 ? st.count + 1 : 1;
  update((s) => {
    s.streak = { count, best: Math.max(st.best || 0, count), last: today, days: [...(st.days || []).filter((d) => d !== today), today].slice(-120) };
  }, { silent: true });
  return { count, isNew: true, restarted, first: !st.last, milestone: milestoneAt(count) };
}

/** Días con todas las tareas hechas (solo se puede saber con lo que hay guardado). */
export function perfectDay(k) {
  const list = Tasks.forDay(k);
  return list.length > 0 && list.every((x) => x.done);
}

/** Las últimas `weeks` semanas, de lunes a domingo, para dibujar los puntos. */
export function calendarWeeks(weeks = 5) {
  const today = fromKey(todayKey());
  const dow = (today.getDay() + 6) % 7;
  const start = addDays(today, -dow - (weeks - 1) * 7);
  const days = new Set(raw().days || []);
  const tk = todayKey();
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, w * 7 + i); const k = key(d);
    return { k, d, open: days.has(k), future: k > tk, today: k === tk, perfect: k <= tk && days.has(k) && perfectDay(k) };
  }));
}
