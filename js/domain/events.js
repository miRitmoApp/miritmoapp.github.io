// Eventos del calendario: los de Google (con copia local para verlos al instante) y los guardados solo en el iPhone.
import { get, update, emit } from '../core/store.js';
import { uid } from '../core/dom.js';
import { key } from '../core/dates.js';
import * as G from '../services/google.js';

const CACHE = 'ritmo:gcache';
let cache = loadCache();           // { 'AAAA-MM': [evento…] }
export const status = { state: 'idle', message: '' }; // idle | loading | ok | needs-auth | error
const inflight = new Map();

function loadCache() {
  try { const c = JSON.parse(localStorage.getItem(CACHE)) || {}; for (const m of Object.values(c)) m.forEach(revive); return c; } catch (e) { return {}; }
}
function revive(e) { e.start = new Date(e.start); e.end = new Date(e.end); return e; }
const saveCache = () => { try { localStorage.setItem(CACHE, JSON.stringify(cache)); } catch (e) {} };

export const googleOn = () => G.isConfigured() && G.wasConnected();
const mkey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;

/** Descarga un mes de Google (y avisa a la app cuando llega). */
export async function refreshMonth(y, m, { interactive = false } = {}) {
  if (!googleOn()) return;
  const k = mkey(y, m);
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => {
    status.state = 'loading'; status.message = '';
    try {
      const from = new Date(y, m, 1), to = new Date(y, m + 1, 1);
      cache[k] = await G.listEvents(from, to, { interactive });
      saveCache();
      status.state = 'ok';
    } catch (e) {
      status.state = e instanceof G.NeedsAuth ? 'needs-auth' : 'error';
      status.message = e.message;
    } finally { inflight.delete(k); emit(); }
  })();
  inflight.set(k, p);
  return p;
}

function localEvents() { return get().events.map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end), source: 'local' })); }

/** Eventos que tocan un día concreto, ordenados (todo el día primero). */
export function on(day) {
  const k = key(day);
  const startD = new Date(day.getFullYear(), day.getMonth(), day.getDate()), endD = new Date(startD.getTime() + 86400000);
  const g = googleOn() ? (cache[mkey(day.getFullYear(), day.getMonth())] || []) : [];
  return [...g, ...localEvents()]
    .filter((e) => e.start < endD && e.end > startD && !(e.allDay && key(e.end) === k && key(e.start) !== k))
    .sort((a, b) => (b.allDay - a.allDay) || (a.start - b.start));
}

export function hasMonth(y, m) { return !!cache[mkey(y, m)]; }

export async function create(ev, { toGoogle = googleOn() } = {}) {
  if (toGoogle) {
    const created = await G.createEvent(ev, { interactive: true });
    const k = mkey(created.start.getFullYear(), created.start.getMonth());
    (cache[k] || (cache[k] = [])).push(created);
    saveCache(); emit();
    // Si se repite, recarga el mes para ver todas las repeticiones
    if (ev.rrule) refreshMonth(created.start.getFullYear(), created.start.getMonth());
    return created;
  }
  const local = { id: uid(), title: ev.title, start: ev.start.toISOString(), end: ev.end.toISOString(), allDay: !!ev.allDay, location: ev.location || '', note: ev.note || '' };
  update((s) => s.events.push(local));
  return { ...local, source: 'local' };
}

export async function edit(ev, data) {
  if (ev.source === 'google') {
    const upd = await G.updateEvent(ev.id, data, { interactive: true });
    for (const list of Object.values(cache)) { const i = list.findIndex((x) => x.id === ev.id); if (i >= 0) list.splice(i, 1); }
    const k = mkey(upd.start.getFullYear(), upd.start.getMonth());
    (cache[k] || (cache[k] = [])).push(upd); saveCache(); emit();
    return upd;
  }
  update((s) => Object.assign(s.events.find((x) => x.id === ev.id), { ...data, start: data.start.toISOString(), end: data.end.toISOString() }));
}

export async function remove(ev) {
  if (ev.source === 'google') {
    await G.deleteEvent(ev.id, { interactive: true });
    for (const list of Object.values(cache)) { const i = list.findIndex((x) => x.id === ev.id); if (i >= 0) list.splice(i, 1); }
    saveCache(); emit();
    return null;
  }
  const idx = get().events.findIndex((x) => x.id === ev.id); const snap = get().events[idx];
  update((s) => s.events.splice(idx, 1));
  return () => update((s) => s.events.splice(idx, 0, snap));
}

/** Borra un evento que se repite: 'one' solo ese día, 'following' ese y los siguientes, 'all' todos. */
export async function removeRecurring(ev, scope) {
  if (scope === 'one') return remove(ev);
  if (scope === 'all') await G.deleteEvent(ev.seriesId || ev.id, { interactive: true });
  else await G.endSeriesBefore(ev, { interactive: true });
  await reloadAround(ev.start);
  return null;
}

/** Borra varios eventos de golpe (los días que se eligen en «Borrar eventos»). onStep(hechos, total) */
export async function removeMany(list, onStep = () => {}) {
  const local = new Set(list.filter((e) => e.source === 'local').map((e) => e.id));
  if (local.size) update((s) => { s.events = s.events.filter((e) => !local.has(e.id)); });
  let done = local.size; onStep(done, list.length);
  const failed = [];
  for (const e of list.filter((x) => x.source === 'google')) {
    try { await G.deleteEvent(e.id, { interactive: true }); } catch (err) { failed.push(e); }
    done += 1; onStep(done, list.length);
  }
  const months = [...new Set(list.map((e) => mkey(e.start.getFullYear(), e.start.getMonth())))];
  if (googleOn()) for (const e of list) { const k = mkey(e.start.getFullYear(), e.start.getMonth()); if (cache[k]) cache[k] = cache[k].filter((x) => x.id !== e.id || failed.includes(e)); }
  saveCache(); emit();
  months.forEach((k) => { const [y, m] = k.split('-').map(Number); refreshMonth(y, m - 1); });
  return failed.length;
}

async function reloadAround(d) {
  clearCache(); emit();
  await refreshMonth(d.getFullYear(), d.getMonth());
  const n = new Date(); if (n.getMonth() !== d.getMonth() || n.getFullYear() !== d.getFullYear()) await refreshMonth(n.getFullYear(), n.getMonth());
}

export function clearCache() { cache = {}; localStorage.removeItem(CACHE); }
