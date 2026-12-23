// Dictado en otros idiomas. El lector de frases de Ritmo (nlp.js) entiende español; aquí se pasan a español
// solo las palabras de fecha, hora y repetición («tomorrow at 5» → «mañana a las 5»). El resto de la frase
// (lo que hay que hacer) se queda tal cual, en tu idioma, y acaba siendo el título.

const L = '\\p{L}';
const W = (src) => new RegExp(`(?<![${L}\\d])(?:${src})(?:(?<![${L}])|(?![${L}]))`, 'giu'); // palabras enteras

const DAYS_ES = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Cómo se dicen los ratos («half an hour», «an hour and a half») y los avisos («the night before») en cada idioma.
// one: «an», «une»… también cuentan como 1 · before: lo que va detrás de un rato para que sea un aviso · eve y night: el
// día y la noche de antes · same y morning: el mismo día · zero: justo a la hora · early: sin decir cuándo · ask y noun:
// cómo se pide · other: «one… and another one…» · the: el artículo de lo que viene («before the dentist») · that: «que» · at: lo que va delante
// de una hora.
const TIMES = {
  ca: {
    one: 'una?', and: 'i', in: "d'aqu[ií](?: a)?|en|dins de|dintre de", half: 'mitja hora', quarter: "(?:un )?quart d'hora", more: 'una hora i mitja|hora i mitja', couple: "un parell(?: de| d')?", few: 'unes quantes|uns quants|algunes|alguns|unes|uns',
    min: 'minuts?|min', hour: 'hor(?:a|es)|h', day: 'di(?:a|es)', week: 'setman(?:a|es)', month: 'mes(?:os)?',
    before: "abans|amb antelaci[óo]|d'antelaci[óo]|d'avan[çc]", eve: 'el dia (?:abans|anterior)|la vig[ií]lia(?! a la nit| al vespre)', night: "la nit (?:d')?(?:abans|anterior)|el vespre (?:d')?(?:abans|anterior)|la vig[ií]lia (?:a la nit|al vespre)",
    same: 'el mateix dia|aquell (?:mateix )?dia|el dia mateix', morning: 'aquell (?:mateix )?mat[ií]|el mateix mat[ií]|el mat[ií] mateix', zero: "quan (?:comenci|comen[çc]a|sigui l'hora|toqui)|(?:just )?a l'hora(?: exacta| en punt| justa)?|en el moment", early: 'amb temps|amb antelaci[óo]',
    with: 'amb|almenys|com a m[ií]nim', starts: "que comenci|de comen[çc]ar|de l'inici", the: "de la |de les |de l'|del |dels |de |d'|el |la |els |les |l'|una? |el meu |la meva ", that: 'que ', at: 'a les|a la|al|cap a|sobre les|pel', thanks: 'si us plau|sisplau|si et plau|gr[àa]cies|per favor',
    ask: "(?:avisa|recorda)(?:'?m|-me|-m'ho)(?:-ho)?|(?:vull|voldria|necessito) que (?:m'avisis|m'ho recordis|em recordis)|(?:em )?(?:pots|podries) (?:avisar|recordar)(?:-me|-m'ho)?|fes-m'ho saber|que (?:m'avisis|m'ho recordis)", put: "(?:posa|afegeix|crea|programa|vull|envia|fica)(?:'?m|-me)?", noun: 'av[ií]s(?:os)?|recordatoris?|notificaci(?:[óo]|ons)|alert(?:a|es)|alarm(?:a|es)',
    no: "sense (?:cap )?(?:NOUN)|no (?:m'avisis|m'ho recordis|em recordis)(?: res)?|cap (?:NOUN)", other: "(?:el |la |l')?(?:primera?|segona?|altr[ea])(?! d)|un altre|una altra|un(?= (?:el|la|una?|dos|dues|\\d))",
  },
  en: {
    one: 'an?', and: 'and', in: 'in', half: 'half an hour|half hour', quarter: '(?:a )?quarter of an hour', more: '(?:an|one) hour and a half|one and a half hours', couple: 'a couple(?: of)?', few: 'a few',
    min: 'min(?:ute)?s?', hour: 'hours?', day: 'days?', week: 'weeks?', month: 'months?',
    before: 'before(?:hand)?|in advance|earlier|ahead(?: of time)?|prior(?: to)?|(?:of )?notice', eve: 'the day (?:before|prior)|the previous day', night: 'the (?:night|evening) (?:before|prior)|the previous (?:night|evening)',
    same: '(?:on )?(?:the same|that(?: same)?) day|on the day', morning: '(?:that(?: same)?|the same) morning|the morning of', zero: "when it (?:starts|begins)|when it'?s time|(?:right |exactly )?at the (?:exact |start )?time|(?:right )?on time|at the start", early: 'in advance|ahead of time|beforehand|with time',
    with: 'with|about|around|at least', starts: 'it (?:starts|begins)|the (?:start|beginning)', the: 'the |my |an? ', that: 'that ', at: 'at|in the|on|around|by', thanks: 'please|thanks|thank you',
    ask: "(?:(?:(?:can|could|would|will) you|i(?:'d| would)? (?:want|like) you to) )?(?:please )?(?:remind|notify|alert|warn|ping) me|let me know|i(?:'d like| would like| want) to be (?:reminded|notified|alerted)", put: 'set|add|put|create|give me|make|i want', noun: 'reminders?|alerts?|notifications?|alarms?|heads[- ]up',
    no: "(?:with )?(?:no|without(?: any| an?)?|zero) (?:NOUN)|(?:do not|don'?t) (?:remind|notify|alert|warn) me", other: '(?:the )?(?:first|second|other)(?: one)?|another(?: one)?|one(?! (?:min|hour|day|week|month))',
  },
  fr: {
    one: 'une?', and: 'et', in: "dans|d'ici", half: 'une demi[- ]heure', quarter: "un quart d'heure", more: 'une heure et demie', couple: "une paire d[e'] ?", few: 'quelques',
    min: 'minutes?|min', hour: 'heures?|h', day: 'jours?', week: 'semaines?', month: 'mois',
    before: "avant|[àa] l'avance|d'avance|plus t[ôo]t|auparavant", eve: "la veille(?! au soir)|le jour (?:d')?avant|le jour pr[ée]c[ée]dent", night: "la veille au soir|le soir (?:d')?avant|le soir pr[ée]c[ée]dent",
    same: 'le jour m[êe]me|le m[êe]me jour|ce jour[- ]l[àa]', morning: 'le matin m[êe]me|ce matin[- ]l[àa]|le m[êe]me matin', zero: "quand [çc]a commence|au d[ée]but|(?:pile )?[àa] l'heure(?: exacte| pile| m[êe]me)?|au moment(?: m[êe]me| pr[ée]cis)?", early: "[àa] l'avance|en avance",
    with: 'avec|environ|au moins', starts: "que [çc]a commence|le d[ée]but", the: "le |la |l'|les |mon |ma |mes |du |de la |de l'|une? ", that: "que |qu'", at: "[àa]|vers|le (?:matin|soir)|l'apr[eè]s[- ]midi|dans la", thanks: "s'il te pla[iî]t|stp|merci",
    ask: "(?:pr[ée]viens|rappelle|avertis|alerte|notifie)[- ](?:le[- ])?moi(?:-le)?|je (?:veux|voudrais) [êe]tre pr[ée]venue?|je (?:veux|voudrais) que tu me (?:pr[ée]viennes|rappelles)|(?:tu peux|peux-tu|tu pourrais|pourrais-tu) (?:me (?:le )?rappeler|me pr[ée]venir|m'avertir)", put: '(?:mets|ajoute|cr[ée]e|programme|envoie|je veux)(?:[- ]moi)?', noun: 'rappels?|alertes?|notifications?|alarmes?',
    no: 'sans (?:aucune? )?(?:NOUN)|ne me (?:pr[ée]viens|rappelle|notifie|pr[ée]venez)(?: pas)?(?: rien)?|pas de (?:NOUN)', other: "(?:le |la |l')?(?:premi[eè]re?|deuxi[eè]me|seconde?|autre)|une? autre|une?(?= (?:la|le|une?|deux|\\d))",
  },
  pt: {
    one: 'uma?', and: 'e', in: 'daqui a|em|dentro de', half: 'meia hora', quarter: '(?:um )?quarto de hora', more: 'uma hora e meia|hora e meia', couple: 'um par de|umas', few: 'uns|algumas|alguns',
    min: 'minutos?|min', hour: 'horas?|h', day: 'dias?', week: 'semanas?', month: 'm[êe]s|meses',
    before: 'antes|de anteced[êe]ncia|mais cedo', eve: '(?:n?o )?dia (?:antes|anterior)|(?:n?a )?v[ée]spera(?! [àa] noite)', night: '(?:n?a )?noite (?:antes|anterior)|(?:n?a )?v[ée]spera [àa] noite',
    same: 'n?o (?:mesmo|pr[óo]prio) dia|n?esse (?:mesmo )?dia', morning: 'n?essa (?:mesma )?manh[ãa]|n?a mesma manh[ãa]', zero: 'quando (?:come[çc]ar|come[çc]a|for a hora)|(?:mesmo )?(?:[àa]|na) hora(?: certa| exata)?|no momento', early: 'com (?:tempo|anteced[êe]ncia)',
    with: 'com|pelo menos', starts: 'de come[çc]ar|do in[íi]cio', the: 'd[oa]s? |de |o |a |um |uma ', that: 'que ', at: '[àa]s?|ao|de (?:manh[ãa]|tarde|noite)|pelas?|por volta', thanks: 'por favor|se faz favor|obrigad[oa]',
    ask: '(?:avisa|lembra|lembre|avise|notifica|alerta)[- ](?:me|mo|mos)|me (?:avisa|lembra)|(?:quero|queria|gostava) que me (?:avises?|lembres?)|(?:podes|pode|consegues) (?:avisar|lembrar)[- ]me', put: '(?:p[õo]e|mete|adiciona|cria|quero|manda)(?:[- ]me)?', noun: 'avisos?|lembretes?|alertas?|notifica[çc](?:[ãa]o|[õo]es)|alarmes?',
    no: 'sem (?:nenhuma? )?(?:NOUN)|n[ãa]o me (?:avises?|lembres?|notifiques?)', other: '(?:o |a )?(?:primeir[oa]|segund[oa]|outr[oa])|uma?(?= (?:n?o |n?a |uma? |du|do|\\d))',
  },
  it: {
    one: "un'|una?", gap: ' ?', and: 'e', in: 'tra|fra', half: "mezz'ora|mezzora|mezza ora", quarter: "un quarto d'ora", more: "un'ora e mezz[ao]", couple: "un paio d(?:i |')", few: 'qualche|alcun[ei]',
    min: 'minut[oi]|min', hour: 'or[ae]', day: 'giorn[oi]', week: 'settiman[ae]', month: 'mes[ei]',
    before: "prima|in anticipo|d(?:i |')anticipo", eve: 'il giorno (?:prima|precedente)|la vigilia', night: 'la (?:sera|notte) (?:prima|precedente)',
    same: 'lo stesso giorno|quel(?:lo stesso)? giorno|il giorno stesso', morning: 'quella (?:stessa )?mattina|la (?:mattina stessa|stessa mattina)', zero: "quando (?:inizia|comincia)|all'ora (?:esatta|giusta|precisa)|al momento(?: esatto)?|all'inizio", early: 'per tempo|con anticipo|in anticipo',
    with: 'con|almeno|circa', starts: "che (?:inizi|cominci)|dell'inizio", the: "dell'|del |della |dello |dei |delle |di |il |la |l'", that: 'che ', at: "alle|all'|di (?:mattina|sera|pomeriggio)|la (?:mattina|sera)|nel|verso", thanks: 'per favore|per piacere|grazie',
    ask: '(?:avvisa|avverti|ricorda|notifica)(?:mi|melo|mela)|(?:voglio|vorrei) che mi (?:avvisi|ricordi|avverta)|(?:puoi|potresti) (?:avvisarmi|ricordarmelo|ricordarmi|avvertirmi)|fammelo sapere', put: '(?:metti|aggiungi|crea|imposta|voglio|manda)(?:mi)?', noun: 'avvis[oi]|promemoria|notific(?:a|he)|allarm[ei]',
    no: 'senza (?:nessuna? )?(?:NOUN)|non (?:avvisarmi|ricordarmelo|avvertirmi|mi avvisare)|nessun (?:NOUN)', other: "(?:il |la |l')?(?:prim[oa]|second[oa]|altr[oa])(?! (?:di|del))|un altro|un'altra|uno(?= (?:il|la|un|due|\\d))",
  },
  de: {
    one: 'einen|einer|einem|eine|ein', and: 'und', in: 'in', half: '(?:eine|einer|ne) halben? stunde', quarter: '(?:eine |ne )?viertelstunde', more: 'eineinhalb stunden|anderthalb stunden', couple: 'ein paar', few: 'einige',
    min: 'minuten?|min', hour: 'stunden?', day: 'tage?n?', week: 'wochen?', month: 'monate?n?',
    before: 'vorher|davor|zuvor|fr[üu]her|im voraus|bevor|vor(?= (?:dem|der|den|meine[mrn]|einem|einer) )', eve: 'am tag (?:vorher|davor|zuvor)|am vortag', night: 'am abend (?:vorher|davor|zuvor)|am vorabend',
    same: 'am (?:selben|gleichen) tag|an (?:dem|diesem) tag', morning: 'an (?:dem|diesem) morgen|am (?:selben|gleichen) morgen', zero: 'wenn es (?:anf[äa]ngt|losgeht|beginnt|so ?weit ist)|p[üu]nktlich|genau dann|zu beginn', early: 'rechtzeitig|fr[üu]hzeitig',
    with: 'mindestens|etwa|ungef[äa]hr|mit', starts: 'es (?:anf[äa]ngt|losgeht|beginnt)|dem beginn', the: 'dem |der |den |meine[mrn] |eine[mrn] ', that: 'dass ', at: 'um|am|gegen|morgens|mittags|nachmittags|abends|fr[üu]h', thanks: 'bitte|danke',
    ask: '(?:erinnere?|benachrichtige?|warne?) mich(?: daran)?|(?:sag|gib) mir bescheid', put: '(?:stelle?|setze?|erstelle?|ich will|ich m[öo]chte)(?: mir)?', noun: 'erinnerung(?:en)?|benachrichtigung(?:en)?|alarme?|hinweise?',
    no: 'ohne (?:eine )?(?:NOUN)|(?:erinnere?|benachrichtige?|warne?) mich nicht(?: daran)?|keine (?:NOUN)', other: '(?:die )?(?:erste|zweite|andere)(?: erinnerung)?|eine (?:andere|weitere|zweite)|noch eine|eine(?= (?:am|eine[nr]?|zwei|\\d))',
  },
};

