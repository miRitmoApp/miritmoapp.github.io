// Conexión con Google Calendar directamente desde el iPhone (sin servidor propio).
// Usa el inicio de sesión oficial de Google; el permiso dura 1 hora y se renueva solo al usar la app.
import { t as translate } from '../core/i18n.js';
import { get, update } from '../core/store.js';

// Lo mínimo: ver y editar eventos, y la lista de calendarios para elegir dónde se apuntan las cosas.
const LIST_SCOPE = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly';
const CAL_SCOPE = `https://www.googleapis.com/auth/calendar.events ${LIST_SCOPE}`;
// Copia automática: una carpeta oculta de Google Drive que solo ve Ritmo (no puede leer tus otros archivos).
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const wantsDrive = () => !!get().settings.driveBackup || localStorage.getItem('ritmo:gwantdrive') === '1';
const scopes = () => (wantsDrive() ? `${CAL_SCOPE} ${DRIVE_SCOPE}` : CAL_SCOPE);
/** ¿El permiso que dio Google incluye la copia en Drive? */
export const hasDrive = () => (localStorage.getItem('ritmo:gscope') || '').includes('drive.appdata');
const saveScope = (sc) => { if (sc) localStorage.setItem('ritmo:gscope', sc); };
/** Conexiones hechas antes de la 2.7.1: tienen el permiso antiguo (más amplio) y hay que volver a aceptar una vez. */
const needsNewConsent = () => { const sc = localStorage.getItem('ritmo:gscope') || ''; return sc.includes('auth/calendar.readonly') && !sc.includes(LIST_SCOPE); };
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
  if (!tokenClient || tokenClient._id !== id || tokenClient._scope !== scopes()) {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: id, scope: scopes(), include_granted_scopes: true,
      callback: (r) => {
        if (!pending) return;
        const p = pending; pending = null;
        if (r.error) return p.reject(new Error(r.error_description || 'Google no dio permiso'));
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }));
        localStorage.setItem('ritmo:gconnected', '1');
        saveScope(r.scope);
        rememberAccount();
        p.resolve(r.access_token);
      },
      error_callback: (e) => { if (pending) { const p = pending; pending = null; p.reject(new Error(e && e.type === 'popup_closed' ? 'Has cerrado la ventana de Google' : 'No se pudo abrir Google')); } },
    });
    tokenClient._id = id; tokenClient._scope = scopes();
  }
  return tokenClient;
}

// En el iPhone, con la app instalada en la pantalla de inicio, las ventanas emergentes no son fiables:
// allí vamos a la página de Google y volvemos (redirección), que siempre funciona.
const useRedirect = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const redirectUri = () => location.origin + location.pathname;

