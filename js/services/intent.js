// Qué quiere decir una frase dicha a Rit, más allá de «apunta esto»:
//  · un gasto («15 euros en transporte», «he gastado 12 en la cena»)
//  · una pregunta («¿qué tengo mañana?», «¿cuánto he gastado este mes?», «¿cómo voy esta semana?»)
// Si no es nada de eso, devuelve null y Rit sigue como siempre (evento o tarea, con nlp.js).
// Funciona sin internet y sin IA: son reglas para los 6 idiomas de la app. La parte de cada idioma está en VOCAB.
// No toca datos: solo lee la frase. Quien la usa (views/rit.js) decide qué hacer con el resultado.

/** Minúsculas y sin tildes («Qué» → «que»). La ß y la ñ se quedan. */
export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'");

// Palabras de relleno al empezar una pregunta («oye, ¿qué tengo hoy?»)
const LEAD = "(?:(?:oye|rit|dime|a ver|y|hey|ok|okay|so|and|tell me|alors|dis|dis-moi|et|diz|diz-me|e|olha|dimmi|allora|senti|sag mal|sag|und|also|hallo)[,\\s]+)*";

// agendaNoun y howNoun son nombres sueltos («agenda de mañana», «resumen de la semana»): solo son pregunta si detrás no
// hay nada más que un día. «Agenda una cita con Ana» y «resumen del tema 4» son cosas que apuntar.
const VOCAB = {
  es: {
    spend: "me he gastado|he gastado|me gaste|gaste|gastado|he pagado|pague|pagado|me ha costado|me costo|ha costado|costo|(?:registra|apunta|anota|anade|pon)(?:me)? (?:un )?gasto(?: de)?|nuevo gasto(?: de)?|gasto de",
    spent: "cuanto\\b.*(?:gastado|gaste|llevo)|(?:mis |los )?gastos (?:de|del|esta|este|hoy|de hoy)|en que (?:he gastado|me he gastado|gasto)",
    agenda: "que (?:tengo(?! que )|hay(?! que )|me queda|me falta|toca|planes tengo)|que (?:tengo|hay) que hacer(?= (?:hoy|manana|esta|este|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|para (?:hoy|manana))(?![\\p{L}])|$)|tengo algo|(?:mis |las )?tareas pendientes",
    agendaNoun: "pendientes|(?:mi |la )?agenda|(?:mis )?planes",
    how: "como (?:voy|llevo|ha ido|me ha ido|me va|va mi|va la)", howNoun: "(?:dame |hazme )?(?:un |el )?resumen",
  },
  en: {
    spend: "i(?:'ve| have)? spent|spent|i paid|paid|it cost me|cost me|it cost|(?:add|log|note|record)(?: an?)? expense(?: of)?|new expense(?: of)?|expense of",
    spent: "how much\\b.*spen[dt]|(?:my )?(?:spending|expenses) (?:this|today|for)|what (?:did i|have i) spen[dt]",
    agenda: "what(?:'s| is| s)? (?:on|left|pending|planned|next|due)|what (?:do i have|have i got|am i doing|is there)|whats (?:on|left)|do i have anything|anything (?:on|planned)",
    agendaNoun: "(?:my )?(?:agenda|schedule|calendar)|(?:my )?pending(?: tasks)?",
    how: "how (?:am i doing|is my|was my|did my|has my|did i do)", howNoun: "(?:give me )?(?:a )?(?:summary|recap)",
  },
  fr: {
    spend: "j'ai depense|depense|j'ai paye|paye|ca m'a coute|ca a coute|coute|(?:ajoute|note|enregistre)(?:-moi)? une depense(?: de)?|nouvelle depense(?: de)?|depense de",
    spent: "combien\\b.*depense|(?:mes )?depenses (?:de|du|ce|cette|d'aujourd'hui)",
    agenda: "qu'?est-ce que j'ai|qu'?est ce que j'ai|qu'?ai-je|j'ai quoi|qu'?est-ce qu'il (?:me reste|y a)|qu'?est-ce qui (?:reste|m'attend)|que me reste|ce qu'il me reste|j'ai quelque chose",
    agendaNoun: "(?:mon )?(?:agenda|planning)|(?:mes )?taches en attente",
    how: "comment (?:je m'en sors|ca se passe|s'est passee?|ca va (?:ma|mon|cette|ce)|va ma|va mon)", howNoun: "(?:fais(?:-moi)? )?(?:un |le )?(?:resume|bilan)",
  },
  pt: {
    spend: "gastei|ja gastei|paguei|custou-me|custou|(?:regista|registra|anota|adiciona|aponta)(?:-me)? (?:um |uma )?(?:gasto|despesa)(?: de)?|nov[ao] (?:gasto|despesa)(?: de)?|(?:gasto|despesa) de",
    spent: "quanto\\b.*(?:gastei|gasto)|(?:os meus |minhas |as minhas )?(?:gastos|despesas) (?:de|do|da|deste|desta|hoje)",
    agenda: "o que (?:tenho|ha|me falta|falta|tenho pendente)|que tenho|tenho algo|tenho alguma coisa",
    agendaNoun: "(?:a minha )?agenda|(?:minhas |as minhas )?tarefas pendentes|pendentes",
    how: "como (?:estou a ir|estou indo|vou|correu|foi|esta a correr|vai a minha|vai o meu)", howNoun: "(?:faz-me |da-me )?(?:um |o )?resumo",
  },
  it: {
    spend: "ho speso|speso|ho pagato|pagato|mi e costato|e costato|costato|(?:aggiungi|registra|segna|annota)(?:mi)? (?:una )?spesa(?: di)?|nuova spesa(?: di)?|spesa di",
    spent: "quanto\\b.*(?:speso|spendo)|(?:le mie )?spese (?:del|di|della|questo|questa|di oggi|oggi)",
    agenda: "(?:che cosa|cosa|che) (?:ho|c'e|mi resta|mi manca|devo fare)|ho qualcosa",
    agendaNoun: "(?:la mia )?agenda|(?:i miei )?impegni|(?:le )?attivita in sospeso|in sospeso",
    how: "come (?:sto andando|vado|e andata|e andato|va la mia|va il mio)", howNoun: "(?:fammi )?(?:un |il )?(?:riepilogo|resoconto|riassunto)",
  },
  de: {
    spend: "ich habe ausgegeben|ausgegeben|ich habe bezahlt|habe bezahlt|bezahlt|gezahlt|hat gekostet|gekostet|(?:neue |notiere (?:eine )?|trag (?:eine )?)?ausgabe(?: von| uber)?",
    spent: "wie ?viel\\b.*ausgegeben|(?:meine )?ausgaben (?:diese|dieser|diesen|heute|im|vom)",
    agenda: "was (?:habe ich|hab ich|steht|ist (?:noch )?offen|muss ich|liegt|gibt es)|habe ich (?:etwas|was)",
    agendaNoun: "(?:mein )?(?:kalender|terminplan)|(?:meine )?termine|offene aufgaben",
    how: "wie (?:laufe ich|lauft|laeuft|war|lief|steht es um)", howNoun: "(?:gib mir )?(?:eine |die )?(?:zusammenfassung|bilanz|ubersicht)",
  },
};

