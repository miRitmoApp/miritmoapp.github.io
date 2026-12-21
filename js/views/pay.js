// Gastos › Apple Pay automático: la tarjeta de estado y la guía para crear la automatización en Atajos.
import { h, haptic } from '../core/dom.js';
import { get } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { isIOS } from '../core/device.js';
import * as P from '../domain/pay.js';
import * as G from '../services/google.js';
import { money } from '../core/format.js';

const ago = (t) => {
  if (!t) return 'aún ninguno';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
};

/** Tarjeta en Gastos: invita a conectarlo (solo en iPhone, que es donde existe Apple Pay) o enseña que está activo. */
export function payCard() {
  if (!isIOS && !P.payOn()) return null;
  const on = P.payOn();
  const s = get().settings;
  return h('button', { class: `card banner pay-card ${on ? 'is-on' : ''}`, onclick: () => { haptic(); openPayGuide(); } },
    h('div', { class: 'row-ico pay-ico' }, icon('card')),
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, on ? 'Apple Pay automático' : 'Que tus pagos se apunten solos'),
      h('div', { class: 'row-sub' }, on ? h('span', null, h('i', { class: 'pay-dot' }), `Activo · último pago apuntado: ${ago(s.payLastAdded)}`) : 'Pagas con Apple Pay y aparece aquí, sin tocar nada')),
    icon('right', 'banner-chev'));
}

/** Muestra un aviso cuando llegan pagos nuevos. */
export function announcePayments(list, go) {
  if (!list || !list.length) return;
  const total = list.reduce((a, e) => a + e.amount, 0);
  const msg = list.length === 1 ? `💳 Apple Pay: ${money(list[0].amount)} en ${list[0].note} apuntado` : `💳 Apple Pay: ${list.length} pagos apuntados (${money(total)})`;
  toast(msg, { action: 'Ver', onAction: () => go && go('money') });
}

/** Hoja de Apple Pay: qué es, botón a la guía paso a paso y activar. */
export function openPayGuide() {
  const google = G.isConfigured() && G.wasConnected();
  let calLabel = 'tu calendario de Google (tu Gmail)';
  if (google) G.listCalendars().then((cs) => { const id = get().settings.calendarId || 'primary'; const c = cs.find((x) => (id === 'primary' ? x.primary : x.id === id)); if (c) calLabel = `«${c.name}»`; }).catch(() => {});
  const on = P.payOn();
  const started = +localStorage.getItem('ritmo.payStep') > 0;

  async function activate() {
    if (!google) { setTimeout(() => import('./settings.js').then((m) => m.openSettings('google')), 320); return; }
    if (!P.payOn()) { P.setPayOn(true); haptic(14); toast('¡Activado! Tu próximo pago con Apple Pay aparecerá en Gastos', { ico: 'check' }); }
    const got = await P.syncPayments();
    if (got.length) announcePayments(got);
  }
  const openSteps = () => { haptic(); import('./pay-steps.js').then((m) => m.openPaySteps({ calName: () => h('b', null, calLabel), activated: on, onActivate: () => { s.close(); activate(); } })); };

  const actBtn = h('button', { class: `btn btn-block ${on ? 'btn-primary' : 'btn-secondary'}`, onclick: async () => {
    if (!google) { s.close(); activate(); return; }
    if (!on) { s.close(); activate(); return; }
    actBtn.disabled = true; actBtn.textContent = 'Buscando pagos…';
    const got = await P.syncPayments();
    actBtn.disabled = false; actBtn.textContent = 'Buscar pagos ahora';
    if (got.length) { announcePayments(got); s.close(); } else toast('No hay pagos nuevos. Paga algo con Apple Pay y vuelve a mirar');
  } }, !google ? 'Primero, conecta Google Calendar' : on ? 'Buscar pagos ahora' : 'Ya lo he creado: activar');
  const offBtn = on ? h('button', { class: 'btn btn-ghost btn-block', onclick: () => { P.setPayOn(false); haptic(); toast('Apple Pay automático desactivado'); s.close(); } }, 'Desactivar') : null;

  const s = openSheet({ title: 'Apple Pay automático', body: h('div', { class: 'notif-help pay-guide' },
    h('div', { class: 'nh-hero' },
      h('div', { class: 'pay-hero-ico', 'aria-hidden': 'true' }, h('span', null, '💳'), h('span', { class: 'pay-hero-arrow' }, '→'), h('span', null, '📊')),
      h('div', { class: 'nh-hero-t' }, on ? 'Ya está funcionando' : 'Pagas y se apunta solo'),
      h('p', { class: 'nh-hero-s' }, on ? 'Cada pago con Apple Pay aparece en Gastos al abrir Ritmo, con su importe, el comercio y una categoría.' : 'Cada vez que pagas con Apple Pay, el gasto aparece en Gastos con su importe y el comercio. Se prepara una sola vez en la app Atajos.')),
    !google ? h('div', { class: 'pay-warn' }, icon('google'), h('span', null, 'Primero conecta Google Calendar en Ritmo: el pago viaja por ahí.')) : null,
    h('div', { class: 'pay-flow', 'aria-hidden': 'true' },
      h('div', null, h('b', null, '💳'), 'Pagas con el móvil'), h('i', null, '→'),
      h('div', null, h('b', null, '📅'), 'Atajos lo apunta en tu calendario'), h('i', null, '→'),
      h('div', null, h('b', null, '📊'), 'Ritmo lo pasa a Gastos')),
    h('button', { class: 'pay-start', onclick: openSteps },
      h('span', { class: 'pay-start-n', 'aria-hidden': 'true' }, '👣'),
      h('span', null, h('div', { class: 'pay-start-t' }, on ? 'Ver la guía otra vez' : started ? 'Seguir la guía' : 'Configurar paso a paso'),
        h('div', { class: 'pay-start-s' }, started && !on ? 'Seguimos donde lo dejaste' : '12 pasos con dibujos · unos 3 minutos')),
      icon('right')),
    h('div', { class: 'pay-notes' },
      h('div', null, icon('check'), h('span', null, 'Ritmo borra ese evento auxiliar del calendario en cuanto apunta el gasto: tu agenda no se llena de pagos.')),
      h('div', null, icon('lock'), h('span', null, 'No pasa por ningún servidor: va de tu teléfono a tu Google Calendar y de ahí a Ritmo.')),
      h('div', null, icon('edit'), h('span', null, 'La categoría se adivina por el comercio. Si no acierta, toca el gasto y cámbiala.')),
      h('div', null, icon('card'), h('span', null, 'Los ingresos (lo que vendes en Vinted o Wallapop, por ejemplo) no pasan por Apple Pay, así que no se pueden apuntar solos.')))), foot: [actBtn, offBtn].filter(Boolean) });
}
