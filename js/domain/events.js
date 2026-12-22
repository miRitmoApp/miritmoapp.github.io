// Eventos del calendario: los de Google (con copia local para verlos al instante) y los guardados solo en el iPhone.
import { get, update, emit } from '../core/store.js';
import { uid } from '../core/dom.js';
import { key } from '../core/dates.js';
import * as G from '../services/google.js';
import { isPayTitle } from './pay.js';
import { same as sameReminders } from './reminders.js';

const CACHE = 'ritmo:gcache';
const CACHE_AT = 'ritmo:gcacheAt';  // cuándo se descargó cada mes (para «actualizado hace…» sin conexión)
const QUEUE = 'ritmo:gqueue';       // eventos creados sin conexión, esperando a subir a Google
let cache = loadCache();           // { 'AAAA-MM': [evento…] }
let cacheAt = readJSON(CACHE_AT, {});
let queue = readJSON(QUEUE, []).map((e) => revive({ ...e }));
export const status = { state: 'idle', message: '' }; // idle | loading | ok | needs-auth | offline | error
const inflight = new Map();

function readJSON(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) || fallback; } catch (e) { return fallback; } }
const saveQueue = () => { try { localStorage.setItem(QUEUE, JSON.stringify(queue)); } catch (e) {} };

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
      // Los «Pago Ritmo» de Apple Pay no son citas: no se enseñan (Gastos los recoge y los borra)
      cache[k] = (await G.listEvents(from, to, { interactive })).filter((e) => !isPayTitle(e.title));
      cacheAt[k] = Date.now();
      saveCache(); try { localStorage.setItem(CACHE_AT, JSON.stringify(cacheAt)); } catch (e) {}
      status.state = 'ok';
    } catch (e) {
      status.state = e instanceof G.NeedsAuth ? 'needs-auth' : e instanceof G.Offline || !navigator.onLine ? 'offline' : 'error';
      status.message = e.message;
    } finally { inflight.delete(k); emit(); }
  })();
  inflight.set(k, p);
  return p;
}

function localEvents() { return get().events.map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end), source: 'local' })); }

/** Cuándo se descargó por última vez el mes de esa fecha (0 si nunca). */
export const syncedAt = (d = new Date()) => cacheAt[mkey(d.getFullYear(), d.getMonth())] || 0;
export const isOffline = () => !navigator.onLine;
export const pendingCount = () => queue.length;

let lastPrefetch = +localStorage.getItem('ritmo:gprefetchAt') || 0;
/** Descarga en segundo plano el mes pasado, este y los dos siguientes, para verlos luego sin conexión. */
export async function prefetch({ force = false } = {}) {
  if (!googleOn() || !navigator.onLine || !G.hasToken()) return;
  if (!force && Date.now() - lastPrefetch < 30 * 60000) return;
  lastPrefetch = Date.now(); localStorage.setItem('ritmo:gprefetchAt', String(lastPrefetch));
  const n = new Date();
  for (const delta of [0, 1, 2, -1]) {
    const d = new Date(n.getFullYear(), n.getMonth() + delta, 1);
    await refreshMonth(d.getFullYear(), d.getMonth());
    if (status.state !== 'ok') break;
  }
}

/** Sube a Google los eventos creados sin conexión. */
export async function flushQueue() {
  if (!queue.length || !googleOn() || !navigator.onLine || !G.hasToken()) return 0;
  let sent = 0;
  for (const ev of [...queue]) {
    try {
      const created = await G.createEvent(ev);
      queue = queue.filter((x) => x.id !== ev.id); saveQueue();
      const k = mkey(created.start.getFullYear(), created.start.getMonth());
      (cache[k] || (cache[k] = [])).push(created); saveCache();
      if (ev.rrule) refreshMonth(created.start.getFullYear(), created.start.getMonth());
      sent++;
    } catch (e) { break; }
  }
  if (sent) emit();
  return sent;
}

/** Eventos que tocan un día concreto, ordenados (todo el día primero). */
export function on(day) {
  const k = key(day);
  const startD = new Date(day.getFullYear(), day.getMonth(), day.getDate()), endD = new Date(startD.getTime() + 86400000);
  const g = googleOn() ? (cache[mkey(day.getFullYear(), day.getMonth())] || []) : [];
  return [...g, ...localEvents(), ...(googleOn() ? queue : [])]
    .filter((e) => e.start < endD && e.end > startD && !(e.allDay && key(e.end) === k && key(e.start) !== k))
    .sort((a, b) => (b.allDay - a.allDay) || (a.start - b.start));
}

export function hasMonth(y, m) { return !!cache[mkey(y, m)]; }