// Moneda: euros. «15 €», «15 euros», «15 eur», «15 pavos» (coloquial en España)
const CUR = "(?:€|euros?|eur|pavos|euritos|eu)";
const AMOUNT = '(\\d{1,6}(?:[.,]\\d{1,2})?)';

// Tiempo (en todos los idiomas a la vez; las palabras apenas chocan)
const T = {
  yesterday2: "anteayer|antes de ayer|the day before yesterday|avant-hier|anteontem|l'altro ieri|altroieri|vorgestern",
  yesterday: "ayer|yesterday|hier|ontem|ieri|gestern",
  today: "hoy|today|aujourd'hui|aujourd hui|hoje|oggi|heute",
  dayAfter: "pasado manana|day after tomorrow|apres-demain|apres demain|depois de amanha|dopodomani|ubermorgen",
  tomorrow: "manana(?! por)|tomorrow|demain|amanha|domani|morgen(?!s)",
  nextWeek: "(?:la )?semana que viene|(?:la )?proxima semana|next week|(?:la )?semaine prochaine|semana que vem|(?:la )?prossima settimana|(?:die )?nachste woche|nachster woche",
  weekend: "fin(?:de)? de semana|finde|weekend|week-end|fim de semana|fine settimana|wochenende",
  week: "semana|week|semaine|settimana|woche",
  month: "mes|month|mois|mese|monat",
};
const DAYNAMES = [
  'lunes|monday|lundi|segunda|lunedi|montag',
  'martes|tuesday|mardi|terca|martedi|dienstag',
  'miercoles|wednesday|mercredi|quarta|mercoledi|mittwoch',
  'jueves|thursday|jeudi|quinta|giovedi|donnerstag',
  'viernes|friday|vendredi|sexta|venerdi|freitag',
  'sabado|saturday|samedi|sabato|samstag',
  'domingo|sunday|dimanche|domenica|sonntag',
];

