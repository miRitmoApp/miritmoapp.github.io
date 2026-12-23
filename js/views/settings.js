// Ajustes: nombre, tema, Google Calendar, avisos, categorías y copias de seguridad.
import { h, haptic, uid, fill } from '../core/dom.js';
import { t, LANGS, lang, locale, setLang } from '../core/i18n.js';
import { get, update, exportData, importData, resetAll } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { segmented, switchEl } from '../ui/widgets.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast, hideToast } from '../ui/toast.js';
import * as G from '../services/google.js';
import * as Events from '../domain/events.js';
import * as TaskCalendar from '../domain/task-calendar.js';
import { syncSubToCalendar } from './money.js';
import { isIOS, isAndroid, isInstalled, isInAppBrowser, browserName, phoneName } from '../core/device.js';
import { resetTours } from '../ui/tour.js';
import { scheduleTour } from '../ui/tours.js';
import * as Backup from '../services/backup.js';
import { exportWithPhotos, importWithPhotos } from '../services/backup.js';
import { openNews } from './news.js';
import { relDay, hhmm, midText } from '../core/dates.js';

import { openHomeEditor } from './home-edit.js';
import * as Reminders from '../domain/reminders.js';
import { openReminders } from '../ui/reminders.js';
import { mailLinks, gmailLink } from '../ui/mail.js';

export const VERSION = '2.10.0';

export function openSettings(focus) {
  const body = h('div', { class: 'settings' });
  const s = openSheet({ title: 'Ajustes', body });
  const draw = () => fill(body, 
    group('Tú', [row({ title: 'Tu nombre', end: h('input', { class: 'inline-input', placeholder: 'Para saludarte', value: get().settings.name, onchange: (e) => update((st) => (st.settings.name = e.target.value.trim())) }) })]),
    group('Apariencia', [h('div', { style: { padding: '12px 12px 0' } }, segmented([{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }], get().settings.theme, (v) => update((st) => (st.settings.theme = v))))]),
    group('Idioma', [row({ ico: 'globe', title: 'Idioma de la app', end: h('span', { class: 'row-end' }, h('span', { 'data-no-i18n': '' }, LANGS.find((x) => x.id === lang()).name), icon('right')), onClick: () => openLanguages() })]),
    group('Inicio', [row({ ico: 'home', title: 'Personalizar Inicio', sub: 'Elige qué tarjetas ves y en qué orden', onClick: () => openHomeEditor() })]),
    googleGroup(draw),
    group('Avisos de cobro', [h('div', { style: { padding: '12px' } },
      h('div', { class: 'small muted', style: { margin: '0 4px 10px' } }, '¿Cuántos días antes quieres que te avise?'),
      segmented([1, 2, 3, 7].map((n) => ({ value: n, label: n === 1 ? '1 día' : `${n} días` })), get().settings.remindDays, (v) => { update((st) => (st.settings.remindDays = v)); if (Events.googleOn() && get().settings.subsToCalendar) syncAll(true); }))]),
    group('Notificaciones', [row({ ico: 'bell', title: 'Configurar notificaciones', sub: '¿Te llegan avisos repetidos? Arréglalo en 4 pasos', onClick: () => openNotifHelp() })]),
    group('Atajos', [row({ ico: 'mic', title: 'Abrir a Rit con la voz', sub: isAndroid ? 'Accesos rápidos desde el icono de Ritmo' : 'Con Siri y un atajo de tu iPhone', onClick: () => openShortcutsHelp() })]),
    group('Ayuda', [row({ ico: 'user', title: 'Información del teléfono', sub: 'Si algo falla, escríbenos', onClick: () => openDeviceInfo() }), row({ ico: 'gift', title: 'Novedades', sub: `Lo nuevo de la versión ${VERSION} y anteriores`, onClick: () => openNews({ all: true }) }), row({ ico: 'sparkle', title: 'Ver el tutorial otra vez', sub: 'Vuelve a salir la guía en cada sección', onClick: () => {
      resetTours(); s.close(); haptic(10);
      let v = 'home'; try { v = sessionStorage.getItem('ritmo:view') || 'home'; } catch (e) {}
      scheduleTour(v, { delay: 450 });
    } })]),
    group('Gastos', [row({ ico: 'card', title: 'Categorías', end: h('span', { class: 'row-end' }, String(get().categories.length), icon('right')), onClick: () => openCategories() })]),
    backupGroup(draw),
    group('Copia en un archivo', [
      row({ ico: 'download', title: 'Hacer copia en un archivo', sub: 'Todo en un archivo, también las fotos', onClick: () => doExport() }),
      row({ ico: 'upload', title: 'Restaurar desde un archivo', sub: 'Recupera tus datos desde una copia', onClick: () => doImport() }),
      row({ ico: 'trash', title: h('span', { style: { color: 'var(--danger)' } }, 'Borrar todos los datos'), onClick: () => doReset(s) }),
    ]),
    installHint(),
    h('div', { class: 'settings-foot' }, logoMark(), h('div', { class: 'h3' }, 'Ritmo'), h('div', { class: 'small faint' }, `Versión ${VERSION} · Tus datos se guardan en este teléfono${Backup.driveOn() ? ' y en tu Google Drive' : ''}`), h('div', { class: 'small faint' }, '© 2026 Ritmo. Todos los derechos reservados.')));
  draw();
  if (focus === 'google') setTimeout(() => { const g = body.querySelector('[data-group="google"]'); g && g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 450);
}

/** Elegir idioma. Cada idioma sale con su nombre en ese idioma, para que cualquiera encuentre el suyo. */
function openLanguages() {
  const current = lang();
  const s = openSheet({ title: 'Idioma', body: h('div', { class: 'lang-list' },
    h('div', { class: 'list' }, ...LANGS.map((l) => h('button', {
      class: 'row tappable', style: { width: '100%', textAlign: 'left' }, 'aria-pressed': String(l.id === current), 'data-no-i18n': '',
      onclick: () => {
        haptic(10);
        if (l.id === current) return s.close();
        update((st) => (st.settings.lang = l.id), { silent: true });
        setLang(l.id);
        document.body.classList.add('lang-switching');
        setTimeout(() => location.reload(), 380);
      },
    }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, l.name)),
    h('span', { class: 'row-end lang-check' }, l.id === current ? icon('check') : null)))),
    h('div', { class: 'small faint', style: { margin: '12px 6px 0' } }, 'Toda la app cambia al idioma que elijas, también el dictado por voz.')) });
}