// Lo que cada idioma dice igual pero con otras palabras: «en 20 minutos», «una hora antes»… → español.
// NUM es un número (en cifra o en palabra).
function units(u) {
  const n = `(NUM|${u.one})${u.gap || ' '}`, end = `(?=\\s*(?:$|[,.;]|(?:${u.and})(?![\\p{L}])))`;
  return [
    [`(?:${u.half}) (?:${u.before})${end}`, 'media hora antes'], [`(?:${u.quarter}) (?:${u.before})${end}`, 'un cuarto de hora antes'], [`(?:${u.more}) (?:${u.before})${end}`, 'hora y media antes'],
    [`${n}(?:${u.min}) (?:${u.before})${end}`, '$1 minutos antes'],
    [`${n}(?:${u.hour}) (?:${u.before})${end}`, '$1 horas antes'], [`${n}(?:${u.day}) (?:${u.before})${end}`, '$1 dias antes'],
    [`${n}(?:${u.week}) (?:${u.before})${end}`, '$1 semanas antes'], [`(?:${u.eve})${end}`, 'el dia antes'], [`(?:${u.night})${end}`, 'la noche antes'],
    [`(?:${u.in}) (?:${u.half})`, 'en media hora'], [`(?:${u.in}) (?:${u.more})`, 'en hora y media'],
    [`(?:${u.in}) ${n}(?:${u.hour})`, 'en $1 horas'], [`(?:${u.in}) ${n}(?:${u.min})`, 'en $1 minutos'],
    [`(?:${u.in}) ${n}(?:${u.day})`, 'en $1 dias'], [`(?:${u.in}) ${n}(?:${u.week})`, 'en $1 semanas'], [`(?:${u.in}) ${n}(?:${u.month})`, 'en $1 meses'],
  ];
}

/** «on Tuesdays and Thursdays» → «los martes y jueves»: se repite. */
const habit = (c, all) => `los ${[...all.matchAll(new RegExp(`(?<![${L}])(?:${c.DAY})(?![${L}])`, 'giu'))].map((m) => c.toDay(m[0])).join(', ').replace(/, (?=[^,]+$)/, ' y ')} `;
const EN_DAYS = '(?:mon|tues|wednes|thurs|fri|satur|sun)days', DE_DAYS = '(?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)';

