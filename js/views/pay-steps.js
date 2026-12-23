// Gastos › Apple Pay automático › Guía paso a paso.
// Una pantalla por paso, con un dibujo de lo que se ve en Atajos y el sitio exacto que hay que tocar.
// Recuerda el paso en el que ibas: puedes ir a Atajos, volver a Ritmo y seguir donde lo dejaste.
import { h, fill, haptic } from '../core/dom.js';
import { lang } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';

const KEY = 'ritmo.payStep';
const TITLE = 'Pago Ritmo - ';

// ---------- Piezas del dibujo (imitan la app Atajos) ----------
const b = (t) => h('b', null, t);
const anadir = () => (lang() === 'de' ? 'Füge ' : 'Añadir '); // en alemán, esa acción de Atajos empieza así
const hot = (el) => { el.classList.add('ps-hot'); return el; };
const phone = (...c) => h('div', { class: 'ps-phone', 'aria-hidden': 'true' }, ...c);
const nav = (title, { left, right } = {}) => h('div', { class: 'ps-nav' },
  h('span', { class: 'ps-nav-side' }, left || null), h('span', { class: 'ps-nav-t' }, title), h('span', { class: 'ps-nav-side r' }, right || null));
const circ = (t) => h('span', { class: 'ps-circ' }, t);
const card = (...c) => h('div', { class: 'ps-card' }, ...c);
const row = (label, value, cls = '') => h('div', { class: `ps-row ${cls}` }, h('span', null, label), value != null ? h('span', { class: 'ps-row-v' }, value) : null);
const sec = (t) => h('div', { class: 'ps-sec' }, t);
const pill = (t, ico = '▭') => h('span', { class: 'ps-pill' }, h('i', null, ico), t);
const blue = (t) => h('span', { class: 'ps-blue' }, t);
const sw = (on) => h('span', { class: `ps-sw ${on ? 'on' : ''}` }, h('span'));
const trig = (faded) => card(h('div', { class: `ps-sentence ${faded ? 'faded' : ''}` }, h('span', { class: 'ps-app wallet' }, '▤'), 'Al usar ', blue('Tu tarjeta'), ' ', circ('›')));
const searchBar = (txt) => h('div', { class: 'ps-search' }, '⌕ ', txt ? h('span', { class: 'ps-typed' }, txt) : h('span', { class: 'ps-ph' }, 'Buscar'));