function group(title, children, attrs = {}) {
  return h('section', { class: 'set-group', ...attrs }, h('div', { class: 'section-title' }, title), h('div', { class: 'list' }, ...children));
}
function row({ ico, title, sub, end, onClick }) {
  return h(onClick ? 'button' : 'div', { class: `row ${onClick ? 'tappable' : ''}`, style: { width: '100%', textAlign: 'left' }, onclick: onClick },
    ico ? h('div', { class: 'row-ico' }, icon(ico)) : null,
    h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, title), sub ? h('div', { class: 'row-sub' }, sub) : null),
    end || (onClick ? h('span', { class: 'row-end' }, icon('right')) : null));
}

function googleGroup(redraw) {
  const st = get().settings;
  if (!G.isConfigured()) {
    const input = h('input', { class: 'input', placeholder: 'xxxxxxxx.apps.googleusercontent.com', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    return group('Google Calendar', [h('div', { style: { padding: '16px' } },
      h('p', { class: 'caption', style: { marginBottom: '12px' } }, 'Para ver y crear eventos en tu Google Calendar, Ritmo necesita un permiso de Google (gratis). Se configura una sola vez.'),
      h('details', { class: 'howto' }, h('summary', null, 'Cómo conseguirlo (5 minutos)'),
        h('ol', null,
          h('li', null, 'Entra en console.cloud.google.com con tu cuenta de Google y crea un proyecto llamado «Ritmo».'),
          h('li', null, 'Busca «Google Calendar API» y pulsa Habilitar.'),
          h('li', null, 'Ve a «Pantalla de consentimiento de OAuth»: tipo Externo, pon tu correo y añádete como usuario de prueba.'),
          h('li', null, `Ve a Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web. En «Orígenes autorizados de JavaScript» pon: ${location.origin}`),
          h('li', null, 'Copia el «ID de cliente» y pégalo aquí abajo.'))),
      input,
      h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '10px' }, onclick: () => {
        const v = input.value.trim();
        if (!/\.apps\.googleusercontent\.com$/.test(v)) { toast('Ese ID no parece correcto'); return; }
        update((x) => (x.settings.googleClientId = v)); redraw(); toast('Guardado. Ahora conecta tu cuenta', { ico: 'check' });
      } }, 'Guardar ID'))], { 'data-group': 'google' });
  }
  if (!G.wasConnected()) {
    return group('Calendario', [
      h('div', { style: { padding: '16px' } },
        h('button', { class: 'btn btn-primary btn-block', onclick: async () => {
          try { await G.connect(); haptic(12); toast('Google Calendar conectado', { ico: 'check' }); Events.clearCache(); const n = new Date(); Events.refreshMonth(n.getFullYear(), n.getMonth()); redraw(); }
          catch (e) { toast(e.message); }
        } }, icon('google'), h('span', null, 'Conectar con Google'))),
      h('p', { class: 'small faint', style: { padding: '0 16px 14px' } }, 'Se abrirá Google para que elijas tu cuenta. Como la app es personal, Google te avisará de que «no está verificada»: pulsa «Continuar».'),
      phoneCalRow(redraw),
    ], { 'data-group': 'google' });
  }
  const calName = h('span', { class: 'row-end' }, get().settings.calendarId === 'primary' ? 'Principal' : '…', icon('right'));
  return group('Calendario', [
    row({ ico: 'google', title: 'Google Calendar conectado', sub: 'Tus eventos se ven y se crean en Google' }),
    row({ ico: 'calendar', title: 'Calendario', end: calName, onClick: () => pickCalendar(redraw) }),
    row({ ico: 'bell', title: 'Avisos de tus eventos', sub: Reminders.summary(Reminders.defaults()), onClick: () => openReminders({
      title: 'Avisos de tus eventos', text: 'Los eventos nuevos llevarán estos avisos, también los que le dictes a Rit. Después puedes cambiarlos en cada evento.',
      list: Reminders.defaults(), always: false, onDone: (l) => { Reminders.setDefaults(l); haptic(12); toast('Guardado', { ico: 'check' }); redraw(); } }) }),
    row({ ico: 'bell', title: 'Avisos de los de todo el día', sub: Reminders.summaryDay(Reminders.defaults(true)), onClick: () => openReminders({
      title: 'Avisos de los de todo el día', text: 'Para cumpleaños, viajes y todo lo que no tiene hora. Después puedes cambiarlos en cada evento.',
      list: Reminders.defaults(true), allDay: true, always: false, onDone: (l) => { Reminders.setDefaults(l, true); haptic(12); toast('Guardado', { ico: 'check' }); redraw(); } }) }),
    phoneCalRow(redraw),
    row({ ico: 'tasks', title: 'Tareas en el calendario', sub: 'Las que tienen día salen también en Google Calendar', end: switchEl(st.tasksToCalendar !== false, (v) => { update((x) => (x.settings.tasksToCalendar = v)); toast(v ? 'Tus tareas saldrán en Google Calendar' : 'Tareas quitadas de Google Calendar', { ico: 'check' }); }) }),
    row({ ico: 'bell', title: 'Cobros en el calendario', sub: 'Aviso de Google antes de cada cobro', end: switchEl(st.subsToCalendar, (v) => { update((x) => (x.settings.subsToCalendar = v), { silent: true }); syncAll(v); toast(v ? 'Avisos creados en Google' : 'Avisos quitados de Google', { ico: 'check' }); }) }),
    row({ title: h('span', { style: { color: 'var(--danger)' } }, 'Desconectar'), onClick: async () => {
      if (!(await confirmSheet({ title: '¿Desconectar Google?', message: 'Tus eventos de Google seguirán en Google. Ritmo dejará de mostrarlos.', confirmLabel: 'Desconectar' }))) return;
      G.disconnect(); TaskCalendar.forget(); Events.clearCache(); redraw(); toast('Google desconectado');
    } }),
  ], { 'data-group': 'google' });
}