// Cada idioma: días y meses (en orden), números del 1 al 12 y frases → español. Van de lo más largo a lo más corto.
// Las órdenes acaban siempre en las mismas palabras que entiende nlp.js: «apunta», «una tarea que es», «recuerdame»…
// Con «=» delante, lo que sale sigue en su idioma, solo que dicho como un título («I'm meeting…» → «meet…»).
const TASK = 'apunta una tarea que es', CAL = 'apunta en el calendario';
// Catalán: cómo se pide y cómo se nombra una tarea («crea'm una tasca que es digui…»)
const CA_ADD = "(?:apunta|anota|afegeix|crea|posa|fes|programa|fica)(?:'?m|-me)?", CA_NAMED = '(?:que es digui|que es diu|que digui|que sigui|anomenada|titulada)';
/** «Dos quarts de sis» → las 5:30, «tres quarts i cinc d'una» → las 12:50, «2/4 de 6» → las 5:30. */
function quarts(c, all) {
  const n = +fix(c, all.replace(/^.*(?: de | d')/i, '')), k = { un: 1, dos: 2, tres: 3 }[/^\p{L}+/u.exec(all)?.[0].toLowerCase()] || +/^\d/.exec(all)?.[0] || 2;
  const more = /(i|menys) (cinc|mig)/i.exec(all), m = k * 15 + (more ? (/^i$/i.test(more[1]) ? 1 : -1) * (/cinc/i.test(more[2]) ? 5 : 7) : 0);
  return `las QT${((n + 10) % 12) + 1}x${m}`;
}
const LANGS = {
  ca: {
    days: ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabtes?', 'diumenges?'],
    months: ['gener', 'febrer', 'mar[çc]', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
    nums: ['una?', 'dues|dos', 'tres', 'quatre', 'cinc', 'sis', 'set', 'vuit|huit', 'nou', 'deu', 'onze', 'dotze', 'tretze', 'catorze', 'quinze', 'setze', 'disset', 'divuit', 'dinou', 'vint'],
    and: 'i', no: 'no|perd[óo]',
    rules: [
      ['(?:ei|escolta|hola)[ ,]+rit', 'oye rit'], ["si us plau|sisplau|si et plau", ''], ['(?:moltes )?gr[àa]cies', 'gracias'], ["d'acord", 'vale'],
      [`(?:em )?(?:pots|podries) (?:apuntar|anotar|afegir|posar|crear|programar)(?:-me|-ho)?|(?:vull|necessito|voldria|m'agradaria) que (?:m'|em )?(?:apuntis|anotis|afegeixis|posis|cre[iï]s|programis)`, 'apunta'],
      ["(?:em )?(?:pots|podries) (?:recordar|avisar)(?:-me)?|(?:vull|necessito|voldria|m'agradaria) que (?:m'|em )?(?:recordis|avisis)", "=recorda'm"],
      [`(?:${CA_ADD} )?(?:una )?(?:nova tasca|tasca nova)(?: ${CA_NAMED})?|${CA_ADD} (?:una |la )?tasca(?: ${CA_NAMED})?`, TASK],
      [`(?:${CA_ADD} )?(?:un )?(?:nou )?recordatori(?: nou)? (?:per a (?:la |l'|les |el )?|per als? |per (?:la |l'|les |el )?|de |d'|que )`, 'recuerdame que '],
      [`${CA_ADD} (?:al|en el) (?:meu )?calendari|${CA_ADD} a (?:la meva |l')agenda`, CAL], ["(?:al|en el) (?:meu )?calendari|a (?:la meva |l')agenda", 'en el calendario'],
      ['a la (?:meva )?llista (?:de la compra|del s[úu]per)', 'en la lista de la compra'], ['a (?:les )?(?:meves )?tasques|a la (?:meva )?llista de tasques', 'a mis tareas'],
      ["(?:avisa|recorda)(?:'?m|-me)(?:-ho)? (?=(?:NUM|mitja|el dia|la nit|el vespre)\\b)", 'avisame '],
      ["recorda(?:'?m|-me) (?:que|de)", 'recuerdame que'], ["recorda(?:'?m|-me) d'(?!aqu[ií])", 'recuerdame que '], ["(?:recorda|avisa)(?:'?m|-me)", 'recuerdame'],
      ["(?:que )?no (?:t'oblidis|se m'oblidi|oblidis|oblidar(?:-me)?|em deixis oblidar)(?: de(?= )| d'| que(?= ))?", 'recuerdame que '],
      ["desperta(?:'?m|-me)", '=despertar-me'], ["lleva(?:'m|-me)", '=llevar-me'], [`${CA_ADD} (?:una |l')?alarma`, '=alarma'], [`${CA_ADD} (?:un |el )?despertador`, '=despertador'],
      ["(?:vaig|anem|anir[ée]|anirem) (?=al |als |a la |a l'|a les |a casa |a ca )", '=anar '], ['(?:he|hem) quedat (?:per|a) sopar|sopo|sopem|sopar[ée]|soparem', '=sopar'], ['(?:he|hem) quedat (?:per|a) dinar|dino|dinem|dinar[ée]|dinarem', '=dinar'],
      ['(?:he|hem) quedat|quedo|quedem|quedar[ée]|quedarem|em veig|ens veiem|em trobo|ens trobem', '=quedar'], ...Object.entries({ 'truco|truquem': 'trucar', 'jugo|juguem': 'jugar', 'viatjo|viatgem': 'viatjar', 'torno|tornem': 'tornar', 'surto|sortim': 'sortir', 'recullo|recollim': 'recollir', 'porto|portem': 'portar', 'entreno|entrenem': 'entrenar', 'entrego|entreguem': 'entregar', 'faig|fem': 'fer' }).map(([was, inf]) => [`(?:${was})(?= )`, `=${inf}`]),
      ...Object.entries({ treu: 'treure', neteja: 'netejar', renta: 'rentar', 'endre[çc]a': 'endreçar', truca: 'trucar', recull: 'recollir', fes: 'fer', escombra: 'escombrar', para: 'parar', 'llen[çc]a': 'llençar', escriu: 'escriure' }).map(([was, inf]) => [`${was}(?= (?:(?:el|la|els|les|al?|un|una|uns|unes|en) |l'))`, `=${inf}`]),
      ["(?:m'|ens )?(?:ha|han) dit que", 'ha dicho que'], ['(?:em |ens )?diu que', 'dice que'], ["(?:m'|ens )(?:ha|han) (?:posat|manat|canviat)", 'me ha puesto'],
      ...Object.entries({ reculli: 'recollir', netegi: 'netejar', compri: 'comprar', truqui: 'trucar', faci: 'fer', tregui: 'treure', posi: 'posar', vagi: 'anar', porti: 'portar', 'estudi[iï]': 'estudiar', endreci: 'endreçar', renti: 'rentar', baixi: 'baixar' }).map(([was, inf]) => [`(?<=(?:dice|dicho) que )${was}(?= )`, `=${inf}`]),
      ["(?:he|hem|haig|ha|hauria|haur[ée]|haur[ií]em|haurem) de|tinc que|tenim que|s'ha de|(?:cal|caldria|caldr[àa])(?: que)?(?= \\p{L}+(?:r|re)(?:-|(?!\\p{L})))|vaig a(?= \\p{L}+(?:r|re)(?:-|(?!\\p{L})))|em toca(?:ria)?|ens toca", 'tengo que'], ["(?:he|hem|haig|hauria|haur[ée]|haurem) d'", 'tengo que '],
      ["vull|voldria|necessito|m'agradaria|tinc ganes de", 'quiero'], ["(?:tinc|tenim|tindr[ée]|tindrem|hi ha|hi haur[àa]) (?:(?:una?|el|la|els|les|uns|unes) |l')?", 'tengo '],
      ["posa(?= (?:el|la|els|les|una rentadora) | l')", '=posar'],
      ["(?:apunta|anota|afegeix|posa|programa|crea|fica)(?:'?m|-me|-m'ho|-ho)(?:-ho)?|afegeix|anota|(?:crea )?(?:un )?(?:nou esdeveniment|esdeveniment nou)|crea un esdeveniment|posa(?! (?:en|a)\\b)", 'apunta'],
      ["tres quarts d'hora(?! abans)", 'durante 45 minutos'],
      ['(?:la )?nit de nadal', 'nochebuena'], ['nadal', 'navidad'], ["(?:la )?(?:nit de )?cap d'any", 'nochevieja'], ["any nou", 'ano nuevo'], ['sant valent[ií]', 'san valentin'], ['per(?: al?)? (?=(?:nochebuena|navidad|nochevieja|ano nuevo|san|sant)(?!\\p{L}))', 'para '],
      ...units(TIMES.ca),
      ['dem[àa] passat|passat dem[àa]|despr[ée]s-?dem[àa]', 'pasado manana'], ['dem[àa] (?:al|pel|de) mat[ií]', 'manana por la manana'], ['dem[àa] (?:a|per) la tarda', 'manana por la tarde'], ['dem[àa] (?:al vespre|a la nit|per la nit|de nit)', 'manana por la noche'],
      ['dem[àa]', 'manana'], ['aquesta nit|aquest vespre|avui (?:a la nit|al vespre)', 'esta noche'], ['aquest mat[ií]|avui (?:al|pel) mat[ií]', 'esta manana'], ['aquesta tarda|avui a la tarda', 'esta tarde'], ['avui|ara mateix', 'hoy'],
      ["(?:despr[ée]s|(?:en|al) sortir|sortint) (?:de (?:classe|l'escola|l'institut|l'insti|la feina|treballar)|del (?:cole|col·legi|treball))", 'despues de clase'], ['despr[ée]s de dinar', 'despues de comer'], ['despr[ée]s de sopar', 'despues de cenar'], ['abans de dinar', 'antes de comer'], ['abans de sopar', 'antes de cenar'],
      ['a primera hora del mat[ií]', 'a primera hora'], ['a primera hora de la tarda', 'a primera hora de la tarde'], ['a [úu]ltima hora de la tarda', 'a ultima hora de la tarde'], ['a [úu]ltima hora(?: del mat[ií])?', 'a ultima hora'], ['a mig mat[ií]', 'a media manana'], ['a mitja tarda', 'a media tarde'],
      ['cada dia (?:al|pel) mat[ií]|cada mat[ií]|tots els matins|als matins', 'cada manana'], ['cada dia a la tarda|cada tarda|totes les tardes|a les tardes', 'cada tarde'], ['cada dia (?:a la nit|al vespre)|cada nit|cada vespre|totes les nits|tots els vespres|a les nits', 'cada noche'],
      ['cada dia|tots els dies|di[àa]riament', 'cada dia'], ['cada setmana|totes les setmanes|setmanalment', 'cada semana'], ["(?:el (?:dia )?|l')(\\d{1,2}) de cada mes", 'el dia $1 de cada mes'], ['cada mes|tots els mesos|mensualment', 'cada mes'], ['cada any|tots els anys|anualment', 'cada ano'], ['cada (NUM) dies', 'cada $1 dias'], ['cada (NUM) setmanes', 'cada $1 semanas'],
      ['(?:al|pel|del|de) mat[ií]', 'por la manana'], ['(?:a|per|de) la tarda', 'por la tarde'], ['(?:al|pel|del) vespre|(?:a|per|de) la nit|de nit', 'por la noche'], ['(?:de|a) la matinada|de matinada', 'de la madrugada'], ['del migdia', 'de la tarde'], ['al migdia|migdia', 'a mediodia'], ['a (?:la )?mitjanit', 'a medianoche'],
      ['entre setmana|de dilluns a divendres|els dies (?:feiners|laborables|de classe)', 'entre semana'], ['(?:tots )?els caps de setmana|cada cap de setmana', 'los fines de semana'], ['(?:el )?cap de setmana (?:que ve|vinent)|(?:el )?(?:proper|pr[òo]xim) cap de setmana', 'el fin de semana que viene'], ['(?:(?:aquest|el|al) )?cap de setmana', 'este fin de semana'],
      ['(?:la )?setmana (?:que ve|vinent)|(?:la )?(?:propera|pr[òo]xima) setmana', 'la semana que viene'], ['(?:el )?mes (?:que ve|vinent)|(?:el )?(?:proper|pr[òo]xim) mes', 'el mes que viene'],
      ['(?:tots )?els (?:DAY)(?:(?:,| i) (?:els )?(?:DAY))*|cada (?:DAY)(?:(?:,| i) (?:cada )?(?:DAY))*', habit],
      ['abans del? (?=(?:DAY)|(?:dia )?\\d{1,2} d)', 'antes del '], ["per(?: al?)? (?:el )?(?=(?:proper |pr[òo]xim )?(?:DAY))", 'para '],
      ['(?:el )?(?:proper|pr[òo]xim) (DAY)|(?:el )?(DAY) (?:que ve|vinent)', 'el $1$2 que viene'], ['(DAY) (?:nit|vespre)', 'el $1 por la noche'], ['(DAY) tarda', 'el $1 por la tarde'], ['(DAY) mat[ií]', 'el $1 por la manana'], ['de (DAY) a (DAY)', 'de $1 a $2'], ['el (DAY) i (?:el )?(DAY)', 'el $1 y el $2'], ['aquest (DAY)', 'este $1'], ['(?:el|al) (DAY)', 'el $1'],
      ["(?:del (?:dia )?|de l')(\\d{1,2}) (?:(?:al|fins al) (?:dia )?|(?:fins )?a l')(\\d{1,2}) (?:de |d')(MON)", 'del $1 al $2 de $3'], ["(?:del (?:dia )?|de l')(\\d{1,2}) (?:de |d')(MON) (?:(?:al|fins al) (?:dia )?|(?:fins )?a l')(\\d{1,2}) (?:de |d')(MON)", 'del $1 de $2 al $3 de $4'], ["(?:del (?:dia )?|de l')(\\d{1,2}) (?:(?:al|fins al) (?:dia )?|(?:fins )?a l')(\\d{1,2})(?![\\d:.])", 'del $1 al $2'],
      ["(?:el |l')(\\d{1,2}) i (?:el |l')?(\\d{1,2}) (?:de |d')(MON)", 'el $1 y el $2 de $3'], ["(?:el )?(?:primer|u) (?:de |d')(MON)", '1 de $1'], ["(?:el (?:dia )?|l'|dia )?(NUM) (?:de |d')(MON)", '$1 de $2'], ["(?:el dia |l')(\\d{1,2})(?![\\d:.])", 'el dia $1'],
      // «Dos quarts de sis» son las 5:30: los cuartos se cuentan hacia la hora que viene
      ["(?:quarts|(?:un|dos|tres) quarts?(?: (?:i|menys) (?:cinc|mig))?|[123]\\/4) (?:de |d')(?:NUM)", quarts], ['a (?:les )?(?=las QT)', 'a '], ['(?<=las QT\\d+x\\d+ )a (?=(?:NUM)(?:$|[ ,.;]))', 'a las '], ['cap a (?=las QT)', 'sobre '], ['fins a (?=las QT)', 'hasta '], ['abans de (?=las QT)', 'antes de '], ['des de (?=las QT)', 'desde '],
      ['(NUM) ?h ?(\\d{2})', 'las $1:$2'], ['(?<=(?:les|la) )(NUM) ?(?:h|hores)(?!\\p{L}| abans)', '$1'], ['(1\\d|2[0-3]|[7-9]) ?h(?!\\p{L}| abans)', 'las $1'], ['en punt', 'en punto'],
      ['(?<=(?:NUM) )i mitja(?! hora)', 'y media'], ["(?<=(?:NUM) )i quart(?! d)", 'y cuarto'], ['menys quart', 'menos cuarto'], ['(?<=(?:les|la) (?:NUM) )i (cinc|deu|vint|vint-i-cinc)(?= *(?:$|[,.;]|por la|de la))', 'y $1'], ['(?<=(?:les|la) (?:NUM) )menys (cinc|deu|vint|vint-i-cinc)', 'menos $1'],
      ['(?:cap a|sobre|al voltant de|a eso de) (?:les|la|las) (NUM)', 'sobre las $1'], ['abans de (?:les|la|las) (NUM)', 'antes de las $1'], ['a partir de (?:les|la) (NUM)', 'a partir de las $1'], ['despr[ée]s de (?:les|la) (NUM)', 'despues de las $1'], ['fins(?: a)? (?:les|la|las) (NUM)', 'hasta las $1'],
      ['entre (?:les |la |las )(NUM)(.{0,18}?) i (?:les |la |las )(NUM)', 'entre las $1$2 y las $3'], ['(?:des de|de) (?:les|la|las) (NUM)', 'de las $1'], ['de (NUM) a (NUM)(?= *(?:$|[,.;]|por la|de la|manana|hoy))', 'de $1 a $2'],
      ['a (?:les|la|las) (?:las )?(NUM)', 'a las $1'], ['les (?=(?:NUM)(?: *(?:$|[,.;])| (?:por la|de la|y (?:media|cuarto)|menos)))', 'las '],
      ['(?:durant )?(?:una )?hora i mitja', 'una hora y media'], ['durant (NUM) hor(?:a|es)', 'durante $1 horas'], ['durant (NUM) minuts?', 'durante $1 minutos'], ['durant mitja hora', 'media hora'],
    ],
  },
  en: {
    days: ['mondays?', 'tuesdays?', 'wednesdays?', 'thursdays?', 'fridays?', 'saturdays?', 'sundays?'],
    months: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
    nums: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
    and: 'and', no: 'no',
    rules: [
      ['(?:can|could|would|will) you (?:please )?(?=add|create|put|schedule|remind|set|make|note|write|wake)', ''], ['please', ''],
      ['(?:add|create|make|set|put|write down|note)(?: me)? (?:an? |the )?(?:new )?reminder(?: called| named| that says)?(?: to| for| that| about)?|(?:an? )?(?:new )?reminder (?:to|for|that|about)', 'recuerdame que'],
      ['(?:add|create|set|put)(?: me)? an alarm(?: for)?', '=alarm'],
      ['(?:add|create|make|set|write down|note)(?: me)? (?:an? |the )?(?:new )?(?:task|to-?do)(?: called| named| that says)?', TASK], ['new task', TASK],
      ['(?:add|put|schedule|note)(?: this| it)? (?:to|in|on) (?:my |the )?(?:calendar|agenda)', CAL], ['(?:to|in|on) (?:my |the )?(?:calendar|agenda)', 'en el calendario'],
      ['(?:to|on) (?:my |the )?(?:shopping|grocery) list', 'en la lista de la compra'], ['(?:to|on) (?:my |the )?(?:to-?do list|task list|tasks)', 'a mis tareas'],
      ["(?:remind|notify|alert) me (?=(?:NUM|an?|half|the (?:day|night))\\b)", 'avisame '],
      ['remind me (?:to|that|about)', 'recuerdame que'], ['remind me', 'recuerdame'], ["(?:don'?t|do not) (?:let me )?forget (?:to|about)?", 'recuerdame que '],
      ['wake me(?: up)?', '=wake up'],
      ["i(?:'m| am) going to (?=the |an? |my )", '=go to '], ["i(?:'m| am) meeting(?: up)?(?: with)?", '=meet'], ["i(?:'m| am) having (?:an? )?", ''], ["i(?:'m| am) seeing", '=see'],
      ["i(?:'ve| have)? (?:got|have|need) to|i must|i should|i(?:'m| am) going to|i gotta|i(?:'m| am) supposed to", 'tengo que'], ['i want to|i(?:\'d| would) like to', 'quiero'],
      ["i(?:'ve| have) got an?|i have an?|there(?:'s| is) an?|we have an?", 'tengo '], ["i(?:'ve| have) got|i have|there(?:'s| is)|we have", 'tengo '],
      ['add|schedule|put|note down|create an event(?: for)?|(?:create |add )?(?:an? )?new event(?: for)?', 'apunta'],
      ...units(TIMES.en),
      ['the day after tomorrow', 'pasado manana'], ['first thing tomorrow(?: morning)?', 'manana a primera hora'], ['tomorrow morning', 'manana por la manana'], ['tomorrow (?:afternoon|evening)', 'manana por la tarde'], ['tomorrow night', 'manana por la noche'],
      ['tomorrow', 'manana'], ['tonight', 'esta noche'], ['today', 'hoy'], ['this morning', 'esta manana'], ['this (?:afternoon|evening)', 'esta tarde'],
      ['after (?:school|class|classes|work)', 'despues de clase'], ['after lunch', 'despues de comer'], ['after dinner', 'despues de cenar'], ['before lunch', 'antes de comer'], ['before dinner', 'antes de cenar'], ['first thing(?: in the morning)?', 'a primera hora'],
      ['every (?:single )?day|each day|daily', 'cada dia'], ['every morning', 'cada manana'], ['every (?:afternoon|evening)', 'cada tarde'], ['every night', 'cada noche'], ['every week|weekly', 'cada semana'],
      ['on the (\\d{1,2})(?:st|nd|rd|th)? of (?:every|each) month', 'el dia $1 de cada mes'], ['every month|monthly', 'cada mes'], ['every year|yearly', 'cada ano'], ['every (NUM) (?:days)', 'cada $1 dias'], ['every (NUM) weeks', 'cada $1 semanas'],
      ['(?:on )?weekdays|(?:from )?monday to friday|during the week', 'entre semana'], ['(?:every|on|at) weekends?|weekends', 'los fines de semana'],
      ['(?:this|at the|on the|over the) weekend', 'este fin de semana'], ['next week', 'la semana que viene'], ['next month', 'el mes que viene'],
      ['in the morning', 'por la manana'], ['in the (?:afternoon|evening)', 'por la tarde'], ['at night', 'por la noche'], ['(?:at )?(?:noon|midday)', 'a mediodia'], ['at midnight', 'a medianoche'],
      ['(?:for|by|before) (?=(?:next |this )?(?:DAY))', 'para '],
      [`(?:on )?${EN_DAYS}(?:(?:,|,? and) (?:on )?${EN_DAYS})*`, habit],
      ['(?:on |this )?(DAY) night', 'el $1 por la noche'], ['(?:on |this )?(DAY) morning', 'el $1 por la manana'], ['(?:on |this )?(DAY) (?:afternoon|evening)', 'el $1 por la tarde'],
      ['(?:every|each) (DAY)', 'todos los $1'], ['on the (\\d{1,2})(?:st|nd|rd|th)?', 'el dia $1'], ['on (DAY)', '$1'], ['next (DAY)', 'el $1 que viene'], ['this (DAY)', 'este $1'],
      ['from (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:to|until|till) (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(MON)', 'del $1 al $2 de $3'],
      ['from (MON) (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:to|until|till) (MON) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?', 'del $2 de $1 al $4 de $3'], ['from (MON) (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:to|until|till) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?', 'del $2 al $3 de $1'],
      ['from (DAY) (?:to|until|till) (DAY)', 'de $1 a $2'],
      ['(?:is )?on (?=(?:the )?(?:MON|\\d))', ''],
      ['(?:the )?(\\d{1,2})(?:st|nd|rd|th)? of (MON)', '$1 de $2'], ['(MON) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?!:)', '$2 de $1'], ['(\\d{1,2})(?:st|nd|rd|th)? (MON)', '$1 de $2'],
      ['the (\\d{1,2})(?:st|nd|rd|th)', 'el dia $1'],
      ['half past (NUM)', 'las $1 y media'], ['(?:a )?quarter past (NUM)', 'las $1 y cuarto'], ['(?:a )?quarter to (NUM)', 'las $1 menos cuarto'],
      ['(NUM)(?::(\\d{2}))? ?(?:a\\.?m\\.?)', 'las $1:$2am'], ['(NUM)(?::(\\d{2}))? ?(?:p\\.?m\\.?)', 'las $1:$2pm'],
      ["(NUM) o'?clock", 'las $1'],
      ['from (?:las )?(NUM(?::\\d{2})?(?:am|pm)?) (?:to|until|till) (?:las )?(NUM(?::\\d{2})?(?:am|pm)?)', 'de $1 a $2'],
      ['between (?:las )?(NUM(?::\\d{2})?(?:am|pm)?) and (?:las )?(NUM(?::\\d{2})?(?:am|pm)?)', 'entre las $1 y las $2'],
      ['(?:before|by) (?:las )?(NUM)', 'antes de las $1'],
      ['(?:until|till) (?:las )?(NUM)', 'hasta las $1'], ['at (?:las )?(NUM)', 'a las $1'], ['around (?:las )?(NUM)', 'sobre las $1'],
      ['for an hour and a half|an hour and a half', 'una hora y media'], ['for (NUM) hours?', 'durante $1 horas'], ['for an hour', 'durante 1 horas'],
      ['for (NUM) min(?:ute)?s?', 'durante $1 minutos'], ['for half an hour', 'media hora'],
    ],
  },
  fr: {
    days: ['lundis?', 'mardis?', 'mercredis?', 'jeudis?', 'vendredis?', 'samedis?', 'dimanches?'],
    months: ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[uû]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'],
    nums: ['une?', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'],
    and: 'et', no: 'non',
    rules: [
      ["(?:peux-tu|tu peux|est-ce que tu peux) (?:m')?(?=ajoute|cr[ée]e|note|mets|rappel)", ''], ["s'il te pla[iî]t|stp", ''],
      ["(?:ajoute|ajouter|cr[ée]e|cr[ée]er|note|noter|mets)(?:[- ]moi)? (?:une |la )?(?:nouvelle )?t[âa]che(?: qui s'appelle| nomm[ée]e)?", TASK], ['nouvelle t[âa]che', TASK],
      ["(?:(?:ajoute|ajouter|cr[ée]e|cr[ée]er|note|mets)(?:[- ]moi)? )?(?:un )?(?:nouveau )?rappel (?:pour (?:le |la |les )?|de |que )", 'recuerdame que '], ["(?:(?:ajoute|cr[ée]e|note|mets)(?:[- ]moi)? )?(?:un )?(?:nouveau )?rappel (?:pour l'|d')", 'recuerdame que '],
      ['(?:ajoute|mets|note)(?:[- ]moi)? (?:au|dans le|dans mon|[àa] mon|sur le|sur mon) (?:calendrier|agenda)', CAL], ['(?:au|dans le|dans mon|[àa] mon|sur le|sur mon) (?:calendrier|agenda)', 'en el calendario'],
      ['(?:[àa]|sur|dans) (?:la|ma) liste (?:de|des) courses', 'en la lista de la compra'], ['(?:[àa]|dans) (?:mes t[âa]ches|ma liste de t[âa]ches)', 'a mis tareas'],
      ["(?:pr[ée]viens|avertis|rappelle|alerte)[- ]moi (?=(?:NUM|une?|le jour|la veille)\\b)", 'avisame '],
      ['rappelle[- ]moi (?:de|que)', 'recuerdame que'], ["rappelle[- ]moi d'", 'recuerdame que '], ['(?:rappelle|pr[ée]viens)[- ]moi', 'recuerdame'], ["n'oublie pas de|ne pas oublier de", 'recuerdame que'], ["n'oublie pas d'|ne pas oublier d'", 'recuerdame que '],
      ['r[ée]veille[- ]moi', '=me réveiller'], ['(?:mets|ajoute|cr[ée]e|programme)(?:[- ]moi)? une alarme', '=alarme'],
      ["je vais (?=au |[àa] la |aux |chez )", '=aller '], ["je (?:vois|retrouve)", '=voir'], ["on se voit avec|je me vois avec", '=voir'], ["je d[îi]ne", '=dîner'], ["je d[ée]jeune", '=déjeuner'],
      ["je dois|il faut que je|il faut|j'ai besoin de|je vais", 'tengo que'], ["j'ai besoin d'", 'tengo que '], ['je veux|je voudrais', 'quiero'], ["(?:j'ai|on a|nous avons) (?:une? |le |la |les |l')?", 'tengo '], ["il y a (?:une? |le |la |les |l')?", 'tengo '],
      ['ajoute|note|nouvel [ée]v[ée]nement', 'apunta'],
      ...units(TIMES.fr),
      ['apr[eè]s[- ]demain', 'pasado manana'], ['demain [àa] la premi[eè]re heure', 'manana a primera hora'], ['demain matin', 'manana por la manana'], ['demain apr[eè]s[- ]midi', 'manana por la tarde'], ['demain soir', 'manana por la noche'],
      ['demain', 'manana'], ["aujourd'?hui", 'hoy'], ['ce soir', 'esta noche'], ['ce matin', 'esta manana'], ['cet apr[eè]s[- ]midi', 'esta tarde'],
      ["apr[eè]s (?:les cours|l'[ée]cole|le lyc[ée]e|le coll[eè]ge|le travail|le boulot)", 'despues de clase'], ['apr[eè]s (?:manger|le d[ée]jeuner)', 'despues de comer'], ['apr[eè]s (?:d[îi]ner|le d[îi]ner)', 'despues de cenar'], ['avant (?:le )?d[îi]ner', 'antes de cenar'],
      ['tous les jours|chaque jour', 'cada dia'], ['tous les matins|chaque matin', 'cada manana'], ['tous les apr[eè]s[- ]midi', 'cada tarde'], ['tous les soirs|chaque soir|toutes les nuits', 'cada noche'], ['toutes les semaines|chaque semaine', 'cada semana'],
      ['le (\\d{1,2}|1er) (?:de chaque mois|du mois tous les mois)', 'el dia $1 de cada mes'], ['tous les mois|chaque mois', 'cada mes'], ['tous les ans|chaque ann[ée]e', 'cada ano'], ['tous les (NUM) jours', 'cada $1 dias'], ['toutes les (NUM) semaines', 'cada $1 semanas'],
      ['(?:le|du) matin', 'por la manana'], ["(?:l'|de l')apr[eè]s[- ]midi", 'por la tarde'], ['(?:le|du) soir', 'por la noche'], ['[àa] midi|midi', 'a mediodia'], ['[àa] minuit', 'a medianoche'],
      ['en semaine|du lundi au vendredi|les jours de semaine', 'entre semana'], ['tous les week-?ends|les week-?ends', 'los fines de semana'],
      ['ce week-?end|le week-?end', 'este fin de semana'], ['la semaine prochaine|semaine prochaine', 'la semana que viene'], ['le mois prochain', 'el mes que viene'],
      ['pour (?=(?:le )?(?:DAY))', 'para '],
      ['(?:tous )?les (?:DAY)(?:(?:,| et) (?:les )?(?:DAY))*', habit],
      ['(?:le )?(DAY) soir', 'el $1 por la noche'], ['(?:le )?(DAY) matin', 'el $1 por la manana'], ['(?:le )?(DAY) apr[eè]s[- ]midi', 'el $1 por la tarde'],
      ['(?:tous les|chaque) (DAY)', 'todos los $1'], ['(DAY) prochain', 'el $1 que viene'], ['du (DAY) au (DAY)', 'de $1 a $2'], ['ce (DAY)', 'este $1'], ['le (DAY)', 'el $1'],
      ['du (\\d{1,2}|1er) au (\\d{1,2}) (MON)', 'del $1 al $2 de $3'], ['du (\\d{1,2}|1er) (MON) au (\\d{1,2}|1er) (MON)', 'del $1 de $2 al $3 de $4'],
      ['(?:le )?(\\d{1,2}|1er) (MON)', '$1 de $2'], ['le (\\d{1,2})(?![\\d:h])', 'el dia $1'],
      ['(NUM) ?h(?:eures?)? ?(\\d{2})', 'las $1:$2'], ["(?<=(?:[àa]|vers|et|d[eè]s|entre|avant|apr[eè]s) |jusqu'[àa] )(NUM) ?(?:h|heures?)(?![\\p{L}])|(?<=de )(NUM) ?(?:h|heures?)(?= [àa] )|(1\\d|2[0-3]|[7-9]) ?h(?![\\p{L}])|(1[1-9]|2[0-3]) heures", 'las $1$2$3$4'],
      ['et demie', 'y media'], ['et quart', 'y cuarto'], ['moins le quart|moins quart', 'menos cuarto'],
      ['de (?:las )?(NUM(?::\\d{2})?) [àa] (?:las )?(NUM(?::\\d{2})?)', 'de $1 a $2'], ['entre (?:las )?(NUM(?::\\d{2})?) et (?:las )?(NUM(?::\\d{2})?)', 'entre las $1 y las $2'],
      ['avant (?:las )(NUM)', 'antes de las $1'], ["jusqu'[àa] (?:las )?(NUM)", 'hasta las $1'], ['[àa] (?:las )?(NUM)', 'a las $1'], ['vers (?:las )?(NUM)', 'sobre las $1'],
      ['pendant une heure et demie|une heure et demie', 'una hora y media'], ['pendant (NUM) heures?', 'durante $1 horas'], ['pendant (NUM) minutes?', 'durante $1 minutos'], ['pendant une demi-heure', 'media hora'],
    ],
  },
  pt: {
    days: ['segundas?(?:-feiras?)?', 'ter[çc]as?(?:-feiras?)?', 'quartas?(?:-feiras?)?', 'quintas?(?:-feiras?)?', 'sextas?(?:-feiras?)?', 's[áa]bados?', 'domingos?'],
    months: ['janeiro', 'fevereiro', 'mar[çc]o', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
    nums: ['uma?', 'duas|dois', 'tr[êe]s', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'],
    and: 'e', no: 'n[ãa]o',
    rules: [
      ['(?:podes|pode|consegues) (?=adicionar|criar|anotar|p[ôo]r|lembrar|marcar)', ''], ['por favor|se faz favor', ''],
      ['(?:adiciona|adicionar|cria|criar|anota|anotar|p[õo]e)(?:-me)? (?:uma |a )?(?:nova )?tarefa(?: chamada| que diga)?', TASK], ['nova tarefa', TASK],
      ['(?:(?:adiciona|cria|criar|anota|p[õo]e)(?:-me)? )?(?:um )?(?:novo )?lembrete (?:para (?:o |a |os |as )?|de |que )', 'recuerdame que '],
      ['(?:adiciona|p[õo]e|anota|marca)(?:-me)? (?:ao|no) (?:meu )?(?:calend[áa]rio|agenda)|(?:adiciona|p[õo]e|anota|marca)(?:-me)? (?:[àa]|na) (?:minha )?agenda', CAL], ['(?:ao|no) (?:meu )?calend[áa]rio|(?:[àa]|na) (?:minha )?agenda', 'en el calendario'],
      ['(?:[àa]|na) (?:minha )?lista (?:de|das|da) compras?', 'en la lista de la compra'], ['(?:[àa]s|nas) (?:minhas )?tarefas', 'a mis tareas'],
      ['(?:avisa|lembra|lembre|avise)[- ]me (?=(?:NUM|meia|no dia|na noite)\\b)', 'avisame '],
      ['lembra[- ]me (?:de|que)|lembre[- ]me (?:de|que)|me lembra (?:de|que)', 'recuerdame que'], ['(?:lembra|lembre|avisa)[- ]me', 'recuerdame'], ['n[ãa]o te esque[çc]as de|n[ãa]o esque[çc]a de|n[ãa]o esquecer de|n[ãa]o esquecer', 'recuerdame que'],
      ['acorda[- ]me', '=acordar'], ['(?:p[õo]e|mete|cria|adiciona)(?:[- ]me)? um alarme', '=alarme'],
      ['vou (?=ao |[àa] |aos |[àa]s (?!\\d))', '=ir '], ['combinei(?: encontro)? com|marquei com|vou encontrar-me com|encontro-me com', '=encontro com'], ['janto com', '=jantar com'], ['almo[çc]o com', '=almoço com'],
      ['tenho (?:de|que)(?= )|preciso de|preciso|vou', 'tengo que'], ['quero|gostava de|queria', 'quiero'], ['tenho uma?', 'tengo '], ['tenho|h[áa] (?=uma? )|temos', 'tengo '],
      ['adiciona|anota|marca|agenda|novo evento', 'apunta'],
      ...units(TIMES.pt),
      ['depois de amanh[ãa]', 'pasado manana'], ['amanh[ãa] (?:de|logo de|pela) manh[ãa]', 'manana por la manana'], ['amanh[ãa] [àa] tarde', 'manana por la tarde'], ['amanh[ãa] [àa] noite', 'manana por la noche'],
      ['amanh[ãa]', 'manana'], ['hoje [àa] noite|esta noite', 'esta noche'], ['hoje de manh[ãa]|esta manh[ãa]', 'esta manana'], ['hoje [àa] tarde|esta tarde', 'esta tarde'], ['hoje', 'hoy'],
      ['depois (?:das aulas|da escola|do trabalho)', 'despues de clase'], ['depois (?:de almo[çc]ar|do almo[çc]o)', 'despues de comer'], ['depois (?:de jantar|do jantar)', 'despues de cenar'], ['antes (?:de jantar|do jantar)', 'antes de cenar'],
      ['todos os dias|diariamente|cada dia', 'cada dia'], ['todas as manh[ãa]s', 'cada manana'], ['todas as tardes', 'cada tarde'], ['todas as noites', 'cada noche'], ['todas as semanas|semanalmente|cada semana', 'cada semana'],
      ['(?:no )?dia (\\d{1,2}) de (?:cada|todos os) m[êe]s(?:es)?', 'el dia $1 de cada mes'], ['todos os meses|mensalmente|cada m[êe]s', 'cada mes'], ['todos os anos', 'cada ano'], ['(?:de|a cada|cada) (NUM) em \\1 dias|a cada (NUM) dias', 'cada $1$2 dias'],
      ['de manh[ãa]|da manh[ãa]', 'por la manana'], ['[àa] tarde|de tarde|da tarde', 'por la tarde'], ['[àa] noite|de noite|da noite', 'por la noche'], ['ao meio[- ]dia|meio[- ]dia', 'a mediodia'], ['[àa] meia[- ]noite', 'a medianoche'],
      ['durante a semana|dias [úu]teis|de segunda a sexta', 'entre semana'], ['aos fins de semana|todos os fins de semana', 'los fines de semana'],
      ['este fim de semana|no fim de semana', 'este fin de semana'], ['na pr[óo]xima semana|pr[óo]xima semana|(?:na )?semana que vem', 'la semana que viene'], ['no pr[óo]ximo m[êe]s|no m[êe]s que vem', 'el mes que viene'],
      ['para (?:a |o )?(?=(?:pr[óo]xim[ao] )?(?:DAY))', 'para '],
      ['(?:todas as|todos os|cada) (DAY)', 'todos los $1'], ['(?:[àa]s|aos) (?:DAY)(?:(?:,| e) (?:[àa]s |aos )?(?:DAY))*', habit], ['na pr[óo]xima (DAY)|no pr[óo]ximo (DAY)|pr[óo]xim[ao] (DAY)', 'el $1$2$3 que viene'], ['de (DAY) a (DAY)', 'de $1 a $2'], ['(?:na|no) (DAY)', 'el $1'],
      ['de (\\d{1,2}) a (\\d{1,2}) de (MON)|do dia (\\d{1,2}) ao dia (\\d{1,2}) de (MON)', 'del $1$4 al $2$5 de $3$6'],
      ['(?:no )?dia (\\d{1,2}) de (MON)', '$1 de $2'], ['(\\d{1,2}) de (MON)', '$1 de $2'], ['(?:no )?dia (\\d{1,2})(?![\\d:h])', 'el dia $1'],
      ['(NUM) ?h ?(\\d{2})', 'las $1:$2'], ['(?<=(?:[àa]s?|das|pelas|entre(?: as)?|e(?: as)?|at[ée]) )(NUM) ?(?:h|horas?)(?![\\p{L}]| antes)|(1\\d|2[0-3]|[7-9]) ?h(?![\\p{L}])|(1[1-9]|2[0-3]) horas(?! antes)', 'las $1$2$3'],
      ['e meia', 'y media'], ['e um quarto|e quinze', 'y cuarto'], ['menos um quarto|menos quinze', 'menos cuarto'],
      ['antes das (?:las )?(NUM)', 'antes de las $1'],
      ['(?:das|da) (?:las )?(NUM(?::\\d{2})?) (?:[àa]s|[àa]) (?:las )?(NUM(?::\\d{2})?)', 'de $1 a $2'], ['entre (?:as |a )?(?:las )?(NUM(?::\\d{2})?) e (?:as |a )?(?:las )?(NUM(?::\\d{2})?)', 'entre las $1 y las $2'],
      ['at[ée] (?:[àa]s )?(?:las )?(NUM)', 'hasta las $1'], ['(?:[àa]s|[àa]) (?:las )?(NUM)', 'a las $1'], ['por volta das (?:las )?(NUM)', 'sobre las $1'],
      ['durante uma hora e meia|uma hora e meia|hora e meia', 'una hora y media'], ['durante (NUM) horas?', 'durante $1 horas'], ['durante (NUM) minutos?', 'durante $1 minutos'], ['durante meia hora', 'media hora'],
    ],
  },
  it: {
    days: ['luned[iì]', 'marted[iì]', 'mercoled[iì]', 'gioved[iì]', 'venerd[iì]', 'sabat[oi]', 'domenic(?:a|he)'],
    months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
    nums: ['una?|uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici'],
    and: 'e', no: 'no',
    rules: [
      ['(?:puoi|potresti) (?=aggiungere|creare|segnare|mettere|ricordarmi)', ''], ['per favore|per piacere', ''],
      ["(?:aggiungi|aggiungere|crea|creare|segna|metti)(?:mi)? (?:una? |un'|la |l')?(?:nuova )?(?:attivit[àa]|cosa da fare)(?: chiamat[ao])?", TASK], ['nuova attivit[àa]', TASK],
      ["(?:(?:aggiungi|crea|creare|segna|metti)(?:mi)? )?(?:un )?(?:nuovo )?promemoria (?:per (?:il |la |lo |l')?|di |che )", 'recuerdame que '],
      ['(?:aggiungi|metti|segna|inserisci)(?:mi)? (?:al|nel|sul) (?:mio )?calendario|(?:aggiungi|metti|segna|inserisci)(?:mi)? (?:in|nell\')agenda', CAL], ["(?:al|nel|sul) (?:mio )?calendario|in agenda", 'en el calendario'],
      ['(?:alla|nella) (?:mia )?lista della spesa', 'en la lista de la compra'], ['(?:alle|nelle) (?:mie )?attivit[àa]', 'a mis tareas'],
      ["(?:avvisami|ricordamelo|avvertimi|ricordami) (?=(?:NUM|un'|mezz'|il giorno|la sera)\\b|un'|mezz')", 'avisame '],
      ['ricordami (?:di|che)', 'recuerdame que'], ["ricordami d'", 'recuerdame que '], ['ricordami|avvisami', 'recuerdame'], ['non dimenticare di|non farmi dimenticare di|non dimenticarti di', 'recuerdame que'],
      ['svegliami', '=svegliarmi'], ['(?:metti|imposta|crea|punta)(?:mi)? (?:una |la )?(?:sveglia|allarme)', '=sveglia'],
      ["vado (?=al |alla |all'|dal |dalla |allo |ai )", '=andare '], ['mi vedo con|ci vediamo con|incontro', '=incontrare'], ['ceno con', '=cena con'], ['pranzo con', '=pranzo con'],
      ['devo|ho bisogno di|bisogna|vado a', 'tengo que'], ['voglio|vorrei', 'quiero'], ["ho (?:una?|un'|il|lo|la|l'|i|gli|le)(?![\\p{L}])", 'tengo '], ["c'[èe] (?:una?|un'|il|lo|la|l')?|abbiamo", 'tengo '], ['ho (?!\\p{L}+(?:[aiu]t|tt|st|rs|es|is|ers)[oaie](?![\\p{L}]))(?=\\p{L})', 'tengo '],
      ['aggiungi|segna|metti|nuovo evento|inserisci', 'apunta'],
      ...units(TIMES.it),
      ['dopodomani', 'pasado manana'], ['domani mattina', 'manana por la manana'], ['domani pomeriggio', 'manana por la tarde'], ['domani sera', 'manana por la noche'],
      ['domani', 'manana'], ['stasera|questa sera', 'esta noche'], ['stamattina|stamani|questa mattina', 'esta manana'], ['oggi pomeriggio|questo pomeriggio', 'esta tarde'], ['oggi', 'hoy'],
      ['dopo (?:la )?(?:scuola|lezione|il lavoro)|dopo il lavoro', 'despues de clase'], ['dopo (?:il )?pranzo', 'despues de comer'], ['dopo (?:la )?cena', 'despues de cenar'], ['prima di cena', 'antes de cenar'],
      ['ogni giorno|tutti i giorni', 'cada dia'], ['ogni mattina|tutte le mattine', 'cada manana'], ['ogni pomeriggio', 'cada tarde'], ['ogni sera|ogni notte|tutte le sere', 'cada noche'], ['ogni settimana|settimanalmente', 'cada semana'],
      ['il (\\d{1,2}) di ogni mese', 'el dia $1 de cada mes'], ['ogni mese|mensilmente', 'cada mes'], ['ogni anno', 'cada ano'], ['ogni (NUM) giorni', 'cada $1 dias'],
      ['di mattina|la mattina|del mattino', 'por la manana'], ['di pomeriggio|il pomeriggio|del pomeriggio', 'por la tarde'], ['di sera|la sera|di notte|della sera', 'por la noche'], ['a mezzogiorno|mezzogiorno', 'a mediodia'], ['a mezzanotte', 'a medianoche'],
      ['nei giorni feriali|dal luned[iì] al venerd[iì]|durante la settimana', 'entre semana'], ['ogni fine settimana|ogni weekend|nei fine settimana', 'los fines de semana'],
      ['questo fine settimana|nel fine settimana|nel weekend|questo weekend', 'este fin de semana'], ['la prossima settimana|settimana prossima', 'la semana que viene'], ['il mese prossimo|il prossimo mese', 'el mes que viene'],
      ['(?:per|entro) (?=(?:il |la )?(?:DAY))', 'para '],
      ['(DAY) sera', 'el $1 por la noche'], ['(DAY) mattina', 'el $1 por la manana'], ['(DAY) pomeriggio', 'el $1 por la tarde'],
      ['il (?:DAY)(?:(?:,| e) (?:il |la )?(?:DAY))+', habit], ["(?<=(?:il |lo |la |l'|del |dello |della |dell'|[\\uE000-\\uE0FF] )\\p{L}+(?: di \\p{L}+)? )di (DAY)", 'el $1'], ['di (?:DAY)(?:(?:,| e) (?:di )?(?:DAY))*', habit], ['(?:ogni|tutti i|tutte le) (DAY)', 'todos los $1'], ['(DAY) prossim[oa]|il prossimo (DAY)|la prossima (DAY)', 'el $1$2$3 que viene'], ['(?:da|dal) (DAY) a (DAY)|dal (DAY) al (DAY)', 'de $1$3 a $2$4'], ['(?:il|la) (DAY)', 'el $1'],
      ["dal(?:l')? ?(\\d{1,2}) al(?:l')? ?(\\d{1,2}) (MON)", 'del $1 al $2 de $3'], ["dal(?:l')? ?(\\d{1,2}) (MON) al(?:l')? ?(\\d{1,2}) (MON)", 'del $1 de $2 al $3 de $4'],
      ["(?:il |l')?(\\d{1,2}) (MON)", '$1 de $2'], ["(?:il |l')(\\d{1,2})(?![\\d:.])", 'el dia $1'],
      ['e mezza|e mezzo', 'y media'], ['e un quarto', 'y cuarto'], ['meno un quarto', 'menos cuarto'],
      ['prima delle (NUM)', 'antes de las $1'],
      ['dalle (NUM(?:[:.]\\d{2})?) alle (NUM(?:[:.]\\d{2})?)', 'de $1 a $2'], ["tra le (NUM(?:[:.]\\d{2})?) e le (NUM(?:[:.]\\d{2})?)", 'entre las $1 y las $2'],
      ["fino alle (NUM)", 'hasta las $1'], ["alle ore (NUM)|alle (NUM)|all'(una)|ore (NUM)", 'a las $1$2$3$4'], ['verso le (NUM)', 'sobre las $1'],
      ["per un'ora e mezza|un'ora e mezza", 'una hora y media'], ['per (NUM) ore', 'durante $1 horas'], ["per un'ora", 'durante 1 horas'], ['per (NUM) minuti', 'durante $1 minutos'], ["per mezz'ora", 'media hora'],
    ],
  },
  de: {
    days: ['montags?', 'dienstags?', 'mittwochs?', 'donnerstags?', 'freitags?', 'samstags?|sonnabends?', 'sonntags?'],
    months: ['januar', 'februar', 'm[äa]rz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'],
    nums: ['eins|ein|eine', 'zwei', 'drei', 'vier', 'f[üu]nf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zw[öo]lf'],
    and: 'und', no: 'nein',
    rules: [
      ['(?:kannst|k[öo]nntest) du (?:mir |bitte )*', ''], ['bitte', ''],
      ['(?:erstelle|erstell|neue|notiere|leg)(?: mir)? (?:eine |die )?(?:neue )?aufgabe(?: an)?', TASK], ['neue aufgabe', TASK],
      ['(?:erstelle|erstell|stelle?|setze?|notiere)(?: mir)? (?:eine )?(?:neue )?erinnerung(?: (?:f[üu]r|an)(?: (?:den|die|das|dem|der))?)?|(?:eine )?(?:neue )?erinnerung (?:f[üu]r|an)(?: (?:den|die|das|dem|der))?', 'recuerdame que'],
      ['(?:stelle?|setze?|mach)(?: mir)? (?:einen )?wecker(?: auf)?', '=Wecker'],
      ['(?:trage?|schreibe?|setze?)(?: mir)? (?:in den|in meinen|im) kalender(?: ein)?', CAL], ['(?:in den|in meinen|im|in meinem|zum) kalender(?: ein(?:tragen)?| hinzuf[üu]gen)?', 'en el calendario'],
      ['(?:f[üu]ge?|setze?|schreibe?|packe?) (.+?) (?:zur|auf die|auf meine) einkaufsliste(?: hinzu)?', 'apunta $1 en la lista de la compra'], ['(?:zur|auf die|auf meine) einkaufsliste(?: hinzu(?:f[üu]gen)?)?', 'en la lista de la compra'],
      ['(?:f[üu]ge?|setze?) (.+?) (?:zu meinen|zu den) aufgaben(?: hinzu)?', 'apunta $1 a mis tareas'],
      ['(?:erinnere?|benachrichtige?|warne?) mich (?=(?:NUM|einen?|eine|einer|am (?:tag|abend))\\b)', 'avisame '],
      ['dass ich .+? (?:habe?|muss)(?= *(?:$|[,.;]))', (c, all) => all.replace(/^dass ich (.+) (habe?|muss)$/i, (_, what, verb) => `dass ${/muss/i.test(verb) ? 'tengo que' : 'tengo'} ${what}`)],
      ['erinnere? mich(?: daran)?,? (?:dass|zu|an)', 'recuerdame que'], ['erinnere? mich(?: daran)?', 'recuerdame'], ['(?:vergiss|nicht vergessen) ?(?:nicht)?,?(?: (?:zu|dass))?', 'recuerdame que'],
      ['weck(?:e)? mich', '=aufstehen'],
      ['(?:ich gehe|gehe ich|ich fahre|fahre ich)', ''], ['(?:ich )?treffe (?:ich )?(?:mich )?(?:mit )?', '=Treffen mit '],
      ['ich muss|muss ich|ich sollte|sollte ich|ich werde|werde ich|ich soll|soll ich', 'tengo que'], ['ich will|will ich|ich m[öo]chte|m[öo]chte ich', 'quiero'], ['(?:ich habe|habe ich|wir haben|haben wir|es gibt|gibt es)(?: (?:einen|eine|ein|die|den|das))?', 'tengo '],
      ['(?:neuer|einen neuen) termin|trage? ein|notiere|f[üu]ge hinzu', 'apunta'],
      ...units(TIMES.de),
      ['[üu]bermorgen', 'pasado manana'], ['(?:gleich )?morgen fr[üu]h|morgen vormittag', 'manana por la manana'], ['morgen nachmittag', 'manana por la tarde'], ['morgen abend', 'manana por la noche'], ['morgen mittag', 'manana a mediodia'],
      ['heute abend|heute nacht', 'esta noche'], ['heute morgen|heute fr[üu]h|heute vormittag', 'esta manana'], ['heute nachmittag', 'esta tarde'], ['heute mittag', 'hoy a mediodia'], ['heute', 'hoy'],
      ['nach der (?:schule|arbeit|uni)', 'despues de clase'], ['nach dem (?:mittagessen|essen)', 'despues de comer'], ['nach dem abendessen', 'despues de cenar'], ['vor dem abendessen', 'antes de cenar'],
      ['jeden tag|t[äa]glich', 'cada dia'], ['jeden morgen', 'cada manana'], ['jeden nachmittag', 'cada tarde'], ['jeden abend|jede nacht', 'cada noche'], ['jede woche|w[öo]chentlich', 'cada semana'],
      ['am (\\d{1,2})\\. (?:jedes monats|jeden monat)', 'el dia $1 de cada mes'], ['jeden monat|monatlich', 'cada mes'], ['jedes jahr|j[äa]hrlich', 'cada ano'], ['alle (NUM) tage', 'cada $1 dias'], ['alle (NUM) wochen', 'cada $1 semanas'],
      ['uhr morgens|uhr fr[üu]h', 'uhr de la manana'], ['uhr nachmittags', 'uhr de la tarde'], ['uhr abends', 'uhr de la noche'],
      ['morgens|am morgen|vormittags|am vormittag|fr[üu]h', 'por la manana'], ['nachmittags|am nachmittag', 'por la tarde'], ['abends|am abend|nachts|in der nacht', 'por la noche'], ['mittags|am mittag', 'a mediodia'], ['um mitternacht', 'a medianoche'],
      ['morgen', 'manana'],
      ['werktags|unter der woche|von montag bis freitag|montag bis freitag', 'entre semana'], ['jedes wochenende|an wochenenden|am wochenende immer', 'los fines de semana'],
      ['am wochenende|dieses wochenende', 'este fin de semana'], ['n[äa]chste woche', 'la semana que viene'], ['n[äa]chsten monat', 'el mes que viene'],
      ['(?:bis|f[üu]r) (?:zum |den )?(?=(?:DAY)(?!\\p{L}))', 'para '],
      ['(?:am )?(DAY) ?(?:abend|nacht)', 'el $1 por la noche'], ['(?:am )?(DAY) ?(?:morgen|vormittag|fr[üu]h)', 'el $1 por la manana'], ['(?:am )?(DAY) ?nachmittag', 'el $1 por la tarde'],
      [`${DE_DAYS}(?:(?:,| und) ${DE_DAYS})*`, habit],
      ['(?:jeden|jede|jedes) (DAY)', 'todos los $1'], ['n[äa]chsten (DAY)', 'el $1 que viene'], ['diesen (DAY)', 'este $1'], ['von (DAY) bis (DAY)', 'de $1 a $2'], ['am (DAY)', 'el $1'],
      ['vom (\\d{1,2})\\.? bis (?:zum )?(\\d{1,2})\\.? (MON)', 'del $1 al $2 de $3'], ['vom (\\d{1,2})\\.? (MON) bis (?:zum )?(\\d{1,2})\\.? (MON)', 'del $1 de $2 al $3 de $4'],
      ['(?:am )?(\\d{1,2})\\.? (MON)', '$1 de $2'], ['am (\\d{1,2})\\.', 'el dia $1'],
      ['(?:um )?halb (NUM)', 'a HALB$1'], ['viertel nach (NUM)', 'las $1 y cuarto'], ['viertel vor (NUM)', 'las $1 menos cuarto'],
      ['(NUM)(?::(\\d{2}))? uhr', 'las $1:$2'],
      ['von (?:las )?(NUM(?::\\d{2})?) bis (?:las )?(NUM(?::\\d{2})?)', 'de $1 a $2'], ['zwischen (?:las )?(NUM(?::\\d{2})?) und (?:las )?(NUM(?::\\d{2})?)', 'entre las $1 y las $2'],
      ['vor (?:las )?(NUM)', 'antes de las $1'], ['bis (?:um )?(?:las )?(NUM)', 'hasta las $1'], ['um (?:las )?(NUM)', 'a las $1'], ['gegen (?:las )?(NUM)', 'sobre las $1'],
      ['eineinhalb stunden|anderthalb stunden', 'una hora y media'], ['f[üu]r (NUM) stunden?', 'durante $1 horas'], ['f[üu]r eine stunde', 'durante 1 horas'], ['f[üu]r (NUM) minuten', 'durante $1 minutos'], ['f[üu]r eine halbe stunde', 'media hora'],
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
  const one = { en: /^an?$/i, it: /^un'$/i, de: /^eine[nrm]$/i }[id];
  const toDay = (s) => { const i = dayRes.findIndex((r) => r.test(s)); return i < 0 ? s : DAYS_ES[i]; };
  const toMon = (s) => { const i = monRes.findIndex((r) => r.test(s)); return i < 0 ? s : MONTHS_ES[i]; };
  const toNum = (s) => { if (/^\d/.test(s)) return s; if (one && one.test(s)) return '1'; const i = numRes.findIndex((r) => r.test(s)); return i < 0 ? s : String(i + 1); };
  const rules = c.rules.map(([src, out]) => {
    const re = W(src.replace(/(?<![A-Z])(DAY|MON|NUM)(?![A-Z])/g, (k) => `(?:${k === 'DAY' ? DAY : k === 'MON' ? MON : NUM})`));
    return { re, out };
  });
  cache[id] = { id, rules, DAY, MON, NUM, toDay, toMon, toNum, one, and: c.and, no: c.no, alerts: alertWords(TIMES[id], NUM) };
  return cache[id];
}

/** Las piezas con las que se piden los avisos, listas para leerlas una detrás de otra. */
function alertWords(u, NUM) {
  const n = `(${NUM}|${u.one})${u.gap || ' '}`, y = (src) => new RegExp(`(?:${src})(?:(?<![${L}])|(?![${L}]))`, 'iuy');
  const spans = [[`(?:${u.half})`, 'media hora antes'], [`(?:${u.quarter})`, 'un cuarto de hora antes'], [`(?:${u.more})`, 'hora y media antes'],
    ...[['min', 'minutos', 5, 10], ['hour', 'horas', 2, 3], ['day', 'dias', 2, 3], ['week', 'semanas', 2, 2], ['month', 'meses', 2, 2]].flatMap(([k, es, two, few]) => [
      [`${n}(?:${u[k]})`, `$1 ${es} antes`], [`(?:${u.couple}) ?(?:${u[k]})`, `${two} ${es} antes`], [`(?:${u.few}) (?:${u[k]})`, `${few} ${es} antes`]])];
  return {
    when: [[u.night, 'la noche antes'], [u.eve, 'el dia antes'], [u.morning, 'esa misma manana'], [u.same, 'el mismo dia'],
      ...spans.map(([src, out]) => [`(?:(?:${u.with}) )?(?:${src}) (?:${u.before})`, out]), [u.zero, 'a la hora'], [u.early, 'con tiempo']].map(([src, out]) => [y(src), out]),
    no: W(u.no.replace(/NOUN/g, u.noun)), ask: W(u.ask), noun: W(`(?:(?:(?:${u.and}) )?(?:${u.with}|${u.put}) )?(?:(NUM|${u.one}) )?(?:${u.noun})`.replace('NUM', NUM)),
    other: y(u.other), and: y(`\\s*(?:[,;]\\s*(?:(?:${u.and}) )?|(?:${u.and}) )`), starts: y(`\\s*(?:${u.starts})`), the: new RegExp(`\\s*(?:${u.the})`, 'iuy'), that: new RegExp(`\\s*(?:${u.that})`, 'iuy'), at: y(`\\s*(?:${u.at}|${u.thanks})`),
    link: new RegExp(`(?<=(?:avisame|recuerdame)(?! que)[^;.]{0,60}?),? (?:${u.that})`, 'iu'),
  };
}

/**
 * «…, remind me the night before and an hour before» → «…, avisame la noche antes y 1 horas antes». Se lee lo que va justo
 * detrás de la petición; así «an hour before lunch» suelto se queda como está. Lo que ya está en español se guarda en
 * kept y en la frase queda una marca, para que las demás reglas no lo toquen.
 */
function alertsToSpanish(s, c, kept, back) {
  const keep = (es, was) => { kept.push(es); back.push([es, was.trim()]); return String.fromCharCode(0xE000 + kept.length - 1); };
  if (c.id === 'de') s = s.replace(/ich (?:m[öo]chte|will) (.+?) (?:erinnert|benachrichtigt) werden|(?:kannst|k[öo]nntest) du mich (.+?) (?:erinnern|benachrichtigen)/iu, (_, x, z) => `erinnere mich ${x || z}`);
  const a = c.alerts, skip = (re, i) => { re.lastIndex = i; const m = re.exec(s); return m ? i + m[0].length : i; };
  s = s.replace(a.no, (was) => keep('sin avisos', was));
  /** Los avisos que hay a partir de una posición: { es, end } o null. */
  const follow = (i) => {
    let es = '', end = i;
    for (let k = 0; k < 4; k++) {
      let j = k ? skip(a.and, end) : skip(/[\s,:]+/uy, end); if (k && j === end) break;
      const o = skip(a.other, j), from = o > j ? skip(/[\s:]+/uy, o) : j;
      let hit = null;
      for (const p of [j, from]) { for (const [re, out] of a.when) { re.lastIndex = p; const m = re.exec(s); if (m) { hit = { end: p + m[0].length, es: out.replace('$1', () => fix(c, m[1])) }; break; } } if (hit) break; }
      if (!hit) break;
      es += `${k ? ' y ' : ''}${o > j ? (k ? 'otro ' : 'uno ') : ''}${hit.es}`; end = skip(a.starts, hit.end);
    }
    return end > i ? { es, end } : null;
  };
  const read = (re, start) => {
    for (let from = 0; ;) {
      re.lastIndex = from; const m = re.exec(s); if (!m) return;
      const after = m.index + m[0].length, f = follow(after), es = start(m, f);
      if (es == null) { from = after; continue; }
      let end = f ? f.end : after, link = '';
      if (f && /^\s+[^\s,;.]/.test(s.slice(end)) && skip(a.and, end) === end && skip(a.at, end) === end) { // detrás viene de qué: «…before the dentist», «…before that I have…»
        const that = skip(a.that, end), the = skip(a.the, end);
        if (that > end) { link = ' que '; end = that; } else { link = ' de '; if (the > end) end = the; }
      }
      const put = `${keep(`${es}${f ? f.es : ''}${link.trimEnd()}`, s.slice(m.index, end))}${link ? ' ' : ''}`;
      s = `${s.slice(0, m.index)}${put}${/^[\s,;.]/.test(s.slice(end)) || link ? '' : ' '}${s.slice(end)}`; from = m.index + put.length;
    }
  };
  read(a.ask, (m, f) => (f ? 'avisame ' : null));
  read(a.noun, (m, f) => { const n = m[1] ? fix(c, m[1]) : ''; return f ? (n > 1 ? 'con dos avisos, ' : 'con un aviso ') : n > 1 ? 'con dos avisos' : null; });
  return s;
}

// Pasa a español una pieza capturada: días, meses y números en palabras
function fix(c, v) {
  if (v == null) return '';
  v = v.replace(new RegExp(`(?<![${L}])(?:${c.DAY})(?![${L}])`, 'giu'), (d) => c.toDay(d));
  if (c.one && c.one.test(v)) return '1';
  return v.replace(new RegExp(`(?<![${L}])(?:${c.MON})(?![${L}])`, 'giu'), (m) => c.toMon(m))
    .replace(new RegExp(`(?<![${L}])(?:${c.NUM})(?![${L}\\d])`, 'giu'), (n) => c.toNum(n));
}

/**
 * «tomorrow at 5pm dentist» → «mañana a las 5 de la tarde dentist». En español no cambia nada.
 * En back se apuntan los cambios ([en español, como estaba]) para poder deshacer los que acaben en el título.
 */
export function toSpanish(text, id, back = []) {
  const c = compile(id);
  if (!c) return text;
  const kept = [], note = (es, was) => { if (es.trim() && es.trim() !== was.trim()) back.push([es.trim(), was.trim()]); return es; };
  let s = ` ${String(text || '')} `;
  if (id === 'ca') s = s.replace(/(?<!\p{L})(vint|trenta|quaranta|cinquanta)(?:-(?:i-)?(una?|dos|dues|tres|quatre|cinc|sis|set|vuit|nou))?(?!\p{L}|-)/giu, (_, x, y) => ({ v: 20, t: 30, q: 40, c: 50 })[x[0].toLowerCase()] + (y ? +c.toNum(y) : 0)); // «vint-i-cinc» → 25
  s = alertsToSpanish(s, c, kept, back);
  for (const r of c.rules) {
    s = s.replace(r.re, (...m) => {
      const groups = m.slice(1, -2).filter((x) => typeof x !== 'object');
      if (typeof r.out === 'string' && r.out.startsWith('=')) return r.out.slice(1); // sigue en su idioma, dicho de otra forma
      return note(typeof r.out === 'function' ? r.out(c, m[0]) : r.out.replace(/\$(\d)/g, (_, i) => fix(c, groups[+i - 1])), m[0]);
    }).replace(/ {2,}/g, ' ');
  }
  s = s.replace(/[\uE000-\uE0FF]/g, (x) => kept[x.charCodeAt(0) - 0xE000]).replace(c.alerts.link, ' que '); // «recuerdame a las 4 that I have…»
  // «HALB6» (alemán: «halb 6» son las 5:30)
  s = s.replace(/QT(\d+)x(\d+)/g, (_, h, m) => `${h}:${m.padStart(2, '0')}`);
  s = s.replace(/HALB(\d{1,2})/g, (_, n) => `las ${(+n + 11) % 12 || 12} y media`);
  // am / pm → partes del día
  s = s.replace(/las (\d{1,2}):(\d{2})?(am|pm)/g, (_, h, mm, ap) => `las ${h}${mm ? ':' + mm : ''} ${ap === 'am' ? (+h === 12 ? 'de la madrugada' : 'de la manana') : +h >= 8 && +h !== 12 ? 'de la noche' : 'de la tarde'}`)
    .replace(/(\d{1,2}):(am|pm)/g, (_, h, ap) => `${h} ${ap === 'am' ? 'de la manana' : 'de la tarde'}`)
    .replace(/(\d{1,2}):(?!\d)/g, '$1');
  // Días sueltos y «lunes and jueves» → «lunes y jueves»
  s = s.replace(new RegExp(`(?<![${L}])(?:${c.DAY})(?![${L}])`, 'giu'), (d) => note(c.toDay(d), d));
  s = s.replace(new RegExp(`(${DAYS_ES.join('|')})s?,? ${c.and} (?=(?:${DAYS_ES.join('|')}))`, 'giu'), '$1 y ')
    .replace(new RegExp(` ${c.and} (?=\\d{1,2} (?:minutos|horas|dias|semanas) antes|(?:avisame|recuerdame|con (?:un|dos) avisos?|sin avisos)(?![${L}]))`, 'giu'), ' y ')
    // «at 5, no, at 6»
    .replace(new RegExp(`,? (?:${c.no}),? (?=(?:a |el |este )?(?:las|${DAYS_ES.join('|')}) ?)`, 'giu'), ', no, ');
  return s.replace(/\s+/g, ' ').trim();
}

/** Lo que ha quedado en español en un título («Study durante 2 horas») vuelve a como se dijo («Study for two hours»). */
export function asSaid(text, back) {
  for (const [es, was] of [...back].reverse()) {
    const m = new RegExp(`(?<![${L}\\d])${es.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![${L}\\d])`, 'iu').exec(text);
    if (m) text = text.slice(0, m.index) + (m.index ? was : was.charAt(0).toUpperCase() + was.slice(1)) + text.slice(m.index + m[0].length);
  }
  return text;
}
