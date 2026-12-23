// Los avisos dichos de viva voz. Se leen antes que la fecha y la hora, para que no se confundan con las del evento:
//   «mañana dentista a las 5, avísame la noche de antes» · «…con dos avisos, uno el día antes y otro una hora antes»
//   «avísame media hora antes de la peluquería de mañana a las 11» · «recuérdame a las 4 que a las 5 tengo dentista»
//   «…sin avisos»
// Cada aviso queda como { min } (minutos antes) o a una hora fija: { days, time } (tantos días antes del evento, a esa
// hora), { date, time } (un día concreto) o { when } (un momento exacto). Los convierte en minutos nlp.js, que es quien
// sabe cuándo es el evento.
import { NUMW, TIME, toNum, readTime } from './nlp-base.js';

const THING = 'avisos?|recordatorios?|notificacion(?:es)?|alertas?|alarmas?';
const COUNT = { dos: 2, 2: 2, tres: 2, 3: 2 }; // Ritmo pone dos como mucho

/* ---------- Cómo se pide ---------- */
const WANT = '(?:(?:tambien |ademas |y )?(?:quiero|querria|quisiera|necesito|me gustaria|puedes|podrias|hace falta|estaria bien) )?(?:que )?';
const VERB = '(?:me |nos )?(?:lo |la )?(?:avis(?:ame|anos|amelo|adme|a|es|e|as|aras|arme|armelo)|recuerd(?:ame|anos|amelo|amela|es|e|as)|record(?:arme|armelo|aras)|acuerd(?:ame|amelo)|notifi(?:came|ques|que|cas|carme)|alertame)';
const PUT = `(?:(?:me |le |lo )?(?:haz|pon|pones|pongas|poner|manda|mandas|mandes|mandar|envia|envies|enviar|da|des|dar|crea|anade|mete|configura|programa|quiero|llegue|salte|suene|con)(?:me|le|lo|melo|selo)? )?(?:(un|una|1|dos|2|tres|3|unos|unas|los|las|el|la|otro|otra)(?: solo)? )?(?:${THING})`;
const ASK = new RegExp(`(?<![\\p{L}\\d])${WANT}(?:(${VERB})|${PUT})(?![\\p{L}\\d])`, 'gu');
const NO = new RegExp(`(?<![\\p{L}\\d])${WANT}(?:sin (?:que me avises?|(?:ningun |ninguna )?(?:${THING})(?: ninguno| ninguna)?)|no (?:quiero que |hace falta que |necesito que )?(?:me )?(?:lo )?(?:avis(?:es?|a)|recuerd(?:es?|a))|(?:no quiero|no (?:me )?(?:pongas|mandes)|no hacen? falta|cero|ningun|ninguna) (?:ningun |ninguna )?(?:${THING}))(?![\\p{L}\\d])`, 'u');
/** Lo que puede haber entre «avísame» y el cuándo: «…con dos avisos, uno…», «…de eso…», «…al menos…». */
const BETWEEN = [
  `(?:con |de )?(?:un|una|dos|2|tres|3|unos|unas) (?:${THING})`, '(?:de (?:eso|esto|ello|la cita)|tambien|por favor|porfa|al menos|como minimo|por lo menos|mejor|otra vez)',
  '(?:de|con|que sean?|que me llegue|a|para)(?! (?:las|la) )', '(?:(?:el|la) )?(?:uno|una|primero|primera|primer aviso)(?: (?:de|a|con|que sea))?',
].map((x) => new RegExp(`[ ,:]*(?:${x})(?![\\p{L}\\d])[ ,:]*`, 'uy'));
/** Entre un aviso y el siguiente: «…y otro…», «…, el segundo…». */
const NEXT = /[ ]*(?:[,;]|(?:y|e|o|mas|luego|tambien|ademas)(?= ))[ ]*(?:(?:y|luego|tambien|ademas|despues) )*/uy;
const OOPS = /[ ,]*(?:no|digo|perdon|que diga|quiero decir|mejor dicho|mejor)[ ,]+/uy; // «media hora antes, no, una hora antes»
const OTHER = new RegExp(`(?:(?:el|la) )?(?:otro|otra|uno|una|segundo|segunda)(?: (?:${THING}))?(?:[ ,:]+(?:de|a|con|que sea|sea|es|para)(?! (?:las|la) ))?[ ,:]+`, 'uy');