// ---------- Los pasos ----------
function steps(calName) {
  return [
    {
      t: 'Tu Google, dentro del iPhone',
      p: ['Ve a ', b('Ajustes › Apps › Calendario › Cuentas'), '. Tiene que salir tu cuenta de ', b('Gmail'), '. Si no está, toca ', b('Añadir cuenta › Google'), '.'],
      tip: '¿Ya sale? Pasa al siguiente paso.',
      m: () => phone(nav('Cuentas', { left: '‹' }),
        card(row('iCloud', 'Contactos, Calendarios…'), hot(row('Gmail', 'Correo, Calendarios')), row(blue('Añadir cuenta'), null))),
    },
    {
      t: 'Abre Atajos',
      p: ['Abre la app ', b('Atajos'), '. Abajo, toca ', b('Automatización'), ' y luego el ', b('+'), ' de arriba a la derecha.'],
      m: () => phone(nav('Automatización', { right: hot(circ('+')) }),
        h('div', { class: 'ps-empty' }, 'Tus automatizaciones'),
        h('div', { class: 'ps-tabs' }, h('span', null, 'Atajos'), hot(h('span', { class: 'on' }, 'Automatización')), h('span', null, 'Galería'))),
    },
    {
      t: 'Elige «Transacción»',
      p: ['Sale una lista larga. ', b('Baja casi hasta el final'), ', a la sección ', b('Cartera'), ', y toca ', b('Transacción'), '.'],
      tip: 'Más rápido: escribe «Cartera» en el buscador de arriba. En algunas versiones se llama «Cartera».',
      m: () => phone(h('div', { class: 'ps-search top' }, '⌕ ', h('span', { class: 'ps-chip' }, 'Automatización')),
        sec('Conectividad'), card(row('Modo Avión', null, 'faded')),
        sec('Cartera'), card(hot(h('div', { class: 'ps-row tall' }, h('span', { class: 'ps-app wallet' }, '▤'), h('span', null, h('b', null, 'Transacción'), h('small', null, '«Cuando pague con mi tarjeta»')))))),
    },
    {
      t: 'Tus tarjetas',
      p: ['Marca las tarjetas con las que pagas con el móvil. Deja ', b('Cualquier categoría'), ' y ', b('Cualquier comercio'), '.'],
      tip: 'Si te pide «Siguiente» o «Nueva automatización en blanco», tócalo.',
      m: () => phone(nav('Transacción', { left: '‹' }),
        card(hot(row('Al usar', blue('Tu tarjeta'))), row('Categorías', blue('Cualquier categoría')), row('Comercios', blue('Cualquier comercio')))),
    },
    {
      t: 'Que funcione solo',
      p: ['Toca la flechita azul ', b('›'), ' al lado de tu tarjeta y enciende ', b('Automatización'), '. Si en tu iPhone pone ', b('Ejecutar inmediatamente'), ', marca esa.'],
      tip: 'Así no te pregunta nada cada vez que pagas.',
      m: () => phone(trig(),
        card(row('Categorías', blue('Cualquier categoría')), row('Comercios', blue('Cualquier comercio')), hot(row('Automatización', sw(true))), row('Notificaciones', sw(false)))),
    },
    {
      t: 'Añade el evento',
      p: ['Toca la barra ', b('Buscar'), ' de abajo, escribe ', b('evento'), ' y toca ', b('Añadir nuevo evento'), ' (la del calendario).'],
      m: () => phone(trig(), h('div', { class: 'ps-fill' }),
        h('div', { class: 'ps-results' }, hot(h('div', { class: 'ps-row tall' }, h('span', { class: 'ps-app cal' }, '21'), h('b', null, 'Añadir nuevo evento'))), h('div', { class: 'ps-row tall faded' }, h('span', { class: 'ps-app cal' }, '21'), 'Buscar eventos')),
        searchBar('evento')),
    },
    {
      t: 'Escribe el título',
      p: ['Toca la palabra azul ', b('Evento'), ', bórrala y escribe ', b('Pago Ritmo -'), ' (con el guion al final). Deja el teclado abierto.'],
      copy: true,
      m: () => phone(trig(true),
        card(h('div', { class: 'ps-sentence' }, h('span', { class: 'ps-app cal' }, '21'), anadir(), hot(h('span', { class: 'ps-field' }, 'Pago Ritmo -', h('span', { class: 'ps-caret' }))), ' desde ', h('span', { class: 'ps-field soft' }, 'Mañana a las 12:00'), ' hasta ', h('span', { class: 'ps-field soft' }, 'Mañana a las 13:00'))),
        h('div', { class: 'ps-kbbar' }, hot(h('span', null, 'Seleccionar variable')), h('span', { class: 'faded' }, 'Detalles del…'))),
    },
    {
      t: 'Pon el importe',
      p: ['Encima del teclado toca ', b('Seleccionar variable'), ' y luego la burbuja azul ', b('Transacción'), '. Después toca esa burbuja dentro del título y elige ', b('Importe'), '.'],
      m: () => phone(nav('Seleccionar variable', { left: '‹', right: '✕' }),
        trig(true), h('div', { class: 'ps-link' }), h('div', { class: 'ps-center' }, hot(pill('Transacción'))),
        h('div', { class: 'ps-menu' }, h('div', { class: 'on' }, 'Importe ✓'), h('div', null, 'Comercio'), h('div', null, 'Nombre'))),
    },
    {
      t: 'Pon el comercio',
      p: ['Toca justo detrás de ', b('Importe'), ', escribe ', b('espacio - espacio'), ' y repite: ', b('Seleccionar variable › Transacción'), ', toca la burbuja nueva y elige ', b('Comercio'), '.'],
      tip: 'Tiene que quedar exactamente como en el dibujo.',
      m: () => phone(trig(true),
        card(h('div', { class: 'ps-sentence' }, h('span', { class: 'ps-app cal' }, '21'), anadir(), hot(h('span', { class: 'ps-field' }, 'Pago Ritmo - ', pill('Importe'), ' - ', pill('Comercio'))), ' desde ', h('span', { class: 'ps-field soft' }, 'Mañana a las 12:00'), ' …'))),
    },
    {
      t: 'La fecha: ahora',
      p: ['Toca ', b('Mañana a las 12:00'), ', luego ', b('Seleccionar variable'), ' (o desliza la barra) y elige ', b('Fecha actual'), '. Haz lo mismo con ', b('Mañana a las 13:00'), '.'],
      tip: 'Si lo dejas en «Mañana», el gasto se apuntaría con la fecha de mañana.',
      m: () => phone(trig(true),
        card(h('div', { class: 'ps-sentence' }, h('span', { class: 'ps-app cal' }, '21'), anadir(), h('span', { class: 'ps-field' }, 'Pago Ritmo - ', pill('Importe'), ' - ', pill('Comercio')), ' desde ', hot(pill('Fecha actual', '▦')), ' hasta ', hot(pill('Fecha actual', '▦')), ' ', circ('›'))),
        h('div', { class: 'ps-kbbar' }, h('span', null, 'Seleccionar variable'), hot(h('span', null, 'Fecha actual')))),
    },
    {
      t: 'Calendario y sin preguntas',
      p: ['Toca la flechita azul ', b('›'), ' del evento. En ', b('Calendario'), ' elige ', calName(), ' y ', b('apaga «Mostrar la hoja de redacción»'), '.'],
      tip: 'Si esa opción queda encendida, te pedirá confirmar cada pago. «Aviso» déjalo vacío.',
      m: () => phone(card(row('Ubicación', h('span', { class: 'faded' }, 'opcional')), hot(row('Calendario', blue('● tu Gmail'))), row('Todo el día', sw(false)), row('Aviso', blue('Seleccionar')), hot(row('Mostrar la hoja de redacción', h('span', { class: 'ps-sw anim' }, h('span')))))),
    },
    {
      t: 'Guarda y actívalo',
      p: ['Toca la flecha ', b('‹'), ' de arriba a la izquierda para guardar. ', b('No pulses ▶'), ' (lo probaría sin un pago de verdad). Vuelve a Ritmo y toca el botón de abajo.'],
      tip: 'Luego paga algo con Apple Pay, abre Ritmo y míralo en Gastos.',
      last: true,
      m: () => phone(nav('Nuevo evento', { left: hot(circ('‹')) }), trig(true),
        card(h('div', { class: 'ps-sentence faded' }, h('span', { class: 'ps-app cal' }, '21'), 'Añadir Pago Ritmo - ', pill('Importe'), ' - ', pill('Comercio'), ' …')),
        h('div', { class: 'ps-fill' }), h('div', { class: 'ps-tools' }, ...['↶', '↷', 'ⓘ', '⇪'].map((t) => h('span', null, t)), h('span', { class: 'ps-no' }, '▶'))),
    },
  ];
}

