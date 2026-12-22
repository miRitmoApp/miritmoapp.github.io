// «Cierra tu día»: por la noche, Inicio enseña lo que has hecho, lo que se quedó pendiente (y lo pasas a mañana
// con un toque) y lo que te espera mañana. Al cerrarlo, la tarjeta desaparece hasta la noche siguiente.
import { h, haptic, fill } from '../core/dom.js';
import { get, update, subscribe } from '../core/store.js';
import { percent } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { ring } from '../ui/widgets.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { createRit } from '../ui/rit.js';
import { key, todayKey, addDays, hhmm } from '../core/dates.js';
import * as Tasks from '../domain/tasks.js';
import * as Events from '../domain/events.js';

export const NIGHT_FROM = 20; // a partir de las 20:00
export const isNight = (d = new Date()) => d.getHours() >= NIGHT_FROM;
const reviewed = () => get().settings.reviewedDay === todayKey();

function tomorrowInfo() {
  const t = addDays(new Date(), 1);
  const evs = Events.on(t);
  const tasks = Tasks.forDay(key(t));
  const first = evs.find((e) => !e.allDay);
  return { t, evs, tasks, first };
}

function tomorrowLine({ evs, tasks, first }) {
  const parts = [];
  if (evs.length) parts.push(`${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}`);
  if (tasks.length) parts.push(`${tasks.length} ${tasks.length === 1 ? 'tarea' : 'tareas'}`);
  if (!parts.length) return 'Mañana lo tienes libre';
  return `Mañana: ${parts.join(' y ')}${first ? ` · empiezas a las ${hhmm(first.start)}` : ''}`;
}

/** Tarjeta de Inicio (solo de noche y si aún no has cerrado el día). */
export function reviewCard() {
  if (!isNight() || reviewed()) return null;
  const day = Tasks.forDay();
  const done = day.filter((x) => x.done).length;
  const left = day.length - done;
  return h('button', { class: 'card review-card tappable', onclick: () => { haptic(); openReview(); } },
    h('div', { class: 'review-moon', 'aria-hidden': 'true' }, icon('moon')),
    h('div', { class: 'row-main' },
      h('div', { class: 'review-title' }, 'Cierra tu día'),
      h('div', { class: 'review-sub' }, day.length ? (left ? `${done} de ${day.length} hechas · ${left} ${left === 1 ? 'pendiente' : 'pendientes'}` : `Todo hecho (${done} de ${day.length})`) : 'Mira cómo viene mañana'),
      h('div', { class: 'review-sub faint' }, tomorrowLine(tomorrowInfo()))),
    icon('right', 'hero-chev'));
}

