// Avisos «el mismo día» de los eventos de todo el día.
// Google Calendar no admite avisos después de que empiece un evento, y para él uno de todo el día empieza a las 00:00.
// Para avisar a las 9:00, Ritmo pone además un recordatorio corto a esa hora («🔔 Cumple de Ana»), con una nota que dice
// de qué evento es. Eso solo se ve en Google Calendar: en Ritmo es un aviso más de su evento, en minutos negativos
// (−540: a las 9:00 del mismo día). Aquí está todo lo que hace falta para que ese recordatorio siga siempre a su evento.
import * as G from './google.js';
import { t } from '../core/i18n.js';
import { key, fromKey, addDays, startOfDay } from '../core/dates.js';

const LENGTH = 15;           // minutos que dura el recordatorio
const TODO = 'ritmo:gbells'; // los que no se pudieron poner (sin cobertura a mitad): se reintentan al abrir Ritmo

/** De los avisos de un evento, los del mismo día, en minutos desde las 00:00: [900, −540] → [540]. */
export const sameDay = (list) => (list || []).filter((m) => m < 0).map((m) => -m).sort((a, b) => a - b);
const root = (ev) => ev.seriesId || ev.id;
const at = (day, minute) => { const d = startOfDay(day); d.setMinutes(minute); return d; }; // con setMinutes no falla el día del cambio de hora
const titleOf = (ev) => `🔔 ${ev.title}`;

/** El recordatorio que va a Google Calendar. */
function bell(ev, minute, day = ev.start) {
  const start = at(day, minute), end = new Date(Math.min(+start + LENGTH * 60000, +addDays(startOfDay(day), 1)));
  return { title: titleOf(ev), note: t('Aviso de un evento de todo el día. Lo pone Ritmo.'), start, end, allDay: false, reminders: [0], free: true, alertOf: root(ev) };
}

/* ---------- Al leer el calendario ---------- */

/** Enseña en un evento sus avisos del mismo día. */
export function show(ev, minutes) {
  ev.rem = { list: [...((ev.rem && ev.rem.list) || []).filter((m) => m >= 0), ...[...minutes].sort((a, b) => a - b).map((m) => -m)], email: (ev.rem && ev.rem.email) || [] };
  return ev;
}

/**
 * Aparta de una lista de eventos los recordatorios y los apunta como avisos de su evento.
 * from: desde cuándo es la lista. partial: la lista es una búsqueda, así que pueden faltar recordatorios.
 * Devuelve { events, loose: los que no cuadran con su evento, old: los que ya pasaron }.
 */
export function join(list, from, { partial = false } = {}) {
  const today = key(), bells = list.filter((e) => e.alertOf), events = list.filter((e) => !e.alertOf);
  const byDay = new Map(events.filter((e) => e.allDay).map((e) => [`${root(e)} ${key(e.start)}`, e]));
  const rings = new Map(), loose = new Map(), bare = new Set(), waiting = new Set(todo().map((x) => x.id));
  for (const b of bells) {
    const ev = byDay.get(`${b.alertOf} ${b.day}`);
    if (ev) rings.set(ev, [...(rings.get(ev) || []), b.minute]);
    if (b.day < today || (ev && b.title === titleOf(ev))) continue;
    const near = ev || events.find((e) => root(e) === b.alertOf && (!e.seriesId || e.wasOn === (b.wasOn || b.day)));
    const id = `${b.alertOf} ${b.wasOn || b.day}`, l = loose.get(id) || { id, ev: near || null, bells: [], series: !!b.seriesId };
    l.bells.push(b); loose.set(id, l);
  }
  for (const e of events) {
    if (!e.dayAlerts && !rings.has(e)) continue;
    // Vale lo que hay de verdad en el calendario. Si ese día no entra en la lista, ya pasó o aún se está poniendo, lo que dice el evento
    const sure = !partial && e.start >= from && key(e.start) >= today && !waiting.has(e.id) && !waiting.has(e.seriesId);
    if (sure && !rings.has(e)) bare.add(root(e));
    show(e, sure ? rings.get(e) || [] : e.dayAlerts || rings.get(e));
  }
  // Una serie con días sin su recordatorio y recordatorios sin su día es que se ha cambiado entera de día
  for (const l of loose.values()) l.shifted = l.series && (bare.has(l.bells[0].alertOf) || (!!l.ev && !!l.ev.dayAlerts));
  return { events, loose: [...loose.values()], old: bells.filter((b) => b.day < today && !b.seriesId) };
}