function redirectAuth(silent) {
  const state = Math.random().toString(36).slice(2);
  localStorage.setItem('ritmo:gstate', JSON.stringify({ state, back: sessionStorage.getItem('ritmo:view') || '', silent, at: Date.now() }));
  const p = new URLSearchParams({ client_id: clientId(), redirect_uri: redirectUri(), response_type: 'token', scope: scopes(), include_granted_scopes: 'true', state });
  if (silent) p.set('prompt', 'none');
  // Con varias cuentas de Google en el teléfono, sin esto la renovación silenciosa falla y hay que reconectar
  const hint = localStorage.getItem('ritmo:ghint');
  if (hint) p.set('login_hint', hint);
  location.href = `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
  return new Promise(() => {}); // la página se va a Google
}

/** Al volver de Google: guarda el permiso y limpia la dirección. Devuelve un mensaje si algo falló. */
export function handleRedirect() {
  const h = location.hash;
  if (!/access_token=|error=/.test(h)) return null;
  const q = new URLSearchParams(h.slice(1));
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('ritmo:gstate')) || {}; } catch (e) {}
  localStorage.removeItem('ritmo:gstate');
  history.replaceState(null, '', location.pathname);
  const back = String(saved.back || '').replace(/^#/, '');
  if (q.get('state') !== saved.state) return { back };
  if (q.get('access_token')) {
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: q.get('access_token'), exp: Date.now() + (+q.get('expires_in') || 3600) * 1000 }));
    localStorage.setItem('ritmo:gconnected', '1');
    localStorage.removeItem('ritmo:gsilentfail');
    saveScope(q.get('scope'));
    setTimeout(rememberAccount, 0);
    return { ok: true, silent: saved.silent, back };
  }
  if (saved.silent) { localStorage.setItem('ritmo:gsilentfail', String(Date.now())); return { ok: false, silent: true, back }; }
  return { ok: false, back, message: q.get('error') === 'access_denied' ? 'No diste permiso a Google' : 'Google no pudo conectar' };
}

/** Guarda qué cuenta de Google se usó (su calendario principal se llama como su correo), solo en este teléfono. */
async function rememberAccount() {
  try {
    const c = await call('/users/me/calendarList/primary');
    if (c && /@/.test(c.id || '')) localStorage.setItem('ritmo:ghint', c.id);
  } catch (e) {}
}

/** Si el permiso caducó (dura 1 hora), lo renueva solo al abrir o volver a la app (con o sin instalar). */
export function autoRenew() {
  if (!isConfigured() || !wasConnected() || saved()) return false;
  if (!navigator.onLine) return false;
  if (needsNewConsent()) return false; // en silencio fallaría: Inicio enseña «Reconectar con Google»
  const last = +localStorage.getItem('ritmo:gsilentfail') || 0;
  if (Date.now() - last < 10 * 60000) return false;
  // Si aún no se sabe la cuenta (conexiones de antes), se intenta igual
  redirectAuth(true);
  return true;
}

/** Pide permiso a Google (abre su ventana). Debe llamarse desde un toque del usuario. */
export async function connect({ silent = false, drive = false } = {}) {
  if (drive) localStorage.setItem('ritmo:gwantdrive', '1');
  if (useRedirect()) return redirectAuth(false);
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
  if (useRedirect()) return redirectAuth(false);
  return connect({ silent: wasConnected() });
}

/** Hay permiso de Google en vigor ahora mismo (sin tener que ir a pedirlo). */
export const hasToken = () => !!saved();

/** Petición a cualquier API de Google con el permiso guardado. La usa también la copia en Drive. */
export async function authFetch(url, init = {}, { interactive = false } = {}) {
  if (!navigator.onLine) throw new Offline('Sin conexión');
  const t = await token(interactive);
  let r;
  try { r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${t}` } }); }
  catch (e) { throw navigator.onLine ? new Error('No se pudo hablar con Google. ¿Tienes conexión?') : new Offline('Sin conexión'); }
  if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); throw new NeedsAuth('La sesión con Google ha caducado'); }
  return r;
}
export class Offline extends Error {}

async function call(path, { method = 'GET', body, interactive = false, params } = {}) {
  const url = new URL(API + path);
  if (params) Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const r = await authFetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }, { interactive });
  if (r.status === 204) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(googleError(r.status, data.error && data.error.message)), { status: r.status });
  return data;
}

/** ¿Ha fallado porque ese evento ya no está en Google Calendar? */
export const isGone = (e) => !!e && (e.status === 404 || e.status === 410);

/** Los mensajes de Google llegan en inglés: se traducen a algo que se entienda. */
function googleError(status, msg = '') {
  const m = msg.toLowerCase();
  if (status === 403 && /rate|quota/.test(m)) return 'Google está ocupado. Prueba en un minuto';
  if (status === 403) return 'Google no te deja cambiar este calendario';
  if (status === 404 || status === 410) return 'Este evento ya no existe en Google Calendar';
  if (/time|date|range/.test(m)) return 'Revisa la fecha y las horas: Google no las acepta';
  if (status >= 500) return 'Google Calendar falla ahora mismo. Prueba en un momento';
  return 'Google no ha aceptado el cambio. Prueba otra vez';
}

/* ---------- Avisos ---------- */
const DEFAULT_REM = 'ritmo:gdefrem'; // los avisos que tu Google Calendar pone solo (llegan con la lista de eventos)
const split = (list = []) => ({ popup: list.filter((x) => x.method !== 'email').map((x) => x.minutes), email: list.filter((x) => x.method === 'email').map((x) => x.minutes) });
/** Avisos por defecto de tu Google Calendar: { popup: [minutos], email: [minutos] }, o null si aún no se sabe. */
export function defaultReminders() { try { return JSON.parse(localStorage.getItem(DEFAULT_REM)); } catch (e) { return null; } }
/** Los que lleva un evento: { list, email } o { auto: true } si usa los de por defecto. */
const remindersFrom = (r) => { if (!r) return null; if (r.useDefault) return { auto: true }; const { popup, email } = split(r.overrides); return { list: popup, email }; };
/** Como los pide Google. Los avisos por correo que ya hubiera se conservan (Ritmo no los toca). Los del mismo día (en negativo) no los admite: ver day-alerts.js */
const remindersTo = (ev) => ({ useDefault: false, overrides: [...ev.reminders.filter((m) => m >= 0).map((minutes) => ({ method: 'popup', minutes })), ...(ev.emailReminders || []).map((minutes) => ({ method: 'email', minutes }))].slice(0, 5) });
/** Cambia solo los avisos (sirve para toda una serie, con el id de la serie). */
export const setReminders = (id, ev, opts = {}) => call(eventPath(id), { ...opts, method: 'PATCH', body: { reminders: remindersTo(ev), ...notesTo(ev) } });