/* ---------- Cuándo ---------- */
const HOWMANY = `\\d{1,3}|${NUMW}|un par de|unos|unas`;
const SPAN = `(?:(media hora)|(?:un )?(cuarto de hora)|(tres cuartos de hora)|(?:una )?(hora y media)|(${HOWMANY}) horas? (y media)|(${HOWMANY}) ?(min|h|dia|semana|mes)(?:utos?|oras?|s|es)?(?![\\p{L}])|(un (?:rato|ratito|poco|poquito)|poco))`;
const BEFORE = '(?:(?: de)? antes| de (?:antelacion|anticipacion|adelanto|margen)| con (?:antelacion|anticipacion)| previ[oa]s?)(?![\\p{L}])';
const EVE = '(?:(?: de)? antes| anterior| previ[oa])(?![\\p{L}])';
// «…a las 8 de la tarde», «…por la noche»: ocho grupos, los que lee clock()
const AT = `(?:[ ,]+(?:a|sobre|hacia) (?:las|la) ${TIME}|[ ,]+(?:por|de|en) la (manana|tarde|noche)|[ ,]+(?:al|a) (mediodia)|[ ,]+a (primera|ultima) hora)?`;

/** La hora de un aviso: { h, m, part, exact }, solo { part } («por la noche») o null si no se ha dicho. */
function clock(g, part = null) {
  if (g[0] != null) { const x = readTime(g[0], g[1], g[2], g[3], g[4]); return x && { ...x, part: x.part || part }; }
  if (g[6]) return { h: 12, m: 0, exact: true };
  if (g[7]) return { h: g[7] === 'primera' ? 8 : 21, m: 0, exact: true };
  return g[5] || part ? { part: g[5] || part } : null;
}

const LOT = { 'un par de': 2, unos: null, unas: null };
const MANY = { min: 10, h: 3, dia: 3, semana: 2, mes: 1 }; // «unos minutos», «unas horas», «unos días»
const UNIT = { min: 1, h: 60, dia: 1440, semana: 10080, mes: 40320 }; // Google no avisa con más de cuatro semanas
/** De «hora y media» o «2 días» a minutos. Son los nueve grupos de SPAN. */
function minutes([half, quarter, three, more, n1, n1half, n2, unit, bit]) {
  if (half) return 30; if (quarter) return 15; if (three) return 45; if (more) return 90; if (bit) return 30;
  const n = (x) => (x in LOT ? LOT[x] ?? MANY[unit] : toNum(x));
  return n1 ? n(n1) * 60 + (n1half ? 30 : 0) : n(n2) * UNIT[unit];
}

const y = (src) => new RegExp(src, 'uy');
const daysBefore = (n, time) => (time ? { days: n, time } : { min: n * 1440 });
/** Cada forma de decir cuándo → el aviso. null: se ha pedido un aviso, pero sin decir cuándo («con tiempo»). */
const KINDS = {
  before: [
    [y(`(?:el|un|1) dia${EVE}${AT}`), (m) => daysBefore(1, clock(m.slice(1)))],
    [y(`la vispera(?! de)${AT}`), (m) => daysBefore(1, clock(m.slice(1)))],
    [y(`la (noche|tarde|manana)(?:${EVE}| del dia${EVE})${AT}`), (m) => ({ days: 1, time: clock(m.slice(2), m[1]) })],
    [y(`(${HOWMANY}) (dia|semana)s?${BEFORE}${AT}`), (m) => daysBefore((m[1] in LOT ? LOT[m[1]] ?? MANY[m[2]] : toNum(m[1])) * (m[2] === 'dia' ? 1 : 7), clock(m.slice(3)))],
    [y(`${SPAN}${BEFORE}`), (m) => ({ min: minutes(m.slice(1)) })],
    [y(`${SPAN}(?=(?:,| y|, y) (?:otr[oa] )?(?:de )?${SPAN.replace(/\((?!\?)/g, '(?:')}${BEFORE})`), (m) => ({ min: minutes(m.slice(1)) })], // «un día y una hora antes»
  ],
  same: [
    [y(`(?:(?:el|ese) mismo dia|ese dia|el dia (?:de la cita|del evento))${AT}`), (m) => ({ days: 0, time: clock(m.slice(1)) })],
    [y(`(?:esa|la) (?:misma )?(manana|tarde|noche)(?! (?:de )?(?:antes|anterior))${AT}`), (m) => ({ days: 0, time: clock(m.slice(2), m[1]) })],
    [y('(?:(?:justo|exactamente|ya) )?(?:a la hora(?: (?:exacta|justa|en punto|de la cita|del evento))?|a su hora|en (?:el|ese) momento(?: exacto)?|cuando (?:empiece|comience|toque|sea(?: la hora)?|llegue la hora)|al (?:empezar|comenzar))(?![\\p{L}])'), () => ({ min: 0 })],
    [y('(?:con (?:mucho |algo de |un poco de |bastante )?(?:tiempo|antelacion|margen)(?: de sobra| suficiente)?|antes(?! del?(?![\\p{L}]))|cuando puedas)(?![\\p{L}])'), () => null],
  ],
  plain: [[y(SPAN), (m) => ({ min: minutes(m.slice(1)) })]], // «con un aviso de dos horas»
};
/** «…antes de que empiece», «…antes de la hora»: no dicen nada nuevo. */
const STARTS = /(?: de)?(?: que)? (?:empiece|comience|empezar|comenzar|que (?:empiece|comience|sea|toque)|eso|ello|la hora)(?![\p{L}])/uy;
/** «…y llegar 10 minutos antes» no pide un aviso: es lo que hay que hacer. */
const BE_THERE = /(?<![\p{L}])(?:llegar|estar|ir|salir|venir|entrar|presentarse|arrive|be there|get there|come|leave|arriver|etre la|partir|chegar|sair|arrivare|essere li|venire|partire|uscire|arribar|ser-hi|estar-hi|marxar|sortir)(?: (?:alli|ahi|aqui|alla|la|en casa|unos|unas|al menos|minimo|como minimo|como mucho|there|at least|almenys|com a minim|uns|unes))* $/u;
const CLOSING = /^(?:[ ,.;!?]|(?:vale|porfa|por favor|gracias|ok|eh|si|no)(?![\p{L}]))*$/u;

