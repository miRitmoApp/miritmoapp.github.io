// Dictado en otros idiomas. El lector de frases de Ritmo (nlp.js) entiende español; aquí se pasan a español
// solo las palabras de fecha, hora y repetición («tomorrow at 5» → «mañana a las 5»). El resto de la frase
// (lo que hay que hacer) se queda tal cual, en tu idioma, y acaba siendo el título.

const L = '\\p{L}';
const W = (src) => new RegExp(`(?<![${L}\\d])(?:${src})${/'$/.test(src) ? '' : `(?![${L}])`}`, 'giu');

const DAYS_ES = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Cada idioma: días y meses (en orden), números del 1 al 12 y frases → español. Van de lo más largo a lo más corto.
const LANGS = {
  en: {
    days: ['mondays?', 'tuesdays?', 'wednesdays?', 'thursdays?', 'fridays?', 'saturdays?', 'sundays?'],
    months: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
    nums: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
    and: 'and',
    rules: [
      ["(?:can you )?remind me (?:to|that)", 'recuerdame que'], ['remind me', 'recuerdame'], ["don'?t (?:let me )?forget (?:to)?", 'recuerdame que'],
      ["i(?:'ve| have)? (?:got|have|need) to|i must|i should|i(?:'m| am) going to|i gotta", 'tengo que'], ['i want to|i(?:\'d| would) like to', 'quiero'],
      ["i(?:'ve| have) got an?|i have an?", 'tengo un'], ['add|schedule|put|note down|create an event(?: for)?|new event', 'apunta'],
      ['the day after tomorrow', 'pasado manana'], ['tomorrow morning', 'manana por la manana'], ['tomorrow (?:afternoon|evening)', 'manana por la tarde'], ['tomorrow night', 'manana por la noche'],
      ['tomorrow', 'manana'], ['tonight', 'esta noche'], ['today', 'hoy'], ['this morning', 'esta manana'], ['this (?:afternoon|evening)', 'esta tarde'],
      ['in the morning', 'por la manana'], ['in the (?:afternoon|evening)', 'por la tarde'], ['at night', 'por la noche'], ['(?:at )?(?:noon|midday)', 'a mediodia'],
      ['every (?:single )?day|each day|daily|every morning|every evening', 'cada dia'], ['every week|weekly', 'cada semana'], ['every month|monthly', 'cada mes'],
      ['(?:on )?weekdays|(?:from )?monday to friday|during the week', 'entre semana'], ['(?:every|on|at) weekends?|weekends', 'los fines de semana'],
      ['(?:this|at the|on the) weekend', 'este fin de semana'], ['next week', 'la semana que viene'],
      ['every (DAY)', 'todos los $1'], ['on the (\\d{1,2})(?:st|nd|rd|th)?', 'el dia $1'], ['on (DAY)', '$1'], ['next (DAY)', 'el $1 que viene'], ['this (DAY)', 'este $1'],
      ['in (NUM) days?', 'en $1 dias'], ['in an? week', 'en 1 semana'], ['in (NUM) weeks?', 'en $1 semanas'], ['in an? month', 'en 1 mes'], ['in (NUM) months?', 'en $1 meses'],
      ['(?:the )?(\\d{1,2})(?:st|nd|rd|th)? of (MON)', '$1 de $2'], ['(MON) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?', '$2 de $1'], ['(\\d{1,2})(?:st|nd|rd|th)? (MON)', '$1 de $2'],
      ['the (\\d{1,2})(?:st|nd|rd|th)', 'el dia $1'],
      ['half past (NUM)', 'las $1 y media'], ['(?:a )?quarter past (NUM)', 'las $1 y cuarto'], ['(?:a )?quarter to (NUM)', 'las $1 menos cuarto'],
      ['(NUM)(?::(\\d{2}))? ?(?:a\\.?m\\.?)', 'las $1:$2am'], ['(NUM)(?::(\\d{2}))? ?(?:p\\.?m\\.?)', 'las $1:$2pm'],
      ["(NUM) o'?clock", 'las $1'],
      ['from (?:las )?(NUM(?::\\d{2})?(?:am|pm)?) (?:to|until|till) (?:las )?(NUM(?::\\d{2})?(?:am|pm)?)', 'de $1 a $2'],
      ['between (?:las )?(NUM(?::\\d{2})?(?:am|pm)?) and (?:las )?(NUM(?::\\d{2})?(?:am|pm)?)', 'entre las $1 y las $2'],
      ['(?:until|till) (?:las )?(NUM)', 'hasta las $1'], ['at (?:las )?(NUM)', 'a las $1'], ['around (?:las )?(NUM)', 'sobre las $1'],
      ['for an hour and a half|an hour and a half', 'una hora y media'], ['for (NUM) hours?', 'durante $1 horas'], ['for an hour', 'durante 1 horas'],
      ['for (NUM) min(?:ute)?s?', 'durante $1 minutos'], ['(?:for )?half an hour', 'media hora'],
    ],
  },
  fr: {
    days: ['lundis?', 'mardis?', 'mercredis?', 'jeudis?', 'vendredis?', 'samedis?', 'dimanches?'],
    months: ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[uû]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'],
    nums: ['une?', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'],
    and: 'et',
    rules: [
      ['rappelle[- ]moi (?:de|que)', 'recuerdame que'], ["rappelle[- ]moi d'", 'recuerdame que '], ['rappelle[- ]moi', 'recuerdame'], ["n'oublie pas de", 'recuerdame que'], ["n'oublie pas d'", 'recuerdame que '],
      ["je dois|il faut que je|il faut|j'ai besoin de|je vais", 'tengo que'], ['je veux|je voudrais', 'quiero'], ["j'ai une?", 'tengo un'], ['ajoute|note|nouvel [ée]v[ée]nement', 'apunta'],
      ['apr[eè]s[- ]demain', 'pasado manana'], ['demain matin', 'manana por la manana'], ['demain apr[eè]s[- ]midi', 'manana por la tarde'], ['demain soir', 'manana por la noche'],
      ['demain', 'manana'], ["aujourd'?hui", 'hoy'], ['ce soir', 'esta noche'], ['ce matin', 'esta manana'], ['cet apr[eè]s[- ]midi', 'esta tarde'],
      ['(?:le|du) matin', 'por la manana'], ["(?:l'|de l')apr[eè]s[- ]midi", 'por la tarde'], ['(?:le|du) soir', 'por la noche'], ['[àa] midi|midi', 'a mediodia'],
      ['tous les jours|chaque jour|tous les matins|tous les soirs', 'cada dia'], ['toutes les semaines|chaque semaine', 'cada semana'], ['tous les mois|chaque mois', 'cada mes'],
      ['en semaine|du lundi au vendredi|les jours de semaine', 'entre semana'], ['tous les week-?ends|le week-?end|les week-?ends', 'los fines de semana'],
      ['ce week-?end', 'este fin de semana'], ['la semaine prochaine|semaine prochaine', 'la semana que viene'],
      ['(?:tous les|chaque) (DAY)', 'todos los $1'], ['(DAY) prochain', 'el $1 que viene'], ['ce (DAY)', 'este $1'], ['le (DAY)', 'el $1'],
      ['dans (NUM) jours?', 'en $1 dias'], ['dans une semaine', 'en 1 semana'], ['dans (NUM) semaines?', 'en $1 semanas'], ['dans un mois', 'en 1 mes'], ['dans (NUM) mois', 'en $1 meses'],
      ['(?:le )?(\\d{1,2}|1er) (MON)', '$1 de $2'], ['le (\\d{1,2})(?![\\d:h])', 'el dia $1'],
      ['(NUM) ?h(?:eures?)? ?(\\d{2})', 'las $1:$2'], ['(NUM) ?(?:h|heures?)(?![\\p{L}])', 'las $1'],
      ['et demie', 'y media'], ['et quart', 'y cuarto'], ['moins le quart|moins quart', 'menos cuarto'],
      ['de (?:las )?(NUM(?::\\d{2})?) [àa] (?:las )?(NUM(?::\\d{2})?)', 'de $1 a $2'], ['entre (?:las )?(NUM(?::\\d{2})?) et (?:las )?(NUM(?::\\d{2})?)', 'entre las $1 y las $2'],
      ["jusqu'[àa] (?:las )?(NUM)", 'hasta las $1'], ['[àa] (?:las )?(NUM)', 'a las $1'], ['vers (?:las )?(NUM)', 'sobre las $1'],
      ['pendant une heure et demie|une heure et demie', 'una hora y media'], ['pendant (NUM) heures?', 'durante $1 horas'], ['pendant (NUM) minutes?', 'durante $1 minutos'], ['(?:pendant )?une demi-heure', 'media hora'],
    ],
  },
  pt: {
    days: ['segundas?(?:-feiras?)?', 'ter[çc]as?(?:-feiras?)?', 'quartas?(?:-feiras?)?', 'quintas?(?:-feiras?)?', 'sextas?(?:-feiras?)?', 's[áa]bados?', 'domingos?'],
    months: ['janeiro', 'fevereiro', 'mar[çc]o', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
    nums: ['uma?', 'duas|dois', 'tr[êe]s', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'],
    and: 'e',
    rules: [
      ['lembra[- ]me (?:de|que)|lembre[- ]me (?:de|que)|me lembra (?:de|que)', 'recuerdame que'], ['lembra[- ]me|lembre[- ]me', 'recuerdame'], ['n[ãa]o te esque[çc]as de|n[ãa]o esque[çc]a de', 'recuerdame que'],
      ['tenho (?:de|que)|preciso de|preciso|vou', 'tengo que'], ['quero', 'quiero'], ['tenho uma?', 'tengo un'], ['adiciona|anota|marca|novo evento', 'apunta'],
      ['depois de amanh[ãa]', 'pasado manana'], ['amanh[ãa] de manh[ãa]', 'manana por la manana'], ['amanh[ãa] [àa] tarde', 'manana por la tarde'], ['amanh[ãa] [àa] noite', 'manana por la noche'],
      ['amanh[ãa]', 'manana'], ['hoje [àa] noite|esta noite', 'esta noche'], ['hoje de manh[ãa]|esta manh[ãa]', 'esta manana'], ['hoje [àa] tarde|esta tarde', 'esta tarde'], ['hoje', 'hoy'],
      ['de manh[ãa]|da manh[ãa]', 'por la manana'], ['[àa] tarde|de tarde|da tarde', 'por la tarde'], ['[àa] noite|de noite|da noite', 'por la noche'], ['ao meio[- ]dia|meio[- ]dia', 'a mediodia'],
      ['todos os dias|todas as manh[ãa]s|todas as noites|diariamente|cada dia', 'cada dia'], ['todas as semanas|semanalmente|cada semana', 'cada semana'], ['todos os meses|mensalmente|cada m[êe]s', 'cada mes'],
      ['durante a semana|dias [úu]teis|de segunda a sexta', 'entre semana'], ['aos fins de semana|todos os fins de semana', 'los fines de semana'],
      ['este fim de semana|no fim de semana', 'este fin de semana'], ['na pr[óo]xima semana|pr[óo]xima semana|semana que vem', 'la semana que viene'],
      ['(?:todas as|todos os|cada) (DAY)', 'todos los $1'], ['[àa]s (DAY)', 'los $1'], ['na pr[óo]xima (DAY)|no pr[óo]ximo (DAY)', 'el $1$2 que viene'], ['(?:na|no) (DAY)', 'el $1'],
      ['(?:daqui a|em|dentro de) (NUM) dias?', 'en $1 dias'], ['(?:daqui a|em|dentro de) uma semana', 'en 1 semana'], ['(?:daqui a|em|dentro de) (NUM) semanas?', 'en $1 semanas'], ['(?:daqui a|em|dentro de) um m[êe]s', 'en 1 mes'], ['(?:daqui a|em|dentro de) (NUM) meses', 'en $1 meses'],
      ['(?:no )?dia (\\d{1,2}) de (MON)', '$1 de $2'], ['(\\d{1,2}) de (MON)', '$1 de $2'], ['(?:no )?dia (\\d{1,2})(?![\\d:h])', 'el dia $1'],
      ['(NUM) ?h ?(\\d{2})', 'las $1:$2'], ['(NUM) ?(?:h|horas)(?![\\p{L}])', 'las $1'],
      ['e meia', 'y media'], ['e um quarto|e quinze', 'y cuarto'], ['menos um quarto|menos quinze', 'menos cuarto'],
      ['(?:das|da) (?:las )?(NUM(?::\\d{2})?) (?:[àa]s|[àa]) (?:las )?(NUM(?::\\d{2})?)', 'de $1 a $2'], ['entre (?:as |a )?(?:las )?(NUM(?::\\d{2})?) e (?:as |a )?(?:las )?(NUM(?::\\d{2})?)', 'entre las $1 y las $2'],
      ['at[ée] (?:[àa]s )?(?:las )?(NUM)', 'hasta las $1'], ['(?:[àa]s|[àa]) (?:las )?(NUM)', 'a las $1'], ['por volta das (?:las )?(NUM)', 'sobre las $1'],
      ['durante uma hora e meia|uma hora e meia|hora e meia', 'una hora y media'], ['durante (NUM) horas?', 'durante $1 horas'], ['durante (NUM) minutos?', 'durante $1 minutos'], ['(?:durante )?meia hora', 'media hora'],
    ],
  },
  it: {
    days: ['luned[iì]', 'marted[iì]', 'mercoled[iì]', 'gioved[iì]', 'venerd[iì]', 'sabat[oi]', 'domenic(?:a|he)'],
    months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
    nums: ['una?|uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici'],
    and: 'e',
    rules: [
      ['ricordami (?:di|che)', 'recuerdame que'], ['ricordami', 'recuerdame'], ['non dimenticare di|non farmi dimenticare di', 'recuerdame que'],
      ['devo|ho bisogno di|bisogna|vado a', 'tengo que'], ['voglio|vorrei', 'quiero'], ['ho una?|ho un', 'tengo un'], ['aggiungi|segna|nuovo evento', 'apunta'],
      ['dopodomani', 'pasado manana'], ['domani mattina', 'manana por la manana'], ['domani pomeriggio', 'manana por la tarde'], ['domani sera', 'manana por la noche'],
      ['domani', 'manana'], ['stasera|questa sera', 'esta noche'], ['stamattina|stamani|questa mattina', 'esta manana'], ['oggi pomeriggio|questo pomeriggio', 'esta tarde'], ['oggi', 'hoy'],
      ['di mattina|la mattina|del mattino', 'por la manana'], ['di pomeriggio|il pomeriggio|del pomeriggio', 'por la tarde'], ['di sera|la sera|di notte|della sera', 'por la noche'], ['a mezzogiorno|mezzogiorno', 'a mediodia'],
      ['ogni giorno|tutti i giorni|ogni mattina|ogni sera', 'cada dia'], ['ogni settimana|settimanalmente', 'cada semana'], ['ogni mese|mensilmente', 'cada mes'],
      ['nei giorni feriali|dal luned[iì] al venerd[iì]|durante la settimana', 'entre semana'], ['ogni fine settimana|ogni weekend|nei fine settimana', 'los fines de semana'],
      ['questo fine settimana|nel fine settimana|nel weekend|questo weekend', 'este fin de semana'], ['la prossima settimana|settimana prossima', 'la semana que viene'],
      ['(?:ogni|tutti i|tutte le) (DAY)', 'todos los $1'], ['(DAY) prossim[oa]|il prossimo (DAY)|la prossima (DAY)', 'el $1$2$3 que viene'], ['(?:il|la) (DAY)', 'el $1'],
      ['(?:tra|fra) (NUM) giorni', 'en $1 dias'], ['(?:tra|fra) una settimana', 'en 1 semana'], ['(?:tra|fra) (NUM) settimane', 'en $1 semanas'], ['(?:tra|fra) un mese', 'en 1 mes'], ['(?:tra|fra) (NUM) mesi', 'en $1 meses'],
      ["(?:il |l')?(\\d{1,2}) (MON)", '$1 de $2'], ["(?:il |l')(\\d{1,2})(?![\\d:.])", 'el dia $1'],
      ['e mezza|e mezzo', 'y media'], ['e un quarto', 'y cuarto'], ['meno un quarto', 'menos cuarto'],
      ['dalle (NUM(?:[:.]\\d{2})?) alle (NUM(?:[:.]\\d{2})?)', 'de $1 a $2'], ["tra le (NUM(?:[:.]\\d{2})?) e le (NUM(?:[:.]\\d{2})?)", 'entre las $1 y las $2'],
      ["fino alle (NUM)", 'hasta las $1'], ["alle (NUM)|all'(una)|alle ore (NUM)", 'a las $1$2$3'], ['verso le (NUM)', 'sobre las $1'],
      ["per un'ora e mezza|un'ora e mezza", 'una hora y media'], ['per (NUM) ore', 'durante $1 horas'], ["per un'ora", 'durante 1 horas'], ['per (NUM) minuti', 'durante $1 minutos'], ["(?:per )?mezz'ora", 'media hora'],
    ],
  },
  de: {
    days: ['montags?', 'dienstags?', 'mittwochs?', 'donnerstags?', 'freitags?', 'samstags?|sonnabends?', 'sonntags?'],
    months: ['januar', 'februar', 'm[äa]rz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'],
    nums: ['eins|ein|eine', 'zwei', 'drei', 'vier', 'f[üu]nf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zw[öo]lf'],
    and: 'und',
    rules: [
      ['erinnere mich(?: daran)?,?(?: (?:dass|zu|an))?', 'recuerdame que'], ['vergiss nicht,? (?:zu)?', 'recuerdame que'],
      ['ich muss|ich sollte|ich werde', 'tengo que'], ['ich will|ich m[öo]chte', 'quiero'], ['ich habe (?:einen|eine|ein)', 'tengo un'], ['f[üu]ge hinzu|neuer termin|trag ein|notiere', 'apunta'],
      ['[üu]bermorgen', 'pasado manana'], ['morgen fr[üu]h|morgen vormittag', 'manana por la manana'], ['morgen nachmittag', 'manana por la tarde'], ['morgen abend', 'manana por la noche'],
      ['heute abend', 'esta noche'], ['heute morgen|heute fr[üu]h|heute vormittag', 'esta manana'], ['heute nachmittag', 'esta tarde'], ['heute', 'hoy'],
      ['morgens|am morgen|vormittags|am vormittag|fr[üu]h', 'por la manana'], ['nachmittags|am nachmittag', 'por la tarde'], ['abends|am abend|nachts|in der nacht', 'por la noche'], ['mittags|am mittag|um mitternacht', 'a mediodia'],
      ['morgen', 'manana'],
      ['jeden tag|t[äa]glich|jeden morgen|jeden abend', 'cada dia'], ['jede woche|w[öo]chentlich', 'cada semana'], ['jeden monat|monatlich', 'cada mes'],
      ['werktags|unter der woche|von montag bis freitag|montag bis freitag', 'entre semana'], ['jedes wochenende|an wochenenden|am wochenende immer', 'los fines de semana'],
      ['am wochenende|dieses wochenende', 'este fin de semana'], ['n[äa]chste woche', 'la semana que viene'],
      ['(?:jeden|jede|jedes) (DAY)', 'todos los $1'], ['n[äa]chsten (DAY)', 'el $1 que viene'], ['diesen (DAY)', 'este $1'], ['am (DAY)', 'el $1'],
      ['in (NUM) tagen', 'en $1 dias'], ['in einer woche', 'en 1 semana'], ['in (NUM) wochen', 'en $1 semanas'], ['in einem monat', 'en 1 mes'], ['in (NUM) monaten', 'en $1 meses'],
      ['(?:am )?(\\d{1,2})\\.? (MON)', '$1 de $2'], ['am (\\d{1,2})\\.', 'el dia $1'],
      ['(?:um )?halb (NUM)', 'a HALB$1'], ['viertel nach (NUM)', 'las $1 y cuarto'], ['viertel vor (NUM)', 'las $1 menos cuarto'],
      ['(NUM)(?::(\\d{2}))? uhr', 'las $1:$2'],
      ['von (?:las )?(NUM(?::\\d{2})?) bis (?:las )?(NUM(?::\\d{2})?)', 'de $1 a $2'], ['zwischen (?:las )?(NUM(?::\\d{2})?) und (?:las )?(NUM(?::\\d{2})?)', 'entre las $1 y las $2'],
      ['bis (?:um )?(?:las )?(NUM)', 'hasta las $1'], ['um (?:las )?(NUM)', 'a las $1'], ['gegen (?:las )?(NUM)', 'sobre las $1'],
      ['eineinhalb stunden|anderthalb stunden', 'una hora y media'], ['(?:f[üu]r )?(NUM) stunden?', 'durante $1 horas'], ['(?:f[üu]r )?eine stunde', 'durante 1 horas'], ['(?:f[üu]r )?(NUM) minuten', 'durante $1 minutos'], ['(?:f[üu]r )?eine halbe stunde', 'media hora'],
    ],
  },
};

const cache = {};
function compile(id) {
  if (cache[id]) return cache[id];
  const c = LANGS[id];
  if (!c) return null;
  const DAY = c.days.map((d) => `(?:${d})`).join('|');
  const MON = c.months.map((m) => `(?:${m})`).join('|');
  const NUM = `\\d{1,2}|${c.nums.map((n) => `(?:${n})`).join('|')}`;
  const dayRes = c.days.map((d) => new RegExp(`^(?:${d})$`, 'iu'));
  const monRes = c.months.map((m) => new RegExp(`^(?:${m})$`, 'iu'));
  const numRes = c.nums.map((n) => new RegExp(`^(?:${n})$`, 'iu'));
  const toDay = (s) => { const i = dayRes.findIndex((r) => r.test(s)); return i < 0 ? s : DAYS_ES[i]; };
  const toMon = (s) => { const i = monRes.findIndex((r) => r.test(s)); return i < 0 ? s : MONTHS_ES[i]; };
  const toNum = (s) => { if (/^\d/.test(s)) return s; const i = numRes.findIndex((r) => r.test(s)); return i < 0 ? s : String(i + 1); };
  const rules = c.rules.map(([src, out]) => {
    const re = W(src.replace(/\((DAY|MON|NUM)/g, (_, k) => `(${k === 'DAY' ? DAY : k === 'MON' ? MON : NUM}`));
    return { re, out };
  });
  cache[id] = { rules, DAY, MON, NUM, toDay, toMon, toNum, and: c.and };
  return cache[id];
}

// Pasa a español una pieza capturada: días, meses y números en palabras
function fix(c, v, all = true) {
  if (v == null) return '';
  v = v.replace(new RegExp(`(?<![${L}])(?:${c.DAY})(?![${L}])`, 'giu'), (d) => c.toDay(d));
  if (!all) return v;
  return v.replace(new RegExp(`(?<![${L}])(?:${c.MON})(?![${L}])`, 'giu'), (m) => c.toMon(m))
    .replace(new RegExp(`(?<![${L}])(?:${c.NUM})(?![${L}\\d])`, 'giu'), (n) => c.toNum(n));
}

/** «tomorrow at 5pm dentist» → «mañana a las 5 de la tarde dentist». En español no cambia nada. */
export function toSpanish(text, id) {
  const c = compile(id);
  if (!c) return text;
  let s = ` ${String(text || '')} `;
  for (const r of c.rules) {
    s = s.replace(r.re, (...m) => {
      const groups = m.slice(1, -2).filter((x) => typeof x !== 'object');
      return r.out.replace(/\$(\d)/g, (_, i) => fix(c, groups[+i - 1]));
    });
  }
  // «HALB6» (alemán: «halb 6» son las 5:30)
  s = s.replace(/HALB(\d{1,2})/g, (_, n) => `las ${(+n + 11) % 12 || 12} y media`);
  // am / pm → partes del día
  s = s.replace(/las (\d{1,2}):(\d{2})?(am|pm)/g, (_, h, mm, ap) => `las ${h}${mm ? ':' + mm : ''} ${ap === 'am' ? (+h === 12 ? 'de la madrugada' : 'de la manana') : +h >= 8 && +h !== 12 ? 'de la noche' : 'de la tarde'}`)
    .replace(/(\d{1,2}):(am|pm)/g, (_, h, ap) => `${h} ${ap === 'am' ? 'de la manana' : 'de la tarde'}`)
    .replace(/(\d{1,2}):(?!\d)/g, '$1');
  // Días sueltos y «lunes and jueves» → «lunes y jueves»
  s = fix(c, s, false);
  s = s.replace(new RegExp(`(${DAYS_ES.join('|')})s?,? ${c.and} (?=(?:${DAYS_ES.join('|')}))`, 'giu'), '$1 y ');
  return s.replace(/\s+/g, ' ').trim();
}