/* ---------- Al crear, cambiar o borrar un evento ---------- */

/** Los recordatorios que tiene ahora un evento. De uno que se repite, solo los de ese día (was: el día en el que estaba). */
async function ringsOf(ev, was, opts) {
  if (!ev.seriesId) return G.listAlertsOf(ev.id, opts);
  const days = [was, ev.start, ...(ev.wasOn ? [fromKey(ev.wasOn)] : [])].map((d) => +startOfDay(d));
  const list = await G.listAlertsOf(ev.seriesId, { ...opts, from: new Date(Math.min(...days)), to: addDays(new Date(Math.max(...days)), 1) });
  return list.filter((b) => (b.wasOn && ev.wasOn ? b.wasOn === ev.wasOn : b.day === key(was)));
}

/**
 * Deja los recordatorios de un evento como tienen que estar: corrige los que no cuadran, crea los que faltan y borra los que sobran.
 * minutes: a qué minutos del día avisa · was: el día en el que estaba (de un evento que se repite solo se toca ese día).
 */
async function settle(ev, minutes, was = ev.start, opts) {
  const have = await ringsOf(ev, was, opts), want = ev.allDay ? [...minutes] : [], day = key(ev.start);
  const spare = have.filter((b) => {
    const i = b.day === day && b.title === titleOf(ev) ? want.indexOf(b.minute) : -1;
    if (i >= 0) want.splice(i, 1);
    return i < 0;
  });
  for (const m of want) { // primero se aprovechan los que hay; si puede ser, el de la misma hora
    const [b] = spare.splice(Math.max(0, spare.findIndex((x) => x.minute === m)), 1);
    if (b) await G.updateEvent(b.id, bell(ev, m), opts); else await G.createEvent(bell(ev, m), opts);
  }
  for (const b of spare) await G.deleteEvent(b.id, opts);
}

/** Cómo se repite un evento de todo el día, dicho para algo con hora: si acaba un día, vale hasta el final de ese día. */
const timed = (rules) => ((rules || []).find((r) => r.startsWith('RRULE:')) || '').replace(/UNTIL=(\d{8})(?!T)/, 'UNTIL=$1T235959Z');

/** Lo mismo para toda una serie. id: el de la serie. */
export async function settleSeries(id, minutes, opts) {
  const master = await G.getEvent(id, opts); if (!master) return;
  const rule = timed(master.rules), want = master.allDay ? [...minutes] : [], today = key();
  const next = want.length ? await G.nextOf(id, new Date(), opts) : null;
  for (const b of (await G.listAlertsOf(id, opts)).filter((x) => !x.seriesId)) {
    const same = b.rules && b.title === titleOf(master) && timed(b.rules) === rule && next && key(await upcoming(b, opts)) === key(next.start);
    const i = same ? want.indexOf(b.minute) : -1;
    if (i >= 0) want.splice(i, 1); else if (b.rules || b.day >= today) await G.deleteEvent(b.id, opts);
  }
  // Desde la próxima vez que toque, para no llenar los días que ya han pasado (con «10 veces» hay que contar desde el principio)
  const first = /COUNT=/.test(rule) ? master.start : next && next.start;
  if (first) for (const m of want) await G.createEvent({ ...bell(master, m, first), rrule: rule }, opts);
}
const upcoming = async (b, opts) => { const n = await G.nextOf(b.id, startOfDay(new Date()), opts); return n ? n.start : new Date(0); };