const phoneCalRow = (redraw) => row({ ico: 'calendar', title: 'Verlo en el calendario del teléfono', sub: 'Que tus eventos salgan también en la app Calendario', onClick: () => openPhoneCalendar(redraw) });

/* Cómo hacer que Ritmo y el calendario propio del teléfono muestren lo mismo.
   Una web no puede leer el calendario del teléfono, pero los dos pueden usar la misma cuenta de Google. */
function openPhoneCalendar(redraw) {
  const step = (n, ...t) => h('li', { class: 'nh-step' }, h('span', { class: 'nh-n num' }, String(n)), h('div', { class: 'nh-main' }, h('div', { class: 'nh-text' }, ...t)));
  const b = (t) => h('b', null, t);
  const on = G.wasConnected();
  let sh;
  const connect = h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '10px' }, onclick: async () => {
    try { await G.connect(); haptic(12); toast('Google Calendar conectado', { ico: 'check' }); Events.clearCache(); const n = new Date(); Events.refreshMonth(n.getFullYear(), n.getMonth()); sh.close(); redraw && redraw(); openPhoneCalendar(redraw); }
    catch (e) { toast(e.message); }
  } }, icon('google'), h('span', null, 'Conectar con Google'));
  const first = on
    ? step(1, b('Ritmo ya está conectado a Google. '), 'Hecho ✓')
    : step(1, 'Conecta Ritmo con tu cuenta de Google. Usa ', b('la misma cuenta que tiene el teléfono'), '.', connect);
  const steps = isIOS ? [
    first,
    step(2, 'Abre ', b('Ajustes'), ' del teléfono › ', b('Apps'), ' › ', b('Calendario'), ' › ', b('Cuentas de calendario'), '. Si tu cuenta de Google no está, toca ', b('Añadir cuenta › Google'), ' y entra con ella.'),
    step(3, 'Dentro de tu cuenta de Google, deja activado ', b('Calendarios'), '.'),
    step(4, 'Abre la app ', b('Calendario'), ', toca ', b('Calendarios'), ' abajo y marca los de tu cuenta de Google.'),
  ] : [
    first,
    step(2, 'Abre ', b('Ajustes'), ' del teléfono › ', b('Cuentas'), ' (o ', b('Cuentas y sincronización'), ') › ', b('Google'), ' › tu cuenta, y activa ', b('Calendario'), '.'),
    step(3, 'Abre la app ', b('Calendario'), ' del teléfono. En su menú (☰ o ⋮) busca ', b('Calendarios'), ' o ', b('Cuentas'), ' y marca tu cuenta de Google.'),
  ];
  sh = openSheet({ title: 'Calendario del teléfono', body: [
    h('p', { class: 'small muted', style: { margin: '0 4px 6px' } }, 'Ritmo y el calendario del teléfono se entienden a través de tu cuenta de Google. Haz esto una vez y lo que apuntes en uno saldrá en el otro.'),
    h('ol', { class: 'nh-steps' }, ...steps),
    h('div', { class: 'nh-done' }, icon('check'), h('span', null, on ? 'Listo: lo que crees en Ritmo irá a Google y aparecerá en el calendario del teléfono (y al revés) en unos segundos.' : 'Cuando acabes, lo que crees en Ritmo aparecerá en el calendario del teléfono, y al revés.')),
    h('p', { class: 'small faint', style: { margin: '14px 4px 0' } }, isIOS ? 'Si usas el calendario de iCloud en vez del de Google, crea tus eventos en Ritmo: se guardan en Google y los verás en la app Calendario junto a los de iCloud.' : 'Si tu teléfono guarda los eventos «en el teléfono» o en una cuenta de Samsung/Xiaomi en vez de Google, esos no se pueden ver desde Ritmo. Crea los nuevos en Ritmo y saldrán en los dos sitios.'),
  ] });
}

