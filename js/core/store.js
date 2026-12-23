// Estado de la app: un único objeto guardado en el iPhone (localStorage).
// Las fotos van aparte, en IndexedDB (ver db.js), porque pesan mucho.
const KEY = 'ritmo:v1';
const SCHEMA = 1;

export const DEFAULT_CATEGORIES = [
  { id: 'comida', name: 'Comida', icon: 'food' },
  { id: 'transporte', name: 'Transporte', icon: 'transport' },
  { id: 'ocio', name: 'Ocio', icon: 'fun' },
  { id: 'compras', name: 'Compras', icon: 'bag' },
  { id: 'casa', name: 'Casa', icon: 'house' },
  { id: 'salud', name: 'Salud', icon: 'health' },
  { id: 'regalos', name: 'Regalos', icon: 'gift' },
  { id: 'otros', name: 'Otros', icon: 'dots' },
];

const defaults = () => ({
  schema: SCHEMA,
  settings: {
    name: '',
    theme: 'auto',            // auto | light | dark
    remindDays: 2,            // aviso de cobro: días antes
    eventReminders: null,     // avisos de los eventos nuevos, en minutos antes ([1440, 60]); null = los de tu Google Calendar
    dayReminders: null,       // lo mismo para los de todo el día (−540 = a las 9:00 del mismo día); null = a las 9:00
    tasksToCalendar: true,    // las tareas con día salen también en Google Calendar
    googleClientId: '',
    calendarId: 'primary',
    subsToCalendar: true,     // crear los cobros como eventos con aviso en Google Calendar
    onboarded: false,
    seenVersion: '',          // última versión cuyas novedades se han visto
    reviewedDay: '',          // día (AAAA-MM-DD) en que se cerró el día por la noche
    driveBackup: false,       // copia automática en Google Drive
    backup: null,             // { lastAt, lastKind: 'file'|'drive', lastHash }
    since: Date.now(),        // desde cuándo hay datos en este teléfono (sirve para ver si el móvil los borra)
  },
  tasks: [],                  // { id, title, note, date|null, repeat:{type:'none'|'daily'|'weekdays'|'custom', days:[1..7]}, done:bool, doneAt, createdAt }
  completions: {},            // { 'AAAA-MM-DD': [idTareaRepetida, 'ev:'+idEvento, …] }
  taskCal: {},                // qué tareas están en Google Calendar: { idTarea: { id, cal, sig, at } } (ver domain/task-calendar.js)
  expenses: [],               // { id, amount, categoryId, note, date:'AAAA-MM-DD', createdAt }
  categories: DEFAULT_CATEGORIES,
  budget: 0,                  // presupuesto mensual opcional
  subs: [],                   // { id, name, price, cycle:'monthly'|'yearly', day, month, note, gEventId }
  events: [],                 // eventos guardados solo en el iPhone (sin Google): { id, title, start, end, allDay, location, note }
  // Habitación: plan por pasos, compras y fotos del antes/después.
  // steps: { id, title, hint } · ideas (tareas y compras): { id, stepId, title, note, type:'order'|'deco'|'buy', price, store, link, optional, done, doneAt, expenseId, createdAt }
  // photos: { id, caption, stage:'before'|'after', zone, createdAt, w, h }
  room: { photos: [], ideas: [], steps: [], planId: null, planDismissed: false },
  // Modo niños (ver domain/kids.js): perfiles, misiones con estrellas y fotos del cuarto.
  kids: { list: [], missions: [], log: {}, photos: [], weeks: {}, active: null, pin: null, locked: false, email: '', recovery: null },
  // Racha 🔥 del modo normal: días seguidos abriendo Ritmo (ver domain/streak.js)
  streak: { count: 0, best: 0, last: null, days: [] },
});

/** ¿Es la primera vez que se abre Ritmo en este teléfono? (antes de crear nada) */
export const isFirstRun = (() => { try { return !localStorage.getItem(KEY); } catch (e) { return true; } })();
let state = load();
const listeners = new Set();
let saveTimer;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw) return defaults();
    return migrate(raw);
  } catch (e) { return defaults(); }
}

function migrate(raw) {
  const d = defaults();
  // Rellena cualquier campo nuevo que añadamos en futuras versiones sin perder lo guardado.
  const merged = { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) }, room: { ...d.room, ...(raw.room || {}) }, kids: { ...d.kids, ...(raw.kids || {}) } };
  merged.schema = SCHEMA;
  return merged;
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error('No se pudo guardar', e); }
    mirror();
  }, 120);
}

/* Copia de seguridad interna: además de localStorage, el estado se guarda en IndexedDB (donde están las fotos).
   Algunos móviles y navegadores borran uno y no el otro; si al abrir falta, se recupera de aquí. */
const MIRROR = '__ritmo_state__';
let mirrorTimer, mirrorReady = false; // no se escribe hasta mirar si hay que recuperar (para no pisar la copia)
function mirror() {
  if (!mirrorReady) return;
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(async () => {
    try { const { putBlob } = await import('./db.js'); await putBlob(MIRROR, JSON.stringify({ at: Date.now(), state })); } catch (e) {}
  }, 1500);
}

/** Al abrir: si los datos han desaparecido pero queda la copia interna, se recuperan. Devuelve true si recuperó. */
export async function recoverIfLost() {
  if (!isFirstRun) { mirrorReady = true; mirror(); return false; }
  try {
    const { getBlob } = await import('./db.js');
    const raw = await getBlob(MIRROR);
    if (!raw) return false;
    const saved = JSON.parse(typeof raw === 'string' ? raw : await raw.text());
    if (!saved || !saved.state) return false;
    state = migrate(saved.state);
    localStorage.setItem(KEY, JSON.stringify(state));
    emit();
    return true;
  } catch (e) { return false; } finally { mirrorReady = true; mirror(); }
}

export const get = () => state;

/** Cambia el estado. `silent` guarda sin volver a pintar (útil durante animaciones). */
export function update(mutator, { silent = false } = {}) {
  mutator(state);
  persist();
  if (!silent) emit();
}

export function emit() { listeners.forEach((fn) => fn(state)); }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function exportData() { return JSON.stringify({ app: 'ritmo', exportedAt: new Date().toISOString(), state }, null, 2); }
export function importData(json) {
  const parsed = JSON.parse(json);
  if (!parsed || parsed.app !== 'ritmo' || !parsed.state) throw new Error('El archivo no es una copia de Ritmo');
  state = migrate(parsed.state);
  localStorage.setItem(KEY, JSON.stringify(state));
  mirror();
  emit();
}
export function resetAll() { state = defaults(); localStorage.setItem(KEY, JSON.stringify(state)); mirror(); emit(); }

window.addEventListener('pagehide', () => { clearTimeout(saveTimer); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} });
