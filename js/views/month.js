// «Tu mes»: un resumen visual de cada mes con lo que has apuntado (tareas, gastos, sueño, días con Ritmo).
// Se abre desde Inicio (tarjeta «Tu mes») o preguntándole a Rit «¿cómo ha ido mi mes?».
import { h, haptic, fill } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { ring, empty, art } from '../ui/widgets.js';
import { openSheet } from '../ui/sheet.js';
import { monthYear, monthName, DOW_SHORT } from '../core/dates.js';
import { money } from '../core/format.js';
import * as Month from '../domain/month.js';
import { hm } from '../domain/sleep.js';
import { lang, locale } from '../core/i18n.js';

const PCT = new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 });
const pct = (x) => PCT.format(x);

/** La tarjeta de Inicio. No sale si ese mes aún no tiene nada apuntado. */
export function monthCard() {
  const f = Month.featured();
  if (!Month.hasData(f.y, f.m)) return null;
  const st = Month.stats(f.y, f.m);
  const d = new Date(f.y, f.m, 1);
  const bits = [];
  if (st.tasks.total) bits.push(`${pct(st.tasks.pct)} de tareas`);
  if (st.money.count) bits.push(`${money(st.money.spent)} gastados`);
  return h('button', { class: `card room-mini month-mini tappable ${f.closed ? 'is-closed' : ''}`, onclick: () => { haptic(); openMonth(f); } },
    ring(st.tasks.pct || 0, { size: 40, stroke: 4 }),
    h('div', { class: 'row-main' },
      h('div', { class: 'card-title' }, f.closed ? `Ya está tu resumen de ${['en', 'de'].includes(lang()) ? monthName(d) : monthName(d).toLowerCase()}` : 'Tu mes'),
      h('div', { class: 'room-mini-next' }, bits.join(' · ') || monthName(d))),
    icon('right', 'hero-chev'));
}

