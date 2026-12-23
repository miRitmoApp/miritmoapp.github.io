// Service worker: guarda la app en el iPhone para que abra al instante y funcione sin conexión.
// Sube VERSION cada vez que cambies archivos para que el iPhone descargue la versión nueva.
const VERSION = 'ritmo-2.11.0';
const PLACES = 'ritmo-lugares'; // la lista de comercios (1,7 MB): la guarda js/domain/places.js y sirve para varias versiones
const SCENE = 'ritmo-paisaje-1'; // las fotos del paisaje de Inicio: las guarda js/scene/scene.js (si cambian, sube el número en los dos)
const SHELL = [
  './',
  './css/base.css',
  './css/components.css',
  './css/tokens.css',
  './css/views.css',
  './css/kids.css',
  './css/scene.css',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon.svg',
  './index.html',
  './js/core/dates.js',
  './js/core/db.js',
  './js/core/dom.js',
  './js/core/format.js',
  './js/core/store.js',
  './js/data/room-plan.js',
  './js/domain/kids.js',
  './js/views/kids.js',
  './js/domain/events.js',
  './js/domain/money.js',
  './js/domain/tasks.js', './js/domain/task-calendar.js', './js/services/day-alerts.js',
  './js/main.js',
  './js/services/google.js',
  './js/services/nlp.js',
  './js/services/speech.js',
  './js/ui/album.js', './js/ui/pin.js', './js/core/device.js', './js/ui/chispa.js', './js/ui/rit.js', './js/views/rit.js', './js/ui/tour.js', './js/ui/tours.js', './js/domain/streak.js', './js/views/streak.js', './js/domain/pay.js', './js/views/pay.js', './js/domain/sleep.js', './js/views/sleep.js', './js/views/night-card.js',
  './js/ui/icons.js',
  './js/services/intent.js', './js/domain/month.js', './js/views/month.js', './js/views/home-edit.js',
  './js/boot.js', './js/core/i18n.js', './js/services/nlp-langs.js', './js/i18n/ca.js', './js/i18n/en.js', './js/i18n/fr.js', './js/i18n/pt.js', './js/i18n/it.js', './js/i18n/de.js',
  './js/services/backup.js', './js/views/search.js', './js/views/week.js', './js/views/review.js', './js/views/news.js', './js/data/changelog.js', './js/domain/room.js',
  './js/ui/sheet.js',
  './js/ui/swipe.js',
  './js/ui/toast.js',
  './js/ui/widgets.js',
  './js/views/calendar.js',
  './js/views/event-sheet.js',
  './js/views/home.js',
  './js/views/home-scene.js', './js/scene/scene.js', './js/scene/still.js', './js/scene/shader.js', './js/scene/day.js', './js/scene/look.js', './js/scene/layout.js',
  './js/views/money.js',
  './js/views/room.js',
  './js/views/settings.js',
  './js/views/tasks.js',
  './js/domain/reminders.js', './js/domain/week.js', './js/domain/merchants.js', './js/data/merchants.js', './js/domain/places.js', './js/ui/reminders.js', './js/ui/mail.js', './js/views/pay-steps.js',
  './js/services/nlp-base.js', './js/services/nlp-words.js', './js/services/nlp-alerts.js', './js/views/rit-plan.js', './js/views/rit-answers.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![VERSION, PLACES, SCENE].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/(plans|conoce)\/|\/scene\/[^/]+\.(webp|json)$|\.bin$/.test(url.pathname)) return; // Google, planes, la web de presentación, las fotos del paisaje y la lista de comercios: siempre por red
  // Primero la copia guardada (rápido); en segundo plano se actualiza
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