// Categorías por palabras (las de serie; si creaste otras, también se buscan por su nombre)
const CAT_WORDS = {
  comida: 'comida|comer|cena|cenar|almuerzo|desayuno|merienda|super|supermercado|restaurante|bar|cafe|pizza|hamburguesa|food|lunch|dinner|breakfast|groceries|grocery|restaurant|coffee|snack|nourriture|repas|diner|dejeuner|courses|resto|jantar|almoco|pequeno-almoco|mercearia|cibo|pranzo|colazione|ristorante|essen|abendessen|mittagessen|fruhstuck|lebensmittel|kaffee',
  transporte: 'transporte|transportes|bus|autobus|metro|taxi|tren|gasolina|uber|cabify|parking|billete|abono|transport|train|fuel|petrol|essence|billet|bilhete|combustivel|comboio|gasolina|trasporto|trasporti|treno|benzina|biglietto|verkehr|fahrt|zug|benzin|tanken|fahrkarte',
  ocio: 'ocio|bolera|bolos|bowling|karting|billar|cine|pelicula|concierto|juego|videojuego|entradas|fiesta|copas|leisure|fun|movie|movies|cinema|concert|game|tickets|party|drinks|loisirs|jeu|soiree|lazer|filme|jogo|festa|svago|film|gioco|freizeit|kino|spiel',
  compras: 'compras|ropa|zapatillas|zapatos|camiseta|shopping|clothes|shoes|vetements|chaussures|roupa|sapatos|vestiti|scarpe|kleidung|schuhe|einkaufen',
  casa: 'casa|luz|agua|alquiler|hogar|internet|home|rent|electricity|bills|maison|loyer|electricite|aluguel|renda|affitto|bollette|miete|strom|wohnung',
  salud: 'salud|farmacia|medico|dentista|gimnasio|gym|health|pharmacy|doctor|dentist|sante|pharmacie|medecin|saude|salute|palestra|gesundheit|apotheke|arzt|zahnarzt|fitness',
  regalos: 'regalo|regalos|cumpleanos|gift|gifts|present|birthday|cadeau|cadeaux|anniversaire|presente|prenda|aniversario|compleanno|geschenk|geburtstag',
};

// El nombre de cada categoría de serie en los 6 idiomas (si la nota es solo eso, sobra)
const CAT_NAMES = {
  comida: 'comida|food|nourriture|alimentation|cibo|essen', transporte: 'transporte|transportes|transport|transports|trasporto|trasporti|verkehr',
  ocio: 'ocio|leisure|loisirs|lazer|svago|tempo libero|freizeit', compras: 'compras|shopping|achats|acquisti|einkaufe|einkaufen',
  casa: 'casa|home|maison|haus|zuhause', salud: 'salud|health|sante|saude|salute|gesundheit',
  regalos: 'regalos|gifts|cadeaux|presentes|regali|geschenke', otros: 'otros|other|others|autres|outros|altro|altri|sonstiges',
};

