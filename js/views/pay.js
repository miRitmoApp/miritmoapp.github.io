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

/** Guía paso a paso para crear la automatización en Atajos. */
export function openPayGuide() {
  const google = G.isConfigured() && G.wasConnected();
  const calName = h('b', null, 'tu calendario de Google');
  if (google) G.listCalendars().then((cs) => { const id = get().settings.calendarId || 'primary'; const c = cs.find((x) => (id === 'primary' ? x.primary : x.id === id)); if (c) calName.textContent = `«${c.name}»`; }).catch(() => {});
  const b = (t) => h('b', null, t);
  const step = (n, text, extra) => h('li', { class: 'nh-step' }, h('span', { class: 'nh-n num' }, String(n)), h('div', { class: 'nh-main' }, h('div', { class: 'nh-text' }, ...text), extra || null));
  const copyBtn = h('button', { class: 'chip pay-copy', onclick: async () => {
    try { await navigator.clipboard.writeText('Pago Ritmo - '); haptic(10); toast('Copiado: «Pago Ritmo - »', { ico: 'check' }); } catch (e) { toast('Escríbelo tal cual: Pago Ritmo -'); }
  } }, icon('copy'), 'Copiar «Pago Ritmo - »');
  // Cómo queda el evento en Atajos, dibujado
  const mock = h('div', { class: 'pay-mock', 'aria-hidden': 'true' },
    h('div', { class: 'pay-mock-head' }, h('span', { class: 'pay-mock-app' }, '📅'), 'Añadir nuevo evento'),
    h('div', { class: 'pay-mock-row' }, h('span', null, 'Título'), h('span', { class: 'pay-mock-val' }, 'Pago Ritmo - ', h('i', null, 'Importe'), ' - ', h('i', null, 'Comercio'))),
    h('div', { class: 'pay-mock-row' }, h('span', null, 'Calendario'), h('span', { class: 'pay-mock-val' }, 'el de Ritmo')),
    h('div', { class: 'pay-mock-row' }, h('span', null, 'Desde / hasta'), h('span', { class: 'pay-mock-val' }, 'Fecha actual')));
  const trigger = h('div', { class: 'pay-mock', 'aria-hidden': 'true' },
    h('div', { class: 'pay-mock-head' }, h('span', { class: 'pay-mock-app' }, '💳'), 'Cartera › Transacción'),
    h('div', { class: 'pay-mock-row' }, h('span', null, 'Tarjetas'), h('span', { class: 'pay-mock-val' }, 'las tuyas')),
    h('div', { class: 'pay-mock-row' }, h('span', null, 'Ejecutar'), h('span', { class: 'pay-mock-val' }, h('i', null, 'Inmediatamente'))));

  const on = P.payOn();
  const actBtn = h('button', { class: 'btn btn-primary btn-block', onclick: async () => {
    if (!google) { s.close(); setTimeout(() => import('./settings.js').then((m) => m.openSettings('google')), 320); return; }
    if (!on) { P.setPayOn(true); haptic(14); toast('¡Activado! Tu próximo pago con Apple Pay aparecerá aquí', { ico: 'check' }); }
    actBtn.disabled = true; actBtn.textContent = 'Buscando pagos…';
    const got = await P.syncPayments();
    actBtn.disabled = false; actBtn.textContent = 'Buscar pagos ahora';
    if (got.length) { announcePayments(got); s.close(); } else if (on) toast('No hay pagos nuevos. Paga algo con Apple Pay y vuelve a mirar');
  } }, !google ? 'Primero, conecta Google Calendar' : on ? 'Buscar pagos ahora' : 'Ya lo he creado: activar');
  const offBtn = on ? h('button', { class: 'btn btn-ghost btn-block', onclick: () => { P.setPayOn(false); haptic(); toast('Apple Pay automático desactivado'); s.close(); } }, 'Desactivar') : null;

  const s = openSheet({ title: 'Apple Pay automático', body: h('div', { class: 'notif-help pay-guide' },
    h('div', { class: 'nh-hero' },
      h('div', { class: 'pay-hero-ico', 'aria-hidden': 'true' }, h('span', null, '💳'), h('span', { class: 'pay-hero-arrow' }, '→'), h('span', null, '📊')),
      h('div', { class: 'nh-hero-t' }, 'Pagas y se apunta solo'),
      h('p', { class: 'nh-hero-s' }, 'Cada vez que pagas con Apple Pay, tu teléfono avisa a Ritmo y el gasto aparece en Gastos con su importe, el comercio y una categoría. Se prepara una vez, en 3 minutos.')),
    !google ? h('div', { class: 'pay-warn' }, icon('google'), h('span', null, 'Hace falta tener Google Calendar conectado en Ritmo: el pago viaja por ahí.')) : null,
    h('ol', { class: 'nh-steps' },
      step(1, ['Comprueba que tu cuenta de Google está en el calendario del teléfono: ', b('Ajustes › Apps › Calendario › Cuentas'), '. Si no está, añádela.']),
      step(2, ['Abre la app ', b('Atajos'), ', ve a la pestaña ', b('Automatización'), ' y toca ', b('+'), ' (arriba a la derecha).']),
      step(3, ['Baja casi hasta el final de la lista, a la sección ', b('Cartera'), ', y toca ', b('Transacción'), ' (en iOS 26 puede llamarse ', b('Cartera'), '). Atajo: escribe «Cartera» en el buscador de arriba.']),
      step(4, ['Deja marcadas tus tarjetas, y «Cualquier categoría» y «Cualquier comercio». Abajo elige ', b('Ejecutar inmediatamente'), ' (en iOS 26: interruptor ', b('Automatización'), ' encendido) y toca ', b('Siguiente'), '.'], trigger),
      step(5, ['Toca ', b('Nueva automatización en blanco'), ', luego ', b('Añadir acción'), ', busca ', b('Añadir nuevo evento'), ' (la del calendario) y tócala.']),
      step(6, ['Toca la palabra azul ', b('Evento'), ' y escribe ', b('Pago Ritmo - '), '. En la barra de encima del teclado desliza hasta ', b('Entrada del atajo'), ' y tócala; toca la burbuja y elige ', b('Importe'), '. Escribe « - », repite y elige ', b('Comercio'), '.'], h('div', null, copyBtn, mock)),
      step(7, ['La fecha sale como «Mañana a las…»: toca cada fecha, ', b('Seleccionar variable'), ' y elige ', b('Fecha actual'), '. Si no, el gasto saldría con fecha de mañana.']),
      step(8, ['Toca la flecha azul ', b('›'), ' de la acción: en Calendario elige ', calName, ' y apaga ', b('Mostrar la hoja de redacción'), ' (si no, te pedirá confirmar cada pago). Vuelve con ', b('‹'), '. No pulses ▶.']),
      step(9, ['¡Listo! Vuelve aquí, toca ', b('Ya lo he creado: activar'), ' y paga algo con Apple Pay. Al abrir Ritmo lo verás en Gastos.'])),
    h('div', { class: 'pay-notes' },
      h('div', null, icon('check'), h('span', null, 'Ritmo borra ese evento auxiliar del calendario en cuanto apunta el gasto: tu agenda no se llena de pagos.')),
      h('div', null, icon('lock'), h('span', null, 'No pasa por ningún servidor: va de tu teléfono a tu Google Calendar y de ahí a Ritmo.')),
      h('div', null, icon('edit'), h('span', null, 'La categoría se adivina por el comercio. Si no acierta, toca el gasto y cámbiala.')),
      h('div', null, icon('card'), h('span', null, 'Los ingresos (lo que vendes en Vinted o Wallapop, por ejemplo) no pasan por Apple Pay, así que no se pueden apuntar solos.')))), foot: [actBtn, offBtn].filter(Boolean) });
}
