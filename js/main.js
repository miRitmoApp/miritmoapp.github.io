// Punto de entrada: pestañas, navegación entre secciones, tema y modo app.
import { h, clear, haptic } from './core/dom.js';
import { get, subscribe } from './core/store.js';
import { icon } from './ui/icons.js';
import { closeTopSheet } from './ui/sheet.js';
import { prune } from './domain/tasks.js';
import { handleRedirect, autoRenew, ensureAccountHint } from './services/google.js';
import { toast } from './ui/toast.js';
import home from './views/home.js';
import calendar from './views/calendar.js';
import tasks from './views/tasks.js';
import money from './views/money.js';
import room from './views/room.js';
import kids from './views/kids.js';
import { prune as pruneKids, isLocked as isKidsLocked } from './domain/kids.js';
import { stopTour } from './ui/tour.js';
import { scheduleTour, cancelScheduledTour } from './ui/tours.js';
import { announceCheckIn } from './views/streak.js';

// Para añadir una sección nueva: crea su archivo en /views y añádela aquí.
const VIEWS = [home, calendar, tasks, money, room, kids]; // las que tienen hidden: true no salen en la barra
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
  if (current) { scrollPos[current.id] = window.scrollY; if (current !== v && current.onLeave) current.onLeave(); }
  stopTour(); cancelScheduledTour();
  current = v; ctx.params = params;
  [...tabbar.children].forEach((b) => (b.dataset.id === v.id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  // La dirección no cambia nunca (sin #): en el iPhone, cambiarla hace que vuelva a pedir el permiso del micrófono.
  const url = location.pathname;
  replace ? history.replaceState({ id }, '', url) : history.pushState({ id }, '', url);
  try { sessionStorage.setItem('ritmo:view', id); } catch (e) {}
  render(true);
  window.scrollTo(0, params.keepScroll ? scrollPos[id] || 0 : 0);
}

function render(first) {
  if (!current) return;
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

function onScroll() { topbar.classList.toggle('is-scrolled', window.scrollY > 44); }
window.addEventListener('scroll', onScroll, { passive: true });

// Botón "atrás" (gesto de Android o del navegador): primero cierra hojas abiertas
window.addEventListener('popstate', (e) => {
  if (closeTopSheet()) { history.pushState({ id: current.id }, '', location.href); return; }
  const id = (e.state && e.state.id) || 'home';
  // En modo niños con código, "atrás" no saca de él
  if (id !== 'kids' && isKidsLocked()) { history.pushState({ id: 'kids' }, '', location.pathname); if (!current || current.id !== 'kids') navigate('kids', {}, { replace: true }); return; }
  navigate(id, {}, { replace: true });
});

// Tema
function applyTheme() {
  const t = get().settings.theme || 'auto';
  document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#000000' : '#FFFFFF'));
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
});

// Vuelta desde Google (inicio de sesión) y renovación automática del permiso
const g = handleRedirect();
if (g && g.ok && !g.silent) setTimeout(() => toast('Google Calendar conectado', { ico: 'check' }), 400);
if (g && !g.ok && g.message) setTimeout(() => toast(g.message), 400);
if (!g) autoRenew();
ensureAccountHint();
// Pide al navegador que no borre los datos de Ritmo cuando le falte espacio
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

buildTabs();
applyTheme();
if (!isKidsLocked()) announceCheckIn(); // racha 🔥 del día
prune();
pruneKids();
// Vista inicial: modo niños si se cerró ahí; si no, la de un enlace antiguo con #, la de antes de ir a Google o la que había
const known = (id) => (VIEWS.some((v) => v.id === id) ? id : null);
let startView = null;
try { startView = known(location.hash.slice(1)) || known(g && g.back) || known(sessionStorage.getItem('ritmo:view')); } catch (e) {}
navigate(isKidsLocked() ? 'kids' : startView || 'home', {}, { replace: true });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {}));
  // Cuando llega una versión nueva de la app, se recarga sola una vez para usarla
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
}