async function pickCalendar(redraw) {
  try {
    const cals = await G.listCalendars({ interactive: true });
    const s = openSheet({ title: 'Calendario', body: h('div', { class: 'list' }, ...cals.map((c) => {
      const sel = get().settings.calendarId === c.id || (c.primary && get().settings.calendarId === 'primary');
      return h('button', { class: 'row tappable', style: { width: '100%', textAlign: 'left' }, onclick: () => { update((x) => (x.settings.calendarId = c.primary ? 'primary' : c.id)); Events.clearCache(); const n = new Date(); Events.refreshMonth(n.getFullYear(), n.getMonth()); s.close(); redraw(); } },
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, c.name), c.primary ? h('div', { class: 'row-sub' }, 'Principal') : null), sel ? icon('check') : null);
    })) });
  } catch (e) { toast(e.message); }
}

function openCategories() {
  const body = h('div');
  const s = openSheet({ title: 'Categorías', body });
  const ICONS = ['food', 'transport', 'fun', 'bag', 'house', 'health', 'gift', 'book', 'lamp', 'card', 'user', 'sparkle', 'dots'];
  const draw = () => fill(body, 
    h('div', { class: 'list' }, ...get().categories.map((c) => h('button', { class: 'row tappable', style: { width: '100%', textAlign: 'left' }, onclick: () => edit(c) },
      h('div', { class: 'row-ico' }, icon(c.icon)), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, c.name)), h('span', { class: 'row-end' }, icon('right'))))),
    h('button', { class: 'btn btn-secondary btn-block', style: { marginTop: '12px' }, onclick: () => edit(null) }, icon('plus'), h('span', null, 'Nueva categoría')));
  draw();
  function edit(c) {
    const st = { name: c ? c.name : '', icon: c ? c.icon : 'sparkle' };
    const name = h('input', { class: 'input input-xl', placeholder: 'Nombre', value: st.name, oninput: (e) => (st.name = e.target.value) });
    const grid = h('div', { class: 'icon-grid' }, ...ICONS.map((i) => h('button', { class: 'cat', 'aria-pressed': String(st.icon === i), 'aria-label': i, onclick: (e) => { st.icon = i; grid.querySelectorAll('.cat').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); } }, h('span', { class: 'cat-ico' }, icon(i)))));
    const foot = [h('button', { class: 'btn btn-primary btn-block', onclick: () => {
      if (!st.name.trim()) return toast('Ponle un nombre');
      update((x) => { if (c) Object.assign(x.categories.find((y) => y.id === c.id), { name: st.name.trim(), icon: st.icon }); else x.categories.push({ id: uid(), name: st.name.trim(), icon: st.icon }); });
      e2.close(); draw();
    } }, 'Guardar')];
    if (c) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: async () => {
      const used = get().expenses.filter((e) => e.categoryId === c.id).length;
      if (get().categories.length <= 1) return toast('Necesitas al menos una categoría');
      if (!(await confirmSheet({ title: `¿Borrar «${c.name}»?`, message: used ? `${used} gastos pasarán a «${get().categories.find((x) => x.id !== c.id).name}».` : '' }))) return;
      update((x) => { x.categories = x.categories.filter((y) => y.id !== c.id); const fallback = x.categories[0].id; x.expenses.forEach((e) => { if (e.categoryId === c.id) e.categoryId = fallback; }); });
      e2.close(); draw();
    } }, 'Borrar categoría'));
    const e2 = openSheet({ title: c ? 'Editar categoría' : 'Nueva categoría', body: [h('div', { style: { marginBottom: '20px' } }, name), h('div', { class: 'field-label' }, 'Icono'), grid], foot });
  }
}