/**
 * Busca los avisos en una frase (en minúsculas y sin tildes).
 *   when(texto): lee una fecha y una hora sueltas · doing(texto): ¿es algo que se hace? · words(texto): cuántas palabras dicen qué es
 * Devuelve { spans: los trozos que hay que apartar, list: los avisos, asked: ha pedido que le avisen, atTime: justo a la
 * hora que ha dicho («avísame a las 5 de…»), count: «con dos avisos», mute: «sin avisos» }.
 */
export function findAlerts(text, { when, doing, words }) {
  const out = { spans: [], list: [], asked: false, atTime: false, count: 0, mute: false };
  if (!/avis|recuerd|recorda|acuerda|notific|alert|alarm|antes|antelacion|anterior|anticipacion|previ|vispera/.test(text)) return out;
  let src = text;
  const without = (a, b) => src.slice(0, a) + ' '.repeat(b - a) + src.slice(b);
  const hide = (a, b, whole = true) => { // whole: el trozo dice cuándo; si no, es solo la petición
    const join = /(?:[ ,.;:]|(?<![\p{L}\d])(?:y|e|pero|tambien|ademas|ah|eh|porfa|por favor|vale|ok|bueno|luego)(?![\p{L}\d]))*$/u.exec(src.slice(0, a));
    out.spans.push([join.index, b, whole]); src = without(join.index, b);
  };
  const test = (list, i) => { for (const [re, make] of list) { re.lastIndex = i; const m = re.exec(src); if (m) return { alert: make(m), end: i + m[0].length }; } return null; };
  const skip = (re, i) => { re.lastIndex = i; const m = re.exec(src); return m ? i + m[0].length : i; };

  /** Una fecha o una hora suelta («a las 4», «el jueves por la noche»): el trozo más largo que no lleva nada más. */
  function moment(i) {
    const tail = src.slice(i), ends = [...tail.matchAll(/(?<=[^ ,.;])(?=[ ,.;]|$)/g)].map((m) => m.index).slice(0, 14).reverse();
    for (const n of ends) { const w = when(tail.slice(0, n)); if (!w.rest && (w.date || w.time || w.part || w.moment)) return { w, end: i + n }; }
    return null;
  }
  /** ¿Es la hora del aviso o la del evento? Solo es la del aviso si el resto de la frase ya dice cuándo es. */
  function isAlert(w, a, b, head) {
    const o = when(without(a, b)), timed = !!(o.time || o.moment);
    if ((w.time || w.part || w.moment) && timed) return true;
    if (!w.date && !w.moment || !o.date) return false;
    // «Recuérdame el viernes comprar el regalo para el sábado»: el viernes es cuando hay que hacerlo
    return !head || !doing(src.slice(b)) || !!when(src.slice(b).replace(/^[ ,]*(?:de )?que /, '').split(' ').slice(0, 3).join(' ')).date;
  }
  const fixed = (w) => (w.moment ? { when: w.moment } : { [w.date ? 'date' : 'days']: w.date || 0, time: w.time ? { ...w.time, part: w.time.part || w.part } : w.part ? { part: w.part } : null });

  /** Lee los avisos que hay a partir de una posición. from: donde empieza la petición. */
  function follow(at, from, noun, head) {
    let end = at, count = 0, hit = false; const list = [];
    for (let k = 0; k < 4; k++) {
      let i = end, other = false, x = null;
      if (k) { const j = skip(NEXT, i), o = skip(OTHER, j); if (o > j) { x = test(KINDS.before, j); if (!x) { other = true; i = o; } else i = j; } else i = j; } // «una hora antes»: ese «una» no es «una (alarma)»
      const kinds = [KINDS.before, KINDS.same, ...(noun ? [KINDS.plain] : [])];
      const tryAt = (p) => { for (const ks of kinds) { const r = test(ks, p); if (r) return r; } return null; };
      if (!k) i = skip(/[ ,:]+/uy, i);
      x = x || tryAt(i);
      if (!x && !k) for (let hops = 0; hops < 4 && !x; hops++) { // «con dos avisos, uno…», «de eso…», «al menos…»
        const re = BETWEEN.find((b) => skip(b, i) > i); if (!re) break;
        const next = skip(re, i), eaten = src.slice(i, next); if (new RegExp(THING).test(eaten)) { noun = true; kinds.push(KINDS.plain); count = COUNT[/\d|dos|tres/.exec(eaten)?.[0]] || count; }
        i = next; x = tryAt(i);
      }
      if (!x) {
        const abs = moment(i), last = abs && /^[ ]*(?:$|[,.;])/.test(src.slice(abs.end));
        if (abs && (!k || other || last) && isAlert(abs.w, from, abs.end, head)) x = { alert: fixed(abs.w), end: abs.end };
      }
      if (!x) break;
      if (x.alert) list.push(x.alert);
      end = skip(STARTS, x.end); hit = true;
      const fix = skip(OOPS, end); if (fix > end && tryAt(fix)) { list.pop(); end = fix; k = -1; }
    }
    return { list, end, count, hit };
  }

  // «…sin avisos», «…y no me avises»
  { const m = NO.exec(src); if (m && (!/alarma/.test(m[0]) || !doing(src.slice(0, m.index)))) { out.mute = true; hide(m.index, m.index + m[0].length); } }

  // «…avísame…», «…con un aviso…»
  for (let from = 0; ;) {
    ASK.lastIndex = from; const m = ASK.exec(src); if (!m) break;
    const a = m.index, after = a + m[0].length; from = after;
    const head = !words(src.slice(0, a)), f = follow(after, a, !m[1], head);
    const count = Math.max(f.count, COUNT[m[2]] || 0);
    if (f.hit) {
      let end = f.end;
      // «mañana dentista a las 5, avísame una hora antes de la cita»: ya se sabe de qué
      if (!head) { const more = /^ del? [^,.;]+?(?=$|[,.;]| y )/.exec(src.slice(end)); if (more && more[0].split(' ').length <= 7) { const o = when(more[0]); if (!o.date && !o.time) end += more[0].length; } }
      out.asked = true; out.list.push(...f.list); out.count = Math.max(out.count, count); hide(a, end); from = end;
    } else {
      // «Avísame mañana a las 5 de llamar a mamá»: esa hora es la de lo que hay que hacer
      const abs = moment(skip(/[ ,:]+/uy, after)), last = CLOSING.test(src.slice(after));
      if (abs && (abs.w.time || abs.w.moment) && /avis|alert|notific/.test(m[1] || '')) out.atTime = true;
      if (head) out.asked = out.asked || !!m[1]; // «recuérdame…» se quita después, con las demás formas de pedir las cosas
      else if ((last || abs || count > 1) && !/(?<![\p{L}])sin $/u.test(src.slice(0, a))) { out.asked = true; out.count = Math.max(out.count, count); hide(a, after, false); }
    }
  }

  // Sin pedirlo: «peluquería el 23 a las 11, un día antes y una hora antes»
  for (const { index: i } of [...src.matchAll(/(?<![\p{L}\d])(?=[\p{L}\d])/gu)]) {
    const first = test(KINDS.before, i); if (!first) continue;
    const list = [first.alert]; let end = skip(STARTS, first.end);
    for (;;) { const j = skip(OTHER, skip(NEXT, end)), x = test(KINDS.before, skip(NEXT, end)) || test(KINDS.before, j); if (!x) break; list.push(x.alert); end = skip(STARTS, x.end); }
    if (!/^[ ]*(?:$|[,.;]|(?:y|vale|porfa|por favor|gracias)(?![\p{L}]))/u.test(src.slice(end))) continue;
    const before = src.slice(0, i), o = when(without(i, end));
    if (BE_THERE.test(before)) continue;
    if (!(o.date || o.time || o.moment) || !(out.asked || /[,;] *(?:y )?$| y $/.test(before) || !doing(before))) continue;
    out.list.push(...list); out.asked = true; hide(i, end); break;
  }
  return out;
}
