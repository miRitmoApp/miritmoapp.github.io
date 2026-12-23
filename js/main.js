// Punto de entrada: pestañas, navegación entre secciones, tema y modo app.
import { h, clear, haptic } from './core/dom.js';
import { get, update, subscribe, isFirstRun, recoverIfLost } from './core/store.js';
import { icon } from './ui/icons.js';
import { closeTopSheet } from './ui/sheet.js';
import { prune } from './domain/tasks.js';
import { handleRedirect, autoRenew, ensureAccountHint } from './services/google.js';
import { toast } from './ui/toast.js';
import home from './views/home.js';
import calendar from './views/calendar.js';
import tasks from './views/tasks.js';
import money from './views/money.js';
import { prune as pruneKids, isLocked as isKidsLocked } from './domain/kids.js';
import * as Events from './domain/events.js';
import * as TaskCalendar from './domain/task-calendar.js';
import * as Backup from './services/backup.js';
import { initNews } from './views/news.js';

import { stopTour, skipTour } from './ui/tour.js';
import { scheduleTour, cancelScheduledTour } from './ui/tours.js';
import { announceCheckIn } from './views/streak.js';
import { syncPayments, recategorizeOthers, payOn } from './domain/pay.js';
import { loadPlaces, PLACES_FILE } from './domain/places.js';
import { announcePayments } from './views/pay.js';

// Las secciones grandes (Habitación y modo niños) se cargan la primera vez que se abren: así Ritmo arranca antes.
const lazy = (meta, load) => ({ ...meta, lazy: load });
const room = lazy({ id: 'room', label: 'Habitación', icon: 'room', title: 'Mi habitación' }, () => import('./views/room.js'));
const kids = lazy({ id: 'kids', label: 'Niños', icon: 'room', title: 'Modo niños', hidden: true }, () => import('./views/kids.js'));
const sleep = lazy({ id: 'sleep', label: 'Noche', icon: 'moon2', title: 'Noche', hidden: true }, () => import('./views/sleep.js'));
async function ensureLoaded(v) {
  if (!v.lazy) return v;
  if (!v._loading) v._loading = v.lazy().then((m) => { Object.assign(v, m.default); delete v.lazy; }).catch((e) => { v._loading = null; throw e; });
  await v._loading;
  return v;
}
// Para añadir una sección nueva: crea su archivo en /views y añádela aquí.
const VIEWS = [home, calendar, tasks, money, room, kids, sleep]; // las que tienen hidden: true no salen en la barra
const viewEl = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
const topbar = document.getElementById('topbar');
const topTitle = document.getElementById('topbar-title');
const fabs = h('div', { id: 'fabs' });
document.getElementById('app').append(fabs);

let current = null;
const scrollPos = {};

const ctx = {
  go: (id, params) => navigate(id, params),
  setFab: (...nodes) => { clear(fabs); fabs.append(...nodes.flat().filter(Boolean)); },
  rerender: () => render(false),
  params: {},
};

function buildTabs() {
  VIEWS.filter((v) => !v.hidden).forEach((v) => tabbar.append(h('button', {
    class: 'tab', dataset: { id: v.id }, 'aria-label': v.label,
    onclick: () => { haptic(); if (current && current.id === v.id) window.scrollTo({ top: 0, behavior: 'smooth' }); else navigate(v.id); },
  }, icon(v.icon), h('span', null, v.label))));
}