/** Quita los recordatorios de un evento que se ha borrado. which: 'one' solo ese día, 'following' ese y los siguientes, 'all' todos. */
export async function drop(ev, which = 'one', opts) {
  if (which === 'one') { for (const b of await ringsOf(ev, ev.start, opts)) await G.deleteEvent(b.id, opts); return; }
  for (const b of (await G.listAlertsOf(root(ev), opts)).filter((x) => !x.seriesId)) {
    if (which === 'following' && b.rules) await G.endSeriesBefore({ seriesId: b.id, start: at(ev.start, b.minute), allDay: false }, opts);
    else if (which === 'all' || b.day >= key(ev.start)) await G.deleteEvent(b.id, opts);
  }
}

/* ---------- Lo que se quedó a medias ---------- */

function todo() { try { return JSON.parse(localStorage.getItem(TODO)) || []; } catch (e) { return []; } }
const saveTodo = (l) => { try { l.length ? localStorage.setItem(TODO, JSON.stringify(l)) : localStorage.removeItem(TODO); } catch (e) {} };
const place = (ev, minutes, was, opts) => (ev.rules ? settleSeries(ev.id, minutes, opts) : settle(ev, minutes, was, opts));

/** Pone los recordatorios de un evento. Si falla, lo deja apuntado para otra vez y devuelve false. */
export async function ring(ev, minutes, was = ev.start) {
  const before = todo().find((x) => x.id === ev.id), from = before ? before.was : key(was); // si ya falló antes, siguen donde estaban
  saveTodo([...todo().filter((x) => x.id !== ev.id), { id: ev.id, minutes, was: from }]);
  try { await place(ev, minutes, fromKey(from)); } catch (e) { return false; }
  saveTodo(todo().filter((x) => x.id !== ev.id));
  return true;
}

/** Reintenta los que no se pudieron poner. Se llama al abrir Ritmo y al volver la conexión. Devuelve cuántos ha puesto. */
export async function retry() {
  let n = 0;
  for (const x of todo()) {
    try {
      const ev = await G.getEvent(x.id);
      if (ev) await place(ev, x.minutes, fromKey(x.was));
      n++;
    } catch (e) {
      if (e instanceof G.NeedsAuth || e instanceof G.Offline || !navigator.onLine) break;
      const tries = (x.tries || 0) + 1;
      if (tries < 5) { saveTodo(todo().map((o) => (o.id === x.id ? { ...o, tries } : o))); continue; } // Google no quiere: no se insiste siempre
    }
    saveTodo(todo().filter((o) => o.id !== x.id));
  }
  return n;
}

const seen = new Set(); // cada cosa se intenta arreglar una sola vez mientras la app está abierta
/**
 * Pone en su sitio los recordatorios que no cuadran porque su evento se borró, se movió o cambió de nombre en Google Calendar,
 * y quita los de días pasados, que ya han avisado. Devuelve cuántas cosas ha arreglado.
 */
export async function heal({ loose, old }) {
  let n = 0;
  const once = (id) => !seen.has(id) && seen.add(id), waiting = new Set(todo().map((x) => x.id)), whole = new Set();
  for (const b of old.filter((x) => once(x.id)).slice(0, 10)) await G.deleteEvent(b.id);
  for (const { id, ev: near, bells, shifted } of loose) {
    const [b] = bells, of = b.alertOf;
    if (waiting.has(of) || (near && waiting.has(near.id)) || whole.has(of)) continue;
    if (shifted && once(`serie ${of}`)) { const s = await G.getEvent(of); whole.add(of); n++; if (s) await settleSeries(of, s.dayAlerts || bells.map((x) => x.minute)); else await drop({ id: of, start: new Date() }, 'all'); continue; }
    if (n >= 10 || !once(id)) continue;
    n++;
    const ev = near || await G.getEvent(of);
    if (!ev) { await drop({ id: of, start: new Date() }, 'all'); whole.add(of); }          // el evento, o toda la serie, ya no existe
    else if (near || !ev.rules) await settle(ev, ev.dayAlerts || bells.map((x) => x.minute), fromKey(b.day)); // está en otro día o se llama de otra forma
    else for (const x of bells) await G.deleteEvent(x.id);                                 // ese día de la serie se quitó
  }
  return n;
}