export async function doExport() {
  toast('Preparando la copia…', { duration: 6000 });
  const json = await exportWithPhotos();
  const name = `ritmo-copia-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: t('Copia de Ritmo') }); Backup.markFileBackup(); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(file), download: name }); document.body.append(a); a.click(); a.remove();
  Backup.markFileBackup();
  toast('Copia descargada', { ico: 'check' });
}

function doImport() {
  const input = h('input', { type: 'file', accept: 'application/json,.json', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (!(await confirmSheet({ title: '¿Restaurar esta copia?', message: 'Se sustituirán los datos actuales por los del archivo.', confirmLabel: 'Restaurar', danger: false }))) return;
    try { await importWithPhotos(await f.text()); toast('Datos restaurados', { ico: 'check' }); } catch (err) { toast(err.message || 'Archivo no válido'); }
  } });
  input.click();
}

async function doReset(s) {
  if (!(await confirmSheet({ title: '¿Borrar todos los datos?', message: 'Tareas, gastos, suscripciones e ideas. Esto no se puede deshacer. Las fotos también se borrarán.', confirmLabel: 'Borrar todo' }))) return;
  const { deleteBlob } = await import('../core/db.js');
  [...get().room.photos, ...get().kids.photos].forEach((p) => deleteBlob(p.id));
  resetAll(); s.close(); toast('Todo borrado');
}

/* Mini tutorial: los avisos de un evento llegan dos veces si el teléfono tiene a la vez
   la app de Google Calendar y su propio calendario con la cuenta de Google.
   Los pasos cambian entre iPhone y Android. */
function openNotifHelp() {
  let pick = 'iphone';
  const body = h('div', { class: 'notif-help' });
  const step = (n, text, extra) => h('li', { class: 'nh-step' }, h('span', { class: 'nh-n num' }, String(n)), h('div', { class: 'nh-main' }, h('div', { class: 'nh-text' }, ...text), extra || null));
  const b = (t) => h('b', null, t);
  const mock = (app, emoji) => h('div', { class: 'nh-mock', 'aria-hidden': 'true' },
    h('div', { class: 'nh-mock-row' }, h('span', { class: 'nh-mock-app' }, emoji), h('span', { class: 'nh-mock-t' }, app), icon('right')),
    h('div', { class: 'nh-mock-row' }, h('span', { class: 'nh-mock-t' }, 'Permitir notificaciones'), h('span', { class: 'nh-mock-switch' }, h('span'))));
  const draw = () => {
    const iphone = pick === 'iphone';
    const app = iphone ? 'Google Calendar' : 'Calendario';
    fill(body,
      h('div', { class: 'nh-hero' },
        h('div', { class: 'nh-bells', 'aria-hidden': 'true' }, h('span', null, '🔔'), h('span', null, '🔔')),
        h('div', { class: 'nh-hero-t' }, '¿Te avisa dos veces?'),
        h('p', { class: 'nh-hero-s' }, 'Pasa cuando tienes la app de Google Calendar y además el calendario de tu teléfono con tu cuenta de Google. Es el mismo evento, pero te avisan las dos apps.')),
      h('div', { class: 'field-label', style: { margin: '0 4px 8px' } }, '¿Qué app quieres que te avise?'),
      segmented([{ value: 'iphone', label: 'Calendario del teléfono' }, { value: 'google', label: 'Google Calendar' }], pick, (v) => { pick = v; haptic(); draw(); }),
      h('ol', { class: 'nh-steps' },
        ...(isAndroid ? [
          step(1, ['Abre ', b('Ajustes'), ' en tu teléfono.']),
          step(2, ['Toca ', b('Aplicaciones'), '.']),
          step(3, ['Busca ', b(app), ' y tócalo.']),
          step(4, ['Toca ', b('Notificaciones'), ' y apaga el interruptor de arriba.'], mock(app, iphone ? '📅' : '🗓️')),
        ] : [
          step(1, ['Abre ', b('Ajustes'), ' en tu teléfono (el engranaje gris).']),
          step(2, ['Toca ', b('Notificaciones'), '.']),
          step(3, ['Baja hasta ', b(app), ' y tócalo.']),
          step(4, ['Desactiva ', b('Permitir notificaciones'), '.'], mock(app, iphone ? '📅' : '🗓️')),
        ])),
      h('div', { class: 'nh-done' }, icon('check'), h('span', null, iphone
        ? 'Listo. Tus eventos se siguen viendo en todas partes, pero solo te avisa el calendario de tu teléfono.'
        : 'Listo. Solo te avisa Google Calendar. Ojo: el calendario de tu teléfono tampoco te avisará de sus otros eventos.')),
      h('p', { class: 'small faint', style: { margin: '14px 4px 0' } }, isAndroid ? 'En muchos Android el calendario del teléfono es el propio Google Calendar. Si solo tienes esa app, no hace falta hacer nada.' : 'Si no tienes instalada la app de Google Calendar, no hace falta hacer nada: ya solo te avisa tu teléfono.'));
  };
  draw();
  openSheet({ title: 'Configurar notificaciones', body });
}

function installHint() {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (standalone) return null;
  return h('section', { class: 'set-group' }, h('div', { class: 'card install' },
    h('div', { class: 'h3', style: { marginBottom: '6px' } }, 'Instálala en tu teléfono'),
    isAndroid ? h('ol', { class: 'caption muted' },
      h('li', null, 'Abre esta página en Chrome.'),
      h('li', null, 'Toca el menú ⋮ (arriba a la derecha).'),
      h('li', null, 'Elige «Instalar aplicación» o «Añadir a pantalla de inicio».'))
      : h('ol', { class: 'caption muted' },
        h('li', null, isIOS ? 'Abre esta página en Safari.' : 'Abre esta página en el navegador de tu teléfono.'),
        h('li', null, 'Toca el botón Compartir (el cuadrado con la flecha).'),
        h('li', null, 'Elige «Añadir a pantalla de inicio».'))));
}

function logoMark() {
  const el = h('div', { class: 'logo-mark' });
  el.innerHTML = '<svg viewBox="0 0 1024 1024" width="56" height="56"><rect width="1024" height="1024" rx="230" fill="currentColor"/><circle cx="512" cy="512" r="250" fill="none" stroke="var(--on-ink)" stroke-opacity=".22" stroke-width="30"/><path d="M512 262 A250 250 0 1 1 262 512" fill="none" stroke="var(--on-ink)" stroke-width="64" stroke-linecap="round"/><circle cx="512" cy="512" r="44" fill="var(--on-ink)"/></svg>';
  return el;
}

/** Sincroniza los avisos de todas las suscripciones, de una en una. */
async function syncAll(enabled) { for (const sub of get().subs) await syncSubToCalendar(sub, enabled); }

/* ---------- Copia automática en Google Drive ---------- */
const recent = (ts) => ['Hoy', 'Ayer'].includes(relDay(new Date(ts)));
/** «hoy a las 10:00», «ayer a las 10:00» o «lunes, 21 dic, 10:00» */
const whenText = (ts) => { const d = new Date(ts), r = relDay(d); return recent(d) ? `${r.toLowerCase()} a las ${hhmm(d)}` : `${midText(r)}, ${hhmm(d)}`; };

function backupGroup(redraw) {
  const on = Backup.driveOn();
  const last = Backup.lastBackupAt();
  const kind = (get().settings.backup || {}).lastKind;
  const sub = on
    ? (last && kind === 'drive' ? `Última copia: ${whenText(last)}` : 'Se guarda sola cada día que cambias algo')
    : 'Tus datos y fotos, cada día en tu Google Drive';
  const rows = [
    row({ ico: 'cloud', title: 'Copia automática', sub, end: switchEl(on, async (v) => {
      if (!v) { Backup.disableDrive(); redraw(); toast('Copia automática desactivada'); return; }
      toast('Conectando con Google Drive…', { duration: 8000 });
      try { await Backup.enableDrive(); haptic(14); toast('Copia hecha. A partir de ahora se guarda sola', { ico: 'check' }); }
      catch (e) { toast(e.message || 'No se pudo activar'); }
      redraw();
    }) }),
  ];
  if (on) rows.push(
    row({ ico: 'sync', title: 'Copiar ahora', onClick: async () => {
      toast('Guardando la copia en Google Drive…', { duration: 10000 });
      try { await Backup.backupToDrive({ interactive: true }); haptic(14); toast('Copia guardada en Google Drive', { ico: 'check' }); redraw(); }
      catch (e) { toast(e.message || 'No se pudo guardar'); }
    } }),
    row({ ico: 'upload', title: 'Restaurar desde Google Drive', sub: 'Elige una de tus últimas 7 copias', onClick: () => pickDriveBackup() }));
  return group('Copia de seguridad', [
    ...rows,
    h('p', { class: 'small faint set-note' }, 'Se guarda en una carpeta oculta de tu Google Drive que solo ve Ritmo. Ritmo no puede ver tus otros archivos.'),
  ], { 'data-group': 'backup' });
}

async function pickDriveBackup() {
  let files;
  try { toast('Buscando tus copias…', { duration: 6000 }); files = await Backup.listDrive({ interactive: true }); hideToast(); }
  catch (e) { toast(e.message || 'No se pudo abrir Google Drive'); return; }
  const mb = (n) => (n > 1048576 ? `${(n / 1048576).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const sh = openSheet({ title: 'Restaurar copia', body: files.length
    ? [h('p', { class: 'small muted', style: { margin: '0 4px 12px' } }, 'Elige una copia. Se cambiarán los datos de este teléfono por los de la copia.'),
       h('div', { class: 'list' }, ...files.map((f) => h('button', { class: 'row tappable', style: { width: '100%', textAlign: 'left' }, onclick: async () => {
         if (!(await confirmSheet({ title: '¿Restaurar esta copia?', message: `${recent(f.at) ? 'Copia de' : 'Copia del'} ${whenText(f.at)}. Lo que tienes ahora en este teléfono se sustituirá.`, confirmLabel: 'Restaurar', danger: false }))) return;
         toast('Restaurando…', { duration: 10000 });
         try { await Backup.restoreFromDrive(f.id); sh.close(); haptic(14); toast('Datos restaurados', { ico: 'check' }); } catch (e) { toast(e.message || 'No se pudo restaurar'); }
       } }, h('div', { class: 'row-ico' }, icon('cloud')), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, whenText(f.at).replace(/^./, (c) => c.toUpperCase())), h('div', { class: 'row-sub' }, mb(f.size))), h('span', { class: 'row-end' }, icon('right')))))]
    : [h('p', { class: 'small muted', style: { margin: '0 4px' } }, 'Aún no hay copias en tu Google Drive.')] });
}

