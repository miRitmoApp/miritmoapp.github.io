// Hojas para crear/editar eventos y para dictar un plan por voz.
import { h, haptic, fill, clear } from '../core/dom.js';
import { locale } from '../core/i18n.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { switchEl } from '../ui/widgets.js';
import { key, fromKey, hhmm, relDay, dayMonth, ago } from '../core/dates.js';
import { parseEvent } from '../services/nlp.js';
import { speechSupported, listen } from '../services/speech.js';
import * as G from '../services/google.js';
import * as Events from '../domain/events.js';
import * as Reminders from '../domain/reminders.js';
import { reminderPicker } from '../ui/reminders.js';

const pad = (n) => String(n).padStart(2, '0');
const combine = (dk, t) => { const d = fromKey(dk); const [hh, mm] = (t || '00:00').split(':').map(Number); d.setHours(hh, mm, 0, 0); return d; };

/** Campos de evento reutilizables (título, todo el día, fecha, horas, avisos, lugar). Devuelve { el, read, setFrom } */
function eventFields(init, event = null) {
  const st = {
    title: init.title || '', allDay: !!init.allDay,
    date: key(init.start || new Date()),
    from: init.start && !init.allDay ? hhmm(init.start) : defaultHour(),
    to: init.end && !init.allDay ? hhmm(init.end) : plusHour(init.start && !init.allDay ? hhmm(init.start) : defaultHour()),
    location: init.location || '', note: init.note || '', rrule: init.rrule || null,
  };
  const title = h('input', { class: 'input input-xl', placeholder: 'Título', value: st.title, enterkeyhint: 'done', oninput: (e) => (st.title = e.target.value) });
  const date = h('input', { class: 'input', type: 'date', value: st.date, onchange: (e) => { st.date = e.target.value || st.date; rem && rem.refresh(); } });
  const from = h('input', { class: 'input', type: 'time', value: st.from, onchange: (e) => { const old = st.from; st.from = e.target.value; if (st.to <= old || st.to <= st.from) { st.to = plusHour(st.from, durationMin(old, st.to)); to.value = st.to; } rem && rem.refresh(); } });
  const to = h('input', { class: 'input', type: 'time', value: st.to, onchange: (e) => (st.to = e.target.value) });
  const times = h('div', { class: 'field-row', style: { display: st.allDay ? 'none' : '' } },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Empieza'), from),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Termina'), to));
  const allDaySw = switchEl(st.allDay, (v) => { st.allDay = v; times.style.display = v ? 'none' : ''; rem && rem.setAllDay(v); });
  const repeatNote = h('div', { class: 'row-sub', style: { margin: '-4px 4px 12px', display: st.rrule ? '' : 'none' } }, icon('repeat'), h('span', null, rruleLabel(st.rrule)));
  const loc = h('input', { class: 'input', placeholder: 'Lugar (opcional)', value: st.location, oninput: (e) => (st.location = e.target.value) });

  const startsAt = () => (st.allDay ? fromKey(st.date) : combine(st.date, st.from));
  const rem = eventReminders(event, st.allDay, startsAt, () => !!(st.rrule || (event && event.recurring)));
  const wasAllDay = st.allDay;
  const basics = () => JSON.stringify([st.title.trim(), st.allDay, st.date, st.from, st.to, st.location.trim()]);
  const before = basics();

  const el = h('div', null,
    h('div', { style: { marginBottom: '16px' } }, title),
    h('div', { class: 'form-group' }, h('div', { class: 'row' }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Todo el día')), allDaySw)),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Fecha'), date),
    times, repeatNote, rem && rem.el,
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Lugar'), loc));

  return {
    el, st,
    focusTitle: () => title.focus(),
    setFrom(p) {
      if (p.title != null) { st.title = p.title; title.value = p.title; }
      if (p.detail != null) st.note = p.detail; // lo que se dijo de más, en la nota del evento
      if (p.start) { st.date = key(p.start); date.value = st.date; }
      st.allDay = !!p.allDay; allDaySw.querySelector('input').checked = st.allDay; times.style.display = st.allDay ? 'none' : '';
      if (!p.allDay && p.start) { st.from = hhmm(p.start); st.to = hhmm(p.end); from.value = st.from; to.value = st.to; }
      st.rrule = p.rrule || null; if (rem) { rem.setAllDay(st.allDay); rem.refresh(); }
      repeatNote.style.display = st.rrule ? '' : 'none'; repeatNote.lastChild.textContent = rruleLabel(st.rrule);
    },
    /** ¿Ha cambiado algo que no sean los avisos? */
    changed: () => basics() !== before,
    read() {
      const start = startsAt();
      let end = st.allDay ? new Date(fromKey(st.date).getTime() + 86400000) : combine(st.date, st.to);
      if (end <= start) end = new Date(start.getTime() + (st.allDay ? 86400000 : 3600000));
      const data = { title: st.title.trim(), allDay: st.allDay, start, end, location: st.location.trim(), note: st.note, rrule: st.rrule };
      // Los avisos de un evento que ya existe solo se mandan si los has cambiado (o si pasa a ser de todo el día, o al revés)
      const list = rem && (!event || rem.touched() || st.allDay !== wasAllDay) ? rem.value() : null;
      if (list) data.reminders = list;
      return data;
    },
  };
}