export function openReview() {
  const body = h('div', { class: 'review' });
  const closeBtn = h('button', { class: 'btn btn-primary btn-block', onclick: () => finish() }, icon('moon'), h('span', null, 'Cerrar el día'));
  const rit = createRit({ size: 56 });
  const sh = openSheet({ title: '', body, foot: [closeBtn], onClose: () => off() });
  sh.el.classList.add('review-sheet');
  const off = subscribe(() => draw());
  const tk = key(addDays(new Date(), 1));
  const t = addDays(new Date(), 1);
  Events.refreshMonth(t.getFullYear(), t.getMonth());

  function draw() {
    const y = sh.body.scrollTop;
    const day = Tasks.forDay();
    const done = day.filter((x) => x.done), pending = day.filter((x) => !x.done);
    const movable = pending.filter((x) => !Tasks.isRoutine(x.t));
    const routinesLeft = pending.filter((x) => Tasks.isRoutine(x.t));
    const p = day.length ? done.length / day.length : 0;
    rit.set(day.length && !pending.length ? 'happy' : 'idle');
    const tm = tomorrowInfo();

    fill(body,
      h('div', { class: 'review-hero' },
        ring(p, { size: 92, stroke: 9, label: h('span', { class: 'hero-pct num' }, day.length ? percent(p) : '—') }),
        h('div', { class: 'review-hero-text' },
          h('div', { class: 'eyebrow' }, 'Tu día'),
          h('div', { class: 'h2' }, !day.length ? 'Hoy no tenías tareas' : !pending.length ? '¡Día completado!' : `${done.length} de ${day.length} hechas`),
          h('div', { class: 'small muted' }, !day.length ? 'Echa un vistazo a mañana y a descansar' : !pending.length ? 'Te lo has ganado. A descansar' : pending.length === 1 ? 'Se ha quedado 1 cosa' : `Se han quedado ${pending.length} cosas`))),

      movable.length ? h('section', { class: 'review-block' },
        h('div', { class: 'section-title' }, h('span', null, 'Para otro día'),
          movable.length > 1 ? h('button', { class: 'link-btn', style: { padding: 0 }, onclick: () => move(movable.map((x) => x.t.id)) }, 'Todo a mañana') : null),
        h('div', { class: 'list' }, ...movable.map(({ t: task, overdue }) => h('div', { class: 'row review-row' },
          h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap', 'data-no-i18n': true }, task.title), overdue ? h('div', { class: 'row-sub' }, 'Atrasada') : null),
          h('button', { class: 'chip review-move', onclick: () => move([task.id]) }, icon('right'), 'Mañana'))))) : null,

      routinesLeft.length ? h('section', { class: 'review-block' },
        h('div', { class: 'section-title' }, h('span', null, '¿Las hiciste y no las marcaste?')),
        h('div', { class: 'list' }, ...routinesLeft.map(({ t: task }) => h('button', { class: 'row tappable wk-task', onclick: () => { haptic(12); Tasks.toggle(task.id); } },
          h('span', { class: 'wk-check' }, icon('check')),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap', 'data-no-i18n': true }, task.title), h('div', { class: 'row-sub' }, icon('repeat'), h('span', null, Tasks.repeatLabel(task.repeat)))))))) : null,

      done.length ? h('section', { class: 'review-block' },
        h('div', { class: 'section-title' }, h('span', null, `Hechas · ${done.length}`)),
        h('div', { class: 'review-done' }, ...done.slice(0, 8).map((x) => h('span', { class: 'review-done-item', 'data-no-i18n': true }, icon('check'), x.t.title)),
          done.length > 8 ? h('span', { class: 'review-done-item faint' }, `y ${done.length - 8} más`) : null)) : null,

      h('section', { class: 'review-block' },
        h('div', { class: 'section-title' }, h('span', null, 'Mañana')),
        h('div', { class: 'review-tomorrow' },
          h('div', { class: 'review-rit' }, rit.el, h('div', { class: 'review-rit-say' }, tm.first ? `Empiezas a las ${hhmm(tm.first.start)} con ${tm.first.title}` : tm.evs.length || tm.tasks.length ? 'Mañana no tienes nada a una hora fija' : 'Mañana lo tienes libre. ¡Disfrútalo!')),
          tm.evs.length ? h('div', { class: 'agenda' }, ...tm.evs.slice(0, 5).map((e) => h('div', { class: 'agenda-item' },
            h('div', { class: 'agenda-time num' }, e.allDay ? 'Todo el día' : hhmm(e.start)),
            h('div', { class: 'agenda-bar' }),
            h('div', { class: 'row-main' }, h('div', { class: 'row-title', 'data-no-i18n': true }, e.title), e.location ? h('div', { class: 'row-sub' }, e.location) : null))),
            tm.evs.length > 5 ? h('div', { class: 'small muted', style: { paddingTop: '6px' } }, `y ${tm.evs.length - 5} más`) : null) : null,
          tm.tasks.length ? h('div', { class: 'review-tasks small' }, icon('tasks'), h('span', null, `${tm.tasks.length} ${tm.tasks.length === 1 ? 'tarea' : 'tareas'}: `, tm.tasks.slice(0, 4).map((x) => x.t.title).join(', '), tm.tasks.length > 4 ? '…' : '')) : null)));
    sh.body.scrollTop = y;
  }

  function move(ids) {
    haptic(12);
    const undo = Tasks.moveTo(ids, tk);
    toast(ids.length === 1 ? 'Pasada a mañana' : `${ids.length} tareas pasadas a mañana`, { action: 'Deshacer', onAction: undo, ico: 'check' });
  }

  function finish() {
    haptic(16);
    update((s) => { s.settings.reviewedDay = todayKey(); });
    sh.close();
    toast('Día cerrado. ¡Buenas noches!', { ico: 'moon' });
  }

  draw();
}
