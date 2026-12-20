// Conexión con Google Calendar directamente desde el iPhone (sin servidor propio).
// Usa el inicio de sesión oficial de Google; el permiso dura 1 hora y se renueva solo al usar la app.
import { get, update } from '../core/store.js';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly';
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_KEY = 'ritmo:gtoken';
// ID público de la app «Ritmo» en Google Cloud (no es secreto: identifica la app, no da acceso a nada).
const DEFAULT_CLIENT_ID = '802071300502-k9ivmuqk92sja36gcfmj5ov6h3sis8tb.apps.googleusercontent.com';
export const clientId = () => get().settings.googleClientId || DEFAULT_CLIENT_ID;
let gisLoaded, tokenClient, pending;

export const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
export const isConfigured = () => !!clientId();
export const wasConnected = () => !!localStorage.getItem('ritmo:gconnected');

function saved() {
  try { const t = JSON.parse(localStorage.getItem(TOKEN_KEY)); return t && t.exp > Date.now() + 60000 ? t.token : null; } catch (e) { return null; }
}

function loadGis() {
  if (gisLoaded) return gisLoaded;
  gisLoaded = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = res; s.onerror = () => { gisLoaded = null; rej(new Error('No se pudo cargar Google. ¿Tienes conexión?')); };
    document.head.append(s);
  });
  return gisLoaded;
}

async function client() {
  await loadGis();
  const id = clientId();
  if (!id) throw new Error('Falta configurar Google en Ajustes');
  if (!tokenClient || tokenClient._id !== id) {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: id, scope: SCOPE,
      callback: (r) => {
        if (!pending) return;
        const p = pending; pending = null;
        if (r.error) return p.reject(new Error(r.error_description || 'Google no dio permiso'));
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }));
        localStorage.setItem('ritmo:gconnected', '1');
        p.resolve(r.access_token);
      },
      error_callback: (e) => { if (pending) { const p = pending; pending = null; p.reject(new Error(e && e.type === 'popup_closed' ? 'Has cerrado la ventana de Google' : 'No se pudo abrir Google')); } },
    });
    tokenClient._id = id;
  }
  return tokenClient;
}

/** Pide permiso a Google (abre su ventana). Debe llamarse desde un toque del usuario. */
export async function connect({ silent = false } = {}) {
  const c = await client();
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    c.requestAccessToken({ prompt: silent ? '' : 'consent' });
  });
}

export class NeedsAuth extends Error {}

async function token(interactive) {
  const t = saved();
  if (t) return t;
  if (!interactive) throw new NeedsAuth('Toca para reconectar con Google');
  return connect({ silent: wasConnected() });
}

async function call(path, { method = 'GET', body, interactive = false, params } = {}) {
  const t = await token(interactive);
  const url = new URL(API + path);
  if (params) Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); throw new NeedsAuth('La sesión con Google ha caducado'); }
  if (r.status === 204) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data.error && data.error.message) || `Google respondió ${r.status}`);
  return data;
}

const calId = () => encodeURIComponent(get().settings.calendarId || 'primary');

export async function listEvents(from, to, opts = {}) {
  const out = []; let pageToken;
  do {
    const d = await call(`/calendars/${calId()}/events`, { ...opts, params: { timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: 250, pageToken } });
    out.push(...(d.items || []).filter((e) => e.status !== 'cancelled').map(fromGoogle));
    pageToken = d.nextPageToken;
  } while (pageToken);
  return out;
}

export async function listCalendars(opts = {}) {
  const d = await call('/users/me/calendarList', { ...opts, params: { minAccessRole: 'writer' } });
  return (d.items || []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary }));
}

export const createEvent = (ev, opts = {}) => call(`/calendars/${calId()}/events`, { ...opts, method: 'POST', body: toGoogle(ev) }).then(fromGoogle);
export const updateEvent = (id, ev, opts = {}) => call(`/calendars/${calId()}/events/${encodeURIComponent(id)}`, { ...opts, method: 'PATCH', body: toGoogle(ev) }).then(fromGoogle);
export const deleteEvent = (id, opts = {}) => call(`/calendars/${calId()}/events/${encodeURIComponent(id)}`, { ...opts, method: 'DELETE' }).catch((e) => { if (!/410|404|deleted/i.test(e.message)) throw e; });

export function disconnect() {
  const t = saved();
  try { if (t && window.google) google.accounts.oauth2.revoke(t); } catch (e) {}
  localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('ritmo:gconnected');
}

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function toGoogle(ev) {
  const g = { summary: ev.title };
  if (ev.location != null) g.location = ev.location;
  if (ev.note != null) g.description = ev.note;
  if (ev.allDay) { g.start = { date: dayKey(ev.start) }; g.end = { date: dayKey(ev.end && ev.end > ev.start ? ev.end : new Date(ev.start.getTime() + 86400000)) }; }
  else { g.start = { dateTime: ev.start.toISOString(), timeZone: tz() }; g.end = { dateTime: ev.end.toISOString(), timeZone: tz() }; }
  if (ev.rrule) g.recurrence = [ev.rrule];
  if (ev.reminderMinutes != null) g.reminders = { useDefault: false, overrides: [{ method: 'popup', minutes: ev.reminderMinutes }] };
  return g;
}

function fromGoogle(g) {
  const allDay = !!(g.start && g.start.date);
  const parse = (x) => (x.date ? new Date(x.date + 'T00:00:00') : new Date(x.dateTime));
  return { id: g.id, title: g.summary || '(Sin título)', start: parse(g.start), end: parse(g.end), allDay, location: g.location || '', note: g.description || '', link: g.htmlLink, recurring: !!g.recurringEventId, source: 'google' };
}

export { update as _update };
