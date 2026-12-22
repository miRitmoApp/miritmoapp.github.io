// Avisos de los eventos: cuántos (0, 1 o 2) y con cuánta antelación.
// Quien avisa es Google Calendar (su app o el calendario del teléfono); Ritmo solo le dice cuándo.
// Se guardan en minutos antes de que empiece, como los pide Google: de 0 a 40.320 (cuatro semanas).
// En los eventos de todo el día Google cuenta desde las 00:00, así que «1 día antes a las 9:00» son 900 minutos.
// Por eso mismo no se puede avisar el propio día por la mañana: Google no acepta avisos después de que empiece.
import { get, update } from '../core/store.js';
import * as G from '../services/google.js';

export const HOUR = 60, DAY = 1440, WEEK = 7 * DAY;
const MAX = 4 * WEEK;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Lo que se puede elegir, por grupos (así sale en el selector del teléfono). */
export const CHOICES = [
  { label: '', list: [0] },
  { label: 'Minutos', list: [5, 10, 15, 20, 30, 45] },
  { label: 'Horas', list: [HOUR, 90, ...range(2, 12).map((n) => n * HOUR)] },
  { label: 'Días', list: range(1, 6).map((n) => n * DAY) },
  { label: 'Semanas', list: range(1, 4).map((n) => n * WEEK) },
];
/** Eventos de todo el día: solo días y semanas (la hora se elige aparte). */
export const DAY_CHOICES = CHOICES.slice(3);

/** Sin repetidos, dentro de lo que acepta Google y del más lejano al más cercano. */
export const clean = (list) => [...new Set((list || []).map(Math.round).filter((m) => m >= 0 && m <= MAX))].sort((a, b) => b - a);
export const same = (a, b) => clean(a).join() === clean(b).join();

/** «30 minutos antes», «1 hora antes», «2 días antes»… */
export function label(min) {
  if (min === 0) return 'Al empezar';
  if (min % WEEK === 0) return min === WEEK ? '1 semana antes' : `${min / WEEK} semanas antes`;
  if (min % DAY === 0) return min === DAY ? '1 día antes' : `${min / DAY} días antes`;
  if (min % HOUR === 0) return min === HOUR ? '1 hora antes' : `${min / HOUR} horas antes`;
  if (min === 90) return '1 hora y media antes';
  return min < HOUR ? `${min} minutos antes` : `${Math.floor(min / HOUR)} h ${min % HOUR} min antes`;
}
/** Los avisos en una línea: «1 día antes · 1 hora antes». */
export const summary = (list) => (clean(list).map(label).join(' · ') || 'Sin aviso');

/* ---------- Eventos de todo el día: día + hora ---------- */
const pad = (n) => String(n).padStart(2, '0');
export function dayParts(min) {
  const days = Math.ceil(min / DAY), m = days * DAY - min;
  return { days, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` };
}
export function fromDayParts(days, time) {
  const [hh, mm] = time.split(':').map(Number);
  return Math.max(0, days * DAY - (hh * 60 + mm));
}

/** Los avisos de un evento de todo el día en una línea: «1 día antes, a las 09:00». */
export const summaryDay = (list) => (clean(list).map((m) => { const { days, time } = dayParts(m); return `${label(days * DAY)}, a las ${time}`; }).join(' · ') || 'Sin aviso');

/** Cuándo llegará el aviso de un evento que empieza en `start`. */
export const at = (start, min) => new Date(start.getTime() - min * 60000);

/* ---------- Con qué avisos nace un evento ---------- */
const TIMED_PAIR = [DAY, HOUR];
const DAY_PAIR = [fromDayParts(1, '09:00'), fromDayParts(1, '20:00')]; // el día antes, por la mañana y por la tarde

/** Los que hayas elegido como «siempre»; si no, los que ya tiene tu Google Calendar (de fábrica, 30 minutos). */
export function defaults() {
  const own = get().settings.eventReminders;
  const google = G.defaultReminders();
  return clean(own || (google ? google.popup : [30])).slice(0, 2);
}
export const setDefaults = (list) => update((s) => { s.settings.eventReminders = clean(list); }, { silent: true });
export const forNew = (allDay) => (allDay ? DAY_PAIR.slice(0, defaults().length) : defaults());

/** Los de siempre que aún llegan a tiempo. Si ya es tarde para todos: al empezar o, si es de todo el día, la tarde de antes. */
export function inTime(start, allDay, repeats) {
  const usual = forNew(allDay), soon = (m) => at(start, m) > new Date();
  if (repeats || !usual.length) return usual;
  const left = usual.filter(soon);
  return left.length ? left : (allDay ? DAY_PAIR : [0]).filter(soon).slice(-1);
}

/** El aviso que se propone al pasar de uno a dos: el que mejor acompaña al que ya hay. */
export function partner(min, allDay) {
  if (allDay) return min > DAY_PAIR[1] ? DAY_PAIR[1] : DAY_PAIR[0];
  return min >= DAY ? HOUR : DAY;
}
/** Avisos con los que empezar al elegir «1 aviso» o «2 avisos» desde cero. */
export function starter(n, allDay) {
  const d = forNew(allDay);
  if (d.length >= n) return d.slice(0, n);
  return n === 2 ? (allDay ? DAY_PAIR : TIMED_PAIR) : (allDay ? DAY_PAIR.slice(0, 1) : [30]);
}

/** Qué avisos lleva un evento ya creado: { list } o { auto: true } si usa los de Google. null = no se sabe. */
export function of(ev) {
  if (ev.source === 'pending') return ev.reminders ? { list: ev.reminders } : { auto: true };
  return ev.source === 'google' ? ev.rem || null : null;
}
