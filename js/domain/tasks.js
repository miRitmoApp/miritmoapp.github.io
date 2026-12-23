// Reglas de las tareas: cuáles tocan cada día, cuáles están hechas, rachas…
import { get, update } from '../core/store.js';
import { key, fromKey, isoDow, addDays, todayKey, DOW_SHORT, onDays } from '../core/dates.js';
import { uid } from '../core/dom.js';

export const isRoutine = (t) => !!t.repeat && t.repeat.type !== 'none';

export function appliesOn(t, k) {
  if (!isRoutine(t)) return false;
  if (t.startDate && k < t.startDate) return false;
  const dow = isoDow(fromKey(k));
  if (t.repeat.type === 'daily') return true;
  if (t.repeat.type === 'weekdays') return dow <= 5;
  return (t.repeat.days || []).includes(dow);
}

export function isDone(t, k = todayKey()) {
  if (isRoutine(t)) return (get().completions[k] || []).includes(t.id);
  return !!t.done;
}

/** Tareas de un día: rutinas que tocan + puntuales de ese día (y las atrasadas si es hoy). */
export function forDay(k = todayKey()) {
  const today = todayKey();
  const { tasks } = get();
  const out = [];
  for (const t of tasks) {
    if (isRoutine(t)) { if (appliesOn(t, k)) out.push({ t, done: isDone(t, k), overdue: false }); continue; }
    const d = t.date || today;
    if (d === k) out.push({ t, done: !!t.done, overdue: false });
    else if (k === today && d < today && (!t.done || (t.doneAt && key(new Date(t.doneAt)) === today))) out.push({ t, done: !!t.done, overdue: true });
  }
  // Pendientes primero (atrasadas arriba), luego por hora de creación; hechas al final
  return out.sort((a, b) => (a.done - b.done) || (b.overdue - a.overdue) || ((a.t.order ?? 0) - (b.t.order ?? 0)) || a.t.createdAt.localeCompare(b.t.createdAt));
}

/** El próximo día que toca y aún no está hecha (las atrasadas, hoy). null si no queda ninguno. */
export function nextDay(t) {
  const today = todayKey();
  if (!isRoutine(t)) return t.done ? null : t.date > today ? t.date : today;
  for (let i = 0; i < 8; i++) { const k = key(addDays(fromKey(today), i)); if (appliesOn(t, k) && !isDone(t, k)) return k; }
  return null;
}

export function upcoming() {
  const today = todayKey();
  return get().tasks.filter((t) => !isRoutine(t) && t.date && t.date > today && !t.done).sort((a, b) => a.date.localeCompare(b.date));
}

export const routines = () => get().tasks.filter(isRoutine);

export function toggle(id, k = todayKey(), opts) {
  update((s) => {
    const t = s.tasks.find((x) => x.id === id); if (!t) return;
    if (isRoutine(t)) {
      const list = s.completions[k] || (s.completions[k] = []);
      const i = list.indexOf(id);
      i >= 0 ? list.splice(i, 1) : list.push(id);
    } else { t.done = !t.done; t.doneAt = t.done ? new Date().toISOString() : null; }
  }, opts);
}

/** Un evento del calendario también se puede dar por hecho, cada día por su lado. No cuenta para el anillo ni la racha. */
const eventMark = (id) => `ev:${id}`;
export const isEventDone = (id, k = todayKey()) => (get().completions[k] || []).includes(eventMark(id));
export const toggleEvent = (id, k = todayKey(), opts) => update((s) => {
  const l = s.completions[k] || (s.completions[k] = []), i = l.indexOf(eventMark(id));
  i >= 0 ? l.splice(i, 1) : l.push(eventMark(id));
}, opts);

/** Las tareas puntuales de un día (sin rutinas ni atrasadas de otros días): las que se marcan en el calendario. */
export const single = (k) => get().tasks.filter((t) => !isRoutine(t) && t.date === k);

