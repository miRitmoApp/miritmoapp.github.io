// Copias de seguridad: en un archivo (a mano) o solas en Google Drive, en una carpeta oculta que solo ve Ritmo.
// La copia automática se hace como mucho una vez al día, solo si algo ha cambiado, y se guardan las 7 últimas.
import { get, update, exportData, importData } from '../core/store.js';
import * as G from './google.js';

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const KEEP = 7;
const DAY = 86400000;

/* ---------- La copia en sí (datos + fotos) ---------- */

/** Todo en un texto: datos y fotos. Sirve para el archivo y para Drive. */
export async function exportWithPhotos() {
  const { getBlob } = await import('../core/db.js');
  const media = {};
  for (const p of [...get().room.photos, ...(get().kids ? get().kids.photos : [])]) {
    const b = await getBlob(p.id).catch(() => null);
    if (b) media[p.id] = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
  }
  const data = JSON.parse(exportData());
  data.media = media;
  return JSON.stringify(data);
}

export async function importWithPhotos(text) {
  const data = JSON.parse(text);
  if (!data || data.app !== 'ritmo' || !data.state) throw new Error('El archivo no es una copia de Ritmo');
  const { putBlob, forgetUrl } = await import('../core/db.js');
  for (const [id, url] of Object.entries(data.media || {})) {
    const blob = await (await fetch(url)).blob();
    await putBlob(id, blob); forgetUrl(id);
  }
  delete data.media;
  // La copia no debe apagar la copia automática del teléfono en el que se restaura
  const keep = { driveBackup: get().settings.driveBackup, backup: get().settings.backup };
  importData(JSON.stringify(data));
  update((s) => Object.assign(s.settings, keep), { silent: true });
}

/** Huella de los datos: si no cambia, no hace falta otra copia. */
function fingerprint() {
  const s = get();
  const str = JSON.stringify({ ...s, settings: { ...s.settings, backup: null, tours: null, seenVersion: null, reviewedDay: null } });
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

const info = () => get().settings.backup || {};
function mark(kind) { const hash = fingerprint(); update((s) => { s.settings.backup = { ...info(), lastAt: Date.now(), lastKind: kind, lastHash: hash }; }, { silent: true }); }
export const lastBackupAt = () => info().lastAt || 0;
export const markFileBackup = () => mark('file');

/* ---------- Estado ---------- */

export const driveOn = () => !!get().settings.driveBackup && G.wasConnected();
/** Hay cosas que merecen una copia (unas cuantas tareas, gastos, fotos, perfiles…). */
export function hasData() {
  const s = get();
  return s.tasks.length + s.expenses.length + s.subs.length + s.events.length + s.room.ideas.length + s.room.photos.length + s.kids.list.length * 3 >= 5;
}
/** ¿Toca recordar la copia en Inicio? (sin copia automática, con datos y sin copia en 7 días) */
export function needsReminder() {
  if (driveOn() || !hasData()) return false;
  if (Date.now() < (+localStorage.getItem('ritmo:backupSnooze') || 0)) return false;
  return Date.now() - lastBackupAt() > 7 * DAY;
}
export const snoozeReminder = (days = 7) => localStorage.setItem('ritmo:backupSnooze', String(Date.now() + days * DAY));

/* ---------- Google Drive ---------- */

async function drive(url, init, opts) {
  const r = await G.authFetch(url, init, opts);
  if (r.ok) return r.status === 204 ? null : r;
  const data = await r.json().catch(() => ({}));
  const reason = (((data.error || {}).errors || [])[0] || {}).reason || '';
  const msg = ((data.error || {}).message || '').toLowerCase();
  if (r.status === 403 && /insufficient|scope/.test(reason + msg)) throw new NeedsDrive('Falta el permiso de Google Drive');
  if (r.status === 403 && /accessnotconfigured|has not been used|disabled/.test(reason.toLowerCase() + msg)) throw new Error('Google Drive aún no está activado para Ritmo. Prueba más tarde');
  if (r.status === 403 && /storage|quota/.test(reason.toLowerCase() + msg)) throw new Error('Tu Google Drive está lleno');
  if (r.status >= 500) throw new Error('Google Drive falla ahora mismo. Prueba en un rato');
  throw new Error('Google Drive no ha aceptado la copia');
}
export class NeedsDrive extends Error {}

const stamp = (d = new Date()) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };

async function upload(text, name, opts) {
  const meta = { name, parents: ['appDataFolder'], mimeType: 'application/json' };
  const blob = new Blob([text], { type: 'application/json' });
  if (blob.size < 4 * 1024 * 1024) {
    const boundary = `ritmo${Math.random().toString(36).slice(2)}`;
    const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`, blob, `\r\n--${boundary}--`]);
    await drive(`${UPLOAD}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }, opts);
    return;
  }
  // Copias grandes (muchas fotos): subida por partes, como hace Google en su web
  const start = await drive(`${UPLOAD}?uploadType=resumable&fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json', 'X-Upload-Content-Length': String(blob.size) }, body: JSON.stringify(meta) }, opts);
  const where = start.headers.get('Location');
  if (!where) throw new Error('Google Drive no ha aceptado la copia');
  const r = await fetch(where, { method: 'PUT', body: blob });
  if (!r.ok) throw new Error('No se pudo subir la copia. Prueba con wifi');
}

/** Copias guardadas en Drive, de la más nueva a la más vieja. */
export async function listDrive(opts = {}) {
  const q = new URLSearchParams({ spaces: 'appDataFolder', fields: 'files(id,name,size,createdTime)', orderBy: 'createdTime desc', pageSize: '50', q: "name contains 'ritmo-' and trashed = false" });
  const r = await drive(`${DRIVE}?${q}`, {}, opts);
  const d = await r.json();
  return (d.files || []).map((f) => ({ id: f.id, name: f.name, size: +f.size || 0, at: new Date(f.createdTime) }));
}

/** Hace la copia en Drive ahora y borra las antiguas (se quedan las 7 últimas). */
export async function backupToDrive({ interactive = false } = {}) {
  const text = await exportWithPhotos();
  await upload(text, `ritmo-${stamp()}.json`, { interactive });
  mark('drive');
  try {
    const all = await listDrive();
    for (const f of all.slice(KEEP)) await drive(`${DRIVE}/${f.id}`, { method: 'DELETE' }).catch(() => {});
  } catch (e) {}
}

export async function restoreFromDrive(id) {
  const r = await drive(`${DRIVE}/${encodeURIComponent(id)}?alt=media`, {}, { interactive: true });
  await importWithPhotos(await r.text());
}

/** Activa la copia en Drive. Si falta el permiso, va a Google a pedirlo (y vuelve sola). */
export async function enableDrive() {
  update((s) => { s.settings.driveBackup = true; }, { silent: true });
  if (!G.wasConnected() || !G.hasDrive()) {
    localStorage.setItem('ritmo:driveIntent', '1');
    try { await G.connect({ drive: true }); } catch (e) { localStorage.removeItem('ritmo:driveIntent'); disableDrive(); throw e; }   // en el móvil instalado, la página se va a Google aquí
    localStorage.removeItem('ritmo:driveIntent');
    if (!G.hasDrive()) { disableDrive(); throw new NeedsDrive('Marca la casilla de Google Drive para poder guardar la copia'); }
  }
  await backupToDrive({ interactive: true });
}

export function disableDrive() {
  update((s) => { s.settings.driveBackup = false; }, { silent: true });
  localStorage.removeItem('ritmo:gwantdrive');
}

let running = false;
/** Copia automática: al abrir la app, como mucho una vez al día y solo si algo cambió. No molesta si falla. */
export async function autoBackup() {
  if (running || !driveOn() || !G.hasDrive() || !G.hasToken() || !navigator.onLine) return false;
  const i = info();
  if (Date.now() - (i.lastAt || 0) < 20 * 3600000) return false;
  if (i.lastHash && i.lastHash === fingerprint()) return false;
  running = true;
  try { await backupToDrive(); return true; } catch (e) { return false; } finally { running = false; }
}

/** Al volver de Google tras activar la copia: termina lo que se empezó. */
export async function resumeEnable() {
  if (!localStorage.getItem('ritmo:driveIntent')) return null;
  localStorage.removeItem('ritmo:driveIntent');
  if (!G.hasDrive()) { disableDrive(); return { ok: false, message: 'Para la copia automática hay que marcar la casilla de Google Drive' }; }
  try { await backupToDrive(); return { ok: true }; } catch (e) { return { ok: false, message: e.message }; }
}