const rx = (src, flags = 'u') => new RegExp(src, flags);
const has = (src, s) => rx(`(?:^|[^\\p{L}])(?:${src})(?![\\p{L}])`).test(s);
const strip = (src, s) => s.replace(rx(`(?:^|(?<=[^\\p{L}]))(?:${src})(?![\\p{L}])`, 'gu'), ' ');

const toNumber = (n) => Math.round(parseFloat(String(n).replace(',', '.')) * 100) / 100;

/** Las reglas del idioma de la app y, por si acaso, las de español. */
const vocabs = (lang) => [...new Set([lang, 'es'])].map((l) => VOCAB[l]).filter(Boolean);
const any = (lang, kind) => vocabs(lang).map((v) => v[kind]).join('|');

/** ¿Lo que queda de la frase es solo un día o un periodo («de mañana», «this week»)? */
const LINKS = "de|del|la|el|los|las|mi|mis|para|por|en|esta|este|tengo|hay|the|my|for|of|this|on|i have|du|des|le|les|ma|mon|mes|pour|cette|ce|da|do|das|dos|minha|meu|desta|deste|della|dello|mia|mio|questa|questo|di|per|von|fur|diese|dieser|diesen|meine|meiner|meines|der|die|am|por favor|please|gracias";
const onlyWhen = (s) => !/[\p{L}\d]/u.test(strip(LINKS, strip([...Object.values(T), ...DAYNAMES].join('|'), ` ${s} `)));

/** Qué categoría encaja con la frase. `strict`: si nada encaja, null (si no, 'otros'). */
export function guessCategory(text, categories, { strict = false } = {}) {
  const f = fold(text);
  const ids = categories.map((c) => c.id);
  // 1) El nombre de una categoría tuya, tal cual («en Vinted», «en Ropa»)
  for (const c of categories) { const n = fold(c.name).trim(); if (n.length > 2 && has(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), f)) return c.id; }
  // 2) Palabras típicas de cada categoría de serie
  for (const [id, words] of Object.entries(CAT_WORDS)) if (ids.includes(id) && has(words, f)) return id;
  if (strict) return null;
  return ids.includes('otros') ? 'otros' : ids[0];
}

/** El día del que habla la frase, para un gasto: ayer, anteayer o hoy. */
function expenseDay(f, now) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (has(T.yesterday2, f)) d.setDate(d.getDate() - 2);
  else if (has(T.yesterday, f)) d.setDate(d.getDate() - 1);
  return d;
}

/** El rango de días de una pregunta de agenda. Devuelve { from, days, label }. */
export function agendaRange(f, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const at = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
  const dow = (today.getDay() + 6) % 7; // 0 = lunes
  if (has(T.dayAfter, f)) return { from: at(2), days: 1, label: 'day' };
  if (has(T.tomorrow, f)) return { from: at(1), days: 1, label: 'tomorrow' };
  if (has(T.nextWeek, f)) return { from: at(7 - dow), days: 7, label: 'nextWeek' };
  if (has(T.weekend, f)) return dow === 6 ? { from: today, days: 1, label: 'weekend' } : { from: at(Math.max(0, 5 - dow)), days: dow === 5 ? 2 : 2, label: 'weekend' };
  if (has(T.week, f)) return { from: today, days: 7 - dow, label: 'week' };
  for (let i = 0; i < 7; i++) if (has(DAYNAMES[i], f)) return { from: at((i - dow + 7) % 7), days: 1, label: 'day' };
  return { from: today, days: 1, label: 'today' };
}

/** Para preguntas de gastos: hoy, ayer, esta semana o este mes (por defecto). */
function spentPeriod(f) {
  if (has(T.yesterday, f)) return 'yesterday';
  if (has(T.today, f)) return 'today';
  if (has(T.week, f)) return 'week';
  return 'month';
}

