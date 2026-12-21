// Entiende frases en español como "el jueves a las 5 dentista" y las convierte en un evento.
// Funciona sin internet y sin enviar tu voz a ningún sitio. En otros idiomas, nlp-langs.js pasa antes las fechas y horas a español.
import { lang } from '../core/i18n.js';
import { toSpanish } from './nlp-langs.js';

const prep = (text) => (lang() === 'es' ? text : toSpanish(text, lang()));

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const NUM = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, 'treinta y uno': 31, 'treinta y una': 31,
  primero: 1,
};
const NUMW = Object.keys(NUM).sort((a, b) => b.length - a.length).join('|');
const N = `(\\d{1,2}|${NUMW})`;
const toNum = (s) => (s == null ? null : /^\d+$/.test(s) ? parseInt(s, 10) : NUM[s] ?? null);
const MON = `(${MONTHS.join('|')})`;
const DOW = `(${DAYS.join('|')})`;

// Quita tildes letra a letra para que las posiciones coincidan con el texto original.
const fold = (s) => [...s.toLowerCase()].map((c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '') || c).join('');

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const isoDow = (d) => ((d.getDay() + 6) % 7) + 1;

export function parseEvent(text, now = new Date()) { return readEvent(prep(text), now); }

function readEvent(text, now = new Date()) {
  const original = String(text || '').replace(/\s+/g, ' ').trim();
  let src = fold(original);
  const spans = [];
  const today = startOfDay(now);
  let date = null, hour = null, minute = 0, endHour = null, endMinute = 0, durationMin = null, daypart = null, rrule = null;

  // Busca un patrón, guarda su posición para quitarlo del título y lo "tapa" para no leerlo dos veces.
  const take = (re, fn) => {
    const m = re.exec(src);
    if (!m) return false;
    const start = m.index + (m[0].length - m[0].trimStart().length);
    const res = fn(m);
    if (res === false) return false;
    spans.push([start, m.index + m[0].length]);
    src = src.slice(0, m.index) + ' '.repeat(m[0].length) + src.slice(m.index + m[0].length);
    return true;
  };

  // --- Repeticiones: "todos los lunes", "cada día"
  take(new RegExp(`\\b(?:todos los|todas las|cada) (dias|dia|semanas|semana|meses|mes|${DAYS.join('|')})\\b`), (m) => {
    const w = m[1];
    if (w.startsWith('dia')) rrule = 'RRULE:FREQ=DAILY';
    else if (w.startsWith('semana')) rrule = 'RRULE:FREQ=WEEKLY';
    else if (w.startsWith('mes')) rrule = 'RRULE:FREQ=MONTHLY';
    else {
      const i = DAYS.indexOf(w);
      rrule = `RRULE:FREQ=WEEKLY;BYDAY=${['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'][i]}`;
      date = nextDow(today, i + 1, true);
    }
  });

  // --- Partes del día (antes que "mañana" como día)
  take(/\b(esta|por la|de la|en la|a la) (manana|tarde|noche|madrugada)\b/, (m) => {
    if (m[1] === 'a la' && m[2] === 'manana') return false;
    daypart = m[2];
    if (m[1] === 'esta') date = date || today;
  });
  take(/\besta (noche)\b/, () => { daypart = 'noche'; date = date || today; });

  // --- Fechas relativas
  take(/\bpasado manana\b/, () => { date = addDays(today, 2); });
  take(/\b(?:para )?manana\b/, () => { date = addDays(today, 1); });
  take(/\b(?:para )?hoy\b/, () => { date = today; });
  take(new RegExp(`\\b(?:dentro de|en) ${N} (dias|dia|semanas|semana|meses|mes)\\b`), (m) => {
    const n = toNum(m[1]); if (!n) return false;
    if (m[2].startsWith('dia')) date = addDays(today, n);
    else if (m[2].startsWith('semana')) date = addDays(today, n * 7);
    else { date = new Date(today); date.setMonth(date.getMonth() + n); }
  });
  take(/\b(?:la )?(?:semana que viene|proxima semana|semana proxima)\b/, () => { date = date || nextDow(today, 1, true); });
  take(/\b(?:este|el) (?:fin de semana|finde)\b/, () => { date = date || nextDow(today, 6, false); });

  // --- Fechas concretas: "el 23 de enero", "23/12", "el día 5"
  take(new RegExp(`\\b(?:el )?(?:dia )?${N} de ${MON}(?: (?:de|del) (\\d{4}))?\\b`), (m) => {
    const d = toNum(m[1]), mo = MONTHS.indexOf(m[2]); if (!d || d > 31) return false;
    let y = m[3] ? +m[3] : today.getFullYear();
    let cand = new Date(y, mo, d);
    if (!m[3] && cand < today) cand = new Date(y + 1, mo, d);
    date = cand;
  });
  take(/\b(?:el )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, (m) => {
    const d = +m[1], mo = +m[2] - 1; if (d > 31 || mo > 11) return false;
    let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
    let cand = new Date(y, mo, d);
    if (!m[3] && cand < today) cand = new Date(y + 1, mo, d);
    date = cand;
  });
  take(new RegExp(`\\b(?:el|este|el proximo|el siguiente|este proximo)? ?${DOW}(?: (que viene|proximo|siguiente))?(?: ${N}(?! de la| y| menos|:|h\\b))?\\b`), (m) => {
    const dow = DAYS.indexOf(m[1]) + 1;
    const dayNum = toNum(m[3]);
    if (dayNum && dayNum <= 31) {
      // "el jueves 8": busca el próximo jueves que caiga en día 8 (o el día 8 más cercano)
      let d = new Date(today.getFullYear(), today.getMonth(), dayNum);
      if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, dayNum);
      date = d;
    } else date = date && rrule ? date : nextDow(today, dow, true);
  });
  take(new RegExp(`\\bel (?:dia )?${N}\\b(?! de la| y| menos|:|h\\b)`), (m) => {
    const d = toNum(m[1]); if (!d || d > 31) return false;
    let cand = new Date(today.getFullYear(), today.getMonth(), d);
    if (cand < today) cand = new Date(today.getFullYear(), today.getMonth() + 1, d);
    date = cand;
  });

  // --- Horas
  const H = `(?:las |la )?${N}(?:(?::|\\.|h)(\\d{2}))?(?: ?(?:h|horas|hrs)\\b)?(?: y (media|cuarto|${N.slice(1, -1)}))?(?: menos (cuarto|${N.slice(1, -1)}))?(?: (?:de la|por la) (manana|tarde|noche|madrugada))?`;
  const readTime = (hh, mm, plus, minus, dp) => {
    let hr = toNum(hh), mi = mm ? +mm : 0;
    if (hr == null || hr > 24) return null;
    if (plus) mi = plus === 'media' ? 30 : plus === 'cuarto' ? 15 : toNum(plus) || 0;
    if (minus) { mi = 60 - (minus === 'cuarto' ? 15 : toNum(minus) || 0); hr -= 1; }
    return { hr, mi, dp };
  };
  // Rango: "de 5 a 7", "desde las 10 hasta las 12", "entre las 4 y las 6"
  const range = new RegExp(`\\b(?:de|desde|entre) ${H} (?:a|hasta|y) ${H}`);
  const gotRange = take(range, (m) => {
    const a = readTime(m[1], m[2], m[3], m[4], m[5]); const b = readTime(m[6], m[7], m[8], m[9], m[10]);
    if (!a || !b) return false;
    const dp = a.dp || b.dp || daypart;
    let ah = adjustHour(a.hr, a.dp || dp), bh = adjustHour(b.hr, b.dp || dp);
    if (bh <= ah && bh + 12 < 24) bh += 12;
    hour = ah; minute = a.mi; endHour = bh; endMinute = b.mi;
  });
  if (!gotRange) {
    take(new RegExp(`\\b(?:a|sobre|hacia|para|desde)? ?(?:las|la) ${N}(?:(?::|\\.|h)(\\d{2}))?(?: ?(?:h|horas|hrs)\\b)?(?: y (media|cuarto|${N.slice(1, -1)}))?(?: menos (cuarto|${N.slice(1, -1)}))?(?: (?:de la|por la) (manana|tarde|noche|madrugada))?`), (m) => {
      const t = readTime(m[1], m[2], m[3], m[4], m[5]); if (!t) return false;
      // "a las 7:40" escrito con minutos se respeta tal cual (formato 24 h)
      hour = m[2] && !(t.dp || daypart) ? t.hr : adjustHour(t.hr, t.dp || daypart); minute = t.mi;
    }) ||
    take(/\b(?:a las |a la )?(\d{1,2})[:.](\d{2})\b/, (m) => { hour = +m[1]; minute = +m[2]; if (hour > 23 || minute > 59) return false; }) ||
    take(/\b(?:a )?(\d{1,2}) ?(?:h|hrs)\b/, (m) => { const hr = +m[1]; if (hr > 23) return false; hour = adjustHour(hr, daypart); minute = 0; }) ||
    take(/\b(?:al |a )?mediodia\b/, () => { hour = 12; minute = 0; });
    take(new RegExp(`\\bhasta (?:las |la )${N}(?:[:.](\\d{2}))?(?: y (media|cuarto))?`), (m) => {
      const t = readTime(m[1], m[2], m[3]); if (!t || hour == null) return false;
      let eh = adjustHour(t.hr, daypart); if (eh <= hour && eh + 12 < 24) eh += 12;
      endHour = eh; endMinute = t.mi;
    });
  }

  // --- Duración: "durante 2 horas", "hora y media", "media hora"
  take(new RegExp(`\\b(?:durante |por )?(?:${N} horas? y media|una hora y media|hora y media)\\b`), (m) => { durationMin = ((toNum(m[1]) || 1) * 60) + 30; });
  take(new RegExp(`\\b(?:durante|por) ${N} (horas?|minutos?|min)\\b`), (m) => { const n = toNum(m[1]); durationMin = m[2].startsWith('h') ? n * 60 : n; });
  take(/\b(?:durante )?media hora\b/, () => { durationMin = 30; });

  // Si solo dijo "por la tarde" sin hora, ponemos una hora razonable
  if (hour == null && daypart) hour = { manana: 9, tarde: 17, noche: 21, madrugada: 6 }[daypart];
  if (hour == null && date == null && daypart == null && rrule == null) { /* sin fecha ni hora */ }

  // Sin fecha pero con hora: hoy si aún no ha pasado, si no mañana
  if (!date && hour != null) {
    const t = new Date(today); t.setHours(hour, minute);
    date = t <= now ? addDays(today, 1) : today;
  }

  // --- Título: lo que queda, sin muletillas
  let title = original;
  spans.sort((a, b) => b[0] - a[0]).forEach(([a, b]) => { title = title.slice(0, a) + ' ' + title.slice(b); });
  title = cleanTitle(title);
  const ess = essence(title);

  let start = null, end = null, allDay = true;
  if (date) {
    start = new Date(date);
    if (hour != null) {
      allDay = false;
      start.setHours(hour, minute, 0, 0);
      end = new Date(start);
      if (endHour != null) end.setHours(endHour, endMinute, 0, 0);
      else end.setMinutes(end.getMinutes() + (durationMin || 60));
      if (end <= start) end = new Date(start.getTime() + 3600000);
    } else end = addDays(start, 1);
  }
  return { title: ess.title, detail: ess.detail, start, end, allDay, rrule, understood: !!date };
}

