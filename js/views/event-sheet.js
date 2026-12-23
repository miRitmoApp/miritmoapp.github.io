// La hoja para crear y editar eventos, y pasarlos al calendario del teléfono.
import { h, haptic, fill } from '../core/dom.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { switchEl } from '../ui/widgets.js';
import { key, fromKey, addDays, diffDays, hhmm, relDay, dayMonth, ago, DOW_SHORT, DOW_NAMES } from '../core/dates.js';
import * as G from '../services/google.js';
import * as Events from '../domain/events.js';
import * as Reminders from '../domain/reminders.js';
import { reminderPicker } from '../ui/reminders.js';

const pad = (n) => String(n).padStart(2, '0');
const DAY = 1440; // minutos
const toMin = (t) => { const [hh, mm] = (t || '00:00').split(':').map(Number); return hh * 60 + mm; };
const toTime = (min) => { const m = ((min % DAY) + DAY) % DAY; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
const atMin = (dk, min) => { const d = fromKey(dk); d.setMinutes(min); return d; }; // con setMinutes no falla el día del cambio de hora
/** Las descripciones de Google pueden traer etiquetas HTML: esas no se enseñan, pero se conservan. */
const isHtml = (s) => /<\/?[a-z][^>]*>/i.test(s);

/**
 * Los campos de un evento: título, todo el día, fecha, horas, avisos, lugar y nota.
 * init: valores de partida (un evento, lo que ha entendido Rit o solo el día). event: el que se edita, si ya existe.
 */
function eventFields(init, event = null) {
  const first = init.start || new Date(), timed = !!init.start && !init.allDay;
  const st = {
    title: init.title || '', allDay: !!init.allDay, date: key(first),
    last: key(init.allDay && init.end ? addDays(init.end, -1) : first), // último día de los de todo el día
    from: timed ? hhmm(init.start) : defaultHour(),
    mins: timed && init.end > init.start ? Math.round((init.end - init.start) / 60000) : 60, // lo que dura
    location: init.location || '', note: init.note || '', rrule: init.rrule || null,
  };
  const nights = timed && st.mins >= DAY ? diffDays(init.start, init.end) : 0; // con hora y de varios días
  const title = h('input', { class: 'input input-xl', placeholder: 'Título', value: st.title, enterkeyhint: 'done', oninput: (e) => (st.title = e.target.value) });

  // Con hora: «Fecha» y, debajo, a qué hora empieza y termina. De todo el día: del primer día al último.
  const date = h('input', { class: 'input', type: 'date', value: st.date, onchange: () => {
    const v = date.value || (date.value = st.date); // «Restablecer» en el iPhone lo deja vacío: vuelve al que había
    st.last = key(addDays(fromKey(v), Math.max(0, diffDays(fromKey(st.date), fromKey(st.last))))); // al mover el primer día, dura lo mismo
    st.date = v; draw(); rem && rem.refresh();
  } });
  const last = h('input', { class: 'input', type: 'date', value: st.last, onchange: () => { st.last = last.value || (last.value = st.last); } });
  const from = h('input', { class: 'input', type: 'time', value: st.from, onchange: () => { st.from = from.value || (from.value = st.from); draw(); rem && rem.refresh(); } }); // dura lo mismo: el final se mueve con el principio
  const to = h('input', { class: 'input', type: 'time', onchange: () => {
    if (!to.value) { draw(); return; }
    const m = toMin(to.value) - toMin(st.from) + nights * DAY;
    st.mins = m < 0 ? m + DAY : m; // antes de la hora de empezar: es del día siguiente
    ends();
  } });
  const dateLabel = h('span', { class: 'field-label' });
  const lastField = h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Termina'), last);
  const days = h('div', null, h('label', { class: 'field' }, dateLabel, date), lastField);
  const times = h('div', { class: 'field-row' },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Empieza'), from),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Termina'), to));
  const endDay = h('div', { class: 'row-sub field-note' });
  /** Si no acaba el mismo día, lo dice. */
  function ends() {
    const n = st.allDay ? 0 : Math.floor((toMin(st.from) + st.mins - 1) / DAY); // justo a las 00:00 aún es ese día
    endDay.hidden = !n;
    if (n) fill(endDay, icon('calendar'), h('span', null, n === 1 ? 'Termina al día siguiente' : `Termina el ${dayMonth(addDays(fromKey(st.date), n))}`));
  }
  function draw() {
    dateLabel.textContent = st.allDay ? 'Empieza' : 'Fecha';
    days.className = st.allDay ? 'field-row' : '';
    lastField.hidden = !st.allDay; times.hidden = st.allDay;
    if (st.last < st.date) st.last = st.date;
    last.value = st.last; last.min = st.date;
    to.value = toTime(toMin(st.from) + st.mins);
    ends();
  }
  const allDaySw = switchEl(st.allDay, (v) => { st.allDay = v; draw(); rem && rem.setAllDay(v); });

  const repeat = st.rrule ? h('div', { class: 'row-sub field-note' }, icon('repeat'), h('span', null, rruleLabel(st.rrule)),
    event ? null : h('button', { class: 'link-btn', type: 'button', onclick: () => { st.rrule = null; repeat.remove(); haptic(); rem && rem.refresh(); } }, 'Que no se repita')) : null;
  const loc = h('input', { class: 'input', placeholder: 'Lugar (opcional)', value: st.location, enterkeyhint: 'done', oninput: (e) => (st.location = e.target.value) });
  const note = isHtml(st.note) ? null : h('textarea', { class: 'textarea', rows: 2, placeholder: 'Nota (opcional)', value: st.note, oninput: (e) => (st.note = e.target.value) });

  const startsAt = () => (st.allDay ? fromKey(st.date) : atMin(st.date, toMin(st.from)));
  const rem = eventReminders(event, init.reminders, st.allDay, startsAt, () => !!(st.rrule || (event && event.recurring)));
  const wasAllDay = st.allDay;
  const basics = () => JSON.stringify([st.title.trim(), st.allDay, st.date, st.allDay ? st.last : [st.from, st.mins], st.location.trim(), st.note.trim()]);
  const before = basics();
  draw();

  const el = h('div', null,
    h('div', { style: { marginBottom: '16px' } }, title),
    h('div', { class: 'form-group' }, h('div', { class: 'row' }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Todo el día')), allDaySw)),
    days, times, endDay, repeat, rem && rem.el,
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Lugar'), loc),
    note && h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nota'), note));

  return {
    el, st,
    focusTitle: () => title.focus(),
    /** ¿Ha cambiado algo que no sean los avisos? */
    changed: () => basics() !== before,
    read() {
      const start = startsAt();
      const end = st.allDay ? addDays(fromKey(st.last < st.date ? st.date : st.last), 1) : atMin(st.date, toMin(st.from) + (st.mins || 60));
      const data = { title: st.title.trim(), allDay: st.allDay, start, end, location: st.location.trim(), note: st.note.trim(), rrule: st.rrule };
      // Los avisos de un evento que ya existe solo se mandan si los has cambiado (o si pasa a ser de todo el día, o al revés)
      const list = rem && (!event || rem.touched() || st.allDay !== wasAllDay) ? rem.value() : null;
      if (list) data.reminders = list;
      return data;
    },
  };
}

/** El selector de avisos del evento. Solo donde alguien pueda avisar: Google Calendar. */
function eventReminders(event, said, allDay, start, repeats) {
  if (event ? event.source === 'local' : !Events.googleOn()) return null;
  if (!event) return reminderPicker({ list: said, fresh: said ? null : (day) => Reminders.inTime(start(), day, repeats()), allDay, start, repeats });
  const now = Reminders.of(event);
  const google = !allDay && now && now.auto && G.defaultReminders();
  const list = (now && now.list) || (google ? google.popup : null);
  // Más de dos (puestos en Google) o desconocidos: no se enseña nada elegido y se conservan mientras no los toques
  const many = list && list.length > 2;
  return reminderPicker({ list: many ? null : list, allDay, start, repeats,
    note: many ? `Este evento tiene ${list.length} avisos puestos en Google Calendar. Si eliges aquí, se cambian por estos.` : now ? 'Lleva los avisos de siempre de tu Google Calendar. Elige aquí si quieres otros.' : 'Elige cuándo quieres que te avise. Si no tocas nada, se quedan los que ya tiene.' });
}

function defaultHour() { const d = new Date(); d.setMinutes(0); d.setHours(Math.min(d.getHours() + 1, 23)); return hhmm(d); }
/** Pregunta sobre un evento que se repite: ¿a qué días afecta? options: [[id, título, detalle, en rojo]] */
function askDays(text, options) {
  return new Promise((resolve) => {
    let picked = null;
    const sh = openSheet({ title: 'Este evento se repite', onClose: () => setTimeout(() => resolve(picked), 0), body: [
      h('p', { class: 'small muted', style: { margin: '0 4px 14px' } }, text),
      h('div', { class: 'list' }, ...options.map(([scope, title, sub, danger]) => h('button', { class: 'row tappable scope-opt', onclick: () => { picked = scope; sh.close(); } },
        h('div', { class: 'row-main' }, h('div', { class: 'row-title', style: danger ? { color: 'var(--danger)' } : null }, title), h('div', { class: 'row-sub' }, sub)))))] });
  });
}
const thisDay = (ev) => ['one', 'Solo este día', relDay(ev.start) === 'Hoy' ? 'Hoy' : dayMonth(ev.start)];
const askScope = (ev) => askDays(`«${ev.title}». ¿Qué días quieres borrar? También se borrarán de Google Calendar.`, [
  thisDay(ev),
  ['following', 'Este y los siguientes', 'Los días anteriores se quedan'],
  ['all', 'Todos los días', 'Se borra entero, también los pasados', true]]);
const askReminderScope = (ev) => askDays('¿En qué días quieres estos avisos?', [['all', 'Todos los días', 'Cada vez que se repita'], thisDay(ev)]);

/** «Se repite cada martes», «Se repite cada mes»… */
export function rruleLabel(r) {
  if (!r) return '';
  const every = +(/INTERVAL=(\d+)/.exec(r) || [])[1] || 1;
  if (every > 1) return `Se repite cada ${every} ${r.includes('DAILY') ? 'días' : r.includes('YEARLY') ? 'años' : r.includes('MONTHLY') ? 'meses' : 'semanas'}`;
  if (r.includes('DAILY')) return 'Se repite cada día';
  if (r.includes('YEARLY')) return 'Se repite cada año';
  if (r.includes('MONTHLY')) return 'Se repite cada mes';
  if (/BYDAY=MO,TU,WE,TH,FR(;|$)/.test(r)) return 'Se repite entre semana';
  const days = ((/BYDAY=([\w,]+)/.exec(r) || [])[1] || '').split(',').map((d) => ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(d)).filter((i) => i >= 0);
  if (days.length > 1) return `Se repite ${days.map((i) => DOW_SHORT[i]).join(' · ')}`;
  if (days.length) return `Se repite cada ${DOW_NAMES[days[0]]}`;
  return 'Se repite cada semana';
}

const destination = () => (Events.googleOn() ? 'Google Calendar' : 'Ritmo');

async function saveEvent(data, existing) {
  try {
    const r = existing ? await Events.edit(existing, data) : await Events.create(data);
    haptic(12);
    toast(r && r.source === 'pending' ? 'Sin conexión: se subirá a Google en cuanto vuelva' : r && r.late ? 'Guardado. El aviso del mismo día se pondrá en cuanto haya conexión' : existing ? 'Evento actualizado' : `Añadido a ${destination()}`, { ico: 'check' });
    return true;
  } catch (e) { toast(e.message || 'No se pudo guardar'); return false; }
}

/**
 * Crear o editar un evento a mano.
 * draft: valores de partida de uno que aún no existe (lo que ha entendido Rit). Con él se pueden dar también:
 *   label: el texto del botón · onSave(datos): qué hacer al guardar (devuelve false para no cerrar) · other: { label, onTap }, otra salida.
 */
export function openEventForm({ event, date, draft, label, onSave, other } = {}) {
  const init = event || draft || { start: date ? withHour(date) : null, allDay: false };
  const f = eventFields(init, event);
  const save = async () => {
    const data = f.read();
    if (!data.title) { toast('Ponle un título'); f.focusTitle(); return false; }
    if (onSave) return (await onSave(data)) !== false;
    // En un evento que se repite, los avisos nuevos pueden ser para ese día o para todos
    if (event && event.recurring && event.seriesId && data.reminders) {
      const scope = await askReminderScope(event);
      if (!scope) return false;
      if (scope === 'all') {
        try { await Events.setSeriesReminders(event, data.reminders); } catch (e) { toast(e.message || 'No se pudo guardar'); return false; }
        if (!f.changed()) { haptic(12); toast('Avisos cambiados en todos los días', { ico: 'check' }); return true; }
        event.rem = { list: data.reminders, email: (event.rem && event.rem.email) || [] }; // ya los lleva: al guardar lo demás se quedan
        delete data.reminders;
      }
    }
    return saveEvent(data, event);
  };
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', onclick: async () => { saveBtn.disabled = true; if (await save()) s.close(); else saveBtn.disabled = false; } }, label || (event ? 'Guardar cambios' : 'Añadir evento'));
  const foot = [saveBtn];
  if (other) foot.push(h('button', { class: 'btn btn-block btn-ghost', onclick: () => { s.close(); other.onTap(f.read()); } }, other.label));
  if (event) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: async () => {
    if (event.recurring && event.seriesId) {
      const scope = await askScope(event);
      if (!scope) return;
      try { await Events.removeRecurring(event, scope); s.close(); haptic(12); toast(scope === 'one' ? 'Borrado este día' : scope === 'all' ? 'Borrados todos los días' : 'Borrado desde este día', { ico: 'check' }); } catch (e) { toast(e.message); }
      return;
    }
    if (!(await confirmSheet({ title: '¿Borrar este evento?', message: event.source === 'google' ? 'También se borrará de Google Calendar.' : '' }))) return;
    try { const undo = await Events.remove(event); s.close(); toast('Evento borrado', undo ? { action: 'Deshacer', onAction: undo } : {}); } catch (e) { toast(e.message); }
  } }, 'Borrar evento'));
  // Eventos guardados solo en Ritmo: se pueden pasar al calendario del teléfono (Samsung, Xiaomi, iPhone…)
  const toPhone = event && event.source !== 'google' ? h('button', { class: 'btn btn-secondary btn-block', style: { marginTop: '6px' }, onclick: () => addToPhoneCalendar(f.read()) }, icon('calendar'), h('span', null, 'Añadir al calendario del teléfono')) : null;
  const s = openSheet({
    title: event ? 'Editar evento' : 'Nuevo evento',
    body: [f.el, toPhone, !event && !Events.googleOn() ? h('p', { class: 'small faint', style: { margin: '4px 4px 8px' } }, 'Se guardará en Ritmo. Conecta Google Calendar en Ajustes para que vaya a tu calendario y te avise antes.') : null,
      event && event.recurring ? h('p', { class: 'small faint', style: { margin: '4px 4px 8px' } }, 'Se repite. Lo que cambies se guarda solo en este día; con los avisos puedes elegir.') : null,
      event && event.source === 'local' ? h('p', { class: 'small faint', style: { margin: '10px 4px 8px' } }, 'Este evento solo está en Ritmo, que no puede mandarte avisos. Pásalo al calendario del teléfono para que te avise.') : null],
    foot,
  });
  if (!event && !draft) setTimeout(() => f.focusTitle(), 420);
}

