// La tarjeta «Tu noche» de Inicio (ligera: la sección Noche entera se carga solo al abrirla).
import { h, haptic } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { todayKey } from '../core/dates.js';
import * as S from '../domain/sleep.js';

const openLog = (day) => import('./sleep.js').then((m) => m.openLog(day));

/** «¿Qué tal has dormido?»: un toque en una carita y queda apuntado con tu horario. Se puede ajustar. */
export function quickLog({ big = false } = {}) {
  const s = S.state();
  return h('div', { class: `card sleep-quick ${big ? 'big' : ''}` },
    h('div', { class: 'sleep-quick-head' },
      h('div', null, h('div', { class: 'sleep-quick-t' }, '¿Qué tal has dormido?'), h('div', { class: 'sleep-quick-s' }, `${s.bed} → ${s.wake} · ${S.hm(S.duration(s.bed, s.wake))}`)),
      h('button', { class: 'link-btn', onclick: (e) => { e.stopPropagation(); openLog(todayKey()); } }, 'Ajustar')),
    h('div', { class: 'sleep-faces' }, ...S.QUALITY.map((x) => h('button', { class: 'sleep-face', 'aria-label': x.label, onclick: (e) => {
      e.stopPropagation(); haptic(14); e.currentTarget.classList.add('pop');
      setTimeout(() => S.logNight(todayKey(), { bed: s.bed, wake: s.wake, q: x.q }), 260);
      toast(`Apuntado: ${S.hm(S.duration(s.bed, s.wake))} ${x.emoji}`, { action: 'Ajustar', onAction: () => openLog(todayKey()) });
    } }, h('span', { class: 'sleep-face-e' }, x.emoji), h('span', { class: 'sleep-face-l' }, x.label)))));
}

/** En Inicio: por la mañana pregunta cómo has dormido; por la noche, cuánto falta para irte a dormir; si no, tu resumen. */
export function nightCard(ctx) {
  const go = () => { haptic(); ctx.go('sleep'); };
  if (!S.isSetup()) {
    return h('button', { class: 'card room-mini tappable night-mini', onclick: go },
      h('div', { class: 'night-mini-ico', 'aria-hidden': 'true' }, icon('moon2')),
      h('div', { class: 'row-main' }, h('div', { class: 'card-title' }, 'Tu noche'), h('div', { class: 'room-mini-next' }, 'Mide tu sueño y descansa mejor')),
      icon('right', 'hero-chev'));
  }
  const hr = new Date().getHours();
  const logged = !!S.night(todayKey());
  if (!logged && hr >= 5 && hr < 14) {
    const card = quickLog();
    card.classList.add('tappable');
    card.prepend(h('button', { class: 'card-title night-title', onclick: go }, icon('moon2'), 'Tu noche', icon('right')));
    return card;
  }
  const left = S.toBed();
  if (hr >= 19 && left > -120 && left <= 240) {
    const done = S.ROUTINE.filter((r) => S.routineDone(r.id)).length;
    return h('button', { class: 'card room-mini tappable night-mini is-night', onclick: go },
      h('div', { class: 'night-mini-ico', 'aria-hidden': 'true' }, icon('moon2')),
      h('div', { class: 'row-main' },
        h('div', { class: 'card-title' }, left > 0 ? `A dormir a las ${S.state().bed}` : 'Hora de dormir'),
        h('div', { class: 'room-mini-next' }, left > 0 ? `En ${S.hm(left)} · rutina ${done} de ${S.ROUTINE.length}` : `Te tocaba hace ${S.hm(-left)}. ¡Buenas noches!`)),
      icon('right', 'hero-chev'));
  }
  const st = S.study();
  return h('button', { class: 'card room-mini tappable night-mini', onclick: go },
    h('div', { class: 'night-mini-ico', 'aria-hidden': 'true' }, st.n ? h('span', { class: 'num night-score' }, st.score) : icon('moon2')),
    h('div', { class: 'row-main' },
      h('div', { class: 'card-title' }, 'Tu noche'),
      h('div', { class: 'room-mini-next' }, st.n ? `${st.label} · ${S.hm(st.avg)} de media` : 'Mañana apunta cómo has dormido')),
    icon('right', 'hero-chev'));
}