function adjustHour(h, dp) {
  if (dp === 'tarde' || dp === 'noche') return h < 12 ? h + 12 : h === 12 && dp === 'noche' ? 0 : h;
  if (dp === 'manana' || dp === 'madrugada') return h === 12 ? 0 : h;
  if (h >= 1 && h <= 7) return h + 12; // "a las 5" casi siempre es por la tarde
  return h;
}

function nextDow(today, dow, strictlyFuture) {
  const diff = (dow - isoDow(today) + 7) % 7;
  return addDays(today, diff === 0 && strictlyFuture ? 7 : diff);
}

const FILLERS = [
  'recuerdame que', 'recuerdame', 'acuerdate de que', 'acuerdate de', 'apuntame que', 'apuntame', 'apunta que', 'apunta', 'anade que', 'anade', 'anademe',
  'agenda', 'agendame', 'pon que', 'ponme que', 'ponme', 'pon', 'crea un evento de', 'crea un evento', 'crea', 'nuevo evento', 'evento',
  'tengo que ir a', 'tengo que ir al', 'tengo que', 'tengo una', 'tengo un', 'tengo', 'hay que', 'hay una', 'hay un', 'hay', 'voy a', 'me toca', 'quiero', 'que',
];
function cleanTitle(t) {
  let s = t.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
  s = s.replace(/^[,.;:\-\s]+|[,.;:\-\s]+$/g, '');
  // quita muletillas al principio (varias pasadas: "recuérdame que tengo …")
  for (let pass = 0; pass < 3; pass++) {
    const f = fold(s);
    const hit = FILLERS.find((w) => f === w || f.startsWith(w + ' '));
    if (hit) s = s.slice(hit.length).trim();
  }
  // quita preposiciones sueltas al principio o al final
  const DANGLING = ['a', 'el', 'la', 'de', 'del', 'y', 'para', 'en', 'con', 'por', 'al', 'sobre', 'hacia', 'desde', 'que', 'los', 'las'];
  for (let pass = 0; pass < 4; pass++) {
    const words = s.split(' ');
    if (words.length > 1 && DANGLING.includes(fold(words[words.length - 1]))) words.pop();
    if (words.length > 1 && DANGLING.includes(fold(words[0])) && !['el', 'la', 'los', 'las'].includes(fold(words[0]))) words.shift();
    s = words.join(' ');
  }
  s = s.replace(/\s{2,}/g, ' ').replace(/^[,.;:\-\s]+|[,.;:\-\s]+$/g, '').replace(/ ,/g, ',').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

/* ---------- Lo esencial ----------
   Al hablar se dice mucho más de lo que cabe en un título: «tengo que ir a entregar los pedidos de Vinted y
   Wallapop a Correos porque si no me los cancelan». El título se queda con lo esencial («Entregar pedidos de
   Vinted y Wallapop») y la frase entera pasa a la nota, para no perder nada. */
const MAX_WORDS = 7;
// Muletillas y relleno que sobran en cualquier sitio
const NOISE = /\b(?:por favor|porfa|oye|vale|pues|a ver|bueno|o sea|sabes|en plan|eh|em|mm|vamos|venga|tal|osea)\b,?/gi;
// Cómo se empieza a pedir algo: se quitan para quedarse con la acción
const LEADS = [
  'no se me puede olvidar', 'no se me olvide', 'que no se me olvide', 'no te olvides de', 'no olvides', 'no me olvide de',
  'me tengo que acordar de', 'tengo que acordarme de', 'acordarme de', 'tendria que', 'tendre que', 'tengo que', 'tenemos que', 'hay que', 'he de',
  'me gustaria', 'quiero', 'quisiera', 'necesito', 'debo', 'deberia', 'me toca', 'toca', 'intentar', 'intenta', 'voy a', 'vamos a', 'tocaria',
  'lo de', 'lo del', 'algo de',
];
const BRANDS = ['vinted', 'wallapop', 'amazon', 'correos', 'mercadona', 'ikea', 'zara', 'netflix', 'spotify', 'google', 'apple', 'iphone', 'whatsapp', 'instagram', 'tiktok', 'youtube', 'lidl', 'carrefour', 'decathlon', 'primark', 'shein', 'aliexpress', 'seur', 'mrw', 'gls', 'dhl', 'ups', 'renfe', 'navidad', 'ritmo'];
// Donde empieza la explicación (el porqué, el cómo…): a partir de ahí, a la nota
const CUTS = [' porque ', ' ya que ', ' para que ', ' pero ', ' aunque ', ' y luego ', ' y despues ', ' y asi ', ' asi que ', ' antes de que ', ' cuando ', ' si no ', ' que si ', ' que me ', ' que le ', ' que te ', ' que nos ', ' que es ', ' que esta ', ' que tengo ', ' que hay ', ' o sea ', ' es decir '];
const ARTICLES = ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'mis', 'tus', 'sus'];
const isInf = (w) => /^[a-zñ]{2,}(ar|er|ir)(le|la|lo|les|las|los|me|te|se|nos)?$/.test(w);