function withHour(d) { const x = new Date(d); const n = new Date(); x.setHours(Math.min(n.getHours() + 1, 23), 0, 0, 0); return x; }

export function eventTimeLabel(e) {
  if (e.allDay) return 'Todo el día';
  return `${hhmm(e.start)} – ${hhmm(e.end)}`;
}
export { dayMonth };

/** Aviso pequeño cuando no hay conexión: se ve lo último guardado y cuándo se actualizó. */
export function offlineNote(month = new Date()) {
  if (!Events.googleOn() || (!Events.isOffline() && Events.status.state !== 'offline')) return null;
  const at = Events.syncedAt(month);
  const n = Events.pendingCount();
  return h('div', { class: 'offline-note', role: 'status' }, icon('offline'),
    h('span', null, at ? `Sin conexión · actualizado ${ago(at)}` : 'Sin conexión · este mes no está guardado todavía'),
    n ? h('b', null, `${n} por subir`) : null);
}

/** Crea un archivo de calendario (.ics) con el evento: el teléfono lo abre con su app de calendario para guardarlo. */
export function addToPhoneCalendar(ev) {
  const p2 = (n) => String(n).padStart(2, '0');
  const utc = (d) => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}00Z`;
  const day = (d) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
  const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ritmo//ES', 'BEGIN:VEVENT',
    `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@ritmo`, `DTSTAMP:${utc(new Date())}`,
    ev.allDay ? `DTSTART;VALUE=DATE:${day(ev.start)}` : `DTSTART:${utc(ev.start)}`,
    ev.allDay ? `DTEND;VALUE=DATE:${day(ev.end)}` : `DTEND:${utc(ev.end)}`,
    `SUMMARY:${esc(ev.title || 'Evento')}`, ev.location ? `LOCATION:${esc(ev.location)}` : null, ev.rrule ? ev.rrule : null, ev.note && !isHtml(ev.note) ? `DESCRIPTION:${esc(ev.note)}` : null,
    // Con los avisos de siempre, para que el teléfono avise aunque no haya Google Calendar
    ...(ev.reminders || Reminders.inTime(ev.start, ev.allDay, !!ev.rrule)).flatMap((m) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title || 'Evento')}`, `TRIGGER:${m < 0 ? '' : '-'}PT${Math.abs(m)}M`, 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
  const file = new File([lines.join('\r\n')], `${(ev.title || 'evento').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'evento'}.ics`, { type: 'text/calendar' });
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('Ábrelo y elige tu calendario para guardarlo', { duration: 3500 });
}
