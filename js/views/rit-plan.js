// Lo que Rit ha entendido de una frase: cómo se enseña, cómo se corrige y cómo se apunta.
// Un «plan» es un evento, una tarea o un gasto que aún no se ha guardado. Lleva preparadas las dos formas (evento y
// tarea) para poder pasar de una a otra con un toque sin perder nada.
import { h, haptic } from '../core/dom.js';
import { get } from '../core/store.js';
import { t } from '../core/i18n.js';
import { key, fromKey, addDays, diffDays, startOfDay, relDay, midText, hhmm, dayShortMonth } from '../core/dates.js';
import { money } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { openReminders } from '../ui/reminders.js';
import { understand, understandAll } from '../services/nlp.js';
import { fold } from '../services/intent.js';
import * as Money from '../domain/money.js';
import * as Tasks from '../domain/tasks.js';
import * as Events from '../domain/events.js';
import * as Reminders from '../domain/reminders.js';
import { openEventForm, rruleLabel } from './event-sheet.js';
import { openTaskForm } from './tasks.js';

// Horas que se ofrecen si solo se ha dicho la parte del día («mañana por la tarde»)
const HOURS = { manana: [9, 10, 11, 12, 13], tarde: [16, 17, 18, 19, 20], noche: [20, 21, 22, 23], madrugada: [5, 6, 7] };
const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const once = () => ({ type: 'none', days: [] });

/* ---------- De la frase al plan ---------- */

/** Todo lo que se ha dicho en una frase. prefer: 'event' si se habla desde el calendario. whole: es una sola cosa. */
export const plansFrom = (text, { prefer = null, whole = false } = {}) => (whole ? [understand(text)] : understandAll(text)).map((x) => toPlan(x, prefer));

/** Un gasto («15 € en transporte»). También se puede apuntar como tarea. */
export const expensePlan = (text, exp, opts) => ({ ...plansFrom(text, { ...opts, whole: true })[0], kind: 'expense', exp: { amount: exp.amount, categoryId: exp.categoryId, note: exp.note || '', date: key(exp.date) } });

function toPlan({ kind, asked, forAlert, nudge, event: e, task: k }, prefer) {
  const today = startOfDay(new Date()), google = Events.googleOn();
  const ev = { title: e.title, start: e.start || today, end: e.end || addDays(today, 1), allDay: e.allDay || !e.start, location: e.location, note: e.detail, rrule: e.rrule };
  const routine = k.repeat !== 'none';
  if (!asked) {
    if (prefer) kind = prefer;
    else if (forAlert && !google) kind = 'task'; // iba al calendario solo por el aviso, y sin Google no hay quien avise
    if (kind === 'event' && routine && !google) kind = 'task'; // sin Google los eventos no se repiten; las rutinas, sí
  }
  return { kind, ev, hours: otherHours(e), pinned: e.pinned, reminders: e.reminders, dated: e.understood || routine,
    needs: google && kind === 'event' ? e.needs : null, // ha pedido un aviso y falta saber el día o la hora
    nudge: google && nudge,                             // «recuérdame…»
    mute: !google && (nudge || forAlert || !!e.reminders || !!e.needs), // ha pedido un aviso y no hay quien avise
    task: { title: k.title, date: key(k.date || today), repeat: { type: k.repeat, days: k.days }, when: k.time ? t(`A las ${k.time}`) : k.moment || '', note: k.detail } };
}

/** Las horas entre las que elegir cuando no está claro: «a las 9» (¿mañana o noche?) o «por la tarde». */
function otherHours({ start, alt, vague }) {
  if (alt) return [start, alt].sort((a, b) => a.getHours() - b.getHours());
  if (!vague) return [];
  const list = HOURS[vague].map((n) => { const d = new Date(start); d.setHours(n, 0, 0, 0); return d; });
  if (!list.some((d) => +d === +start)) list.push(start);
  return list.filter((d) => +d === +start || d > new Date()).sort((a, b) => a - b);
}

export const titleOf = (p) => (p.kind === 'task' ? p.task.title : p.ev.title);