/* ---------- Notas que Ritmo deja en sus eventos (nadie las ve en Google Calendar) ---------- */
const ALERT_OF = 'ritmoAlertOf';     // en un recordatorio del mismo día: de qué evento es
const DAY_ALERTS = 'ritmoDayAlerts'; // en un evento de todo el día: a qué minutos del día avisa («540,1020»), o «no»
const TASK = 'ritmoTask';            // en una tarea que se ha puesto en el calendario: cuál es
const notesTo = (ev) => {
  const n = {}, day = (ev.reminders || []).filter((m) => m < 0).map((m) => -m);
  if (ev.alertOf) n[ALERT_OF] = ev.alertOf;
  if (ev.taskId) n[TASK] = ev.taskId;
  if (day.length || (ev.reminders && ev.hadDayAlerts)) n[DAY_ALERTS] = day.join() || 'no';
  return Object.keys(n).length ? { extendedProperties: { private: n } } : null;
};
const notesFrom = (g) => {
  const n = (g.extendedProperties && g.extendedProperties.private) || {}, day = (n[DAY_ALERTS] || '').split(',').map(Number).filter((m) => m > 0);
  return { ...(n[ALERT_OF] && { alertOf: n[ALERT_OF], ...wall(g.start) }), ...(n[TASK] && { taskId: n[TASK], updated: g.updated }), ...(day.length && { dayAlerts: day }) };
};
/** El día y el minuto que marca el reloj donde se creó, aunque ahora estés de viaje en otro huso horario. */
function wall({ date, dateTime, timeZone = tz() }) {
  if (date) return { day: date, minute: 0 };
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(dateTime)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: +p.hour * 60 + +p.minute };
}

/** El calendario donde se apuntan las cosas. */
export const calendarId = () => get().settings.calendarId || 'primary';
const eventPath = (id = '', cal = calendarId()) => `/calendars/${encodeURIComponent(cal)}/events${id && `/${encodeURIComponent(id)}`}`;

