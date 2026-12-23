// Entiende frases dichas o escritas («el jueves a las 5 dentista») y las convierte en un evento o en una tarea.
// Funciona sin internet, sin IA y sin enviar tu voz a ningún sitio. El vocabulario está en nlp-words.js y, en otros
// idiomas, nlp-langs.js pasa antes a español las fechas, las horas y las órdenes.
//
// Cómo lee una frase:
//   1. Correcciones: «a las 5, no, a las 6» → se queda con lo último.
//   2. Avisos: «…avísame una hora antes».
//   3. Repetición, fecha, hora y duración. Cada trozo que entiende lo aparta, para que no acabe en el título.
//   4. Lo que queda es lo que hay que hacer: sin «oye Rit, apúntame que», sin muletillas y en lo esencial.
//      Si se ha dicho más de lo que cabe en un título, la frase entera va a la nota: no se pierde nada.
//   5. Con todo eso decide si va al calendario o a tus tareas.
import { lang, t } from '../core/i18n.js';
import { dayShortMonth } from '../core/dates.js';
import { toSpanish, asSaid } from './nlp-langs.js';
import { findAlerts } from './nlp-alerts.js';
import { MONTHS, DAYS, BYDAY, NUMW, N0, N, toNum, MON, DOW, PART, TIME, PART_HOUR, fold, word, startOfDay, addDays, setTime, isoDow, nextDow, readTime } from './nlp-base.js';
import * as W from './nlp-words.js';