/** La pantalla del mes, con flechas para ir a los anteriores. */
export function openMonth(at = Month.featured()) {
  let { y, m } = at;
  const body = h('div', { class: 'month' });
  openSheet({ title: 'Tu mes', body });
  const now = new Date();
  const go = (delta) => { const d = new Date(y, m + delta, 1); y = d.getFullYear(); m = d.getMonth(); haptic(); draw(); };

  function draw() {
    const d = new Date(y, m, 1);
    const isNow = y === now.getFullYear() && m === now.getMonth();
    const st = Month.stats(y, m);
    const nav = h('div', { class: 'month-nav' },
      h('button', { class: 'icon-btn filled', 'aria-label': 'Mes anterior', onclick: () => go(-1) }, icon('left')),
      h('div', { class: 'month-nav-t' }, h('div', { class: 'h2' }, monthYear(d)), h('div', { class: 'small muted' }, isNow ? `Del 1 al ${st.upTo}, hasta hoy` : 'Mes completo')),
      h('button', { class: 'icon-btn filled', 'aria-label': 'Mes siguiente', disabled: isNow, onclick: () => go(1) }, icon('right')));
    if (!st || !Month.hasData(y, m)) {
      fill(body, nav, empty({ art: art('calendar'), title: 'Nada apuntado este mes', text: 'Cuando completes tareas o apuntes gastos, aquí verás cómo te ha ido.', compact: true }));
      return;
    }
    const t = st.tasks, mo = st.money;

    // Tareas: el anillo grande y los días del mes como puntos
    const hero = h('div', { class: 'card month-hero' },
      ring(t.pct || 0, { size: 96, stroke: 9, label: h('span', { class: 'month-pct num' }, t.total ? pct(t.pct) : '—') }),
      h('div', { class: 'hero-text' },
        h('div', { class: 'h2 num' }, t.total ? `${t.done} de ${t.total}` : 'Sin tareas'),
        h('div', { class: 'muted caption' }, t.total ? 'tareas hechas' : 'No había tareas este mes'),
        t.perfect ? h('div', { class: 'month-chip' }, icon('check'), t.perfect === 1 ? '1 día completo' : `${t.perfect} días completos`) : null));

    const lead = (new Date(y, m, 1).getDay() + 6) % 7; // huecos antes del día 1 (semana de lunes a domingo)
    const dots = h('div', { class: 'card month-days' },
      h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Día a día')),
      h('div', { class: 'month-grid', role: 'img', 'aria-label': `${t.perfect} días completos` },
        ...DOW_SHORT.map((x) => h('span', { class: 'month-dow' }, x)),
        ...Array.from({ length: lead }, () => h('span')),
        ...Array.from({ length: st.last }, (_, i) => {
          const x = t.days[i];
          const r = x && x.total ? x.done / x.total : null;
          return h('span', { class: `month-dot ${!x ? 'is-future' : r == null ? 'is-empty' : r === 1 ? 'is-full' : ''}`, style: r != null && r < 1 ? { '--p': `${Math.round(15 + r * 60)}%` } : null }, String(i + 1));
        })),
      h('div', { class: 'month-legend small muted' }, h('span', { class: 'month-dot is-full' }), 'Todo hecho', h('span', { class: 'month-dot', style: { '--p': '45%' } }), 'A medias', h('span', { class: 'month-dot is-empty' }), 'Sin tareas'));

    // Números del mes
    const delta = mo.hasPrev && mo.prevSpent > 0 ? (mo.spent - mo.prevSpent) / mo.prevSpent : null;
    const tile = (ico, label, value, sub) => h('div', { class: 'month-tile' }, h('div', { class: 'month-tile-l' }, icon(ico), label), h('div', { class: 'month-tile-v num' }, value), sub ? h('div', { class: 'month-tile-s' }, sub) : null);
    const tiles = h('div', { class: 'month-tiles' },
      tile('wallet', 'Gastado', money(mo.spent),
        delta == null ? (mo.count ? (mo.count === 1 ? '1 gasto' : `${mo.count} gastos`) : 'Nada apuntado')
          : Math.abs(delta) < 0.01 ? 'Igual que el mes pasado' : delta > 0 ? `${pct(delta)} más que el mes pasado` : `${pct(-delta)} menos que el mes pasado`),
      tile('flame', 'Días con Ritmo', `${st.opened}`, `de ${st.upTo}`),
      st.sleep.nights ? tile('moon', 'Sueño', hm(st.sleep.avg), st.sleep.nights === 1 ? 'de media · 1 noche apuntada' : `de media · ${st.sleep.nights} noches apuntadas`) : null,
      st.roomDone ? tile('room', 'Habitación', `${st.roomDone}`, st.roomDone === 1 ? 'cosa terminada' : 'cosas terminadas') : null,
      t.active ? tile('tasks', 'Días con tareas', `${t.active}`, `de ${st.upTo}`) : null);

    // En qué se fue el dinero
    const cats = mo.cats.length ? h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'En qué has gastado')),
      ...mo.cats.slice(0, 5).map((x) => h('div', { class: 'month-cat' },
        h('span', { class: 'month-cat-ico' }, icon(x.cat.icon)),
        h('div', { class: 'row-main' },
          h('div', { class: 'month-cat-top' }, h('span', { class: 'month-cat-name' }, x.cat.name), h('span', { class: 'num' }, money(x.total))),
          h('span', { class: 'month-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(4, Math.round((x.total / mo.spent) * 100))}%` } }))))),
      mo.budget > 0 ? h('div', { class: 'month-foot small muted' }, mo.spent <= mo.budget ? `Dentro del presupuesto: te sobraron ${money(mo.budget - mo.spent)}` : `Te pasaste ${money(mo.spent - mo.budget)} del presupuesto`) : null) : null;

    fill(body, nav, hero, dots, tiles, cats,
      h('p', { class: 'month-note small faint' },
        h('span', null, 'Todo sale de lo que has apuntado en Ritmo: lo que no se apuntó no cuenta.'),
        mo.subsMonthly > 0 ? ' ' : null,
        mo.subsMonthly > 0 ? h('span', null, `Tus suscripciones suman ${money(mo.subsMonthly)} al mes (calculado con sus precios).`) : null));
  }
  draw();
}
