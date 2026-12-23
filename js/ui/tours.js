// Qué enseña el tutorial en cada sección. Para cambiar un texto o añadir un paso, se toca solo este archivo.
// sel: lo que se ilumina · gesture: el dedito (tap, swipe-left, swipe-x, hold) · sin sel = tarjeta centrada.
import { startTour, seen, isTouring } from './tour.js';

const q = (sel) => () => document.querySelector(sel);
const firstSwipeRow = () => document.querySelector('#view .swipe');

export const TOURS = {
  home: {
    steps: [
      { emoji: '👋', title: '¡Bienvenido a Ritmo!', text: 'Te enseño lo básico en un momento. Solo sale esta vez, y en cada sección te explico lo suyo la primera vez que entres.' },
      { sel: '#view .sc-ring', emoji: '🌅', title: 'Tu día de un vistazo', text: 'El anillo se enciende según haces tus tareas. Desliza el dedo por el paisaje y verás lo que tienes a cada hora.', gesture: 'swipe-x', pad: 12 },
      { sel: '#view .card.hero', emoji: '🎯', title: 'Tu día de un vistazo', text: 'El anillo se llena según haces tus tareas de hoy. Tócalo para verlas.', gesture: 'tap' },
      { sel: '#view .rit-card', emoji: '🎙️', title: 'Este es Rit, tu asistente', text: 'Tócalo y dile, por ejemplo: «Dentista el jueves a las 5». Él lo apunta en el calendario o en tus tareas.', gesture: 'tap' },
      { sel: '#view .streak-pill', emoji: '🔥', title: 'Tu racha', text: 'Sube cada día que abres Ritmo. Tócala para ver tu récord, tus días perfectos y tus logros.', gesture: 'tap', pad: 6 },
      { sel: '#view .home-actions > .icon-btn:nth-last-child(2)', emoji: '🔎', title: 'Buscador', text: 'Encuentra cualquier evento, tarea, gasto o suscripción escribiendo una palabra.', gesture: 'tap', pad: 6 },
      { sel: '#view .home-actions > .icon-btn:last-child', emoji: '⚙️', title: 'Ajustes', text: 'Tu nombre, modo claro u oscuro, Google Calendar, los avisos y las copias de seguridad.', gesture: 'tap', pad: 6 },
      { sel: '#tabbar', emoji: '🧭', title: 'Tus secciones', text: 'Abajo cambias entre Calendario, Tareas, Gastos y Habitación. ¡Ve a verlas!', pad: 0 },
    ],
  },
  calendar: {
    steps: [
      { sel: '#view .cal', emoji: '📅', title: 'Tu mes', text: 'Toca un día para ver lo que tienes. Desliza a los lados para cambiar de mes.', gesture: 'swipe-x' },
      { sel: q('#view .banner:not(.series-link)'), emoji: '🔗', title: 'Conecta Google Calendar', text: 'Así ves aquí tus eventos de siempre y lo que apuntes llega a tu calendario.', gesture: 'tap' },
      { sel: '#fabs .fab:not(.round)', emoji: '➕', title: 'Nuevo evento', text: 'Ponle nombre, día y hora. Con Google Calendar, elige también cuándo te avisa.', gesture: 'tap', pad: 6 },
      { sel: '#fabs .fab.round', emoji: '🎙️', title: 'O díctalo', text: 'Tócalo y di: «Cena con Laura el sábado a las 9». Rit lo entiende y tú solo confirmas.', gesture: 'tap', pad: 6 },
      { sel: '#view .series-link', emoji: '🧹', title: 'Borrar eventos de golpe', text: 'Elige días o un mes entero y vacíalos. Siempre te enseña qué se va a borrar antes.' },
    ],
  },
  tasks: {
    steps: [
      { sel: '#view .segmented', emoji: '🗂️', title: 'Hoy, Próximas y Rutinas', text: 'Rutinas son las que se repiten: cada día, todos los lunes, entre semana…', pad: 4 },
      { sel: q('#view .check-hit'), emoji: '✅', title: '¿Hecha? Toca el círculo', text: 'Se tacha y el anillo de Inicio avanza. Si te equivocas, vuelve a tocarlo.', gesture: 'tap', pad: 2 },
      { sel: firstSwipeRow, emoji: '👈', title: 'Toca para cambiar, desliza para borrar', text: 'Toca una tarea para editarla. Deslízala a la izquierda para borrarla (puedes deshacerlo).', gesture: 'swipe-left', pad: 2 },
      { sel: '#fabs .fab:not(.round)', emoji: '➕', title: 'Nueva tarea', text: 'Escríbela y elige si es para hoy, otro día o si se repite.', gesture: 'tap', pad: 6 },
      { sel: '#fabs .dictate-fab', emoji: '🎙️', title: 'O díctala', text: 'Di: «Sacar la basura los lunes y jueves» y se crea con su repetición.', gesture: 'tap', pad: 6 },
    ],
  },
  money: {
    steps: [
      { sel: '#view .segmented', emoji: '💳', title: 'Gastos y suscripciones', text: 'Gastos: lo que pagas en el día a día. Suscripciones: lo que se cobra cada mes o año, con aviso antes del cobro.', pad: 4 },
      { sel: '#view .money-hero', emoji: '💶', title: 'Lo que llevas este mes', text: 'El total y en qué se te va, por categorías.' },
      { sel: '#view .month-switch', emoji: '📆', title: 'Otros meses', text: 'Con las flechas ves cuánto gastaste en meses anteriores.', pad: 4 },
      { sel: '#fabs .fab', emoji: '➕', title: 'Apunta un gasto', text: 'En segundos: cantidad, categoría y listo.', gesture: 'tap', pad: 6 },
    ],
  },
  room: {
    steps: [
      { sel: '#view .segmented', emoji: '🛏️', title: 'Plan, Compras y Fotos', text: 'Plan: los pasos para dejarla como quieres. Compras: lo que falta, con su presupuesto. Fotos: el antes y el después.', pad: 4 },
      { sel: '#view .kids-pill', emoji: '🧸', title: 'Modo niños', text: 'Misiones con estrellas para que los peques ordenen su cuarto y ayuden en casa. Tú pones el premio.', gesture: 'tap', pad: 6 },
      { sel: q('#fabs .fab:not(.round)'), emoji: '➕', title: 'Añade lo que quieras', text: 'Un paso del plan, una compra o una foto, según donde estés.', gesture: 'tap', pad: 6 },
    ],
  },
  sleep: {
    when: () => !!document.querySelector('#view .sleep-hero'),
    steps: [
      { sel: '#view .sleep-hero', emoji: '🌙', title: 'La salud de tu sueño', text: 'Una nota de 0 a 100 con lo que duermes, lo regular que eres y cómo te levantas.', pad: 4 },
      { sel: q('#view .sleep-quick, #view .sleep-today'), emoji: '😄', title: 'Cada mañana, un toque', text: 'Toca la carita de cómo te has levantado y queda apuntado con tu horario. «Ajustar» si dormiste otras horas.', gesture: 'tap', pad: 4 },
      { sel: '#view .sleep-chart', emoji: '📊', title: 'Tu semana', text: 'Cada barra es una noche. La franja rayada es lo que te toca dormir. Toca una barra para cambiarla.', pad: 4 },
      { sel: q('#view .sleep-tips'), emoji: '🧠', title: 'Consejos para ti', text: 'Cambian según tus datos: lo más importante, arriba.', pad: 4 },
    ],
  },
  // Modo niños: solo cuando ya hay un perfil (la bienvenida se explica sola). Habla al niño y a sus padres.
  kids: {
    when: () => !!document.querySelector('#view .kid-hero'),
    steps: [
      { emoji: '🎉', title: '¡Tu espacio de misiones!', text: 'Haz misiones, gana estrellas ⭐ y consigue tu premio. Te enseño dónde está todo.' },
      { sel: '#view .kid-avatar-btn', emoji: '😺', title: 'Tu avatar', text: 'Tócalo para cambiarlo. Con más estrellas se desbloquean avatares nuevos.', gesture: 'tap', pad: 4 },
      { sel: '#view .chispa', emoji: '✨', title: 'Esta es Chispa', text: 'Tu ayudante. Tócala y te dirá cosas. ¡Salta de alegría cuando acabas misiones!', gesture: 'tap', pad: 4 },
      { sel: '#view .streak-card', emoji: '🔥', title: 'Tu racha', text: 'Haz la mayoría de tus misiones cada día y tu llama crece. ¡Con más días seguidos ganas estrellas, escudos y avatares secretos!', pad: 4 },
      { sel: '#view .prize-card', emoji: '🎁', title: 'Tu premio', text: 'La barra se llena con tus estrellas. ¡Cuando llegues, es tuyo!', pad: 4 },
      { sel: '#view .kids .segmented', emoji: '🏠', title: 'Mi cuarto y Ayudar en casa', text: 'Dos tipos de misiones. Las del cuarto empiezan de nuevo cada día.', pad: 4 },
      { sel: q('#view .mission:not(.is-done)'), emoji: '✅', title: '¿Hecha? ¡Tócala!', text: 'Cuando acabes una misión, tócala y ganas sus estrellas.', gesture: 'tap', pad: 4 },
      { sel: '#view .kids-top .hold-btn:last-child', emoji: '🔒', title: 'Para papá o mamá: Padres', text: 'Aquí se añaden, quitan o renombran misiones, se elige el premio y se hacen las fotos del cuarto. Pide el código de padres.', gesture: 'tap', pad: 4 },
      { sel: '#view .kids-top .hold-btn:first-child', emoji: '🚪', title: 'Salir', text: 'Para volver a Ritmo. También pide el código de padres.', gesture: 'tap', pad: 4 },
    ],
  },
  // Dentro de «Padres» (se lanza al abrir la hoja)
  parents: {
    steps: [
      { sel: '.sheet.open .parent-kid', emoji: '👤', title: 'Su perfil', text: 'Toca para cambiarle el nombre o el avatar.', gesture: 'tap', pad: 4 },
      { sel: '.sheet.open .parent-card', emoji: '🎁', title: 'El premio', text: 'Escribe qué gana y cuántas estrellas necesita. Cuando lo consiga, lo canjeas aquí.', pad: 4 },
      { sel: '.sheet.open .parent-photos', emoji: '📸', title: 'Fotos del cuarto', text: 'Una foto antes y otra después. Cada lunes pasan a su álbum para ver cómo mejora.', pad: 4 },
      { sel: q('.sheet.open .parents .list .row:not(.add-row)'), emoji: '✏️', title: 'Cambiar o quitar una misión', text: 'Tócala para renombrarla, cambiar sus estrellas, su zona o borrarla.', gesture: 'tap', pad: 2 },
      { sel: '.sheet.open .parents .add-row', emoji: '➕', title: 'Añadir misiones', text: 'Elige una de las ideas o escribe la tuya, con su emoji y sus estrellas.', gesture: 'tap', pad: 2 },
    ],
  },
};

let timer = 0;
/** Lanza el tutorial de una sección si aún no se ha visto, cuando la pantalla está tranquila (sin hojas abiertas). */
export function scheduleTour(id, { delay = 700, isCurrent = () => true, inSheet = false } = {}) {
  const t = TOURS[id];
  if (!t || seen(id) || isTouring()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!isCurrent() || seen(id) || isTouring()) return;
    if (!inSheet && document.querySelector('.sheet.open, .viewer')) return;
    if (t.when && !t.when()) return;
    startTour(id, t.steps);
  }, delay);
}
export const cancelScheduledTour = () => clearTimeout(timer);
