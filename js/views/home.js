// Inicio: el resumen de tu día de un vistazo.
import { h, haptic } from '../core/dom.js';
import { get } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { ring, empty } from '../ui/widgets.js';
import { longDate, mediumDate, greeting, hhmm, inDays, dayShortMonth } from '../core/dates.js';
import { money, percent } from '../core/format.js';
import * as Tasks from '../domain/tasks.js';
import * as Money from '../domain/money.js';
import * as Events from '../domain/events.js';
import { openEventForm, eventTimeLabel, offlineNote } from './event-sheet.js';
import { taskRow } from './tasks.js';
import { openSettings } from './settings.js';
import { roomSummary } from '../domain/room.js';
import { streakPill } from './streak.js';
import { openSearch } from './search.js';
import { weekCard, weekReadyCard } from './week.js';
import { reviewCard } from './review.js';
import { newsCard } from './news.js';
import * as Backup from '../services/backup.js';
import { toast } from '../ui/toast.js';
import { ritCard } from './rit.js';
import { nightCard } from './night-card.js';
import { monthCard } from './month.js';
import { homeLayout, openHomeEditor, sceneOn } from './home-edit.js';
import { isMobile, isInstalled, isInAppBrowser, isIOS, isAndroid } from '../core/device.js';
import { openSheet } from '../ui/sheet.js';
import { homeScene, sceneBar } from './home-scene.js';

export default {
  id: 'home', label: 'Inicio', icon: 'home', title: 'Hoy',
  scene: () => (sceneOn() ? sceneBar() : null), // el color del cielo y hasta dónde llega, para la barra de arriba
  onResume(ctx) { const n = new Date(); Events.refreshMonth(n.getFullYear(), n.getMonth()); ctx.rerender(); },
  render(ctx) {
    const now = new Date();
    if (ctx.first) Events.refreshMonth(now.getFullYear(), now.getMonth());
    const s = get();
    const name = s.settings.name ? `, ${s.settings.name}` : '';
    ctx.setFab();

    const day = Tasks.forDay();
    const done = day.filter((x) => x.done).length, total = day.length;
    const pending = day.filter((x) => !x.done);

    if (sceneOn()) return h('div', { class: 'home-live' }, homeScene(ctx, now, { done, total, line: heroLine(done, total) }),
      h('div', { class: `sc-sheet ${ctx.first ? 'stagger' : ''}` }, ...homeCards(ctx, now, { day, done, total, pending }),
        h('button', { class: 'link-btn home-edit-btn', onclick: () => { haptic(); openHomeEditor(); } }, icon('edit'), 'Personalizar Inicio')));

    // Con la racha al lado, «miércoles, 23 de diciembre» no cabe en una línea: entonces va con el mes abreviado
    const date = h('div', { class: 'eyebrow' }, longDate(now));
    requestAnimationFrame(() => { if (date.offsetHeight > 28) date.textContent = mediumDate(now); });

    return h('div', { class: ctx.first ? 'stagger' : '' },
      // Cabecera
      h('div', { class: 'home-head' },
        h('div', { class: 'home-top' },
          date,
          h('div', { class: 'home-actions' },
            streakPill(),
            h('button', { class: 'icon-btn filled', 'aria-label': 'Buscar', onclick: () => { haptic(); openSearch({ go: ctx.go }); } }, icon('search')),
            h('button', { class: 'icon-btn filled', 'aria-label': 'Ajustes', onclick: () => openSettings() }, icon('gear')))),
        h('h1', { class: 'h1' }, `${greeting(now)}${name}`)),

      ...homeCards(ctx, now, { day, done, total, pending }),
      h('button', { class: 'link-btn home-edit-btn', onclick: () => { haptic(); openHomeEditor(); } }, icon('edit'), 'Personalizar Inicio'));
  },
};

/* Las tarjetas de Inicio en el orden que tú elijas (Ajustes › Personalizar Inicio). Los avisos que salen solos
   (cierra tu día, instalar, novedades, copia) van justo debajo del progreso del día, o arriba si lo has ocultado. */
function homeCards(ctx, now, { done, total, pending }) {
  const make = {
    // Progreso del día: el anillo de Ritmo
    hero: () => h('button', { class: 'card hero tappable', onclick: () => ctx.go('tasks') },
      ring(total ? done / total : 0, { size: 84, stroke: 8, label: h('span', { class: 'hero-pct num' }, total ? percent(done / total) : '—') }),
      h('div', { class: 'hero-text' },
        h('div', { class: 'h2 num' }, total ? `${done} de ${total}` : 'Sin tareas'),
        h('div', { class: 'muted caption' }, heroLine(done, total))),
      icon('right', 'hero-chev')),
    rit: () => ritCard(), // Rit, el asistente: le dictas y lo apunta donde toca
    agenda: () => agendaCard(ctx, now),
    tasks: () => tasksCard(ctx, pending, total),
    night: () => nightCard(ctx),
    week: () => weekCard(),
    month: () => monthCard(),
    room: () => roomCard(ctx),
    kids: () => kidsCard(ctx),
    charges: () => chargesCard(ctx),
  };
  const { order, hidden } = homeLayout();
  const visible = order.filter((id) => !hidden.has(id) && !(id === 'hero' && sceneOn())); // con el paisaje, el progreso va en el anillo
  const review = reviewCard();
  const notices = [review, visible.includes('week') ? weekReadyCard({ quiet: !!review }) : null, installCard(ctx), newsCard(ctx), backupCard(ctx)];
  const cards = visible.map((id) => { try { return make[id](); } catch (e) { console.error('Inicio', id, e); return null; } });
  const at = visible[0] === 'hero' ? 1 : 0;
  cards.splice(at, 0, ...notices);
  return cards;
}

