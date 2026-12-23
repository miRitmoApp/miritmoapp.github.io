// Las tareas con día, también en Google Calendar (y, con él, en el calendario del teléfono).
// Cada tarea es un evento de todo el día: «○ Comprar pan», que pasa a «✓ Comprar pan» al hacerla. No avisa ni te marca
// como ocupado. Las rutinas («↻ Leer») solo si se piden, para no llenar el calendario.
// Se compara lo que debería haber con lo último que se puso (state.taskCal) y se manda solo lo que ha cambiado, así que
// da igual desde dónde se toque una tarea. Y al revés: si la mueves, la renombras o la quitas en Google, Ritmo te sigue.
import { get, update, subscribe } from '../core/store.js';
import { key, fromKey, addDays, todayKey } from '../core/dates.js';
import * as G from '../services/google.js';
import * as Events from './events.js';
import * as Tasks from './tasks.js';

const TODO = '○', DONE = '✓', AGAIN = '↻', GREY = '8'; // el gris de Google Calendar
const MARK = new RegExp(`^(?:${TODO}|${DONE}|${AGAIN})\\s*`);
const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Si sale en Google Calendar mientras no se diga otra cosa: las tareas con día, sí; las rutinas, no. */
export const byDefault = (routine) => !routine;
export const isOn = () => get().settings.tasksToCalendar !== false;
const wanted = (t) => isOn() && (t.cal ?? byDefault(Tasks.isRoutine(t)));

