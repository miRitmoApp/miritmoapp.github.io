// Inicio a tu gusto: qué tarjetas se ven y en qué orden. Se guarda en settings.home = { order, hidden }.
// Las tarjetas de aviso (instalar, copia de seguridad, novedades, cierra tu día) no se configuran: salen solas
// cuando hacen falta y se quitan con su propio «Ahora no».
import { h, haptic, fill } from '../core/dom.js';
import { get, update } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { switchEl } from '../ui/widgets.js';
import { toast } from '../ui/toast.js';

export const HOME_CARDS = [
  { id: 'hero', label: 'Progreso del día' },
  { id: 'rit', label: 'Rit' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'tasks', label: 'Pendientes' },
  { id: 'night', label: 'Tu noche' },
  { id: 'week', label: 'Tu semana' },
  { id: 'month', label: 'Tu mes', hint: 'Sale cuando el mes tiene algo apuntado' },
  { id: 'room', label: 'Tu habitación', hint: 'Sale si tienes un plan a medias' },
  { id: 'kids', label: 'Modo niños', hint: 'Sale si hay perfiles de niños' },
  { id: 'charges', label: 'Próximos cobros' },
];
const IDS = HOME_CARDS.map((c) => c.id);

/** ¿Se enseña el paisaje arriba del todo? Con él, el progreso del día va en el anillo y su tarjeta sobra. */
export const sceneOn = () => get().settings.scene !== false;

/** El orden y lo oculto, con las tarjetas nuevas de futuras versiones en su sitio por defecto. */
export function homeLayout() {
  const saved = get().settings.home || {};
  const order = (saved.order || []).filter((id) => IDS.includes(id));
  IDS.forEach((id, i) => { if (!order.includes(id)) order.splice(Math.min(i, order.length), 0, id); });
  return { order, hidden: new Set((saved.hidden || []).filter((id) => IDS.includes(id))) };
}

const save = (order, hidden) => update((s) => { s.settings.home = { order: [...order], hidden: [...hidden] }; });

export function openHomeEditor() {
  const body = h('div', { class: 'home-edit' });
  openSheet({ title: 'Personalizar Inicio', body });
  const draw = (focusId, dir) => {
    const { order: all, hidden } = homeLayout(), scene = sceneOn(), order = all.filter((id) => !(scene && id === 'hero'));
    const whole = () => { const o = [...order]; if (scene) o.splice(all.indexOf('hero'), 0, 'hero'); return o; }; // «Progreso del día» guarda su sitio aunque no se vea
    const move = (id, d) => {
      const i = order.indexOf(id), j = i + d;
      if (j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      haptic(8); save(whole(), hidden); draw(id, d);
    };
    fill(body,
      h('div', { class: 'list home-edit-scene' }, h('div', { class: 'home-edit-row' },
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Paisaje'), h('div', { class: 'row-sub' }, 'El anillo en el lago, con la luz de cada hora')),
        switchEl(scene, (v) => { update((s) => { s.settings.scene = v; }); draw(); }))),
      h('p', { class: 'small muted', style: { margin: '0 4px 12px' } }, 'Enciende las tarjetas que quieras ver y súbelas o bájalas con las flechas.'),
      h('div', { class: 'list' }, ...order.map((id, i) => {
        const c = HOME_CARDS.find((x) => x.id === id);
        const on = !hidden.has(id);
        return h('div', { class: `home-edit-row ${on ? '' : 'is-off'}`, 'data-id': id },
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, c.label), c.hint ? h('div', { class: 'row-sub' }, c.hint) : null),
          h('button', { class: 'icon-btn', 'aria-label': `Subir ${c.label}`, disabled: i === 0, onclick: () => move(id, -1) }, icon('up')),
          h('button', { class: 'icon-btn', 'aria-label': `Bajar ${c.label}`, disabled: i === order.length - 1, onclick: () => move(id, 1) }, icon('down')),
          switchEl(on, (v) => { v ? hidden.delete(id) : hidden.add(id); save(whole(), hidden); draw(); }));
      })),
      h('button', { class: 'link-btn home-edit-btn', onclick: () => { update((s) => { delete s.settings.home; delete s.settings.scene; }); haptic(10); toast('Inicio como al principio', { ico: 'check' }); draw(); } }, 'Volver al orden de siempre'));
    // Tras mover, el botón pulsado sigue a mano (y con el foco, para quien usa VoiceOver)
    if (focusId) { const b = body.querySelector(`[data-id="${focusId}"] .icon-btn:nth-of-type(${dir < 0 ? 1 : 2})`); if (b && !b.disabled) b.focus({ preventScroll: true }); }
  };
  draw();
}