/** El selector de avisos del evento. Solo donde alguien pueda avisar: Google Calendar. */
function eventReminders(event, allDay, start, repeats) {
  if (event ? event.source === 'local' : !Events.googleOn()) return null;
  if (!event) return reminderPicker({ list: Reminders.forNew(allDay), allDay, start, repeats });
  const now = Reminders.of(event);
  const google = !allDay && now && now.auto && G.defaultReminders();
  const list = (now && now.list) || (google ? google.popup : null);
  // Más de dos (puestos en Google) o desconocidos: no se enseña nada elegido y se conservan mientras no los toques
  const many = list && list.length > 2;
  return reminderPicker({ list: many ? null : list, allDay, start, repeats,
    note: many ? `Este evento tiene ${list.length} avisos puestos en Google Calendar. Si eliges aquí, se cambian por estos.` : now ? 'Lleva los avisos de siempre de tu Google Calendar. Elige aquí si quieres otros.' : 'Elige cuándo quieres que te avise. Si no tocas nada, se quedan los que ya tiene.' });
}

function defaultHour() { const d = new Date(); d.setMinutes(0); d.setHours(Math.min(d.getHours() + 1, 23)); return hhmm(d); }
function plusHour(t, mins = 60) { const [hh, mm] = t.split(':').map(Number); const m = Math.min(hh * 60 + mm + mins, 23 * 60 + 59); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
function durationMin(a, b) { const f = (t) => { const [x, y] = t.split(':').map(Number); return x * 60 + y; }; const d = f(b) - f(a); return d > 0 ? d : 60; }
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

function rruleLabel(r) {
  if (!r) return '';
  if (r.includes('DAILY')) return /INTERVAL=(\d+)/.test(r) && RegExp.$1 !== '1' ? `Se repite cada ${RegExp.$1} días` : 'Se repite cada día';
  if (r.includes('YEARLY')) return 'Se repite cada año';
  if (/BYDAY=MO,TU,WE,TH,FR(;|$)/.test(r)) return 'Se repite entre semana';
  if (/BYDAY=\w\w,/.test(r)) { const n = { MO: 'L', TU: 'M', WE: 'X', TH: 'J', FR: 'V', SA: 'S', SU: 'D' }; return `Se repite ${/BYDAY=([\w,]+)/.exec(r)[1].split(',').map((d) => n[d] || d).join(' · ')}`; }
  if (r.includes('MONTHLY')) return 'Se repite cada mes';
  const m = /BYDAY=(\w\w)/.exec(r);
  if (m) return `Se repite cada ${({ MO: 'lunes', TU: 'martes', WE: 'miércoles', TH: 'jueves', FR: 'viernes', SA: 'sábado', SU: 'domingo' })[m[1]]}`;
  return 'Se repite cada semana';
}

const destination = () => (Events.googleOn() ? 'Google Calendar' : 'Ritmo');

async function saveEvent(data, existing) {
  if (!data.title) { toast('Ponle un título'); return false; }
  try {
    const r = existing ? await Events.edit(existing, data) : await Events.create(data);
    haptic(12);
    toast(r && r.source === 'pending' ? 'Sin conexión: se subirá a Google en cuanto vuelva' : existing ? 'Evento actualizado' : `Añadido a ${destination()}`, { ico: 'check' });
    return true;
  } catch (e) { toast(e.message || 'No se pudo guardar'); return false; }
}

/** Crear o editar un evento a mano. */
export function openEventForm({ event, date } = {}) {
  const init = event || { start: date ? withHour(date) : null, allDay: false };
  if (init.start && !event) init.end = new Date(init.start.getTime() + 3600000);
  const f = eventFields(init, event);
  const save = async () => {
    const data = f.read();
    // En un evento que se repite, los avisos nuevos pueden ser para ese día o para todos
    if (event && event.recurring && event.seriesId && data.reminders && data.title) {
      const scope = await askReminderScope(event);
      if (!scope) return false;
      if (scope === 'all') {
        try { await Events.setSeriesReminders(event, data.reminders); } catch (e) { toast(e.message || 'No se pudo guardar'); return false; }
        if (!f.changed()) { haptic(12); toast('Avisos cambiados en todos los días', { ico: 'check' }); return true; }
        delete data.reminders;
      }
    }
    return saveEvent(data, event);
  };
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', onclick: async () => { saveBtn.disabled = true; if (await save()) s.close(); else saveBtn.disabled = false; } }, event ? 'Guardar cambios' : 'Añadir evento');
  const foot = [saveBtn];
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
      event && event.source === 'local' ? h('p', { class: 'small faint', style: { margin: '10px 4px 8px' } }, 'Este evento solo está en Ritmo, que no puede mandarte avisos. Pásalo al calendario del teléfono para que te avise.') : null],
    foot,
  });
  if (!event) setTimeout(() => f.focusTitle(), 420);
}