/**
 * Lee la frase. Devuelve:
 *   { kind: 'expense', amount, categoryId, note, date }
 *   { kind: 'agenda', from, days, label }
 *   { kind: 'spent', period, categoryId|null }
 *   { kind: 'how', period: 'week'|'month' }
 *   null  → no es ninguna de estas (Rit lo trata como evento o tarea)
 */
export function readIntent(text, { lang = 'es', now = new Date(), categories = [] } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const f = fold(raw).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim();
  const start = (kind) => rx(`^${LEAD}(?:${any(lang, kind)})(?![\\p{L}])`).test(f);
  const noun = (kind) => { const m = rx(`^${LEAD}(?:${any(lang, kind)})(?![\\p{L}])`).exec(f); return !!m && onlyWhen(f.slice(m[0].length)); };

  // Preguntas (siempre al principio de la frase, para no confundir «comprar los pendientes de Ana» con una pregunta)
  if (start('spent')) return { kind: 'spent', period: spentPeriod(f), categoryId: guessCategory(f, categories, { strict: true }) };
  if (start('how') || noun('howNoun')) return { kind: 'how', period: has(T.month, f) ? 'month' : 'week' };
  if (start('agenda') || noun('agendaNoun')) return { kind: 'agenda', ...agendaRange(f, now) };

  // Gastos: un importe con un verbo de gastar, o una frase que empieza por el importe en euros
  const amountCur = rx(`${AMOUNT}\\s?${CUR}(?![\\p{L}])`).exec(f) || rx(`${CUR}\\s?${AMOUNT}(?![\\d])`).exec(f);
  const amountAny = amountCur || rx(`(?<![\\d:])${AMOUNT}(?![\\d:]|\\s?(?:h|am|pm|horas?|hours?|heures?|ore|uhr|min))`).exec(f);
  const verb = has(any(lang, 'spend'), f);
  const leadsWithAmount = amountCur && rx(`^${LEAD}(?:${CUR}\\s?)?\\d`).test(f);
  if (!(amountAny && verb) && !leadsWithAmount) return null;
  const m = amountCur || amountAny;
  const amount = toNumber(m[1]);
  if (!(amount > 0)) return null;

  // Lo que queda de la frase es la nota («la cena con Laura»)
  let note = f.slice(0, m.index) + ' ' + f.slice(m.index + m[0].length);
  note = strip(any(lang, 'spend'), note);
  note = strip("ich habe|ich hab|habe ich|habe|hab|i've|i have|i|j'ai|eu|io|ich", note);
  note = strip(`${T.yesterday2}|${T.yesterday}|${T.today}`, note);
  note = strip(CUR, note);
  note = note.replace(/[,.;:·]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Fuera la preposición del principio y los artículos sueltos («en la cena» → «cena»)
  const PREP = "(?:em|di|ao|aos|au|ai|en|de|del|para|por|con|el|la|los|las|un|una|on|for|in|at|the|a|an|pour|dans|au|aux|le|les|du|des|pra|no|na|nos|nas|do|da|o|per|nel|nella|al|alla|il|lo|i|gli|fur|im|in|beim|bei|fürs|furs|zum|zur|den|die|das|der|ein|eine)";
  for (let i = 0; i < 3; i++) note = note.replace(rx(`^${PREP}\\s+`), '').replace(rx(`\\s+${PREP}$`), '');
  note = note.replace(/^(?:y|and|et|e|und)\s+/, '').trim();
  const categoryId = guessCategory(note || f, categories);
  // Si la nota es solo el nombre de la categoría («transporte»), no hace falta repetirla
  const cat = categories.find((c) => c.id === categoryId);
  if (cat && (fold(cat.name) === note || rx(`^(?:${CAT_NAMES[categoryId] || '$^'})$`).test(note))) note = '';
  // La nota, con las mayúsculas originales de la frase
  if (note) {
    const i = fold(raw).indexOf(note);
    note = i >= 0 ? raw.slice(i, i + note.length) : note;
    note = note.charAt(0).toUpperCase() + note.slice(1);
  }
  return { kind: 'expense', amount, categoryId, note, date: expenseDay(f, now) };
}