function navigate(id, params = {}, { replace = false } = {}) {
  const v = VIEWS.find((x) => x.id === id) || home;
  if (v.lazy) {
    // Mientras llega la sección (un instante), se marca su pestaña para que el toque se note
    [...tabbar.children].forEach((b) => (b.dataset.id === v.id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    ensureLoaded(v).then(() => navigate(id, params, { replace })).catch(() => { toast('No se pudo abrir. ¿Tienes conexión?'); if (current) navigate(current.id, {}, { replace: true }); });
    return;
  }
  if (current) { scrollPos[current.id] = window.scrollY; if (current !== v && current.onLeave) current.onLeave(); }
  stopTour(); cancelScheduledTour();
  current = v; ctx.params = params;
  [...tabbar.children].forEach((b) => (b.dataset.id === v.id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  // La dirección no cambia nunca (sin #): en el iPhone, cambiarla hace que vuelva a pedir el permiso del micrófono.
  const url = location.pathname;
  replace ? history.replaceState({ id }, '', url) : history.pushState({ id }, '', url);
  try { sessionStorage.setItem('ritmo:view', id); } catch (e) {}
  // Si se sale de la app estando en el modo niños, al volver (aunque el teléfono la haya cerrado) sigue en él
  try { v.id === 'kids' ? localStorage.setItem('ritmo:inKids', '1') : localStorage.removeItem('ritmo:inKids'); } catch (e) {}
  render(true);
  window.scrollTo(0, params.keepScroll ? scrollPos[id] || 0 : 0);
}

function render(first) {
  if (!current || current.lazy) return;
  const y = window.scrollY;
  const node = current.render({ ...ctx, first });
  clear(viewEl).append(node);
  topTitle.textContent = current.title || current.label;
  if (first) { viewEl.classList.remove('enter'); void viewEl.offsetWidth; viewEl.classList.add('enter'); }
  else window.scrollTo(0, y);
  onScroll();
  // Tutorial de la sección: solo la primera vez
  const id = current.id;
  scheduleTour(id, { isCurrent: () => current && current.id === id });
}

// Al cerrar la última hoja (por ejemplo, tras crear el perfil del niño) se mira si toca tutorial
window.addEventListener('ritmo:sheets-closed', () => { if (current) { const id = current.id; scheduleTour(id, { delay: 500, isCurrent: () => current && current.id === id }); } });

function onScroll() {
  const sky = current && current.scene && current.scene(); // en Inicio, la barra espera a que haya pasado el paisaje
  topbar.classList.toggle('is-scrolled', window.scrollY > (sky ? sky.until : 44)); paintBar(sky && window.scrollY < sky.until ? sky.color : '');
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('ritmo:sky', onScroll);

// La barra de estado del teléfono va del color de lo que tiene debajo: el cielo en Inicio y el fondo de siempre en lo demás
let barColor = null;
function paintBar(color = barColor || '', force) {
  if (color === barColor && !force) return; barColor = color;
  document.documentElement.style.backgroundColor = document.body.style.backgroundColor = color; viewEl.classList.toggle('on-sky', !!color);
  const t = get().settings.theme || 'auto', dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color || (dark ? '#000000' : '#FFFFFF')));
}

// Botón "atrás" (gesto de Android o del navegador): primero cierra hojas abiertas
window.addEventListener('popstate', (e) => {
  // En Android, «atrás» con el tutorial abierto lo cierra como «Saltar» (así no vuelve a salir cada vez)
  if (skipTour()) return;
  if (closeTopSheet()) { history.pushState({ id: current.id }, '', location.href); return; }
  const id = (e.state && e.state.id) || 'home';
  // En modo niños con código, "atrás" no saca de él
  if (id !== 'kids' && isKidsLocked()) { history.pushState({ id: 'kids' }, '', location.pathname); if (!current || current.id !== 'kids') navigate('kids', {}, { replace: true }); return; }
  navigate(id, {}, { replace: true });
});

// Tema
function applyTheme() {
  document.documentElement.dataset.theme = get().settings.theme || 'auto';
  paintBar(undefined, true);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// Cuando cambian los datos, se vuelve a pintar la sección actual
let raf;
subscribe(() => { applyTheme(); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(false)); });

// Al volver a abrir la app (por ejemplo, al día siguiente) se actualiza todo
let lastDay = new Date().toDateString();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (autoRenew()) return; // el permiso de Google caducó: se renueva y vuelve solo
  if (new Date().toDateString() !== lastDay) { lastDay = new Date().toDateString(); }
  if (!isKidsLocked()) announceCheckIn(); // racha 🔥: cuenta el día si es la primera vez que entras hoy
  current && current.onResume ? current.onResume(ctx) : render(false);
  background();
});

// Tareas en segundo plano al abrir o volver: guardar meses para verlos sin conexión, subir lo apuntado sin
// conexión y la copia automática en Drive. Nada de esto molesta si falla.
const RECAT = '2.8.2'; // súbelo al cambiar js/data/merchants.js
let bgTimer;
function background(delay = 2500) {
  clearTimeout(bgTimer);
  bgTimer = setTimeout(async () => {
    await Events.flushQueue().then((n) => n && toast(n === 1 ? 'Evento subido a Google Calendar' : `${n} eventos subidos a Google Calendar`, { ico: 'check' })).catch(() => {});
    await TaskCalendar.sync().catch(() => {}); // las tareas con día, también en Google Calendar
    // Pagos de Apple Pay que han llegado por el calendario (si está activado)
    await syncPayments().then((got) => announcePayments(got, ctx.go)).catch(() => {});
    // Los que se quedaron en «Otros» se vuelven a mirar cuando cambian las palabras (RECAT) o llega la lista de comercios
    const rules = payOn() && await loadPlaces() ? `${RECAT} ${PLACES_FILE}` : RECAT;
    if (get().settings.recatAt !== rules) { try { const n = recategorizeOthers(); update((s) => { s.settings.recatAt = rules; }, { silent: true }); if (n) toast(n === 1 ? '1 pago de Apple Pay ya tiene su categoría' : `${n} pagos de Apple Pay ya tienen su categoría`, { ico: 'sparkle' }); } catch (e) {} }
    await Events.prefetch().catch(() => {});
    await Backup.autoBackup().catch(() => {});
  }, delay);
}
window.addEventListener('online', () => { Events.prefetch({ force: true }).catch(() => {}); background(800); render(false); });
window.addEventListener('offline', () => render(false));

// Vuelta desde Google (inicio de sesión) y renovación automática del permiso
const g = handleRedirect();
if (g && g.ok && !g.silent) setTimeout(() => toast('Google Calendar conectado', { ico: 'check' }), 400);
if (g && !g.ok && g.message) setTimeout(() => toast(g.message), 400);
if (!g) autoRenew();
ensureAccountHint();
TaskCalendar.start();
// Pide al navegador que no borre los datos de Ritmo cuando le falte espacio
try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}