/** Abre la guía. onActivate() se llama desde el último paso. */
export function openPaySteps({ calName, onActivate, activated } = {}) {
  const list = steps(calName || (() => b('tu calendario de Google')));
  let i = Math.min(Math.max(0, +localStorage.getItem(KEY) || 0), list.length - 1);
  const stage = h('div', { class: 'ps-stage' });
  const bar = h('div', { class: 'ps-progress' }, ...list.map(() => h('i')));
  const count = h('div', { class: 'ps-count num' });
  const resume = i > 0 ? h('button', { class: 'ps-resume', onclick: () => { resume.remove(); i = 0; haptic(6); render(-1); } }, 'Empezar de 0') : null;
  const back = h('button', { class: 'btn btn-secondary ps-back', 'aria-label': 'Paso anterior', onclick: () => go(i - 1) }, icon('left'));
  const next = h('button', { class: 'btn btn-primary ps-next', onclick: () => (list[i].last ? finish() : go(i + 1)) });

  function render(dir = 0) {
    const s = list[i];
    localStorage.setItem(KEY, String(i));
    [...bar.children].forEach((el, k) => el.classList.toggle('on', k <= i));
    count.textContent = `Paso ${i + 1} de ${list.length}`;
    const copy = s.copy ? h('button', { class: 'chip ps-copy', onclick: async () => {
      try { await navigator.clipboard.writeText(TITLE); haptic(10); toast('Copiado: «Pago Ritmo - »', { ico: 'check' }); } catch (e) { toast('Escríbelo tal cual: Pago Ritmo -'); }
    } }, icon('copy'), 'Copiar «Pago Ritmo -»') : null;
    const page = h('div', { class: `ps-page ${dir > 0 ? 'in-r' : dir < 0 ? 'in-l' : ''}` },
      s.m(),
      h('div', { class: 'ps-t' }, s.t),
      h('p', { class: 'ps-p' }, ...s.p),
      copy,
      s.tip ? h('div', { class: 'ps-tip' }, icon('sparkle'), h('span', null, s.tip)) : null);
    fill(stage, page);
    back.disabled = i === 0;
    next.textContent = s.last ? (activated ? 'Hecho' : 'Ya lo he creado: activar') : 'Siguiente';
    sheet.body.scrollTop = 0;
  }
  function go(n) {
    if (n < 0 || n >= list.length || n === i) return;
    const dir = n > i ? 1 : -1; i = n; haptic(6); render(dir);
  }
  function finish() { localStorage.removeItem(KEY); sheet.close(); onActivate && onActivate(); }

  // Deslizar a los lados para cambiar de paso
  let x0 = null, y0 = 0;
  stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? i + 1 : i - 1);
  });

  const sheet = openSheet({ title: 'Paso a paso', body: h('div', { class: 'ps' }, h('div', { class: 'ps-top' }, bar, h('div', { class: 'ps-meta' }, count, resume)), stage),
    foot: [h('div', { class: 'ps-foot' }, back, next)] });
  sheet.el.classList.add('sheet-tall');
  render();
  return sheet;
}
