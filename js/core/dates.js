// Utilidades de fechas (en el idioma elegido; el español es el de siempre).
import { lang, locale } from './i18n.js';
// Las fechas "de calendario" se guardan como 'AAAA-MM-DD' (sin zona horaria).
const pad = (n) => String(n).padStart(2, '0');

export const key = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => key(new Date());
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMonths = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); return x; };
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const isSameDay = (a, b) => key(a) === key(b);
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
/** Día de la semana con lunes = 1 … domingo = 7 */
export const isoDow = (d) => ((d.getDay() + 6) % 7) + 1;
export const diffDays = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86400000);
export const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ES = lang() === 'es';
const fmt = (opts) => new Intl.DateTimeFormat(locale(), opts);
const F = {
  long: fmt({ weekday: 'long', day: 'numeric', month: 'long' }),
  medium: fmt({ weekday: 'long', day: 'numeric', month: 'short' }),
  dayMonth: fmt({ day: 'numeric', month: 'long' }),
  dayShortMonth: fmt({ day: 'numeric', month: 'short' }),
  weekday: fmt({ weekday: 'long' }),
  weekdayShort: fmt({ weekday: 'short' }),
  month: fmt({ month: 'long' }),
  monthYear: fmt({ month: 'long', year: 'numeric' }),
};

/** El mes abreviado, sin punto ni «de»: «23 dic» y, en catalán, «23 des» (el sistema escribe «23 de des.»). */
const brief = (s) => (ES ? s.replace('.', '') : lang() === 'ca' ? s.replace(/(?<=\d) (?:de |d['’])/g, ' ').replace(/\./g, '') : s);
export const longDate = (d) => cap(F.long.format(d));
/** La misma fecha con el mes abreviado, para cuando no cabe entera: «Miércoles, 23 dic» */
export const mediumDate = (d) => cap(brief(F.medium.format(d)));
export const dayMonth = (d) => F.dayMonth.format(d);
export const dayShortMonth = (d) => brief(F.dayShortMonth.format(d));
/** De un día a otro, en corto: «21–27 dic», «28 dic – 3 ene» */
export const dayRange = (a, b) => (F.dayShortMonth.formatRange && a.getFullYear() === b.getFullYear() ? (ES ? F.dayShortMonth.formatRange(a, b) : brief(F.dayShortMonth.formatRange(a, b))) : `${dayShortMonth(a)} – ${dayShortMonth(b)}`);
export const weekdayName = (d) => cap(F.weekday.format(d));
export const monthName = (d) => cap(F.month.format(d));
export const monthYear = (d) => (ES ? cap(F.monthYear.format(d)).replace(' de ', ' ') : cap(F.monthYear.format(d)));
const DOW = { es: 'LMXJVSD', ca: ['Dl', 'Dt', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg'], en: 'MTWTFSS', fr: 'LMMJVSD', pt: 'STQQSSD', it: 'LMMGVSD', de: 'MDMDFSS' };
export const DOW_SHORT = [...(DOW[lang()] || DOW.es)];
export const DOW_NAMES = ES ? ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
  : [...Array(7)].map((_, i) => F.weekday.format(new Date(2024, 0, 1 + i)));

/** Los días en los que toca algo, con palabras: «Los lunes y jueves», «Every Monday and Thursday»… (1 = lunes … 7 = domingo) */
export function onDays(days) {
  const id = lang(), names = days.map((d) => DOW_NAMES[d - 1]);
  const list = (l) => (Intl.ListFormat ? new Intl.ListFormat(locale()).format(l) : l.join(', '));
  if (id === 'ca') return `Els ${list(names.map((n) => (n.endsWith('s') ? n : `${n}s`)))}`;
  if (id === 'en') return `Every ${list(names)}`;
  if (id === 'fr') return `Tous les ${list(names.map((n) => `${n}s`))}`;
  if (id === 'pt') return `${days[0] > 5 ? 'Todos os' : 'Todas as'} ${list(names.map((n) => `${n.replace('-feira', '')}s`))}`;
  if (id === 'it') return `Ogni ${list(names)}`;
  if (id === 'de') return `Jeden ${list(names)}`;
  return `Los ${list(names.map((n) => (n.endsWith('s') ? n : `${n}s`)))}`;
}

/** "Hoy", "Mañana", "Ayer", "Jueves", "Jueves 8 ene" */
export function relDay(d, { withDate = false } = {}) {
  const n = diffDays(new Date(), d);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  if (n > 1 && n < 7 && !withDate) return weekdayName(d);
  return `${weekdayName(d)}, ${dayShortMonth(d)}`;
}

/** Un día o un mes en mitad de una frase: en minúscula, menos en inglés y en alemán, que los escriben con mayúscula. */
export const midText = (s) => (['en', 'de'].includes(lang()) && !['Hoy', 'Mañana', 'Ayer'].includes(s) ? s : s.toLowerCase());

/** "en 3 días", "mañana", "hoy" */
export function inDays(n) {
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n < 0) return n === -1 ? 'ayer' : `hace ${-n} días`;
  if (n < 7) return `en ${n} días`;
  if (n < 14) return 'en 1 semana';
  if (n < 45) return `en ${Math.round(n / 7)} semanas`;
  const m = Math.round(n / 30.4);
  return m <= 1 ? 'en 1 mes' : `en ${m} meses`;
}

export function greeting(d = new Date()) {
  const h = d.getHours(), [noon, night] = { es: [13, 21], ca: [13, 21], pt: [12, 20] }[lang()] || [12, 18]; // «Good evening» empieza antes que «Buenas noches»
  if (h >= 6 && h < noon) return 'Buenos días';
  if (h >= noon && h < night) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Lunes de la semana de una fecha, como 'AAAA-MM-DD'. Sirve para agrupar por semanas. */
export const weekKey = (d = new Date()) => key(addDays(startOfDay(d), -(isoDow(d) - 1)));

/** "hace un momento", "hace 5 min", "hace 2 h", "ayer", "hace 3 días" */
export function ago(ts, now = Date.now()) {
  const m = Math.round((now - ts) / 60000);
  if (m < 2) return 'hace un momento';
  if (m < 60) return `hace ${m} min`;
  const hrs = Math.round(m / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const d = diffDays(new Date(ts), new Date(now));
  return d <= 1 ? 'ayer' : `hace ${d} días`;
}