/* Si se usa desde el navegador y no instalada, Google se desconecta cada hora y los datos pueden perderse.
   Se avisa en Inicio con los pasos para instalarla. */
function installCard(ctx) {
  if (!isMobile || isInstalled()) return null;
  const snooze = +localStorage.getItem('ritmo:installSnooze') || 0;
  if (!isInAppBrowser && Date.now() < snooze) return null;
  return h('div', { class: 'card install-card' },
    h('div', { class: 'install-card-head' },
      h('div', { class: 'row-ico' }, icon('download')),
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, isInAppBrowser ? 'Ábrela fuera de esta app' : 'Instala Ritmo en tu teléfono'),
        h('div', { class: 'row-sub' }, isInAppBrowser
          ? `Estás dentro de otra app y aquí no se guarda nada. Ábrela en ${isIOS ? 'Safari' : 'Chrome'} e instálala.`
          : 'Desde el navegador, Google se desconecta cada hora y tus datos se pueden borrar. Instalada, no.'))),
    h('div', { class: 'install-card-actions' },
      h('button', { class: 'btn btn-primary', onclick: () => openInstallSteps() }, 'Ver cómo'),
      isInAppBrowser ? null : h('button', { class: 'btn btn-ghost', onclick: () => { localStorage.setItem('ritmo:installSnooze', String(Date.now() + 3 * 86400000)); ctx.rerender(); } }, 'Ahora no')));
}

function openInstallSteps() {
  const step = (n, ...t) => h('li', { class: 'nh-step' }, h('span', { class: 'nh-n num' }, String(n)), h('div', { class: 'nh-main' }, h('div', { class: 'nh-text' }, ...t)));
  const b = (t) => h('b', null, t);
  const steps = isAndroid
    ? [step(1, 'Abre ', b('miritmoapp.github.io'), ' en ', b('Chrome'), '.'), step(2, 'Toca el menú ', b('⋮'), ' (arriba a la derecha).'), step(3, 'Elige ', b('Instalar aplicación'), ' o ', b('Añadir a pantalla de inicio'), '.'), step(4, 'Abre Ritmo siempre ', b('desde el icono'), ' y conecta Google ahí.')]
    : [step(1, 'Abre ', b('miritmoapp.github.io'), ' en ', b('Safari'), '.'), step(2, 'Toca ', b('Compartir'), ' (el cuadrado con la flecha).'), step(3, 'Elige ', b('Añadir a pantalla de inicio'), '.'), step(4, 'Abre Ritmo siempre ', b('desde el icono'), ' y conecta Google ahí.')];
  openSheet({ title: 'Instalar Ritmo', body: [
    h('p', { class: 'small muted', style: { margin: '0 4px 6px' } }, 'Así Google no se desconecta y tus datos (tareas, perfiles de niños, fotos…) se quedan guardados.'),
    h('ol', { class: 'nh-steps' }, ...steps),
    h('div', { class: 'nh-done' }, icon('check'), h('span', null, 'Ojo: lo que hayas apuntado en el navegador no pasa solo a la app instalada. Si tienes algo, haz una copia en Ajustes › Hacer copia de seguridad y restáurala en la app.'))] });
}

function heroLine(done, total) {
  if (!total) return 'Añade tus tareas de hoy';
  if (done === total) return 'Día completado. Buen trabajo';
  const left = total - done;
  return left === 1 ? 'Te queda 1 tarea' : `Te quedan ${left} tareas`;
}

