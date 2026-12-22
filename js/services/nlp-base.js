// Las piezas con las que se leen los números, las fechas y las horas: las comparten nlp.js (la frase) y nlp-alerts.js
// (los avisos). Todo va en minúsculas y sin tildes.

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DAYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
export const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const NUM = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, 'treinta y uno': 31, 'treinta y una': 31,
  cuarenta: 40, cincuenta: 50, primero: 1,
};
export const NUMW = Object.keys(NUM).sort((a, b) => b.length - a.length).join('|');
export const N0 = `(?:\\d{1,2}|${NUMW})(?![\\d:.]\\d)`;
export const N = `(\\d{1,2}|${NUMW})`;
export const toNum = (s) => (s == null ? null : /^\d+$/.test(s) ? parseInt(s, 10) : NUM[s] ?? null);
export const MON = `(${MONTHS.join('|')})`;
export const DOW = `(${DAYS.join('|')})`;
export const PART = '(manana|tarde|noche|madrugada)';
// Lo que sigue a una «y» y no son los minutos: «a las 8 y una hora antes», «a las 8 y media hora antes»
const NOT_MINUTES = '(?! (?:horas?|dias?|semanas?|h)\\b| (?:minutos?|min) (?:antes|de antelacion))';
/** «5», «5:30», «5 y media», «5 menos cuarto», «5 en punto», «5 de la tarde». Son cinco grupos, los que pide readTime. */
export const TIME = `${N}(?:(?::|\\.|h)(\\d{2}))?(?: ?(?:h|hs|hrs|horas)\\b)?(?: en punto)?(?: y (media|cuarto|pico|${NUMW}|[0-5]?\\d)\\b${NOT_MINUTES})?(?: menos (cuarto|${NUMW}|[0-5]?\\d))?(?: en punto)?(?: (?:de|por|en) la ${PART})?`;
/** Si solo se dice la parte del día y hay que poner una hora. */
export const PART_HOUR = { manana: 9, tarde: 17, noche: 21, madrugada: 6 };

/** Quita tildes letra a letra para que las posiciones coincidan con el texto original. */
export const fold = (s) => [...String(s)].map((c) => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')[0] || c).join('');
/** ¿Está alguna de estas palabras, entera? */
export const word = (src, s) => new RegExp(`(?:^|[^\\p{L}])(?:${src})(?![\\p{L}])`, 'u').test(s);

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const setTime = (d, h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
export const isoDow = (d) => ((d.getDay() + 6) % 7) + 1;
export const nextDow = (today, dow, strictlyFuture) => { const diff = (dow - isoDow(today) + 7) % 7; return addDays(today, diff === 0 && strictlyFuture ? 7 : diff); };

/** Lo que ha encontrado TIME, en números. exact: no hay duda de si es de la mañana o de la tarde («17:00», «05:30»). */
export const readTime = (hh, mm, plus, minus, part) => {
  let h = toNum(hh), m = mm ? +mm : 0;
  if (h == null || h > 24 || m > 59) return null;
  if (plus) m = plus === 'media' ? 30 : plus === 'cuarto' ? 15 : plus === 'pico' ? 0 : toNum(plus) || 0;
  if (minus) { m = 60 - (minus === 'cuarto' ? 15 : toNum(minus) || 0); h -= 1; }
  return { h: h === 24 ? 0 : h, m, part: part || null, exact: /^0\d/.test(hh) || h > 12 || h === 0 };
};
