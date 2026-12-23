// Avisos de los eventos: cuántos (0, 1 o 2) y con cuánta antelación.
// Quien avisa es Google Calendar (su app o el calendario del teléfono); Ritmo solo le dice cuándo.
// Se guardan en minutos antes de que empiece, como los pide Google: de 0 a 40.320 (cuatro semanas).
// En los eventos de todo el día se cuenta desde las 00:00, así que «1 día antes a las 9:00» son 900 minutos.
// «El mismo día a las 9:00» llega después de que empiece: son −540. Google no los admite; los pone services/day-alerts.js.
import { get, update } from '../core/store.js';
import { key } from '../core/dates.js';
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
/** Eventos de todo el día: el mismo día, días y semanas antes (la hora se elige aparte). */
export const DAY_CHOICES = [CHOICES[0], ...CHOICES.slice(3)];

/** Sin repetidos, dentro de lo que se puede avisar y del más lejano al más cercano. */
export const clean = (list) => [...new Set((list || []).map(Math.round).filter((m) => m > -DAY && m <= MAX))].sort((a, b) => b - a);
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
  const days = Math.max(0, Math.ceil(min / DAY)), m = days * DAY - min;
  return { days, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` };
}
export function fromDayParts(days, time) {
  const [hh, mm] = time.split(':').map(Number);
  return days * DAY - (hh * 60 + mm);
}
/** «El mismo día», «1 día antes»… */
export const dayLabel = (days) => (days ? label(days * DAY) : 'El mismo día');

/** Los avisos de un evento de todo el día en una línea: «1 día antes, a las 09:00». */
export const summaryDay = (list) => (clean(list).map((m) => { const { days, time } = dayParts(m); return `${dayLabel(days)}, a las ${time}`; }).join(' · ') || 'Sin aviso');

/** Cuándo llegará el aviso de un evento que empieza en `start`. Los del mismo día, a la hora que marque el reloj. */
export function at(start, min) {
  if (min >= 0) return new Date(start.getTime() - min * 60000);
  const d = new Date(start); d.setMinutes(d.getMinutes() - min); return d;
}

/* ---------- Con qué avisos nace un evento ---------- */
const DAY_PAIR = [fromDayParts(1, '09:00'), fromDayParts(0, '09:00')]; // de todo el día: a las nueve, el día antes y el mismo día

/** Los que hayas elegido como «siempre»; si no, los que ya tiene tu Google Calendar (de fábrica, 30 minutos). */
export function defaults(allDay = false) {
  const { eventReminders: own, dayReminders: ownDay } = get().settings;
  if (allDay) return ownDay ? clean(ownDay).slice(0, 2) : DAY_PAIR.slice(0, defaults().length);
  const google = G.defaultReminders();
  return clean(own || (google ? google.popup : [30])).slice(0, 2);
}
export const setDefaults = (list, allDay = false) => update((s) => { s.settings[allDay ? 'dayReminders' : 'eventReminders'] = clean(list); }, { silent: true });

/** Para quedarse con los avisos que aún pueden llegar. Sin saber cuándo empieza el evento, valen todos. */
const onTime = (start) => (min) => !start || at(start, min) > new Date();
/** Si el evento de todo el día es hoy: dentro de una o dos horas, en punto. */
const laterToday = (start, hours) => { const h = new Date().getHours() + hours; return start && key(start) === key() && h < 24 ? [-h * HOUR] : []; };

/** Los de siempre que aún llegan a tiempo. Si ya es tarde para todos: al empezar o, si es de todo el día, esa mañana. */
export function inTime(start, allDay, repeats) {
  const usual = defaults(allDay);
  if (repeats || !usual.length) return usual;
  const left = usual.filter(onTime(start));
  return left.length ? left : (allDay ? DAY_PAIR : [0]).filter(onTime(start)).slice(-1);
}

/** El aviso que se propone al pasar de uno a dos: el que mejor acompaña al que ya hay. */
export function partner(min, allDay, start = null) {
  const eve = fromDayParts(1, '20:00'), evening = fromDayParts(0, '17:00');
  const list = !allDay ? [min >= DAY ? HOUR : DAY, HOUR, 30, 10, 0]
    : [...(min > 0 ? [DAY_PAIR[1], eve, evening] : [DAY_PAIR[0], eve, evening, DAY_PAIR[1]]), ...laterToday(start, 2), ...laterToday(start, 1)];
  return list.find((m) => m !== min && onTime(start)(m)) ?? list[0];
}

/** Avisos con los que empezar al elegir «1 aviso» o «2 avisos» desde cero. start: cuándo empieza el evento, si se sabe. */
export function starter(n, allDay, start = null) {
  const list = defaults(allDay).filter(onTime(start)).slice(0, n);
  if (!list.length) {
    const from = allDay ? [...DAY_PAIR, ...laterToday(start, 1)] : [n === 2 ? DAY : 30, 30, 0];
    list.push(from.find(onTime(start)) ?? from[0]);
  }
  return clean(list.length < n ? [...list, partner(list[0], allDay, start)] : list);
}

/** Qué avisos lleva un evento ya creado: { list } o { auto: true } si usa los de Google. null = no se sabe. */
export function of(ev) {
  if (ev.source === 'pending') return ev.reminders ? { list: ev.reminders } : { auto: true };
  return ev.source === 'google' ? ev.rem || null : null;
}