function withHour(d) { const x = new Date(d); const n = new Date(); x.setHours(Math.min(n.getHours() + 1, 23), 0, 0, 0); return x; }

/** Dictar un plan: hablas, Ritmo lo entiende y lo añade a tu calendario. */
export function openDictation() {
  let parsed = null, rec = null;
  const live = h('div', { class: 'dict-text', 'data-empty': 'true' }, 'Toca el micrófono y di tu plan');
  const mic = h('button', { class: 'dict-mic', 'aria-label': 'Dictar', onclick: () => toggleMic() }, icon('mic'));
  const input = h('textarea', { class: 'textarea dict-input', rows: 2, placeholder: 'O escríbelo aquí: «Cena con Laura el sábado a las 9»', oninput: (e) => interpret(e.target.value) });
  const preview = h('div', { class: 'dict-preview' });
  const f = eventFields({ start: null, allDay: false });
  const editBox = h('div', { class: 'dict-edit', hidden: true }, f.el);
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: true, onclick: () => commit() }, icon(Events.googleOn() ? 'google' : 'check'), h('span', null, `Añadir a ${destination()}`));
  const examples = h('div', { class: 'dict-examples' },
    ...['El jueves a las 5, dentista', 'Cena con Laura el sábado a las 9 de la noche', 'Gimnasio todos los lunes a las 7 de la tarde'].map((t) =>
      h('button', { class: 'chip', onclick: () => { input.value = t; interpret(t); } }, `«${t}»`)));

  const s = openSheet({
    title: 'Dicta un plan',
    body: h('div', { class: 'dict' }, h('div', { class: 'dict-stage' }, mic, live), input, examples, preview, editBox),
    foot: [saveBtn],
    onClose: () => rec && rec.abort(),
  });

  if (!speechSupported()) {
    mic.classList.add('is-off');
    live.textContent = 'Toca el cuadro de texto y pulsa el micrófono del teclado para dictar';
  } else setTimeout(() => toggleMic(), 450);

  function toggleMic() {
    if (!speechSupported()) { input.focus(); return; }
    if (rec) { rec.stop(); return; }
    haptic(10);
    mic.classList.add('is-listening'); live.dataset.empty = 'true'; live.textContent = 'Te escucho…';
    rec = listen({
      onText: (t) => { live.dataset.empty = 'false'; live.textContent = t; input.value = t; interpret(t); },
      onEnd: () => { rec = null; mic.classList.remove('is-listening'); if (!input.value) { live.dataset.empty = 'true'; live.textContent = 'Toca el micrófono y di tu plan'; } },
      onError: (msg, code) => { rec = null; mic.classList.remove('is-listening'); live.dataset.empty = 'true'; live.textContent = msg; if (code === 'service-not-allowed' || code === 'start') input.focus(); },
    });
  }

  function interpret(text) {
    parsed = text.trim() ? parseEvent(text) : null;
    examples.hidden = !!parsed;
    if (!parsed) { clear(preview); editBox.hidden = true; saveBtn.disabled = true; return; }
    if (!parsed.start) { const d = new Date(); parsed.start = new Date(d.getFullYear(), d.getMonth(), d.getDate()); parsed.end = new Date(parsed.start.getTime() + 86400000); parsed.allDay = true; }
    f.setFrom(parsed);
    fill(preview, summaryCard(parsed));
    saveBtn.disabled = !parsed.title;
  }

  function summaryCard(p) {
    const when = p.allDay ? `${relDay(p.start, { withDate: true })} · Todo el día` : `${relDay(p.start, { withDate: true })} · ${hhmm(p.start)} – ${hhmm(p.end)}`;
    return h('div', { class: 'dict-card' },
      h('div', { class: 'dict-card-date' }, h('span', null, p.start.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')), h('b', null, p.start.getDate())),
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title wrap' }, p.title || 'Sin título'),
        h('div', { class: 'row-sub' }, icon(p.allDay ? 'calendar' : 'clock'), h('span', null, when)),
        p.rrule ? h('div', { class: 'row-sub' }, icon('repeat'), h('span', null, rruleLabel(p.rrule))) : null,
        !p.understood ? h('div', { class: 'row-sub' }, h('span', null, 'No he oído fecha: lo pongo hoy')) : null,
        p.detail ? h('div', { class: 'row-sub plan-note' }, icon('edit'), h('span', null, p.detail)) : null),
      h('button', { class: 'icon-btn filled', 'aria-label': 'Corregir', onclick: () => { editBox.hidden = !editBox.hidden; } }, icon('edit')));
  }

  async function commit() {
    const data = f.read();
    if (!data.title) { toast('Falta el título'); return; }
    saveBtn.disabled = true;
    if (await saveEvent(data)) s.close(); else saveBtn.disabled = false;
  }
}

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
    `SUMMARY:${esc(ev.title || 'Evento')}`, ev.location ? `LOCATION:${esc(ev.location)}` : null, ev.rrule ? ev.rrule : null,
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
  const file = new File([lines.join('\r\n')], `${(ev.title || 'evento').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'evento'}.ics`, { type: 'text/calendar' });
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('Ábrelo y elige tu calendario para guardarlo', { duration: 3500 });
}