buildTabs();
applyTheme();
if (!isKidsLocked()) announceCheckIn(); // racha 🔥 del día
prune();
pruneKids();
initNews(isFirstRun);
// Vista inicial: modo niños si se cerró ahí; si no, la de un enlace antiguo con #, la de antes de ir a Google o la que había
const known = (id) => (VIEWS.some((v) => v.id === id) ? id : null);
let startView = null;
try { startView = known(location.hash.slice(1)) || known(g && g.back) || known(sessionStorage.getItem('ritmo:view')); } catch (e) {}
// Accesos rápidos (mantener pulsado el icono en Android, o el atajo de Siri): ?abrir=rit|tarea|gasto|buscar
const action = new URLSearchParams(location.search).get('abrir');
if (action && !isKidsLocked()) startView = { tarea: 'tasks', gasto: 'money' }[action] || 'home';
const backToKids = (() => { try { return localStorage.getItem('ritmo:inKids') === '1' && get().kids.list.length > 0; } catch (e) { return false; } })();
navigate(isKidsLocked() || (backToKids && !action) ? 'kids' : startView || 'home', {}, { replace: true });
if (action && !isKidsLocked()) setTimeout(() => quickAction(action), 350);

async function quickAction(a) {
  if (a === 'rit') (await import('./views/rit.js')).openRit();
  else if (a === 'tarea') (await import('./views/tasks.js')).openTaskForm({});
  else if (a === 'gasto') (await import('./views/money.js')).openExpenseForm();
  else if (a === 'buscar') (await import('./views/search.js')).openSearch({ go: ctx.go });
}

// Vuelta de Google tras activar la copia en Drive: se termina de activar y se hace la primera copia
Backup.resumeEnable().then((r) => { if (r) toast(r.ok ? 'Copia automática activada' : r.message, r.ok ? { ico: 'check' } : {}); });
background(4000);
// Si el teléfono borró los datos de Ritmo pero queda la copia interna, se recuperan solos
recoverIfLost().then((ok) => { if (ok) { toast('Hemos recuperado tus datos', { ico: 'check' }); if (isKidsLocked() && current && current.id !== 'kids') navigate('kids', {}, { replace: true }); } });
// Con Ritmo ya en pantalla, se preparan las secciones grandes para que al tocarlas abran al instante
(window.requestIdleCallback || ((f) => setTimeout(f, 3000)))(() => { ensureLoaded(room).catch(() => {}); ensureLoaded(kids).catch(() => {}); }, { timeout: 6000 });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // boot.js carga este archivo cuando la página puede haber terminado ya: entonces «load» no vuelve a sonar
  const register = () => navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  if (document.readyState === 'complete') register(); else window.addEventListener('load', register);
  // Cuando llega una versión nueva de la app, se recarga sola una vez para usarla
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
}