/** El primer día que toca una rutina, desde hoy. */
function firstDay(t) {
  for (let i = 0; i < 14; i++) { const d = addDays(fromKey(todayKey()), i); if (Tasks.appliesOn(t, key(d))) return key(d); }
  return null;
}
const ruleOf = ({ type, days }) => (type === 'daily' ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${(type === 'weekdays' ? [1, 2, 3, 4, 5] : [...days].sort()).map((n) => BYDAY[n - 1]).join(',')}`);

/** Cómo tiene que estar una tarea en el calendario (null: no tiene que estar). */
function wish(t) {
  if (!wanted(t)) return null;
  if (Tasks.isRoutine(t)) { const r = ruleOf(t.repeat); return r.endsWith('=') ? null : { title: `${AGAIN} ${t.title}`, note: t.note || '', rrule: r }; }
  return t.date ? { title: `${t.done ? DONE : TODO} ${t.title}`, note: t.note || '', day: t.date } : null;
}
const sign = (w) => JSON.stringify([w.title, w.note, w.day || w.rrule]);

/** Qué hay que cambiar en Google Calendar: [{ id: de la tarea, act: 'add'|'set'|'drop', w }]. */
export function changes() {
  const { tasks, taskCal } = get(), cal = G.calendarId(), out = [], today = todayKey(), byId = new Map(tasks.map((t) => [t.id, t]));
  for (const [id, x] of Object.entries(taskCal)) { const t = byId.get(id); const w = t && wish(t); if (!w || x.cal !== cal || x.again !== !!w.rrule) out.push({ id, act: 'drop' }); }
  for (const t of tasks) {
    const w = wish(t), x = taskCal[t.id]; if (!w) continue;
    if (x) { if (x.cal === cal && x.again === !!w.rrule && x.sig !== sign(w)) out.push({ id: t.id, act: 'set', w }); }
    else if (w.rrule || (w.day >= today && !t.done)) out.push({ id: t.id, act: 'add', w }); // lo ya hecho o pasado no se añade: solo lo que viene
  }
  return out;
}

const eventOf = (id, w) => {
  const day = w.rrule ? firstDay(get().tasks.find((t) => t.id === id)) : w.day, start = fromKey(day);
  return { title: w.title, note: w.note, start, end: addDays(start, 1), allDay: true, reminders: [], free: true, color: GREY, taskId: id, ...(w.rrule && { rrule: w.rrule }) };
};
const link = (id, x) => update((s) => { if (x) s.taskCal[id] = x; else delete s.taskCal[id]; }, { silent: true });

let running = null, timer = null;
const ready = () => Events.googleOn() && navigator.onLine && G.hasToken();

/** Manda a Google Calendar lo que haya cambiado. Si algo falla, se queda para la próxima vez. */
export function sync() {
  if (running) return running.then(sync);
  if (!ready() || !changes().length) return Promise.resolve(0);
  running = run().finally(() => { running = null; });
  return running;
}
async function run() {
  let n = 0; const months = new Set();
  for (const { id, act, w } of changes()) {
    const x = get().taskCal[id];
    try {
      if (act === 'drop') { await G.deleteEvent(x.id, { cal: x.cal }); link(id, null); n++; continue; }
      const ev = eventOf(id, w), there = act === 'add' ? await G.findTaskEvent(id) : x; // por si ya se puso y no dio tiempo a apuntarlo
      const saved = there ? await G.updateEvent(there.id, ev) : await G.createEvent(ev);
      link(id, { id: saved.id, cal: G.calendarId(), again: !!w.rrule, sig: sign(w), at: saved.updated || new Date().toISOString() });
      months.add(key(ev.start).slice(0, 7)); n++;
    } catch (e) {
      if (G.isGone(e) && act === 'set') { leave(id); continue; } // la quitaste de Google Calendar
      if (e instanceof G.NeedsAuth || e instanceof G.Offline || !navigator.onLine || e.status === 403 || e.status === 429) break;
    }
  }
  if (n && changes().length) soon(); // cambiar de calendario, o pasar de rutina a tarea: primero se quita y luego se pone
  if (n) for (const m of [...months].slice(0, 3)) { const [y, mm] = m.split('-').map(Number); if (Events.hasMonth(y, mm - 1)) await Events.refreshMonth(y, mm - 1); }
  return n;
}

/** La tarea sigue en Ritmo, pero ya no va al calendario. */
const leave = (id) => update((s) => { const t = s.tasks.find((k) => k.id === id); if (t) t.cal = false; delete s.taskCal[id]; });

/** Lo que se ha cambiado en Google Calendar pasa a la tarea: el día, el nombre o que ya está hecha. */
export function follow(e) {
  const { tasks, taskCal } = get(), t = tasks.find((k) => k.id === e.taskId), x = taskCal[e.taskId];
  if (!t || !x || Tasks.isRoutine(t) || !(e.updated > x.at)) return false;
  const w = wish(t); if (!w || sign(w) !== x.sig) return false; // aquí también ha cambiado: manda Ritmo
  const title = e.title.replace(MARK, '').trim() || t.title, day = key(e.start), done = e.title.startsWith(DONE) || (t.done && !e.title.startsWith(TODO));
  const same = title === t.title && day === t.date && done === !!t.done;
  update((s) => {
    const k = s.tasks.find((i) => i.id === t.id);
    if (!same) { Object.assign(k, { title, date: day }); if (done !== !!k.done) { k.done = done; k.doneAt = done ? new Date().toISOString() : null; } }
    s.taskCal[t.id] = { ...x, sig: same ? x.sig : null, at: e.updated }; // sin firma: se vuelve a mandar, con su círculo delante
  }, { silent: same });
  return !same;
}

/** Al descargar un mes: sigue los cambios y mira si falta alguna que tendría que estar. */
async function check({ from, to, events }) {
  if (running) await running.catch(() => {});
  const there = new Map(events.filter((e) => e.taskId).map((e) => [e.taskId, e]));
  for (const e of there.values()) follow(e);
  const { tasks, taskCal } = get(), a = key(from), b = key(to), cal = G.calendarId();
  for (const t of tasks) {
    const x = taskCal[t.id];
    if (!x || x.cal !== cal || there.has(t.id) || !t.date || Tasks.isRoutine(t) || t.date < a || t.date >= b || x.sig !== sign(wish(t) || {})) continue;
    const e = await G.getEvent(x.id);
    if (e) follow(e); else leave(t.id);
  }
  soon();
}

const soon = (ms = 1500) => { clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), ms); };
/** Empieza a tener el calendario al día. Se llama una vez, al abrir Ritmo. */
export function start() {
  subscribe(() => { if (ready() && changes().length) soon(); });
  Events.whenMonth((m) => { check(m).catch(() => {}); });
}
/** Al desconectar Google: se olvida dónde estaba cada una (al volver a conectar se encuentran solas). */
export const forget = () => { clearTimeout(timer); update((s) => { s.taskCal = {}; }, { silent: true }); };