/** Los avisos con los que se va a apuntar: los que se han dicho o elegido; si no, los de siempre. */
const remindersOf = (p) => p.reminders || Reminders.inTime(p.ev.start, p.ev.allDay, !!p.ev.rrule);

/* ---------- Cómo se enseña ---------- */

/** Lo que dice Rit antes de apuntarlo. */
export function headline(p) {
  if (p.kind === 'expense') return 'Lo apunto en tus gastos:';
  if (p.kind === 'task') return p.task.repeat.type !== 'none' ? 'Lo apunto como rutina en tus tareas:' : 'Lo apunto en tus tareas:';
  if (!p.dated) return 'No he oído qué día, así que lo pongo hoy:';
  return Events.googleOn() ? 'Te lo apunto en el calendario de Google:' : 'Te lo apunto en el calendario:';
}

const line = (ico, text, cls = '') => h('div', { class: `row-sub ${cls}` }, ico ? icon(ico) : null, h('span', null, text));
/** «Mañana · 17:00 – 18:00»: si no cabe en una línea, se parte después del punto y nunca por en medio de una fecha o de una hora. */
const pieces = (text) => text.split(' · ').flatMap((x, i, all) => (i < all.length - 1 ? [h('span', { class: 'piece' }, x, h('span', null, ' ·')), ' '] : [h('span', { class: 'piece' }, x)]));

function eventWhen({ start, end, allDay }) {
  if (!allDay) return `${relDay(start, { withDate: true })} · ${hhmm(start)} – ${hhmm(end)}`;
  const n = diffDays(start, end);
  return n > 1 ? `${dayShortMonth(start)} – ${dayShortMonth(addDays(end, -1))} · ${n} días` : `${relDay(start, { withDate: true })} · Todo el día`;
}
const taskWhen = ({ repeat, date, when }) => [repeat.type !== 'none' ? Tasks.repeatWords(repeat) : relDay(fromKey(date), { withDate: true }), when].filter(Boolean).join(' · ');

const norm = (s) => fold(s).trim();
/** Otra cosa que ya hay a esa hora. */
const clash = ({ start, end, allDay }) => (allDay ? null : Events.on(start).find((e) => !e.allDay && e.start < end && e.end > start));

function content(p, many) {
  const note = (text) => (text ? line('edit', `Nota: ${text}`, 'plan-note') : null);
  if (p.kind === 'expense') {
    const cat = Money.category(p.exp.categoryId);
    return { ico: cat.icon, title: money(p.exp.amount), lines: [line(null, pieces(`${cat.name} · ${relDay(fromKey(p.exp.date))}`)), note(p.exp.note)] };
  }
  const mute = p.mute ? line('bell', 'Sin Google Calendar no puedo avisarte', 'plan-note') : null;
  if (p.kind === 'task') return { ico: p.task.repeat.type !== 'none' ? 'repeat' : 'tasks', title: p.task.title, lines: [line(null, pieces(taskWhen(p.task))), mute, note(p.task.note)] };
  const { ev } = p, google = Events.googleOn(), other = clash(ev);
  return { ico: 'calendar', title: ev.title, lines: [
    line(null, pieces(eventWhen(ev))),
    other ? line('clock', norm(other.title) === norm(ev.title) && +other.start === +ev.start ? 'Ya lo tienes apuntado a esa hora' : `Coincide con ${other.title} (${hhmm(other.start)})`) : null,
    ev.location ? line('pin', ev.location) : null,
    ev.rrule ? line('repeat', rruleLabel(ev.rrule)) : null,
    ev.rrule && !google ? line(null, 'Sin Google Calendar solo se apunta el primer día', 'plan-note') : null,
    mute,
    many && google ? line('bell', pieces(remindersText(p))) : null,
    note(ev.note)] };
}

/**
 * La tarjeta de un plan. Se toca para corregirlo.
 * Si hay varios (onRemove), cada tarjeta lleva dentro todo lo suyo y una X para quitarla.
 */
