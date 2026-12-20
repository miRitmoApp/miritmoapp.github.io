// Racha 🔥 del modo normal: la pastilla de Inicio, su hoja y el aviso al entrar cada día.
import { h, haptic } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { DOW_SHORT } from '../core/dates.js';
import * as S from '../domain/streak.js';

const días = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;

/** Pastilla «🔥 N» de la cabecera de Inicio. */
export function streakPill() {
  const r = S.streakInfo();
  const pill = h('button', { class: `streak-pill ${r.today ? 'is-on' : ''} ${justBumped ? 'bump' : ''}`, 'aria-label': `Racha: ${días(r.count)} seguidos`, onclick: () => { haptic(); openStreakSheet(); } },
    icon('flame'), h('span', { class: 'num' }, r.count));
  justBumped = false;
  return pill;
}
let justBumped = false;

/** Al abrir la app: apunta el día y lo celebra si es la primera vez de hoy. */
export function announceCheckIn() {
  const res = S.checkIn();
  if (!res.isNew) return res;
  justBumped = true;
  const r = S.streakInfo();
  const msg = res.first ? '🔥 ¡Empiezas tu racha! Vuelve mañana y crecerá'
    : res.milestone ? `🔥 ¡${días(res.count)} seguidos! Logro: ${res.milestone.name}`
      : res.restarted ? `🔥 Racha nueva. Tu récord sigue en ${días(r.best)}`
        : `🔥 ¡Racha de ${días(res.count)}! Sigue así`;
  setTimeout(() => toast(msg, { action: 'Ver', onAction: () => openStreakSheet() }), 900);
  return res;
}

/** La hoja de la racha: número grande, récord, calendario de puntos y logros. */
export function openStreakSheet() {
  const r = S.streakInfo();
  const weeks = S.calendarWeeks(5);
  const flat = weeks.flat();
  const perfect = flat.filter((d) => d.perfect).length;
  const opened = flat.filter((d) => d.open).length;
  const toNext = r.next.at - r.count;
  const body = h('div', { class: 'stk' },
    h('div', { class: `stk-hero ${r.today ? 'is-on' : ''}` },
      h('div', { class: 'stk-flame' }, icon('flame')),
      h('div', { class: 'stk-n num' }, r.count),
      h('div', { class: 'stk-l' }, r.count === 1 ? 'día seguido' : 'días seguidos'),
      h('div', { class: 'stk-next' }, r.count ? `${toNext === 1 ? 'Mañana' : `En ${días(toNext)}`} llegas a «${r.next.name}»` : 'Abre Ritmo cada día para que crezca')),
    h('div', { class: 'stk-stats' },
      h('div', null, h('b', { class: 'num' }, r.best), h('span', null, 'Récord')),
      h('div', null, h('b', { class: 'num' }, opened), h('span', null, 'Días en 5 semanas')),
      h('div', null, h('b', { class: 'num' }, perfect), h('span', null, 'Días perfectos'))),
    h('div', { class: 'section-title' }, 'Últimas semanas'),
    h('div', { class: 'card stk-cal' },
      h('div', { class: 'stk-row stk-dow' }, ...DOW_SHORT.map((d) => h('span', null, d))),
      ...weeks.map((w) => h('div', { class: 'stk-row' }, ...w.map((d) => h('span', {
        class: `stk-dot ${d.open ? 'open' : ''} ${d.perfect ? 'perfect' : ''} ${d.future ? 'future' : ''} ${d.today ? 'today' : ''}`,
        'aria-label': `${d.d.getDate()}: ${d.perfect ? 'día perfecto' : d.open ? 'entraste' : d.future ? '' : 'no entraste'}`,
      }, d.perfect ? icon('check') : null)))),
      h('div', { class: 'stk-legend' },
        h('span', null, h('i', { class: 'stk-dot open' }), 'Entraste'),
        h('span', null, h('i', { class: 'stk-dot open perfect' }, icon('check')), 'Todas tus tareas hechas'))),
    h('div', { class: 'section-title' }, 'Logros'),
    h('div', { class: 'stk-badges' }, ...S.MILESTONES.map((m) => h('div', { class: `stk-badge ${r.best >= m.at ? 'got' : ''} ${m.at === r.next.at ? 'next' : ''}` },
      h('span', { class: 'stk-badge-n num' }, m.at), h('span', { class: 'stk-badge-t' }, m.name)))),
    h('p', { class: 'small faint', style: { margin: '14px 4px 0', textAlign: 'center' } }, 'La racha sube cada día que abres Ritmo. Si un día no entras, empieza de nuevo.'));
  openSheet({ title: 'Tu racha', body });
}