/** Lee todas las páginas de una lista de eventos. */
async function readAll(params, opts) {
  const out = []; let pageToken;
  do {
    const d = await call(eventPath(), { ...opts, params: { maxResults: 250, ...params, pageToken } });
    out.push(...(d.items || []).filter((e) => e.status !== 'cancelled').map(fromGoogle));
    if (d.defaultReminders) localStorage.setItem(DEFAULT_REM, JSON.stringify(split(d.defaultReminders)));
    pageToken = d.nextPageToken;
  } while (pageToken);
  return out;
}
export const listEvents = (from, to, { q, ...opts } = {}) => readAll({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', q }, opts);
/** Los recordatorios del mismo día de un evento: todos (una serie sale una sola vez) o solo los que hay entre dos fechas. */
export const listAlertsOf = (id, { from, to, ...opts } = {}) => readAll({ privateExtendedProperty: `${ALERT_OF}=${id}`, ...(from && { timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true' }) }, opts);
/** El evento de una tarea, si ya está en el calendario. */
export const findTaskEvent = (taskId, opts) => readAll({ privateExtendedProperty: `${TASK}=${taskId}` }, opts).then((l) => l[0] || null);
/** Un evento suelto, o null si lo han borrado. */
export const getEvent = (id, opts = {}) => call(eventPath(id), opts).then((g) => (g.status === 'cancelled' ? null : fromGoogle(g)), (e) => { if (isGone(e)) return null; throw e; });
/** La próxima vez que toca un evento que se repite (null si ya no toca más). */
export const nextOf = (seriesId, from, opts = {}) => call(`${eventPath(seriesId)}/instances`, { ...opts, params: { timeMin: from.toISOString(), maxResults: 1 } }).then((d) => ((d.items || [])[0] ? fromGoogle(d.items[0]) : null));

export async function listCalendars(opts = {}) {
  const d = await call('/users/me/calendarList', { ...opts, params: { minAccessRole: 'writer' } });
  return (d.items || []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary }));
}

export const createEvent = (ev, opts = {}) => call(eventPath(), { ...opts, method: 'POST', body: toGoogle(ev) }).then(fromGoogle);
export const updateEvent = (id, ev, opts = {}) => call(eventPath(id), { ...opts, method: 'PATCH', body: toGoogle(ev, true) }).then(fromGoogle);
export const deleteEvent = (id, { cal, ...opts } = {}) => call(eventPath(id, cal), { ...opts, method: 'DELETE' }).catch((e) => { if (!isGone(e)) throw e; });

/* ---------- Eventos que se repiten ---------- */
const until = (ev) => {
  // Último momento antes de esta repetición, en el formato que pide Google
  const p = (n) => String(n).padStart(2, '0');
  if (ev.allDay) { const d = new Date(ev.start); d.setDate(d.getDate() - 1); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`; }
  const d = new Date(ev.start.getTime() - 1000);
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
};

/** Borra la repetición de este día y todas las siguientes (las anteriores se quedan). */
export async function endSeriesBefore(ev, opts = {}) {
  const master = await call(eventPath(ev.seriesId), opts);
  const first = new Date(master.start.date ? `${master.start.date}T00:00:00` : master.start.dateTime);
  if (ev.start <= first) return deleteEvent(ev.seriesId, opts);
  const recurrence = (master.recurrence || []).map((r) => (r.startsWith('RRULE:') ? `${r.replace(/;(UNTIL|COUNT)=[^;]*/g, '')};UNTIL=${until(ev)}` : r));
  return call(eventPath(ev.seriesId), { ...opts, method: 'PATCH', body: { recurrence } });
}

export function disconnect() {
  const t = saved();
  try { if (t && window.google) google.accounts.oauth2.revoke(t); } catch (e) {}
  localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('ritmo:gconnected'); localStorage.removeItem('ritmo:ghint'); localStorage.removeItem('ritmo:gscope'); localStorage.removeItem('ritmo:gwantdrive'); localStorage.removeItem(DEFAULT_REM);
}

/** Conexiones de antes: apunta la cuenta en cuanto haya permiso, para que la renovación no falle. */
export function ensureAccountHint() { if (saved() && !localStorage.getItem('ritmo:ghint')) rememberAccount(); }

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// patch: al editar, Google mezcla lo nuevo con lo que ya había. Para pasar de "todo el día" a una hora
// (o al revés) hay que borrar expresamente el campo antiguo con null; si no, responde "Invalid start time".
function toGoogle(ev, patch = false) {
  const g = { summary: ev.title };
  if (ev.location != null) g.location = ev.location;
  if (ev.note != null) g.description = ev.note;
  if (ev.allDay) {
    g.start = { date: dayKey(ev.start) };
    g.end = { date: dayKey(ev.end && ev.end > ev.start ? ev.end : new Date(ev.start.getTime() + 86400000)) };
    if (patch) { g.start.dateTime = null; g.end.dateTime = null; g.start.timeZone = null; g.end.timeZone = null; }
  } else {
    g.start = { dateTime: ev.start.toISOString(), timeZone: tz() };
    g.end = { dateTime: ev.end.toISOString(), timeZone: tz() };
    if (patch) { g.start.date = null; g.end.date = null; }
  }
  if (ev.rrule) g.recurrence = [ev.rrule];
  if (ev.reminders) g.reminders = remindersTo(ev);
  else if (ev.reminderMinutes != null) g.reminders = { useDefault: false, overrides: [{ method: 'popup', minutes: ev.reminderMinutes }] };
  if (ev.free) g.transparency = 'transparent'; // no te marca como ocupado
  if (ev.color) g.colorId = ev.color;
  return { ...g, ...notesTo(ev) };
}

function fromGoogle(g) {
  const allDay = !!(g.start && g.start.date);
  const parse = (x) => (x.date ? new Date(x.date + 'T00:00:00') : new Date(x.dateTime));
  return { id: g.id, title: g.summary || translate('(Sin título)'), start: parse(g.start), end: parse(g.end), allDay, location: g.location || '', note: g.description || '', link: g.htmlLink, recurring: !!g.recurringEventId, seriesId: g.recurringEventId || null, rem: remindersFrom(g.reminders), source: 'google',
    ...(g.originalStartTime && { wasOn: wall(g.originalStartTime).day }), // de uno que se repite: el día que le toca, aunque se haya movido
    ...(g.recurrence && { rules: g.recurrence }), ...(g.status === 'cancelled' && { cancelled: true }), ...notesFrom(g) };
}

export { update as _update };