/* ---------- Abrir a Rit con la voz ---------- */
function openShortcutsHelp() {
  const step = (n, ...t) => h('li', { class: 'nh-step' }, h('span', { class: 'nh-n num' }, String(n)), h('div', { class: 'nh-main' }, h('div', { class: 'nh-text' }, ...t)));
  const b = (t) => h('b', null, t);
  const url = `webapp://${location.host}${location.pathname}?abrir=rit`;
  const copy = h('button', { class: 'btn btn-secondary btn-block', style: { marginTop: '4px' }, onclick: async () => {
    try { await navigator.clipboard.writeText(url); haptic(10); toast('Copiado', { ico: 'check' }); } catch (e) { toast('No se pudo copiar'); }
  } }, icon('link'), h('span', null, 'Copiar el enlace del atajo'));
  const body = isAndroid ? [
    h('p', { class: 'small muted', style: { margin: '0 4px 6px' } }, 'Ritmo tiene accesos rápidos en su icono: llegas a Rit, a una tarea nueva o al buscador sin pasar por Inicio.'),
    h('ol', { class: 'nh-steps' },
      step(1, 'Mantén pulsado el icono de ', b('Ritmo'), ' en tu pantalla de inicio.'),
      step(2, 'Elige ', b('Hablar con Rit'), ', ', b('Nueva tarea'), ', ', b('Nuevo gasto'), ' o ', b('Buscar'), '.'),
      step(3, 'Truco: arrastra ', b('Hablar con Rit'), ' a la pantalla de inicio y tendrás a Rit a un toque.')),
  ] : [
    h('p', { class: 'small muted', style: { margin: '0 4px 6px' } }, 'Crea un atajo y dile a Siri «Apunta en Ritmo»: se abre Ritmo con Rit ya escuchando.'),
    h('ol', { class: 'nh-steps' },
      step(1, 'Toca el botón de abajo para copiar el enlace.'),
      step(2, 'Abre la app ', b('Atajos'), ' y toca ', b('+'), '.'),
      step(3, 'Busca la acción ', b('Abrir URL'), ' y pega el enlace.'),
      step(4, 'Arriba, ponle de nombre ', b('Apunta en Ritmo'), ' y toca ', b('OK'), '.'),
      step(5, 'Ya está: di ', b('«Oye Siri, apunta en Ritmo»'), '. También puedes ponerlo en el botón de acción o en la pantalla de inicio.')),
    copy,
    h('p', { class: 'small faint', style: { margin: '14px 4px 0' } }, 'Ritmo tiene que estar instalada en la pantalla de inicio. Si al probarlo se abre Safari en vez de Ritmo, Apple no deja abrir apps web desde Siri en tu versión de iOS.'),
  ];
  openSheet({ title: 'Abrir a Rit con la voz', body });
}