export function save(data) {
  update((s) => {
    if (data.id) Object.assign(s.tasks.find((x) => x.id === data.id) || {}, data);
    else s.tasks.push({ id: uid(), note: '', date: null, repeat: { type: 'none', days: [] }, done: false, doneAt: null, createdAt: new Date().toISOString(), startDate: todayKey(), ...data });
  });
}

export function remove(id) {
  const s = get(); const idx = s.tasks.findIndex((x) => x.id === id);
  if (idx < 0) return () => {}; // ya no existe (p. ej. doble toque): no se borra otra por error
  const snapshot = s.tasks[idx];
  update((st) => { st.tasks.splice(idx, 1); });
  return () => update((st) => { st.tasks.splice(Math.min(idx, st.tasks.length), 0, snapshot); });
}

/** Días seguidos completando una rutina (sin contar hoy si aún no está hecha). */
export function streak(t) {
  let n = 0; let d = new Date();
  if (!isDone(t, key(d))) d = addDays(d, -1);
  for (let i = 0; i < 400; i++) {
    const k = key(d);
    if (t.startDate && k < t.startDate) break;
    if (appliesOn(t, k)) { if (isDone(t, k)) n++; else break; }
    d = addDays(d, -1);
  }
  return n;
}

export function repeatLabel(r) {
  if (!r || r.type === 'none') return '';
  if (r.type === 'daily') return 'Cada día';
  if (r.type === 'weekdays') return 'Entre semana';
  const d = [...(r.days || [])].sort();
  if (d.length === 7) return 'Cada día';
  if (d.join() === '6,7') return 'Fines de semana';
  return d.map((x) => DOW_SHORT[x - 1]).join(' · ');
}

/** Lo mismo, con palabras: «Los lunes y jueves», «Cada día»… */
export function repeatWords(r) {
  const d = [...((r && r.days) || [])].sort();
  if (!r || r.type !== 'custom' || !d.length || d.length === 7 || d.join() === '6,7') return repeatLabel(r);
  return onDays(d);
}

/** Limpia marcas de días muy antiguos para que el almacenamiento no crezca sin fin. */
export function prune() {
  const limit = key(addDays(new Date(), -400));
  const c = get().completions;
  if (Object.keys(c).some((k) => k < limit)) update((s) => { for (const k of Object.keys(s.completions)) if (k < limit) delete s.completions[k]; }, { silent: true });
}

/**
 * Cuántas tareas tocaban un día y cuántas se hicieron (también días pasados). Sirve para «Tu semana».
 * Hoy también cuenta las atrasadas de otros días, como la lista de tareas; con onlyThatDay, no.
 */
export function dayStats(k = todayKey(), { onlyThatDay = false } = {}) {
  if (k === todayKey() && !onlyThatDay) { const l = forDay(k); return { done: l.filter((x) => x.done).length, total: l.length }; }
  const { tasks, completions } = get();
  const doneIds = completions[k] || [];
  let done = 0, total = 0;
  for (const t of tasks) {
    if (isRoutine(t)) {
      if (appliesOn(t, k)) { total++; if (doneIds.includes(t.id)) done++; }
      continue;
    }
    // Puntuales: las de ese día, y las sin fecha que se hicieron ese día (o que siguen pendientes, si es hoy)
    const on = t.date ? t.date === k : t.done ? !!t.doneAt && key(new Date(t.doneAt)) === k : k === todayKey();
    if (on) { total++; if (t.done) done++; }
  }
  return { done, total };
}

/** Pasa tareas puntuales a otro día (por defecto, mañana). Devuelve una función para deshacerlo. */
export function moveTo(ids, k = key(addDays(new Date(), 1))) {
  const before = new Map(get().tasks.filter((t) => ids.includes(t.id)).map((t) => [t.id, t.date]));
  update((s) => s.tasks.forEach((t) => { if (before.has(t.id)) t.date = k; }));
  return () => update((s) => s.tasks.forEach((t) => { if (before.has(t.id)) t.date = before.get(t.id); }));
}