const pad = (n) => String(n).padStart(2, '0');
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/** Espacios, comillas y «5:00 p. m.» (así escribe las horas el iPhone a veces) en limpio. */
function tidy(text) {
  return String(text || '').replace(/[«»“”"]/g, '').replace(/[’`´]/g, "'").replace(/\u00a0/g, ' ')
    .replace(/(\d{1,2})((?:[:.]\d{2})?) ?([ap])\. ?m\.?(?!\p{L})|(\d{1,2})((?:[:.]\d{2})?) ?([ap])m(?![\p{L}])/giu, (_, h1, m1, p1, h2, m2, p2) => {
      const hh = +(h1 || h2), am = (p1 || p2).toLowerCase() === 'a';
      return `${hh}${m1 || m2 || ''} de la ${am ? (hh === 12 ? 'madrugada' : 'manana') : hh >= 8 && hh !== 12 ? 'noche' : 'tarde'}`;
    })
    .replace(/\s+/g, ' ').trim();
}

/* ---------- 1–3. Correcciones, avisos, fechas y horas ---------- */

/** «A las 5, no, a las 6» → «a las 6». «El lunes, digo, el martes» → «el martes». */
function corrected(text) {
  const OOPS = '(?:[,.]? ?\\b(?:no|digo|perdon|que diga|quiero decir|mejor dicho|mejor|espera|ay|uy|bueno)\\b[,.]?)+ ?';
  const aTime = `(?:a |sobre |hacia |para )?(?:las|la) (?:\\d{1,2}|${NUMW})(?:[:.]\\d{2})?(?: y (?:media|cuarto|${NUMW}))?(?: menos (?:cuarto|${NUMW}))?(?: de la (?:manana|tarde|noche))?`;
  const aDay = `(?:para )?(?:(?:el|este) )?(?:pasado manana|manana|hoy|${DAYS.join('|')}|dia \\d{1,2}|\\d{1,2} de (?:${MONTHS.join('|')}))`;
  for (const x of [aTime, aDay]) { const m = new RegExp(`\\b${x}${OOPS}(?=${x}\\b)`).exec(fold(text)); if (m) text = text.slice(0, m.index) + text.slice(m.index + m[0].length); }
  return text;
}

// Fiestas con fecha fija. Solo cuentan como fecha si se dicen como tal («en Nochevieja», «cena de Nochebuena»)
const FEASTS = [['nochebuena', 12, 24], ['navidad', 12, 25], ['san esteban|sant esteve', 12, 26], ['nochevieja|fin de ano', 12, 31], ['ano nuevo', 1, 1], ['reyes', 1, 6], ['san valentin', 2, 14], ['sant jordi', 4, 23], ['san juan|sant joan', 6, 24], ['halloween', 10, 31]];
// Momentos sin hora exacta: [cómo se dice, parte del día, hora si hay que poner una, cómo se apunta en la nota]
const MOMENTS = [
  ['a primera hora de la tarde', 'tarde', 16, 'A primera hora de la tarde'], ['a primera hora(?: de la manana)?', 'manana', 8, 'A primera hora'],
  ['a ultima hora de la tarde', 'tarde', 20, 'A última hora de la tarde'], ['a ultima hora(?: de la manana)?', null, null, 'A última hora'],
  ['a media manana', 'manana', 11, 'A media mañana'], ['a media tarde', 'tarde', 18, 'A media tarde'],
  ['despues de comer', 'tarde', 16, 'Después de comer'], ['despues de cenar', 'noche', 22, 'Después de cenar'], ['antes de comer', 'manana', 13, 'Antes de comer'], ['antes de cenar', 'tarde', 20, 'Antes de cenar'],
  ['(?:despues|al salir) (?:de clase|del? (?:cole|colegio|insti|instituto|trabajo|curro))', 'tarde', 17, 'Después de clase'],
];
export const PART_LABEL = { manana: 'Por la mañana', tarde: 'Por la tarde', noche: 'Por la noche', madrugada: 'De madrugada' };

/** Aparta de la frase los avisos, la repetición, la fecha, la hora y la duración. plain: sin buscar avisos. */
function read(original, now, plain = false) {
  let src = fold(original);
  const spans = [], today = startOfDay(now);
  const r = { date: null, until: null, fixed: false, time: null, hour: null, minute: 0, endHour: null, endMinute: 0, duration: null, part: null, moment: null, soft: null, before: false,
    repeat: null, days: [], every: null, alerts: null, relative: null, plusDay: 0, alt: null };

  // Busca un patrón, guarda su posición para quitarlo del título y lo «tapa» para no leerlo dos veces.
  const take = (re, fn) => {
    const m = (typeof re === 'string' ? new RegExp(re) : re).exec(src);
    if (!m) return false;
    if (fn(m) === false) return false;
    const start = m.index + (m[0].length - m[0].trimStart().length);
    spans.push([start, m.index + m[0].trimEnd().length]);
    src = src.slice(0, m.index) + ' '.repeat(m[0].length) + src.slice(m.index + m[0].length);
    return true;
  };

  // --- Avisos: «avísame una hora antes», «con dos avisos, uno el día antes y otro…» (nlp-alerts.js)
  if (!plain) {
    r.alerts = findAlerts(src, {
      when: (x) => { const w = read(x, now, true); return { date: w.date, time: w.time, part: w.part, moment: w.relative == null ? null : inMinutes(now, w.relative), rest: w.rest }; },
      doing: (x) => { const s = unwrap(read(x, now, true).rest).s; return isAction(s, lang()) && !word(W.MEET, fold(s).split(' ')[0]); },
      words: (x) => content(x, now),
    });
    for (const [a, b] of r.alerts.spans) { spans.push([a, b]); src = src.slice(0, a) + ' '.repeat(b - a) + src.slice(b); }
  }

  // --- Repeticiones
  const DAYW = DAYS.map((d) => (d.endsWith('s') ? d : `${d}s?`)).join('|');
  if (take(/\b(?:todos los dias )?(?:entre semana|de lunes a viernes|(?:los |en )?dias laborables|(?:los )?dias de diario|los dias de (?:clase|cole))\b/, () => { r.repeat = 'weekdays'; }));
  else if (take(/\b(?:todos los|cada|los) (?:fines de semana|fin de semana|findes?)\b/, () => { r.repeat = 'custom'; r.days = [6, 7]; }));
  else if (take(`\\b(?:todos los|todas las|cada|los) (${DAYW})((?:(?:, ?| y | e | )(?:los )?(?:${DAYW}))*)\\b`, (m) => {
    r.days = [...new Set((m[1] + ' ' + (m[2] || '')).split(/[^a-z]+/).map((w) => DAYS.indexOf(DAYS.includes(w) ? w : w.replace(/s$/, '')) + 1).filter((n) => n > 0))].sort();
    if (!r.days.length) return false;
    r.repeat = r.days.join() === '1,2,3,4,5' ? 'weekdays' : 'custom';
  }));
  else if (take(`\\bcada ${N} (dias|semanas|meses|anos)\\b`, (m) => { const n = toNum(m[1]); if (!n) return false; r.repeat = 'every'; r.every = { n, unit: { dias: 'DAILY', semanas: 'WEEKLY', meses: 'MONTHLY', anos: 'YEARLY' }[m[2]] }; }));
  else if (take(/\b(?:todos los dias|cada dia|a diario|diariamente)\b/, () => { r.repeat = 'daily'; }));
  else if (take(/\b(?:todas las|cada|por las) (mananas?|tardes?|noches?)\b/, (m) => { r.repeat = 'daily'; r.part = m[1].replace(/s$/, ''); }));
  else if (take(/\b(?:todas las semanas|cada semana|semanalmente)\b/, () => { r.repeat = 'weekly'; }));
  else if (take(/\b(?:todos los meses|cada mes|mensualmente)\b/, () => { r.repeat = 'monthly'; }));
  else take(/\b(?:todos los anos|cada ano|anualmente)\b/, () => { r.repeat = 'yearly'; });

  // --- Dentro de un rato: «en una hora», «dentro de 20 minutos»
  take(`\\b(?:dentro de|en|de aqui a) (?:(media hora)|(?:(?:una )?hora y media)|${N} (horas?|minutos?|min))(?: y (media))?\\b`, (m) => {
    r.relative = m[1] ? 30 : m[3] ? toNum(m[2]) * (/^hora/.test(m[3]) ? 60 : 1) + (m[4] ? 30 : 0) : 90;
  });

  // --- Momentos y partes del día (antes que «mañana» como día)
  for (const [re, part, hour, say] of MOMENTS) if (take(`\\b${re}\\b`, () => { r.part = part; r.soft = hour; r.moment = say; })) break;
  // «9 de la noche», sin «a las»
  take(`(?<![\\d:.])(?<!(?:las|la|a|y|hasta|dia|de) )\\b${N}(?:[:.](\\d{2}))?(?: y (media|cuarto))? de la ${PART}\\b`, (m) => { const x = readTime(m[1], m[2], m[3], null, m[4]); if (!x) return false; r.part = m[4]; r.said = x; });
  take(/\besta (manana|tarde|noche|madrugada)\b/, (m) => { r.part = m[1]; r.date = today; });
  take(/\b(por la|de la|en la|a la) (manana|tarde|noche|madrugada)\b/, (m) => { if (m[1] === 'a la' && m[2] === 'manana') return false; r.part = r.part || m[2]; });
  take(/\bde madrugada\b/, () => { r.part = 'madrugada'; });

  // --- Fechas relativas
  const SURE = '(?: mismo| sin falta)*';
  take(`\\bpasado manana${SURE}\\b`, () => { r.date = addDays(today, 2); });
  take(`\\bmanana${SURE}\\b`, () => { r.date = r.date && r.date > today ? r.date : addDays(today, 1); });
  take(`\\b(?:hoy|ahora mismo)${SURE}\\b|^ahora\\b`, () => { r.date = r.date || today; });
  take(`\\b(?:dentro de|en|de aqui a) ${N} (dias|dia|semanas|semana|meses|mes)\\b`, (m) => {
    const n = toNum(m[1]); if (!n) return false;
    if (m[2].startsWith('dia')) r.date = addDays(today, n);
    else if (m[2].startsWith('semana')) { r.date = addDays(today, n * 7); r.inWeeks = true; }
    else { r.date = new Date(today); r.date.setMonth(r.date.getMonth() + n); }
    r.fixed = true;
  });
  let nextWeek = false, nextMonth = false;
  take(/\b(?<!\bfin de )(?:(?:de|en|para|durante) )?(?:la )?(?<!\bfin de )(?:semana que viene|proxima semana|semana proxima|semana siguiente)\b/, () => { nextWeek = true; });
  take(/\b(?:(?:para|en) el |del? |el )?(?:mes que viene|proximo mes|mes proximo|mes siguiente)\b/, () => { nextMonth = true; });
  take(/\b(?:el )?(?:fin de semana|finde) (?=del? (?:dia )?\d)/, () => { r.weekend = true; });
  take(/\b(?:(este|el|proximo) )*(?:fin de semana|finde)( que viene| proximo)?\b/, (m) => { r.weekend = true; r.date = r.date || (isoDow(today) === 7 && !m[2] ? today : nextDow(today, 6, false)); });
  take(/\b(?:a )?(?:final(?:es)?|ultimos|fin) de(?:l)? mes\b/, () => { r.date = new Date(today.getFullYear(), today.getMonth() + 1, 0); r.fixed = true; });

  // --- Fechas concretas: «el 23 de enero», «23/12», «el día 5», «del 26 al 30»
  const dayIn = (d, mo, y) => { // el próximo día d (del mes mo, si se dijo)
    if (mo != null) { const x = new Date(y || today.getFullYear(), mo, d); return !y && x < today ? new Date(today.getFullYear() + 1, mo, d) : x; }
    if (nextMonth) return new Date(today.getFullYear(), today.getMonth() + 1, d);
    const x = new Date(today.getFullYear(), today.getMonth(), d); return x < today ? new Date(today.getFullYear(), today.getMonth() + 1, d) : x;
  };
  take(`\\b(?:del|desde el)(?: dia)? ${N}(?: de ${MON})? (?:al|hasta el)(?: dia)? ${N}(?: de ${MON})?\\b`, (m) => {
    const a = toNum(m[1]), b = toNum(m[3]); if (!a || !b || a > 31 || b > 31) return false;
    const mb = m[4] ? MONTHS.indexOf(m[4]) : null, ma = m[2] ? MONTHS.indexOf(m[2]) : mb != null ? (a <= b ? mb : (mb + 11) % 12) : null;
    r.date = dayIn(a, ma); r.until = new Date(r.date.getFullYear(), r.date.getMonth() + (b < a ? 1 : 0), b); r.fixed = true;
  });
  // «el 9 y el 10 de enero», «9, 10 y 11 de enero»: seguidos, son un solo evento de varios días
  take(`\\b(?:el |los )?(?:dias? )?${N}((?:, ?(?:el )?${N})*) y (?:el )?(?:dia )?${N} de ${MON}\\b`, (m) => {
    const all = m[0].match(/\d{1,2}/g) || [], days = all.length >= 2 ? all.map(Number) : [toNum(m[1]), toNum(m[4])], mo = MONTHS.indexOf(m[5]);
    if (days.some((d) => !d || d > 31) || days.some((d, i) => i && d !== days[i - 1] + 1)) return false;
    r.date = dayIn(days[0], mo); r.until = new Date(r.date.getFullYear(), mo, days[days.length - 1]); r.fixed = true;
  });
  take(`\\b(?:del?|desde el) ${DOW} (?:al?|hasta el) ${DOW}\\b`, (m) => { r.date = nextDow(today, DAYS.indexOf(m[1]) + 1, true); r.until = nextDow(r.date, DAYS.indexOf(m[2]) + 1, true); r.fixed = true; });
  take(`\\b(?:el )?(primer|primero|segundo|tercer|cuarto|ultimo) ${DOW} (?:de ${MON}|del? (?:proximo )?mes(?: que viene)?|del mes)\\b`, (m) => {
    const dow = DAYS.indexOf(m[2]) + 1, nth = { primer: 1, primero: 1, segundo: 2, tercer: 3, cuarto: 4, ultimo: 0 }[m[1]];
    const inMonth = (y, mo) => (nth ? addDays(nextDow(new Date(y, mo, 1), dow, false), (nth - 1) * 7) : addDays(nextDow(addDays(new Date(y, mo + 1, 1), -7), dow, false), 0));
    const mo = m[3] ? MONTHS.indexOf(m[3]) : today.getMonth() + (/que viene|proximo/.test(m[0]) ? 1 : 0);
    let d = inMonth(today.getFullYear(), mo); if (d < today) d = m[3] ? inMonth(today.getFullYear() + 1, mo) : inMonth(today.getFullYear(), mo + 1);
    r.date = d; r.fixed = true;
  });
  // «El jueves 5 tarde», «mañana 5 de la tarde»
  take(`(?<=\\b(?:${DAYS.join('|')}|hoy|manana)[ ,]+)${N}(?: (?:de|por) la)? (tarde|noche)\\b`, (m) => { const x = readTime(m[1], null, null, null, m[2]); if (!x || x.h > 12) return false; r.part = m[2]; r.said = x; });
  take(`\\b(?:el )?(?:dia )?${N} de ${MON}(?: (?:de|del) (\\d{4}))?\\b`, (m) => {
    const d = toNum(m[1]); if (!d || d > 31) return false;
    r.date = dayIn(d, MONTHS.indexOf(m[2]), m[3] ? +m[3] : null); r.fixed = true;
  });
  take(/\b(?:el )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, (m) => {
    const d = +m[1], mo = +m[2] - 1; if (d > 31 || mo > 11 || mo < 0) return false;
    r.date = dayIn(d, mo, m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null); r.fixed = true;
  });
  take(`\\b(?:(el|este|el proximo|el siguiente|este proximo) )?${DOW}(?: (?:que viene|proximo|siguiente|de esta semana))?(?: (?:dia )?${N}(?! de la| y| menos|:|h\\b|\\.\\d))?\\b`, (m) => {
    const dow = DAYS.indexOf(m[2]) + 1, n = toNum(m[3]);
    if (r.inWeeks) { r.date = addDays(r.date, dow - isoDow(r.date)); return; } // «el jueves de dentro de dos semanas»
    if (r.fixed) return; // «el viernes 8 de enero»: manda el día y el mes
    if (n && n <= 31) { r.date = dayIn(n); r.fixed = true; } // «el jueves 8»
    else r.date = nextWeek ? addDays(nextDow(today, 1, true), dow - 1) : nextDow(today, dow, m[1] !== 'este');
    nextWeek = false;
  });
  if (!r.fixed) take(`\\b(?:el dia|el|dia) ${N}\\b(?! de la| y (?:media|cuarto)| menos|:|h\\b|\\.\\d| ?(?:€|euros?|%))`, (m) => {
    const d = toNum(m[1]); if (!d || d > 31) return false;
    r.date = dayIn(d); r.fixed = true; nextMonth = false;
  });
  // «Antes del jueves»: el último día para hacerlo es el miércoles, y en la nota queda dicho por qué
  if (r.date) for (const [a, b] of [...spans]) {
    const m = /\bantes del?\s*$/.exec(src.slice(0, a)); if (!m) continue;
    r.limit = r.date; r.before = true;
    spans.push([m.index, a]); src = src.slice(0, m.index) + ' '.repeat(a - m.index) + src.slice(a);
    const eve = addDays(r.date, -1); if (eve >= today) r.date = eve;
    break;
  }
  if (!r.date && nextWeek) r.date = nextDow(today, 1, true);
  if (!r.date && nextMonth) r.date = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  if (!r.date) for (const [name, mo, d] of FEASTS) {
    const day = () => { r.date = dayIn(d, mo - 1); r.fixed = true; };
    if (take(`\\b(?:en|para|por|(?:en |para )?el dia de) (?:${name})\\b`, day)) break;
    // «cena de Nochebuena», «Nochevieja en casa de Pablo»: es fecha y también parte del título
    if (new RegExp(`^(?:${name})\\b|\\b(?:cena|comida|fiesta|cabalgata|verbena|cotillon|sopar|dinar|festa|revetlla) de (?:${name})\\b`).test(src)) { day(); if (/cabalgata de reyes/.test(src)) r.date = dayIn(5, 0); break; }
  }

  // --- Horas
  const about = src.replace(W.PEOPLE, ' ');
  // Los partidos y los entrenos: entre semana «a las 9» suelen ser las 21:00; el fin de semana, las 9:00
  const match = word(W.MATCH, src), weekend = isoDow(r.date || today) > 5;
  const hints = { night: word(W.EVENING, src), early: word(W.MORNING, about), dawn: word(W.DAWN, about), maybeEarly: word(W.MAYBE_EARLY, src),
    office: word(W.OFFICE, src) || (match && weekend), match: match && !weekend };
  const guess = (h, dp) => pickHour(h, dp, hints);
  const NOT_HOURS = '(?! ?(?:anos|euros?|€|personas|minutos|min\\b|km|kilos|paginas|meses|dias|semanas|veces|%))';
  const L = '(?:las |la )?';
  const gotRange = take(`\\b(?:de|desde|entre) +${L}${TIME} +(?:a|hasta|y) +${L}${TIME}${NOT_HOURS}`, (m) => {
    const a = readTime(m[1], m[2], m[3], m[4], m[5]), b = readTime(m[6], m[7], m[8], m[9], m[10]);
    if (!a || !b) return false;
    const dp = a.part || b.part || r.part;
    const from = guess(a, a.part || dp); let to = guess(b, b.part || dp).h;
    if (to <= from.h && to + 12 < 24) to += 12;
    r.time = a; r.hour = from.h; r.minute = a.m; r.endHour = to; r.endMinute = b.m; r.part = dp;
  });
  if (!gotRange) {
    const set = (x) => { if (!x) return false; const g = guess(x, x.part || r.part); r.time = x; r.hour = g.h; r.minute = x.m; r.plusDay = g.plus; r.alt = g.alt; };
    if (r.said) set(r.said);
    else take(`\\b(a eso de|alrededor de|a partir de|antes de|despues de|pasadas|a|sobre|hacia|para|desde|de) (?:las|la) ${TIME}(?:(?:,| o)? (?:las )?${N0} y (?:media|cuarto|pico)| o (?:a )?(?:las|la) ${N0})?`, (m) => { if (set(readTime(m[2], m[3], m[4], m[5], m[6])) === false) return false; if (m[1] === 'antes de') r.before = true; })
      || take(`(?:^|(?<=\\s{2}|, ))(?:las|la) ${TIME}`, (m) => set(readTime(m[1], m[2], m[3], m[4], m[5])))
      || take(`\\b(?:las|la) ${TIME}(?=\\s*(?:$|[,.;])|\\s{2})`, (m) => set(readTime(m[1], m[2], m[3], m[4], m[5])))
      || take(/\b(?:a )?(\d{1,2})[:.](\d{2})(?: ?h\b)?(?! ?(?:€|euros?|eur|kg|km|g|l|%)\b)(?![\d,.]\d)/, (m) => (+m[1] > 23 || +m[2] > 59 ? false : set(readTime(m[1], m[2]))))
      || take(/(?<!\b(?:durante|por|cada|unas|otras|dentro de|de aqui a|en) )\b(?:a (\d{1,2})|([7-9]|1\d|2[0-3])) ?(?:h|hs|hrs|horas)\b(?! de )/, (m) => set(readTime(m[1] || m[2])))
      || take(/\b(?:al?|hacia el|sobre el) mediodia\b/, () => { r.hour = word(W.LUNCH, src) ? 14 : 12; r.time = { h: r.hour, m: 0, exact: true }; })
      || take(/\ba (?:la )?medianoche\b/, () => { r.hour = 0; r.plusDay = 1; r.time = { h: 0, m: 0, exact: true }; });
    if (r.hour != null) take(`\\bhasta (?:las |la )?${TIME}`, (m) => {
      const x = readTime(m[1], m[2], m[3], m[4], m[5]); if (!x) return false;
      let eh = guess(x, x.part || r.part).h; if (eh <= r.hour && eh + 12 < 24) eh += 12;
      r.endHour = eh; r.endMinute = x.m;
    });
  }

  // --- Duración. Sin hora se queda en el título: «leer media hora»
  if (r.hour != null) {
    take(`\\b(?:durante |por )?(?:${N} horas? y media|una hora y media|hora y media)\\b`, (m) => { r.duration = (toNum(m[1]) || 1) * 60 + 30; })
      || take(`\\b(?:durante|por) ${N} (horas?|minutos?|min)\\b`, (m) => { r.duration = toNum(m[1]) * (m[2].startsWith('h') ? 60 : 1); })
      || take(/\b(?:durante )?media hora\b(?! (?:de|antes) ?)/, () => { r.duration = 30; });
  }

  if (r.weekend && r.date && !r.until && isoDow(r.date) === 6) r.sunday = addDays(r.date, 1);
  r.rest = leftover(original, spans);
  return r;
}

/**
 * De «las 5» a una hora de 24 h. El iPhone escribe «5:00» o «5:30» aunque digas «las cinco (y media)», así que los
 * minutos no quieren decir que sea por la mañana; un cero delante («05:30») sí.
 * alt: la otra hora posible cuando no está claro, para poder cambiarla con un toque.
 */
function pickHour(x, part, { night, early, dawn, office, maybeEarly, match }) {
  const h = x.h, sure = (v, plus = 0) => ({ h: v, plus, alt: null });
  if (x.exact) return sure(h);
  if (part === 'noche') return h === 12 ? sure(0, 1) : h <= 5 ? sure(h, 1) : sure(h + 12); // las 12 o la 1 de la noche ya son del día siguiente
  if (part === 'tarde') return sure(h < 12 ? h + 12 : 12);
  if (part === 'manana' || part === 'madrugada') return sure(h === 12 ? 0 : h);
  if (h === 12) return sure(12);
  if ((dawn && h >= 3) || (early && h >= 7)) return sure(h);
  if (night && h >= 7) return sure(h + 12);
  if (h <= 7) return { h: h + 12, plus: 0, alt: h >= 6 && maybeEarly ? h : null }; // «a las 5» casi siempre es por la tarde
  if (match && h <= 10) return { h: h + 12, plus: 0, alt: h };
  return { h, plus: 0, alt: h <= 10 && !office ? h + 12 : null };
}

/** El momento que es dentro de tantos minutos, sin segundos sueltos. */
const inMinutes = (now, n) => new Date(Math.ceil((now.getTime() + n * 60000) / 60000) * 60000);

/**
 * Cuándo es un aviso a hora fija («la noche de antes», «el mismo día a las 9»). Si no se dice si es de la mañana o de la
 * tarde: el día de antes, por la tarde («a las 9» son las 21:00, ya en casa); el mismo día, la última que llega a tiempo
 * o, si es de todo el día, por la mañana («a las 9») salvo que suene a tarde («a las 5»).
 */
function alertAt(a, start, now, allDay) {
  if (a.when) return a.when;
  const day = a.date || addDays(startOfDay(start), -a.days), x = a.time || { part: 'manana' };
  if (x.h == null) return setTime(day, PART_HOUR[x.part], 0);
  if (x.exact || x.part) { const g = pickHour(x, x.part, {}); return setTime(addDays(day, g.plus), g.h, x.m); }
  const [am, pm] = [x.h % 12, (x.h % 12) + 12].map((h) => setTime(day, h, x.m)), same = +startOfDay(start) === +day;
  if (same && allDay) { const l = x.h > 7 && x.h < 12 ? [am, pm] : [pm, am]; return l.find((d) => d > now) || l[0]; }
  const early = !same && (a.date ? x.h > 7 : x.h > 10); // un día que se ha dicho, como cualquier otra hora; «el día antes», por la tarde
  const order = early ? [am, pm] : [pm, am];
  return order.find((d) => d < start && d > now) || order[0];
}

/** Cuántos minutos antes de que empiece es un aviso. Los del mismo día de algo de todo el día, en negativo y según el reloj. */
const minutesTo = (at, start, allDay) => (allDay && +startOfDay(at) === +startOfDay(start) ? -(at.getHours() * 60 + at.getMinutes()) : Math.round((start - at) / 60000));

/** Lo que queda de la frase al apartar fechas y horas, sin las preposiciones que las unían («para el jueves»). */
function leftover(original, spans) {
  const f = fold(original), id = lang(), pre = new RegExp(`(?:^|\\s)(?:${W.LANG.es.pre}${id === 'es' ? '' : `|${W.LANG[id].pre}`}),?\\s*$`);
  const cut = spans.map(([a, b]) => {
    for (let m; (m = pre.exec(f.slice(0, a)));) a = m.index;
    return [a, b];
  }).sort((x, y) => x[0] - y[0]);
  let out = '', at = 0;
  for (const [a, b] of cut) { if (a > at) out += `${original.slice(at, a)} `; at = Math.max(at, b); }
  return (out + original.slice(at)).replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/^[,.;:\-\s]+|[,.;:\-\s]+$/g, '');
}

/* ---------- 4. Qué hay que hacer ---------- */

/** Quita la forma de pedirlo («oye Rit, apúntame una tarea que sea…») y se queda con lo pedido. */
function unwrap(text) {
  const L = W.LANG[lang()] || W.LANG.es;
  let s = text, asked = null, nudge = false, shopping = false, ordered = false;
  const eat = (src) => { const m = new RegExp(`^(?:${src})(?:(?<=')|(?=$|[\\s,.:;!?]))[\\s,.:;!?]*`).exec(fold(s)); if (!m) return false; s = s.slice(m[0].length); return true; };
  for (let i = 0; i < 14 && s; i++) {
    if (eat(W.REMIND)) { nudge = true; eat('de que|para que|del|de|que|para') || eat(L.link); continue; }
    if (eat(W.CALLED) || eat(W.REQUEST) || eat(W.ORDER)) { ordered = true; continue; }
    if (eat(W.FILL)) continue;
    if (eat(W.A_TASK)) { asked = 'task'; eat(W.NAMED) || eat('para|de'); continue; }
    if (eat(W.AN_EVENT)) { asked = 'event'; eat(W.NAMED) || eat('para|de'); continue; }
    if (eat(W.TO_TASKS)) { asked = 'task'; eat('que|de'); continue; }
    if (eat(W.TO_CALENDAR)) { asked = 'event'; eat('que|de'); continue; }
    if (eat(W.SHOPPING)) { asked = 'task'; shopping = true; continue; }
    if ((asked || ordered) && eat(W.NAMED)) continue;
    if ((asked || nudge) && L !== W.LANG.es && eat(L.link)) continue;
    break;
  }
  // Al final: «…en el calendario», «…y eso», «…¿vale?»
  for (let i = 0; i < 4 && s; i++) {
    const f = fold(s);
    const m = new RegExp(`(?:^|[\\s,]+)(?:(${W.TO_TASKS})|(${W.TO_CALENDAR})|(${W.SHOPPING})|(?:${W.TAIL}))[\\s,.;!?¿]*$`).exec(f) || /[\s]*,\s*(?:no|si|vale)[\s?!.]*$/.exec(f);
    if (!m) break;
    if (m[1]) asked = asked || 'task'; if (m[2]) asked = asked || 'event'; if (m[3]) { asked = 'task'; shopping = true; }
    s = s.slice(0, m.index);
  }
  s = s.replace(/^[¿¡\s,.;:]+|[\s,.;:?!]+$/g, '');
  { const m = lang() === 'es' && W.BEGINS.test(fold(s)) ? null : new RegExp(L.trailing || W.TRAILING).exec(fold(s)); if (m && fold(s).slice(0, m.index).includes(' ')) s = s.slice(0, m.index); else if (m && !/ e$/.test(fold(s))) s = s.slice(0, m.index); }
  if (shopping && s && !fold(s).includes(fold(L.buy.replace('{}', '').trim()))) s = L.buy.replace('{}', lang() === 'de' ? s : s.charAt(0).toLowerCase() + s.slice(1));
  return { s, asked, nudge };
}

const ROOM = 52; // letras que caben bien en un título (dos líneas en el móvil); lo demás, a la nota
const LOOSE = new Set('a al de del y e o u en con para por que el la los las un una unos unas mis tus sus sobre hacia desde els amb dels als pel pels uns unes the a an of for with and to at in on le les du des et avec pour os as um uma do da com il lo gli i di per der die das und mit fur zu'.split(' '));
const PREPS = ['a', 'al', 'en', 'con', 'para', 'por', 'desde', 'hasta', 'sobre', 'que', 'antes', 'despues', 'cuando', 'donde', 'for', 'with', 'at', 'in', 'avec', 'pour', 'com', 'mit', 'fur', 'per', 'amb', 'des', 'fins'];

/** ¿Es algo que se hace («comprar pan») y no una cita («dentista»)? */
function isAction(s, id) {
  const words = fold(s).split(/[\s,]+/), w = (W.LANG[id] || W.LANG.es).inf;
  if (id === 'de') return words.length > 1 && /^(?:[a-zäöüß]+(?:en|ern|eln)|sein)$/.test(s.split(/\s+/).pop());
  return !!w && (w.test(words[0]) || W.LANG.es.inf.test(words[0]) && id === 'es');
}

const NAMES = /^(?:javier|xavier|pilar|oscar|cesar|edgar|omar|ander|esther|ester|walter|itziar|olivier|roger|didier|xabier|jennifer|heather|peter)$/; // acaban como un verbo
/**
 * «Médico y llevar los papeles»: lo que hay que hacer o llevar a una cita no es su nombre; va a la nota.
 * Devuelve [la cita, lo demás].
 */
function aside(s, id) {
  const and = `(?:y|${(W.LANG[id] || W.LANG.es).and})`;
  for (const m of fold(s).matchAll(new RegExp(`(?:,(?: ${and})?| ${and}) (?:(?:(?:tengo|tenemos|hay|habra) )?que )?(?=([a-zñ\\d]+)(?:-[a-z]+)?(?: ([a-zñ\\d]+))?)`, 'g'))) {
    const left = s.slice(0, m.index), rest = s.slice(m.index + m[0].length), last = fold(left).split(' ').pop();
    if (isAction(left, id) || W.LANG.es.inf.test(last) || left.split(' ').every((w) => LOOSE.has(fold(w)))) continue;
    const does = id === 'de' ? isAction(rest, id) && [W.VISIT, W.DAY_EVENT, W.CLASS_EVENT].some((l) => word(l, fold(left))) : m[2] && isAction(m[1], id) && !NAMES.test(m[1]) && !/^\p{Lu}/u.test(rest) && (id !== 'en' || /^(?:the|a|an|my|some|his|her|our|it|them|him|me|to|for|up|out|with|all|more|there|at|early|\d+)$/.test(m[2]));
    if (does) return [left, rest];
  }
  return [s, ''];
}

/** Deja la frase en un título («tengo que ir a entregar los pedidos a Correos porque…» → «Entregar los pedidos a Correos»). */
function toTitle(text, id, event) {
  const L = W.LANG[id] || W.LANG.es;
  let s = text.replace(W.NOISE, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/^[,.;:\s]+|[,.;:\s]+$/g, '');
  const said = s;
  if (!s) return { title: '', detail: '', location: '', duty: false };
  if (id === 'es') { const m = W.BEGINS.exec(fold(s)); if (m) { const what = s.slice(0, m[1].length), verb = s.slice(m[1].length + 1); s = event === 'timed' ? what : `${cap(verb)} ${what.charAt(0).toLowerCase()}${what.slice(1)}`; } }
  let duty = false;
  // Alemán: «Brot zu kaufen» → «Brot kaufen», «Mama anzurufen» → «Mama anrufen»
  if (id === 'de') s = s.replace(/ zu (?=\p{L}+(?:en|ern|eln)$)/u, ' ').replace(/(?<=\b(?:an|auf|ab|ein|aus|raus|rein|runter|rauf|hoch|mit|vor|weg|her|hin|zurück|vorbei|nach|um|teil|fest|los|bei|zusammen|weiter))zu(?=\p{L}+(?:en|ern|eln)$)/u, '');
  { const m = id === 'es' && W.SELF.exec(fold(s)); if (m) { duty = true; s = `${m[2]}${m[1]}${s.slice(m[0].length)}`; } }
  // Sin «tengo que», «me gustaría», «es»…
  for (let pass = 0; pass < 5; pass++) {
    const m = new RegExp(`^(?:${W.LEADS})(?=\\s)\\s*`).exec(fold(s)); if (!m || m[0].length >= s.length) break;
    if (/que|gustaria|quiero|necesito|voy|vamos|toca|debo|deberia/.test(m[0])) duty = true;
    s = s.slice(m[0].length);
  }
  for (const [re, to] of W.CONJ) { const m = re.exec(fold(s)); if (m) { s = to + s.slice(m[0].length); break; } }
  // «ir a comprar» → «comprar» (pero «ir al médico» se queda)
  { const m = /^(?:ir|irme|pasar|pasarme) (?:a|por) (?=([a-zñ]+))/.exec(fold(s)); if (m && W.LANG.es.inf.test(m[1])) s = s.slice(m[0].length); }
  // «con la Nerea» → «con Nerea», «llamar al Marc» → «llamar a Marc»
  if (id !== 'ca') s = s.replace(/(?<=^|\s)([Cc]on|para) (?:el|la) (?=\p{Lu}\p{Ll})/gu, '$1 ')
    .replace(/(?<=^|\s)([Cc]umple(?:años)?|[Cc]asa|[Mm]adre|[Pp]adre|[Hh]erman[oa]|[Nn]ovi[oa]|[Rr]egalo) (?:de la|del) (?=\p{Lu}\p{Ll})/gu, '$1 de ')
    .replace(/^((?:[Ll]lamar|[Ee]scribir|[Aa]visar|[Pp]reguntar|[Ff]elicitar|[Aa]yudar|[Vv]er|[Vv]isitar|[Ii]nvitar|[Ee]sperar|[Rr]ecoger|[Aa]compañar|\p{L}+(?:ar|er|ir)le)(?= )[^,]*?) (?:al|a la) (?=\p{Lu}\p{Ll})/u, '$1 a ');
  // «Mañana a las 5 con Nerea» → «Quedar con Nerea»
  if (id === 'es' && /^con /.test(fold(s)) && event) s = `Quedar ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
  let extra = ''; [s, extra] = aside(s, id);
  const full = s;

  // Una cita se llama por lo que es: «ir a la peluquería» → «Peluquería» (pero «ir al banco» se queda)
  if (event) {
    const m = new RegExp(`^(?:${L.go})(?=[ ']|\\p{L})\\s*`, 'u').exec(fold(s)), what = m && fold(s.slice(m[0].length)).split(' ')[0];
    if (what && (word(W.VISIT, what) || word(W.OUTING, what) || word(W.DAY_EVENT, what))) s = s.slice(m[0].length);
  }
  // Se corta donde empieza la explicación
  { const f = ` ${fold(s)} `; let at = -1;
    const before = (i) => f.slice(1, i).split(' ').filter(Boolean).length;
    for (const c of W.CUTS) { const i = f.search(new RegExp(`[ ,]${c} `)); if (i > 0 && before(i) >= 2 && (at < 0 || i < at)) at = i; }
    // «mandar un correo al profesor para preguntarle…», «comprar harina para hacer un bizcocho»
    { const m = s.length > ROOM && / para (?=[a-zñ]+(?:ar|er|ir)(?:me|lo|la|le|los|las|les|se|nos)? )/.exec(f); if (m && before(m.index) >= 2 && (at < 0 || m.index < at)) at = m.index; }
    if (at > 0) s = s.slice(0, at - 1).replace(/[\s,.;:]+$/, '');
    // Una coma separa una frase nueva, salvo que sea una lista: «comprar leche, huevos y pan»
    const parts = s.split(/,\s*/);
    if (parts.length > 1) { let keep = 1; while (keep < parts.length && (/^\d/.test(parts[keep]) || parts[keep].split(' ').filter((w) => !LOOSE.has(fold(w))).length <= 3) && !W.WHY.test(fold(parts[keep])) && !W.LANG.es.inf.test(fold(parts[keep].split(' ')[0]))) keep++; s = parts.slice(0, keep).join(', '); if (keep === 1 && parts[0].split(' ').length < 2 && parts[1]) s = parts.slice(0, 2).join(', '); }
  }
  // El sitio de una cita va aparte: «cena en casa de Laura» → «Cena», en «Casa de Laura»
  let location = '';
  if (event && event !== 'day') {
    const m = new RegExp(`^(.+?) (${L.at}) (?:(?:${L.atArt}) )?(.+)$`, 'iu').exec(s);
    if (m) {
      const f = fold(m[3]), stop = f.search(/ (?:con|para|y|a|with|avec|com|mit|amb|per a) /);
      const place = stop > 0 ? m[3].slice(0, stop) : m[3], after = stop > 0 ? m[3].slice(stop) : '';
      const head = fold(m[1]);
      if (!W.NOT_PLACE.test(f) && place.split(' ').length <= 6 && !/^(?:cita|estar|pensar|ir|entrar|participar|hora|appointment|termin|rendez-vous|consulta|appuntamento|ser)$/.test(head) && (!isAction(m[1], id) || word(W.MEET, head))) {
        location = cap(id === 'fr' && fold(m[2]) === 'chez' ? `chez ${place}` : id === 'de' && fold(m[2]) === 'bei' ? `bei ${place}` : id === 'ca' ? place.replace(/^l'/i, '') : place);
        if (!W.NEEDS_PLACE.test(head)) s = m[1] + after; // «Reserva» a secas no dice nada: «Reserva en el Goiko»
      }
    }
  }
  // Sin artículo delante: «la peluquería» → «Peluquería». Y si es largo, tampoco dentro: «entregar pedidos de Vinted»
  { const m = new RegExp(`^(?:(?:${L.art})\\s+|(?:l'|un')(?=[a-z]))(?=\\S)`).exec(fold(s)); if (m) s = s.slice(m[0].length); }
  let words = s.split(' ').filter(Boolean);
  const isArt = (w) => new RegExp(`^(?:${W.LANG.es.art})$`).test(fold(w || ''));
  const long = (n = words.length) => words.slice(0, n).join(' ').length > ROOM;
  if (id === 'es' && long() && W.LANG.es.inf.test(fold(words[0])) && isArt(words[1])) words.splice(1, 1);
  if (long()) {
    // Se corta donde empieza otro trozo («…para la cena de Nochebuena»), no a media idea
    let n = words.length; while (n > 1 && long(n)) n--;
    let cut = n;
    for (let i = n; i >= 3; i--) if (PREPS.includes(fold(words[i] || ''))) { cut = i; break; }
    words = words.slice(0, cut);
  }
  while (words.length > 1 && LOOSE.has(fold(words[words.length - 1]).replace(/[,.;:]/g, ''))) words.pop();
  while (words.length > 1 && ['de', 'del', 'para', 'que', 'y', 'con', 'en', 'al', 'a', 'por', 'to', 'for', 'and', 'on', 'at', 'di', 'pour', 'et', 'zu', 'und', 'per', 'amb', 'i'].includes(fold(words[0]))) words.shift();
  const title = cap(words.map((w) => (W.BRANDS.includes(fold(w).replace(/[,.;:]/g, '')) ? cap(w) : w)).join(' ').replace(/[,.;:]+$/, '').trim()) || cap(full);
  if (LOOSE.has(fold(title))) return { title: '', detail: '', location, duty, said };

  // La nota guarda la frase entera solo si el título (y el sitio) se han quedado cortos
  const bare = (x) => fold(x).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !new RegExp(`^(?:${L.art}|${L.pre})$`).test(w) && !/^\p{L}$/u.test(w));
  const kept = new Set(bare(`${title} ${location}`)), whole = bare(event ? full.replace(new RegExp(`^(?:${L.go})\\s*`, 'iu'), '') : full);
  const detail = [whole.every((w) => kept.has(w)) ? '' : full, extra].filter(Boolean).map((x) => cap(x).replace(/\s*[.!?]?$/, '.')).join(' ');
  return { title, detail, location, duty, said };
}

/** Un título corto y, si hace falta, la frase entera para la nota. */
export function essence(input) {
  const { title, detail } = toTitle(unwrap(String(input || '')).s, lang(), false);
  return { title, detail };
}

/* ---------- 5. Evento o tarea ---------- */

/**
 * Lee una frase entera. Devuelve { kind: 'event' | 'task', event, task }: lo que Rit propone y también cómo quedaría
 * de la otra forma, para poder cambiarlo con un toque.
 */
export function understand(text, now = new Date()) { const { words, back } = toWords(text); return own(one(words, now), back); }

/** Lo mismo cuando en una frase caben varias cosas: «mañana peluquería a las 11 y dentista a las 5». Siempre una lista. */
export function understandAll(text, now = new Date()) {
  const { words: whole, back } = toWords(text), parts = split(whole, now);
  if (parts.length < 2) return [own(one(whole, now), back)];
  // «Mañana comprar pan y llamar a la abuela»: el día se dice una vez y vale para todo
  let base = {};
  const out = parts.map((p) => { const x = one(p, now, base); if (x.date) base = { date: x.date, part: x.part }; else if (x.part) base = { ...base, part: x.part }; return x; });
  // «Comprar pan y llamar a la abuela mañana»: también, si se dice al final (no en «comprar pan y mañana dentista a las 5»)
  const last = out[out.length - 1];
  const list = last.date && !WHEN_FIRST.test(fold(parts[parts.length - 1])) && out.slice(0, -1).every((x) => !x.date) ? parts.map((p) => one(p, now, { date: last.date, part: last.part })) : out;
  return list.map((x) => own(x, back));
}

/** La frase en limpio y, si es en otro idioma, con las fechas y las órdenes en español. back: cómo se habían dicho. */
function toWords(text) {
  const back = [], clean = tidy(text);
  return { words: corrected(lang() === 'es' ? clean : tidy(toSpanish(clean, lang(), back))), back };
}
/** El título y la nota, sin restos en español si se ha hablado en otro idioma. */
function own(x, back) {
  if (back.length) for (const o of [x.event, x.task]) for (const k of ['title', 'detail', 'location']) if (o[k]) o[k] = asSaid(o[k], back);
  return x;
}

/** Cuántas palabras dicen qué hay que hacer, sin contar cuándo, cómo se pide ni las que unen. */
const content = (x, now) => unwrap(read(x, now, true).rest).s.split(' ').filter((w) => w && !LOOSE.has(fold(w))).length;

/** Empieza por cuándo: «el viernes…», «mañana…», «a las 5…». */
const WHEN_FIRST = new RegExp(`^(?:(?:tambien|luego|despues) )?(?:a (?:las|la) |el |este |manana|pasado manana|hoy|por la (?:tarde|noche|manana)|esta (?:tarde|noche)|${DAYS.join('|')})`);

/** Corta la frase en las cosas que contiene. Ante la duda, no corta: mejor una de más que partir una por la mitad. */
function split(text, now) {
  const id = lang(), f = fold(text);
  // «El lunes y el miércoles entrenamiento a las 6» son dos citas iguales
  const days = new RegExp(`\\b(?:el |este )?${DOW}((?:(?:, | y )(?:el )?${DOW})+)\\b`).exec(f);
  if (days && !/\b(?:todos los|cada|los|de)\s$/.test(f.slice(0, days.index))) {
    const names = (days[0].match(new RegExp(DAYS.join('|'), 'g')) || []);
    if (new Set(names).size === names.length && names.length > 1) return names.map((d) => `${text.slice(0, days.index)}el ${d}${text.slice(days.index + days[0].length)}`);
  }
  const clock = new RegExp(`\\ba (?:las|la) (?:\\d{1,2}|${NUMW})\\b|\\b\\d{1,2}[:.]\\d{2}\\b|\\bmediodia\\b`);
  const dated = new RegExp(`\\b(?:hoy|manana|${DAYS.join('|')}|esta (?:tarde|noche)|\\d{1,2} de (?:${MONTHS.join('|')})|(?:el|dia) \\d{1,2})\\b`);
  const starts = new RegExp(`^(?:(?:tambien|luego|despues|ademas) )?(?:(?:tengo|tenemos|hay) que |que |a )?([a-zñ]+)`);
  const isDo = (x) => { const m = starts.exec(fold(x)); return !!m && isAction(id === 'de' ? x : m[1], id) && x.trim().split(' ').length >= 2; };
  const isErrand = (x) => isDo(x) && (W.ERRAND[id] || W.ERRAND.es).test(id === 'de' ? fold(x).replace(/[\s.!?]+$/, '') : starts.exec(fold(x))[1]);
  const alerts = read(text, now).alerts.spans.filter((x) => x[2]), noClock = !clock.test(f);
  // «…y recuérdame comprar pan»: otra orden es otra cosa
  const order = new RegExp(`^(?:(?:tambien|luego|despues|ademas) )?(?:${W.REMIND}|${W.REQUEST}|${W.ORDER})(?![a-zñ])`);

  // Dónde se podría cortar: en las comas, en la «y» y, si se dicta sin comas, delante de otro verbo
  const cuts = [];
  const and = `(?:y|${(W.LANG[id] || W.LANG.es).and})`;
  for (const m of f.matchAll(new RegExp(`[,.;]\\s+(?:${and}\\s+)?|\\s+${and}\\s+|\\s+(?=(?:luego|tambien|ademas|despues(?! de))\\s)`, 'g'))) cuts.push([m.index, m.index + m[0].length]);
  if (id === 'es' && noClock) for (const m of f.matchAll(/(?<=([a-zñ]+)\s[a-zñ]+)\s(?=([a-zñ]+)\s[a-zñ])/g)) {
    const prev = f.slice(0, m.index).split(/[\s,]+/).pop();
    if (W.LANG.es.inf.test(m[2]) && m[2] !== 'ser' && !LOOSE.has(prev) && !W.LANG.es.inf.test(prev) && !/^(?:que|voy|vamos|quiero|puedo|debo|toca|sin|tras|si|no|se|me|te|lo|la|mejor|poder|antes|despues|hoy|manana|recuerdame|apuntame|luego|tambien)$/.test(prev)) cuts.push([m.index, m.index + 1]);
  }
  cuts.sort((a, b) => a[0] - b[0]);
  const out = []; let from = 0;
  for (const [a, b] of cuts) {
    if (a < from) continue;
    const left = text.slice(from, a), right = text.slice(b), fr = fold(right), fl = fold(left);
    if (alerts.some(([x, y]) => a >= x && a < y) || new RegExp(`^(?:media|cuarto|pico|\\d|(?:${NUMW})\\b)`).test(fr)) continue; // no se parte un aviso ni una hora
    if (new RegExp(`\\b(?:${DAYS.join('|')})s?$`).test(fl) && new RegExp(`^(?:los )?(?:${DAYS.join('|')})`).test(fr)) continue; // «los lunes y miércoles»
    const next = cuts.find((c) => c[0] > b), piece = next ? right.slice(0, next[0] - b) : right;
    const doing = isDo(unwrap(read(left, now).rest).s);
    const tasks = doing ? isDo(piece) && !clock.test(fl) && !clock.test(fold(piece)) : isErrand(piece) && (clock.test(fl) || dated.test(fl));
    const dates = (clock.test(fl) && clock.test(fr)) || (WHEN_FIRST.test(fr) && (clock.test(fl) || dated.test(fl) || (doing && (clock.test(fr) || word(W.DAY_EVENT, fr) || word(W.VISIT, fr)))));
    if ((tasks || dates || order.test(fr)) && content(left, now) && content(right, now)) { out.push(left); from = b; }
  }
  out.push(text.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}

const ALL_DAY = /(?<![\p{L}\d])(?:(?:durante|dura|que dura|de) )?(?:todo el dia|all day(?: long)?|toute la journee|(?:o )?dia (?:todo|inteiro)|todo o dia|tutto il giorno|(?:den )?ganzen tag|ganztagig)(?! (?:hasta|until|que|siguiente))(?![\p{L}\d])/u;
/** base: el día y la parte del día que vienen de la frase anterior. */
function one(original, now, base = {}) {
  const id = lang(), today = startOfDay(now);
  // «…todo el día»: va al calendario y sin hora
  const whole = ALL_DAY.exec(fold(original)), allDay = !!whole;
  if (whole) original = `${original.slice(0, whole.index)} ${original.slice(whole.index + whole[0].length)}`.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
  const r = read(original, now), alerts = [...r.alerts.list];
  // «Recuérdame esta noche que a las 9 tengo dentista»: el dentista es lo primero que hay a esa hora después del aviso
  const told = alerts.find((a) => a.date || a.when);
  if (told && !r.date && !r.repeat && r.hour != null) {
    const day = startOfDay(told.date || told.when), same = setTime(day, r.hour, r.minute);
    r.date = alertAt(told, same, now) < same ? day : addDays(day, 1);
  }
  if (!r.date && !r.repeat && r.relative == null) { r.date = base.date || null; if (r.hour == null && !r.part) r.part = base.part || null; }
  // «El lunes comprar pan, avísame ese día a las 9»: algo que se hace se apunta a esa hora. «El lunes es el cumple de
  // Ana, avísame ese día a las 9» dura todo el día y avisa a esa hora
  if (r.date && r.hour == null && !r.part && r.relative == null && !allDay && isAction(fold(unwrap(r.rest).s), id)) {
    const i = alerts.findIndex((a) => a.days === 0);
    if (i >= 0) { const x = alerts[i].time || {}; r.hour = x.h == null ? PART_HOUR[x.part || 'manana'] : pickHour(x, x.part, { early: true }).h; r.minute = x.m || 0; alerts[i] = { min: 0 }; }
  }
  const { s, asked, nudge: reminded } = unwrap(r.rest), nudge = reminded || r.alerts.asked;
  const said = fold(s);

  // La fecha y la hora de inicio
  let start = null, timed = false, alt = null, date = r.date;
  if (r.relative != null) { start = inMinutes(now, r.relative); start.setSeconds(0, 0); timed = true; }
  else if (r.hour != null) {
    timed = true;
    if (date) { start = setTime(addDays(date, r.plusDay), r.hour, r.minute); if (r.alt != null) alt = setTime(date, r.alt, r.minute); }
    else {
      // Sin día: la próxima vez que sea esa hora. Dicho por la tarde, «a las 9» son las 9 de esta noche
      let h = r.hour;
      if (r.alt != null && r.alt > h && now.getHours() >= 17 && setTime(today, h, r.minute) <= now && setTime(today, r.alt, r.minute) > now) { r.alt = h; h += 12; }
      const next = (x) => { const d = setTime(addDays(today, r.plusDay), x, r.minute); return d <= now ? addDays(d, 1) : d; };
      start = next(h); if (r.alt != null) alt = next(r.alt);
    }
  }
  const action = isAction(said, id);
  const first = toTitle(s, id, false);
  const name = fold(first.title);
  // «Quedar con Ana» o «ir al médico» son citas aunque empiecen por un verbo
  const trip = /^Ir a \p{Lu}/u.test(first.title) && !W.BRANDS.includes(name.split(' ')[2]);
  const visit = trip || word(W.MEET, name.split(' ')[0]) || (/^ir (?:al|a la) /.test(name) && word(W.VISIT, name)) || W.HAPPENS.test(name);
  const doing = !visit && (action || isAction(first.title, id));
  const isDayEvent = !doing && (visit || word(W.VISIT, name.split(' ')[0]) || word(W.DAY_EVENT, name.split(' ').slice(0, 4).join(' ')));
  const yearly = r.repeat === 'yearly' || (isDayEvent && !r.repeat && !!r.date && word(W.YEARLY, name) && !/fiesta|cena|comida|regalo|party|dinner|gift|fete|cadeau|festa|jantar|prenda|cena|regalo|feier|geschenk/.test(said));

  // Una repetición empieza el primer día que toque
  const every = r.repeat && r.repeat !== 'every' ? r.repeat : r.every ? 'every' : null;
  if (r.repeat && !r.date && !timed) date = today;
  if (r.repeat && (r.days.length || r.repeat === 'weekdays')) {
    const on = r.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : r.days;
    let d = r.date || today;
    for (let i = 0; i < 8 && (!on.includes(isoDow(d)) || (timed && setTime(d, start.getHours(), start.getMinutes()) <= now)); i++) d = addDays(d, 1);
    date = d; if (timed) start = setTime(d, start.getHours(), start.getMinutes()); if (alt) alt = setTime(d, alt.getHours(), alt.getMinutes());
  }
  const rrule = yearly ? 'RRULE:FREQ=YEARLY' : { daily: 'RRULE:FREQ=DAILY', weekdays: 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'RRULE:FREQ=WEEKLY', monthly: 'RRULE:FREQ=MONTHLY', custom: `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((n) => BYDAY[n - 1]).join(',')}`, every: r.every && `RRULE:FREQ=${r.every.unit};INTERVAL=${r.every.n}` }[every] || null;

  // ¿Calendario o tareas?
  const moment = r.moment || r.part ? t(r.moment || PART_LABEL[r.part]) : null;
  let kind;
  if (asked) kind = asked;
  else if (r.before) kind = 'task';
  else if (timed) kind = every && !yearly ? (word(W.CLASS_EVENT, said) || every === 'every' || every === 'monthly' ? 'event' : 'task') : 'event';
  else if (every) kind = ['every', 'monthly', 'yearly'].includes(every) ? 'event' : 'task'; // las tareas no se repiten cada 3 días o cada mes; el calendario sí
  else if (moment && r.part) kind = doing ? 'task' : 'event';
  else kind = r.until || (isDayEvent && date) || (allDay && date) ? 'event' : 'task';
  // Las tareas no avisan: si ha pedido un aviso, va al calendario, que es quien puede darlo
  const forAlert = kind === 'task' && asked !== 'task' && !!(alerts.length || r.alerts.count || (nudge && (timed || r.part)));
  if (forAlert) { kind = 'event'; if (r.limit) date = r.limit; }

  // El evento
  const known = !!(start || date), vague = !timed && r.part ? r.part : null;
  if (!timed && r.part && !every && (kind === 'event')) { const h = r.soft ?? PART_HOUR[r.part]; start = setTime(date || today, h, 0); if (!date && start <= now) start = addDays(start, 1); timed = true; }
  else if (!timed && r.part) { /* como evento, si se cambia con un toque */ start = setTime(date || today, r.soft ?? PART_HOUR[r.part], 0); if (!date && start <= now) start = addDays(start, 1); }
  const evTimed = timed || !!(start && r.part);
  let evStart = start || (date ? new Date(date) : null), evEnd = null;
  if (evStart) {
    if (!evTimed) evEnd = addDays(r.until || r.sunday || evStart, 1);
    else if (r.endHour != null) { evEnd = setTime(evStart, r.endHour, r.endMinute); if (evEnd <= evStart) evEnd = addDays(evEnd, 1); if (evEnd - evStart > 16 * 3600000) evEnd = new Date(evStart.getTime() + 3600000); }
    else evEnd = new Date(evStart.getTime() + (r.duration || (nudge && doing ? 30 : 60)) * 60000);
  }
  const evT = toTitle(s, id, evTimed ? 'timed' : 'day');
  // Los avisos, en minutos antes de que empiece. Los que son a una hora fija (pinned) no se mueven si luego se cambia la del evento
  let reminders = [], needs = null;
  const pinned = [];
  if (alerts.length && !evStart) needs = 'day';
  else for (const a of alerts) {
    if (a.min == null) { const at = alertAt(a, evStart, now, !evTimed), m = minutesTo(at, evStart, !evTimed); if (m >= 0 || (!evTimed && m > -1440)) pinned.push(m); }
    else if (evTimed) reminders.push(a.min);
    else if (a.min && a.min % 1440 === 0) reminders.push(a.min - 540); // «un día antes» de algo de todo el día: a las 9
    else needs = 'hour'; // «una hora antes», pero no ha dicho la hora
  }
  reminders.push(...pinned);
  if (!reminders.length && r.alerts.count > 1) reminders = evTimed ? [1440, 60] : [900, -540];
  // «Recuérdame a las 5 llamar…» quiere el aviso a esa hora, no antes
  if (!reminders.length && evTimed && !r.before && (r.alerts.atTime || (nudge && doing) || r.relative != null || word(W.ALARM, name))) reminders = [0];
  if (r.alerts.mute) { reminders = []; pinned.length = 0; }
  const deadline = r.limit ? t(`Antes del ${dayShortMonth(r.limit)}`) : r.before && start ? t(`Antes de las ${pad(start.getHours())}:${pad(start.getMinutes())}`) : null;
  if (deadline || (!evTimed && r.moment)) evT.detail = [deadline || moment, evT.detail].filter(Boolean).join('. ').replace(/([^.])$/, '$1.');
  const event = { title: evT.title, detail: evT.detail, location: evT.location, start: evStart, end: evEnd, allDay: !evTimed, rrule, understood: known, alt: evTimed && alt && !r.part ? alt : null, vague: evTimed ? vague : null, needs, pinned,
    reminders: reminders.length || r.alerts.mute ? [...new Set(reminders)].filter((m) => m <= 40320).sort((a, b) => b - a).slice(0, 2) : null };

  // La tarea
  let repeat = 'none', days = [];
  if (r.repeat === 'daily' || r.repeat === 'weekdays') repeat = r.repeat;
  else if (r.repeat === 'custom') { repeat = 'custom'; days = r.days; }
  else if (r.repeat === 'weekly') { repeat = 'custom'; days = [isoDow(date || today)]; }
  const exact = timed && (r.hour != null || r.relative != null);
  // Lo que se repite de una forma que las tareas no tienen («cada 3 días», «cada mes») se queda escrito en la nota
  const cadence = r.repeat && repeat === 'none' ? t(r.every ? `Se repite cada ${r.every.n} ${{ DAILY: 'días', WEEKLY: 'semanas', MONTHLY: 'meses', YEARLY: 'años' }[r.every.unit]}` : `Se repite cada ${r.repeat === 'yearly' ? 'año' : 'mes'}`) : null;
  const task = { title: first.title, detail: first.detail, repeat, days,
    date: repeat === 'none' && known ? startOfDay(date || start) : null,
    time: exact && !r.before && start ? `${pad(start.getHours())}:${pad(start.getMinutes())}` : null,
    moment: [deadline || (exact ? null : moment), cadence].filter(Boolean).join(' · ') || null };
  return { kind, asked, forAlert, nudge, event, task, date: r.date, part: r.hour == null ? r.part : null };
}

/** ¿Se ha quedado a medias? («apúntame que mañana a las 5 tengo…»). Sirve para no cortar el dictado antes de tiempo. */
export function unfinished(text) {
  const last = fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean).pop();
  return !!last && (W.HANGING.has(last) || !understand(text).task.title);
}

/** La frase, como evento del calendario. */
export const parseEvent = (text, now = new Date()) => understand(text, now).event;
/** La frase, como tarea: «mañana comprar pan», «todos los lunes y jueves sacar la basura»… */
export const parseTask = (text, now = new Date()) => understand(text, now).task;