export function planCard(p, { onEdit, onRemove = null, onChange }) {
  const { ico, title, lines } = content(p, !!onRemove);
  const act = (name, label, fn) => h('button', { class: 'icon-btn rit-plan-act', 'aria-label': label, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(name));
  return h('div', { class: 'rit-plan tappable', onclick: onEdit },
    h('div', { class: 'rit-plan-ico' }, icon(ico)),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap', 'data-no-i18n': true }, title), ...lines),
    onRemove ? act('close', 'Quitar', onRemove) : act('edit', 'Corregir', onEdit),
    onRemove ? hourChips(p, onChange) : null);
}

/** Lo que va debajo de la tarjeta cuando solo hay un plan: elegir la hora si hay duda, los avisos o la categoría. */
export function planOptions(p, { onChange, onHour }) {
  if (p.kind === 'expense') return [categoryChips(p, onChange)];
  if (p.kind === 'event') return [hourChips(p, onChange), reminderLine(p, onChange)];
  // «Recuérdame comprar pan»: una tarea no puede avisar; con hora, sí, porque va al calendario
  return p.nudge ? [bellLine('Las tareas no avisan', 'Poner hora', onHour)] : [];
}

const chips = (label, list) => h('div', { class: 'rit-cats', role: 'group', 'aria-label': label, onclick: (e) => e.stopPropagation() },
  ...list.map(({ on, onTap, body }) => h('button', { class: 'rit-cat', 'aria-pressed': String(on), onclick: () => { haptic(); onTap(); } }, body)));

function hourChips(p, onChange) {
  if (p.kind !== 'event' || p.ev.allDay || p.hours.length < 2) return null;
  return chips('Hora', p.hours.map((d) => ({ on: +d === +p.ev.start, onTap: () => { moveTo(p, d); onChange(); }, body: h('span', { class: 'num' }, hhmm(d)) })));
}

function categoryChips(p, onChange) {
  const el = chips('Categoría', get().categories.map((c) => ({ on: c.id === p.exp.categoryId, onTap: () => { p.exp.categoryId = c.id; onChange(); }, body: [icon(c.icon), h('span', null, c.name)] })));
  requestAnimationFrame(() => { const on = el.querySelector('[aria-pressed="true"]'); if (on) el.scrollLeft = Math.max(0, on.offsetLeft - 16); });
  return el;
}

/** Los avisos, dichos en corto. Los que son a una hora fija («la noche de antes») se dicen con su hora. */
function remindersText(p) {
  const { start, allDay, rrule } = p.ev, list = remindersOf(p);
  if (allDay) return Reminders.summaryDay(list);
  return list.map((m) => {
    const d = Reminders.at(start, m), text = p.pinned.includes(m) && !rrule ? `${t(relDay(d, { withDate: true }))}, ${hhmm(d)}` : Reminders.label(m);
    return !rrule && d < new Date() && start > new Date() ? `${text} (ya ha pasado)` : text;
  }).join(' · ') || 'Sin aviso';
}

const bellLine = (text, action, onTap) => h('button', { class: 'rit-rem', onclick: () => { haptic(); onTap(); } }, icon('bell'), h('span', { class: 'rit-rem-t' }, text), h('span', { class: 'rit-rem-go' }, action));

/** Con qué avisos se va a apuntar. Se toca para cambiarlos. */
function reminderLine(p, onChange) {
  if (!Events.googleOn()) return null;
  return bellLine(pieces(remindersText(p)), 'Cambiar', () => openReminders({ list: remindersOf(p), allDay: p.ev.allDay, start: () => p.ev.start, repeats: () => !!p.ev.rrule, onDone: (l) => { p.reminders = l; onChange(); } }));
}

/* ---------- Cómo se corrige ---------- */

/** Cambia la hora sin cambiar lo que dura. Un aviso a una hora fija («la noche de antes») se queda donde estaba. */
function moveTo(p, start) {
  const by = Math.round((start - p.ev.start) / 60000);
  if (p.reminders) p.reminders = p.reminders.map((m) => (p.pinned.includes(m) ? m + by : m)).filter((m) => m >= 0);
  p.pinned = p.pinned.map((m) => m + by);
  p.ev = { ...p.ev, start, end: new Date(p.ev.end.getTime() + by * 60000) };
  p.task = { ...p.task, date: key(start), when: t(`A las ${hhmm(start)}`) };
}

function setEvent(p, { reminders, ...ev }) {
  p.ev = ev; p.hours = []; p.pinned = []; p.dated = true;
  if (reminders) p.reminders = reminders;
  p.task = { title: ev.title, date: key(ev.start), repeat: ev.rrule ? p.task.repeat : once(), when: ev.allDay ? '' : t(`A las ${hhmm(ev.start)}`), note: ev.note };
}

function setTask(p, { title, note, repeat, date }) {
  const moved = date ? diffDays(p.ev.start, fromKey(date)) : 0;
  const rrule = { none: null, daily: 'RRULE:FREQ=DAILY', weekdays: 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', custom: `RRULE:FREQ=WEEKLY;BYDAY=${repeat.days.map((n) => BYDAY[n - 1]).join(',')}` }[repeat.type];
  p.task = { title, date: date || p.task.date, repeat, when: '', note };
  p.ev = { ...p.ev, title, rrule, start: addDays(p.ev.start, moved), end: addDays(p.ev.end, moved) };
  p.hours = p.hours.map((d) => addDays(d, moved)); p.dated = true;
}

/** Pasa de evento a tarea y al revés. */
export function switchKind(p) { p.kind = p.kind === 'task' ? 'event' : 'task'; }
export const switchLabel = (p) => (p.kind === 'task' ? 'Mejor en el calendario' : 'Mejor como tarea');

/**
 * Abre el formulario con lo que Rit ha entendido, para corregirlo.
 * onDone: con los cambios hechos (si devuelve false, el formulario no se cierra). label: el texto de su botón.
 */
export async function editPlan(p, { onDone, onChange, label }) {
  if (p.kind === 'expense') {
    const { openExpenseForm } = await import('./money.js');
    openExpenseForm(null, { draft: p.exp, onSave: (x) => { p.exp = x; onDone(); } });
    return;
  }
  const set = p.kind === 'event' ? setEvent : setTask;
  const opts = { label, onSave: (data) => { set(p, data); return onDone(); }, other: { label: switchLabel(p), onTap: (data) => { set(p, data); switchKind(p); onChange(); } } };
  if (p.kind === 'event') openEventForm({ ...opts, draft: { ...p.ev, reminders: remindersOf(p) } });
  else openTaskForm({ ...opts, draft: { ...p.task, note: [p.task.when, p.task.note].filter(Boolean).join(' · ') } });
}

/* ---------- Cómo se apunta ---------- */

/** Lo guarda y devuelve lo que dice Rit al terminar. Si no se puede, lanza el error. */
export async function savePlan(p) {
  if (p.kind === 'expense') {
    Money.saveExpense({ ...p.exp, source: 'rit' });
    return `¡Apuntado! ${money(p.exp.amount)} en ${Money.category(p.exp.categoryId).name}`;
  }
  if (p.kind === 'event') {
    const { title, start, allDay } = p.ev;
    const r = await Events.create({ ...p.ev, reminders: Events.googleOn() ? remindersOf(p) : null });
    if (r && r.source === 'pending') return 'Sin conexión: se subirá a Google en cuanto vuelva';
    return `¡Hecho! ${title}, ${midText(relDay(start))}${allDay ? '' : ` a las ${hhmm(start)}`}`;
  }
  const { title, date, repeat, when, note } = p.task, single = repeat.type === 'none';
  Tasks.save({ title, note: [when, note].filter(Boolean).join(' · '), repeat: single ? once() : repeat, date: single ? date : null });
  return single ? `¡Apuntado! ${title}, ${midText(relDay(fromKey(date)))}` : `¡Apuntado! ${title} · ${Tasks.repeatWords(repeat)}`;
}