function agendaCard(ctx, now) {
  const evs = Events.on(now);
  const upcoming = evs.filter((e) => (e.allDay || e.end > now) && !Tasks.isEventDone(e.id)); // lo que ya has marcado en Tareas no sale
  const loading = Events.googleOn() && !Events.hasMonth(now.getFullYear(), now.getMonth()) && Events.status.state === 'loading';
  const body = loading
    ? h('div', null, h('div', { class: 'skeleton', style: { height: '18px', width: '70%', margin: '6px 0 12px' } }), h('div', { class: 'skeleton', style: { height: '18px', width: '45%' } }))
    : upcoming.length
      ? h('div', { class: 'agenda' }, ...upcoming.slice(0, 4).map((e) => h('button', { class: 'agenda-item', onclick: () => openEventForm({ event: e }) },
          h('div', { class: 'agenda-time num' }, e.allDay ? 'Todo el día' : hhmm(e.start)),
          h('div', { class: 'agenda-bar', 'data-now': String(!e.allDay && e.start <= now && e.end > now) }),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title', 'data-no-i18n': true }, e.title), h('div', { class: 'row-sub' }, e.location || eventTimeLabel(e))))),
          upcoming.length > 4 ? h('div', { class: 'small muted', style: { paddingTop: '8px' } }, `y ${upcoming.length - 4} más`) : null)
      : h('p', { class: 'muted caption card-empty' }, evs.length ? 'No te queda nada más hoy' : 'Nada en la agenda hoy');
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Agenda'), h('button', { class: 'link-btn', onclick: () => ctx.go('calendar') }, 'Calendario', icon('right'))),
    body,
    offlineNote(now),
    Events.status.state === 'needs-auth' && navigator.onLine ? h('button', { class: 'link-btn', onclick: () => Events.refreshMonth(now.getFullYear(), now.getMonth(), { interactive: true }) }, icon('sync'), 'Reconectar con Google') : null);
}

function tasksCard(ctx, pending, total) {
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Pendientes'), h('button', { class: 'link-btn', onclick: () => ctx.go('tasks') }, 'Tareas', icon('right'))),
    pending.length
      ? h('div', { class: 'mini-list' }, ...pending.slice(0, 5).map((x) => taskRow(x, { compact: true })),
          pending.length > 5 ? h('button', { class: 'small muted', style: { padding: '10px 0 0' }, onclick: () => ctx.go('tasks') }, `y ${pending.length - 5} más`) : null)
      : h('p', { class: 'muted caption card-empty' }, total ? 'Todo hecho por hoy' : 'No tienes tareas para hoy'));
}

/** Habitación: solo aparece si hay un plan a medias. */
function roomCard(ctx) {
  const r = roomSummary();
  if (!r || r.done === r.total) return null;
  return h('button', { class: 'card room-mini tappable', onclick: () => ctx.go('room') },
    ring(r.done / r.total, { size: 40, stroke: 4 }),
    h('div', { class: 'row-main' },
      h('div', { class: 'card-title' }, 'Tu habitación', h('span', { class: 'num', style: { fontWeight: 500 } }, `· ${r.done} de ${r.total}`)),
      h('div', { class: 'room-mini-next' }, r.next.title)),
    icon('right', 'hero-chev'));
}

function kidsCard(ctx) {
  const list = get().kids.list;
  if (!list.length) return null;
  return h('button', { class: 'card room-mini tappable', onclick: () => ctx.go('kids') },
    h('div', { class: 'kids-mini-av', 'aria-hidden': 'true' }, ...list.slice(0, 3).map((k) => h('span', null, k.avatar))),
    h('div', { class: 'row-main' },
      h('div', { class: 'card-title' }, 'Modo niños'),
      h('div', { class: 'room-mini-next' }, list.map((k) => `${k.name} ${k.stars} ⭐`).join(' · '))),
    icon('right', 'hero-chev'));
}

function chargesCard(ctx) {
  const list = Money.upcomingCharges(7);
  const total = list.reduce((a, x) => a + x.s.price, 0);
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Próximos cobros'), h('button', { class: 'link-btn', onclick: () => ctx.go('money', { tab: 'subs' }) }, 'Suscripciones', icon('right'))),
    list.length
      ? h('div', { class: 'charges' }, ...list.map(({ s, date, inDays: n }) => h('div', { class: 'charge' },
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, s.name), h('div', { class: 'row-sub' }, `${dayShortMonth(date)} · ${inDays(n)}`)),
          n <= Money.remindDays() ? h('span', { class: 'badge ink' }, n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `${n} días`) : null,
          h('div', { class: 'charge-amt num' }, money(s.price)))),
          h('div', { class: 'charge-total' }, h('span', { class: 'muted' }, 'Esta semana'), h('b', { class: 'num' }, money(total))))
      : h('p', { class: 'muted caption card-empty' }, get().subs.length ? 'Sin cobros en los próximos 7 días' : 'Añade tus suscripciones para verlas aquí'));
}

/* Sin copia automática y con datos: una vez por semana se recuerda guardar la copia. */
function backupCard(ctx) {
  if (!Backup.needsReminder()) return null;
  return h('div', { class: 'card backup-card' },
    h('div', { class: 'install-card-head' },
      h('div', { class: 'row-ico' }, icon('cloud')),
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, 'Protege tus datos'),
        h('div', { class: 'row-sub' }, 'Todo está solo en este teléfono. Activa la copia automática y se guardará sola en tu Google Drive.'))),
    h('div', { class: 'install-card-actions' },
      h('button', { class: 'btn btn-primary', onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true; toast('Conectando con Google Drive…', { duration: 8000 });
        try { await Backup.enableDrive(); haptic(14); toast('Copia hecha. A partir de ahora se guarda sola', { ico: 'check' }); ctx.rerender(); }
        catch (err) { b.disabled = false; toast(err.message || 'No se pudo activar'); }
      } }, 'Activar'),
      h('button', { class: 'btn btn-ghost', onclick: () => { Backup.snoozeReminder(7); haptic(); ctx.rerender(); } }, 'Ahora no')));
}