export function essence(input) {
  const full = String(input || '').replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
  if (!full) return { title: '', detail: '' };
  let s = full;
  // 1) Sin «tengo que», «no se me puede olvidar»…
  for (let pass = 0; pass < 3; pass++) {
    const f = fold(s);
    const hit = LEADS.find((w) => f.startsWith(w + ' '));
    if (hit) s = s.slice(hit.length).trim();
  }
  // «ir a comprar» → «comprar» (pero «ir al médico» se queda)
  { const f = fold(s); const m = /^(?:ir|irme|pasar|pasarme) (?:a|por) ([a-zñ]+)/.exec(f); if (m && isInf(m[1])) s = s.slice(f.indexOf(m[1])); }
  // 2) Se corta donde empieza la explicación
  { const f = fold(` ${s} `); let at = -1;
    CUTS.forEach((c) => { const i = f.indexOf(c); if (i > 0 && f.slice(1, i).split(' ').length >= 2 && (at < 0 || i < at)) at = i; });
    if (at > 0) s = s.slice(0, at - 1).trim();
    const comma = s.indexOf(','); if (comma > 0 && s.slice(0, comma).split(' ').length >= 2) s = s.slice(0, comma); }
  // 3) Estilo título: «entregar los pedidos» → «entregar pedidos»
  let words = s.split(' ').filter(Boolean);
  if (words.length > 2 && isInf(fold(words[0])) && ARTICLES.includes(fold(words[1]))) words.splice(1, 1);
  // 4) Como mucho unas 7 palabras: se corta antes de una preposición si se puede
  if (words.length > MAX_WORDS) {
    const PREP = ['a', 'al', 'en', 'con', 'para', 'por', 'desde', 'hasta', 'sobre', 'que', 'antes', 'despues', 'cuando', 'donde'];
    let cut = MAX_WORDS;
    for (let i = MAX_WORDS; i >= 3; i--) if (PREP.includes(fold(words[i] || ''))) { cut = i; break; }
    // «Vinted y Wallapop»: no se deja una «y» colgando ni se parte una pareja
    words = words.slice(0, cut);
  }
  while (words.length > 1 && ['a', 'al', 'de', 'del', 'y', 'e', 'o', 'en', 'con', 'para', 'por', 'que', ...ARTICLES].includes(fold(words[words.length - 1]))) words.pop();
  let title = words.map((w) => (BRANDS.includes(fold(w)) ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ').replace(/[,.;:]+$/, '').trim();
  if (!title) title = full;
  title = title.charAt(0).toUpperCase() + title.slice(1);
  // La nota guarda la frase entera solo si el título se ha quedado corto respecto a lo dicho
  const bare = (x) => fold(x).split(/\W+/).filter((w) => w && !ARTICLES.includes(w)).join('');
  const detail = bare(title) === bare(full) ? '' : full.charAt(0).toUpperCase() + full.slice(1).replace(/\s*([.!?])?$/, '.');
  return { title, detail };
}

/**
 * Entiende una tarea dicha o escrita: "mañana comprar pan", "todos los lunes y jueves sacar la basura",
 * "entre semana leer 20 minutos", "cada día beber agua". Devuelve título, día y repetición para Tareas.
 */
export function parseTask(text, now = new Date()) {
  let src = String(prep(text) || '').replace(/\s+/g, ' ').trim();
  let repeat = null, days = [];
  const f = () => fold(src);
  const cut = (re) => { const m = re.exec(f()); if (!m) return null; src = (src.slice(0, m.index) + ' ' + src.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); return m; };

  // "entre semana", "de lunes a viernes", "los días laborables"
  if (cut(/\b(?:todos los dias )?(?:entre semana|de lunes a viernes|(?:los )?dias laborables|(?:los )?dias de diario)\b/)) repeat = 'weekdays';
  // "los fines de semana", "cada fin de semana"
  else if (cut(/\b(?:todos los|cada|los) (?:fines de semana|fin de semana|findes)\b/)) { repeat = 'custom'; days = [6, 7]; }
  // "todos los lunes y miércoles", "cada martes, jueves y sábado", "los lunes"
  else {
    const m = cut(new RegExp(`\\b(?:todos los|todas las|cada|los) (${DAYS.map((d) => d + 's?').join('|')})((?:(?:, ?| y | e | )(?:${DAYS.map((d) => d + 's?').join('|')}))*)\\b`));
    if (m) {
      const words = (m[1] + ' ' + (m[2] || '')).split(/,| y | e |\s/).map((w) => w.trim()).filter(Boolean).map((w) => (DAYS.includes(w) ? w : w.replace(/s$/, '')));
      days = [...new Set(words.map((w) => DAYS.indexOf(w) + 1).filter((n) => n > 0))].sort();
      if (days.length) repeat = days.length === 5 && days.join() === '1,2,3,4,5' ? 'weekdays' : 'custom';
    } else if (cut(/\b(?:todos los dias|todas las mananas|todas las tardes|todas las noches|cada dia|a diario|diariamente)\b/)) repeat = 'daily';
  }

  // El resto (día concreto, hora) lo entiende el lector de eventos
  const ev = readEvent(src, now);
  let title = ev.title || essence(cleanTitle(src)).title;
  const detail = ev.detail || '';
  let date = null, time = null;
  if (!repeat) {
    if (ev.rrule) {
      // "cada semana" / "cada mes" no existen en Tareas: se usa el día que toque
      const by = /BYDAY=(\w\w)/.exec(ev.rrule);
      if (by) { repeat = 'custom'; days = [['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(by[1]) + 1]; }
      else if (/DAILY/.test(ev.rrule)) repeat = 'daily';
    }
    if (!repeat && ev.understood && ev.start) date = ev.start;
  }
  if (ev.start && !ev.allDay) time = `${String(ev.start.getHours()).padStart(2, '0')}:${String(ev.start.getMinutes()).padStart(2, '0')}`;
  return { title, detail, repeat: repeat || 'none', days, date, time };
}