/* Correo de ayuda de Ritmo (en Información del teléfono). Si cambia, cámbialo también en privacy.html y terminos.html. */
const HELP_EMAIL = 'ayuda.miritmoapp@gmail.com';

/* ---------- Información del teléfono (para averiguar fallos, como datos que se borran) ---------- */
async function openDeviceInfo() {
  const st = get().settings;
  let persisted = null, quota = null;
  try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) {}
  try { if (navigator.storage && navigator.storage.estimate) quota = (await navigator.storage.estimate()).quota; } catch (e) {}
  const gb = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1).replace('.', ',')} GB` : `${Math.round(n / 1048576)} MB`);
  const since = st.since ? new Date(st.since) : null;
  const items = [
    ['Versión de Ritmo', VERSION],
    ['Teléfono', await phoneName()],
    ['Navegador', browserName()],
    ['Abierta', isInstalled() ? 'Desde el icono (instalada)' : isInAppBrowser ? 'Dentro de otra app' : 'En el navegador'],
    ['Guardado permanente', persisted == null ? 'No se sabe' : persisted ? 'Sí' : 'No'],
    ['Espacio para Ritmo', quota ? gb(quota) : 'No se sabe'],
    ['Datos guardados desde', since ? `${t(relDay(since, { withDate: true }))}, ${hhmm(since)}` : 'No se sabe'],
    ['Google Calendar', G.wasConnected() ? 'Conectado' : 'Sin conectar'],
    ['Copia automática', Backup.driveOn() ? 'Activada' : 'Desactivada'],
  ];
  // Pistas de por qué se pueden borrar los datos
  const warn = [];
  if (isInAppBrowser) warn.push('Está abierta dentro de otra app. Ahí no se guarda nada: ábrela desde el icono de Ritmo.');
  else if (!isInstalled() && (isIOS || isAndroid)) warn.push('Está abierta en el navegador. Instálala y ábrela siempre desde el icono.');
  if (quota && quota < 400 * 1048576) warn.push('Parece una pestaña de incógnito: al cerrarla se borra todo.');
  if (since && Date.now() - st.since < 10 * 60000 && get().tasks.length + get().kids.list.length === 0) warn.push('Los datos se crearon hace muy poco. Si ya habías usado Ritmo antes, el teléfono los ha borrado.');
  const text = items.map(([k, v]) => `${k}: ${v}`).join('\n');
  openSheet({ title: 'Información del teléfono', body: [
    warn.length ? h('div', { class: 'card info-warn' }, ...warn.map((w) => h('p', null, w))) : h('div', { class: 'nh-done', style: { marginBottom: '14px' } }, icon('check'), h('span', null, 'Todo bien: Ritmo puede guardar tus datos en este teléfono.')),
    h('div', { class: 'list' }, ...items.map(([k, v]) => h('div', { class: 'row' }, h('div', { class: 'row-main' }, h('div', { class: 'row-sub' }, k), h('div', { class: 'row-title wrap' }, v))))),
    h('button', { class: 'btn btn-secondary btn-block', style: { marginTop: '14px' }, onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Copiado', { ico: 'check' }); } catch (e) { toast('Haz una captura de pantalla'); } } }, 'Copiar la información'),
    ...helpContact(items),
  ] });
}

function helpContact(items) {
  if (!HELP_EMAIL) return [];
  const info = items.map(([k, v]) => `${k}: ${v}`).join(' · ');
  const { gmail, other } = mailLinks({ to: HELP_EMAIL, subject: t('Ayuda con Ritmo'), text: [t('Hola, tengo un problema con Ritmo:'), t('(cuéntalo aquí)'), info].join('\n\n') });
  const copy = async () => { try { await navigator.clipboard.writeText(HELP_EMAIL); toast('Copiado', { ico: 'check' }); } catch (e) { toast('Haz una captura de pantalla'); } };
  const link = (ico, title, sub, attrs) => h('a', { class: 'row tappable', style: { textDecoration: 'none', color: 'inherit' }, ...attrs },
    h('div', { class: 'row-ico' }, icon(ico)), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, title), h('div', { class: 'row-sub' }, sub)), h('span', { class: 'row-end' }, icon('right')));
  const another = gmail && link('external', 'Otra app de correo', 'Mail, Outlook o la que uses', { href: other });
  const onStay = () => { another.querySelector('.row-sub').textContent = '¿No se ha abierto Gmail? Toca aquí'; };
  return [
    h('div', { class: 'section-title', style: { marginTop: '26px' } }, 'Escríbenos'),
    h('p', { class: 'small muted', style: { margin: '0 4px 10px' } }, 'Se abre tu correo con esta información ya escrita. Cuéntanos qué ha pasado y envíalo.'),
    h('div', { class: 'list' },
      gmail ? link('mail', 'Escribir en Gmail', HELP_EMAIL, gmailLink(gmail, { onStay })) : link('mail', 'Escribir un correo', HELP_EMAIL, { href: other }),
      another,
      h('button', { class: 'row tappable', onclick: copy },
        h('div', { class: 'row-ico' }, icon('copy')), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Copiar la dirección'), h('div', { class: 'row-sub' }, 'Por si usas el correo en otro sitio')))),
  ];
}