/** Avisos por correo que ya tuviera el evento (o tu calendario): se conservan al cambiar los demás. */
const emailsFor = (ev) => (ev && ev.rem && !ev.rem.auto ? ev.rem.email : (G.defaultReminders() || {}).email) || [];

export async function create(ev, { toGoogle = googleOn() } = {}) {
  // Sin conexión: se guarda y se sube a Google en cuanto vuelva internet
  if (toGoogle && !navigator.onLine) {
    const q = { id: `q-${uid()}`, title: ev.title, start: ev.start, end: ev.end, allDay: !!ev.allDay, location: ev.location || '', note: ev.note || '', rrule: ev.rrule || null, reminders: ev.reminders || null, emailReminders: ev.reminders ? emailsFor(null) : null, reminderMinutes: ev.reminderMinutes, source: 'pending' };
    queue.push(q); saveQueue(); emit();
    return q;
  }
  if (toGoogle) {
    const created = await G.createEvent(ev.reminders ? { ...ev, emailReminders: emailsFor(null) } : ev, { interactive: true });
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
  if (ev.source === 'pending') {
    const q = queue.find((x) => x.id === ev.id); if (q) Object.assign(q, data, { id: q.id, source: 'pending' });
    saveQueue(); emit(); return q;
  }
  if (ev.source === 'google' && !navigator.onLine) throw new Error('Sin conexión. Los eventos de Google se cambian con internet');
  if (ev.source === 'google') {
    const upd = await G.updateEvent(ev.id, data.reminders ? { ...data, emailReminders: emailsFor(ev) } : data, { interactive: true });
    for (const list of Object.values(cache)) { const i = list.findIndex((x) => x.id === ev.id); if (i >= 0) list.splice(i, 1); }
    const k = mkey(upd.start.getFullYear(), upd.start.getMonth());
    (cache[k] || (cache[k] = [])).push(upd); saveCache(); emit();
    return upd;
  }
  update((s) => Object.assign(s.events.find((x) => x.id === ev.id), { ...data, start: data.start.toISOString(), end: data.end.toISOString() }));
}

export async function remove(ev) {
  if (ev.source === 'pending') {
    const snap = queue.find((x) => x.id === ev.id);
    queue = queue.filter((x) => x.id !== ev.id); saveQueue(); emit();
    return snap ? () => { queue.push(snap); saveQueue(); emit(); } : null;
  }
  if (ev.source === 'google' && !navigator.onLine) throw new Error('Sin conexión. Los eventos de Google se borran con internet');
  if (ev.source === 'google') {
    await G.deleteEvent(ev.id, { interactive: true });
    for (const list of Object.values(cache)) { const i = list.findIndex((x) => x.id === ev.id); if (i >= 0) list.splice(i, 1); }
    saveCache(); emit();
    return null;
  }
  const idx = get().events.findIndex((x) => x.id === ev.id); const snap = get().events[idx];
  if (idx < 0) return () => {}; // ya no existe: no se borra otro por error
  update((s) => s.events.splice(idx, 1));
  return () => update((s) => s.events.splice(idx, 0, snap));
}

/** Evento que se repite: pone los mismos avisos en todos sus días. */
export async function setSeriesReminders(ev, reminders) {
  if (!navigator.onLine) throw new Error('Sin conexión. Los eventos de Google se cambian con internet');
  const data = { reminders, emailReminders: emailsFor(ev) };
  await G.setReminders(ev.seriesId, data, { interactive: true });
  await reloadAround(ev.start);
  // Un día que se cambió aparte no hereda los de la serie: se le ponen también
  const day = (cache[mkey(ev.start.getFullYear(), ev.start.getMonth())] || []).find((x) => x.id === ev.id);
  if (day && day.rem && (day.rem.auto || !sameReminders(day.rem.list, reminders))) { await G.setReminders(ev.id, data, { interactive: true }); await reloadAround(ev.start); }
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
  const pend = new Set(list.filter((e) => e.source === 'pending').map((e) => e.id));
  if (pend.size) { queue = queue.filter((e) => !pend.has(e.id)); saveQueue(); }
  let done = local.size + pend.size; onStep(done, list.length);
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

export function clearCache() { cache = {}; cacheAt = {}; localStorage.removeItem(CACHE); localStorage.removeItem(CACHE_AT); }

/** Todos los eventos que Ritmo tiene guardados (para el buscador). */
export function allKnown() {
  const seen = new Set(); const out = [];
  for (const list of Object.values(googleOn() ? cache : {})) for (const e of list) if (!seen.has(e.id)) { seen.add(e.id); out.push(e); }
  return [...out, ...localEvents(), ...(googleOn() ? queue : [])];
}
