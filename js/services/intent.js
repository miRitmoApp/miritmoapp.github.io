// Qué quiere decir una frase dicha a Rit, más allá de «apunta esto»:
//  · un gasto («15 euros en transporte», «he gastado 12 en la cena»)
//  · una pregunta («¿qué tengo mañana?», «¿cuándo es la peluquería?», «¿cuánto he gastado este mes?», «¿cómo voy?»)
//  · charla («hola», «gracias», «nada, déjalo»)
// Si no es nada de eso, devuelve null y Rit sigue como siempre (evento o tarea, con nlp.js).
// Funciona sin internet y sin IA: son reglas para los 7 idiomas de la app. La parte de cada idioma está en VOCAB.
// No toca datos: solo lee la frase. Quien la usa (views/rit.js) decide qué hacer con el resultado.

/** Minúsculas y sin tildes («Qué» → «que»). La ß y la ñ se quedan. */
export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'");

// Palabras de relleno al empezar una pregunta («oye, ¿qué tengo hoy?»)
const LEAD = "(?:(?:oye|hola|buenas|rit|dime|a ver|y|hey|hi|hello|ok|okay|so|and|tell me|salut|alors|dis|dis-moi|et|ola|oi|diz|diz-me|e|olha|ciao|dimmi|allora|senti|sag mal|sag|und|also|hallo|ei|escolta|digue'm|digues|a veure|i)[,\\s]+)*";

// agendaNoun y howNoun son nombres sueltos («agenda de mañana», «resumen de la semana»): solo son pregunta si detrás no
// hay nada más que un día. «Agenda una cita con Ana» y «resumen del tema 4» son cosas que apuntar.
const VOCAB = {
  es: {
    spend: "me he gastado|he gastado|me gaste|gaste|gastado|he pagado|pague|pagado|me ha costado|me costo|ha costado|costo|(?:registra|apunta|anota|anade|pon)(?:me)? (?:un )?gasto(?: de)?|nuevo gasto(?: de)?|gasto de",
    spent: "cuanto\\b.*(?:gastado|gaste|llevo)|(?:mis |los )?gastos (?:de|del|esta|este|hoy|de hoy)|en que (?:he gastado|me he gastado|gasto)",
    agenda: "que (?:tengo(?! que )|hay(?! que )|me queda|me falta|toca|planes tengo)|que (?:tengo|hay) que hacer(?= (?:hoy|manana|esta|este|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|para (?:hoy|manana))(?![\\p{L}])|$)|tengo algo|(?:mis |las )?tareas pendientes|cuant[oa]s (?:eventos|planes|citas|cosas|tareas) (?:tengo(?! hech)|hay|me quedan)",
    agendaNoun: "pendientes|(?:mi |la )?agenda|(?:mis )?planes",
    how: "como (?:voy|llevo|ha ido|me ha ido|me va|va mi|va la|fue|me fue|he ido)|cuantas tareas (?:he hecho|llevo|hice|he completado|tengo hechas)", howNoun: "(?:dame |hazme |ensename |quiero ver )?(?:un |el |las |mis |mi )?(?:resumen|estadisticas|balance)",
    when: "(?:a que hora|(?:en )?que dia|cuando) (?:es|son|sera|tengo|tenemos|toca|me toca|hay|empiezan?|sale|he quedado|hemos quedado|cae|entro|salgo|voy)",
    ask: "qué|quién|quiénes|cuándo|cómo|dónde|cuál|cuáles|cuánto|cuánta|cuántos|cuántas|por qué", askMark: "que|quien|cuando|como|donde|cual|cuanto|por que|sabes|hay",
    hello: "hola|buenas(?: tardes| noches)?|buenos dias|(?:hola )?que tal(?: estas)?", thanks: "(?:muchas |vale |ok |perfecto |genial )?gracias|perfecto|genial", help: "ayuda|(?:que|en que) (?:puedes|sabes|me puedes) (?:hacer|ayudar)|para que sirves|como funcionas?", cancel: "nada(?: nada)?|(?:nada )?(?:dejalo|olvidalo|olvidate)(?: estar)?|cancela(?:lo|r)?|no importa|da igual|es igual|mejor no|no apuntes nada|no(?: no)?|eso es todo",
  },
  ca: {
    spend: "m'he gastat|he gastat|vaig gastar|em vaig gastar|gastat|he pagat|vaig pagar|pagat|m'ha costat|ha costat|em va costar|va costar|(?:apunta|anota|afegeix|registra|posa)(?:'?m|-me)? (?:una |un )?(?:despesa|gasto)(?: de)?|nova despesa(?: de)?|despesa de",
    spent: "quant\\b.*(?:gastat|gasto|porto)|quants (?:diners|euros)\\b.*gastat|(?:les meves |les )?despeses (?:de|del|d'avui|d'aquest|d'aquesta|aquest|aquesta|avui)|en que (?:he gastat|m'he gastat|gasto)",
    agenda: "(?:que|quines coses|quins plans) (?:tinc(?! que )|hi ha(?! que )|em queda|em queden|em falta|em toca|toca)|que (?:he|haig|hem) de fer(?= (?:avui|dema|aquest|aquesta|el (?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge)|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|per (?:avui|dema))(?![\\p{L}])|$)|tinc (?:alguna cosa|res)|quant[ae]?s (?:esdeveniments|plans|cites|coses|tasques) (?:tinc(?! fet)|hi ha|em queden)",
    agendaNoun: "pendents|(?:la meva |l')?agenda|(?:els meus )?plans|(?:les meves |les )?tasques pendents",
    how: "com (?:vaig|ho porto|porto|em va|va|ha anat|m'ha anat|va anar|em va anar|he anat|esta anant)|quantes tasques (?:he fet|porto|he completat|he acabat|tinc fetes)", howNoun: "(?:dona'm |fes-me |ensenya'm |vull veure )?(?:un |el |les |les meves |el meu )?(?:resum|estadistiques|balanc)",
    when: "(?:quan|a quina hora|(?:en )?quin dia) (?:es|son|sera|tinc|tenim|toca|em toca|hi ha|comenca|comencen|surt|he quedat|hem quedat|cau|entro|surto|vaig)",
    ask: "què|qui|com|on|quin|quina|quins|quines|quant|quanta|quants|quantes|per què", askMark: "que|quan|per que|saps|hi ha",
    hello: "hola|ei|bones|bon dia|bona (?:tarda|nit)|(?:hola )?(?:que tal|com va|com estas)", thanks: "(?:moltes |d'acord |ok |perfecte )?gracies|merci|perfecte|genial", help: "ajuda(?:'?m)?|(?:que|en que) (?:pots|saps|em pots) (?:fer|ajudar)|per que serveixes|com funciones", cancel: "res(?: res)?|(?:res )?(?:deixa-ho|oblida-ho|oblida't)(?: estar| correr)?|cancel[·•]?la(?:-ho|r)?|no importa|es igual|tant es|millor no|no apuntis res|no(?: no)?|aixo es tot",
  },
  en: {
    spend: "i(?:'ve| have)? spent|spent|i paid|paid|it cost me|cost me|it cost|(?:add|log|note|record)(?: an?)? expense(?: of)?|new expense(?: of)?|expense of",
    spent: "how much\\b.*spen[dt]|(?:my )?(?:spending|expenses) (?:this|today|for)|what (?:did i|have i) spen[dt]",
    agenda: "what(?:'s| is| s)? (?:on|left|pending|planned|next|due)|what (?:do i have|have i got|am i doing|is there)|whats (?:on|left)|do i have anything|anything (?:on|planned)|how many (?:events|things|tasks|appointments) (?:do i have|have i got|are (?:there|left))",
    agendaNoun: "(?:my )?(?:agenda|schedule|calendar)|(?:my )?pending(?: tasks)?",
    how: "how'?s (?:my|this|the) (?:week|month)|how (?:am i doing|is my|was my|did my|has my|did i do|(?:was|did|is) (?:last|this|the) (?:week|month))|how many tasks (?:did i|have i (?:done|completed|finished))", howNoun: "(?:give me |show me )?(?:a |the |my )?(?:summary|recap|stats|statistics)",
    when: "when(?: is|'?s| are| do i have| am i)|(?:what|which) (?:day|time) (?:is|'?s|are|do i have|does)",
    ask: "what|who|where|why|how|which", askMark: "when|is|are|do|does|did|will",
    hello: "hi|hello|hey|good (?:morning|afternoon|evening)|how are you", thanks: "thanks(?: a lot)?|thank you(?: very much| so much)?|perfect|great(?: thanks)?", help: "help|what can you do|what do you do|how do you work", cancel: "nothing|never ?mind|forget (?:it|about it)|cancel(?: that| it)?|no|nope|leave it|that's all",
  },
  fr: {
    spend: "j'ai depense|depense|j'ai paye|paye|ca m'a coute|ca a coute|coute|(?:ajoute|note|enregistre)(?:-moi)? une depense(?: de)?|nouvelle depense(?: de)?|depense de",
    spent: "combien\\b.*depense|(?:mes )?depenses (?:de|du|ce|cette|d'aujourd'hui)",
    agenda: "qu'?est-ce que j'ai|qu'?est ce que j'ai|qu'?ai-je|j'ai quoi|qu'?est-ce qu'il (?:me reste|y a)|qu'?est-ce qui (?:reste|m'attend)|que me reste|ce qu'il me reste|j'ai quelque chose|combien (?:d'evenements|de choses|de rendez-vous|de taches) (?:j'ai(?! fait)|ai-je(?! fait)|il me reste|me reste)",
    agendaNoun: "(?:mon )?(?:agenda|planning)|(?:mes )?taches en attente",
    how: "(?:j'en suis ou|ou (?:en suis-je|j'en suis|est-ce que j'en suis))|comment (?:je m'en sors|j'avance|ca avance|ca se passe|s'est passee?|etait la|etait le|ca va (?:ma|mon|cette|ce)|va ma|va mon|etait ma|etait mon)|combien de taches (?:j'ai (?:fait|faites)|ai-je (?:fait|faites))", howNoun: "(?:fais(?:-moi)? |donne-moi )?(?:un |le |les |mes )?(?:resume|bilan|statistiques)",
    when: "(?:c'est )?quand (?:est-ce que j'ai|est|sont|ai-je|j'ai|a lieu)|(?:a )?quelle heure (?:est-ce que j'ai|est|j'ai|ai-je|commence)|quel jour (?:est|j'ai|ai-je)|c'est quand",
    ask: "qui|où|comment|pourquoi|combien|quel|quelle|quels|quelles|qu'est-ce que|qu'est-ce qui|est-ce que", askMark: "quand|que|tu",
    hello: "salut|bonjour|bonsoir|coucou|(?:salut )?ca va", thanks: "merci(?: beaucoup| bien)?|parfait|super(?: merci)?", help: "aide(?:-moi)?|que (?:sais|peux)-tu faire|qu'est-ce que tu (?:sais|peux) faire|tu (?:sais|peux) faire quoi|comment tu marches", cancel: "rien(?: du tout)?|laisse(?: tomber)?|oublie(?: ca)?|annule(?:r)?|non|c'est tout|tant pis",
  },
  pt: {
    spend: "gastei|ja gastei|paguei|custou-me|custou|(?:regista|registra|anota|adiciona|aponta)(?:-me)? (?:um |uma )?(?:gasto|despesa)(?: de)?|nov[ao] (?:gasto|despesa)(?: de)?|(?:gasto|despesa) de",
    spent: "quanto\\b.*(?:gastei|gasto)|(?:os meus |minhas |as minhas )?(?:gastos|despesas) (?:de|do|da|deste|desta|hoje)",
    agenda: "o que (?:tenho|ha|me falta|falta|tenho pendente)|que tenho|tenho algo|tenho alguma coisa|quant[oa]s (?:eventos|coisas|tarefas|compromissos) (?:tenho|ha|faltam)",
    agendaNoun: "(?:a minha )?agenda|(?:minhas |as minhas )?tarefas pendentes|pendentes",
    how: "como (?:estou a ir|estou indo|vou|correu|foi|esta a correr|vai a minha|vai o meu)|quantas tarefas (?:fiz|ja fiz|completei)", howNoun: "(?:faz-me |da-me |mostra-me )?(?:um |o |as |as minhas )?(?:resumo|estatisticas)",
    when: "quando (?:e|sao|tenho|temos|sera|comeca)|a que horas? (?:e|sao|tenho|temos|comeca)|(?:em )?que dia (?:e|tenho|temos)",
    ask: "quem|onde|porque é que|por que|porquê|quanto|quanta|quantos|quantas|qual|quais|o que", askMark: "quando|como|que",
    hello: "ola|oi|bom dia|boa (?:tarde|noite)|(?:ola )?tudo bem", thanks: "(?:muito )?obrigad[oa]|perfeito|otimo", help: "ajuda|(?:o )?que (?:sabes|podes|consegues) fazer|como funcionas", cancel: "nada|deixa(?: estar| la| pra la| para la)?|esquece(?: isso)?|cancela(?:r)?|nao|nao importa|tanto faz|e tudo",
  },
  it: {
    spend: "ho speso|speso|ho pagato|pagato|mi e costato|e costato|costato|(?:aggiungi|registra|segna|annota)(?:mi)? (?:una )?spesa(?: di)?|nuova spesa(?: di)?|spesa di",
    spent: "quanto\\b.*(?:speso|spendo)|(?:le mie )?spese (?:del|di|della|questo|questa|di oggi|oggi)",
    agenda: "(?:che cosa|cosa|che) (?:ho|c'e|mi resta|mi manca|devo fare)|ho qualcosa|quant[ie] (?:eventi|impegni|cose|attivita) (?:ho(?! (?:fatto|completato|finito))|ci sono|mi restano)",
    agendaNoun: "(?:la mia )?agenda|(?:i miei )?impegni|(?:le )?attivita in sospeso|in sospeso",
    how: "come (?:sto andando|sta andando|vado|e andata|e andato|va la mia|va il mio)|com'e andat[ao]|quante (?:attivita|cose) ho (?:fatto|completato|finito)", howNoun: "(?:fammi |dammi |mostrami )?(?:un |il |le |le mie )?(?:riepilogo|resoconto|riassunto|statistiche)",
    when: "quando (?:e|c'e|ho|abbiamo|sono|sara|comincia|inizia)|quand'e|a che ora (?:e|c'e|ho|abbiamo|comincia|inizia)|che giorno (?:e|c'e|ho|abbiamo)",
    ask: "chi|dove|perché|quanto|quanta|quanti|quante|quale|quali|che cosa|cosa", askMark: "quando|come|che",
    hello: "ciao|buongiorno|buonasera|salve|(?:ciao )?come (?:stai|va)", thanks: "(?:molte )?grazie(?: mille)?|perfetto|ottimo", help: "aiuto|(?:che |che cosa |cosa )?(?:sai|puoi) fare|come funzioni", cancel: "niente|lascia (?:perdere|stare)|annulla|dimentica(?:lo)?|no|non importa|fa niente|e tutto",
  },
  de: {
    spend: "ich habe ausgegeben|ausgegeben|ich habe bezahlt|habe bezahlt|bezahlt|gezahlt|hat gekostet|gekostet|(?:neue |notiere (?:eine )?|trag (?:eine )?)?ausgabe(?: von| uber)?",
    spent: "wie ?viel\\b.*ausgegeben|(?:meine )?ausgaben (?:diese|dieser|diesen|heute|im|vom)",
    agenda: "was (?:habe ich|hab ich|steht|ist (?:noch )?offen|muss ich|liegt|gibt es)|habe ich (?:etwas|was)|wie ?viele (?:termine|dinge|aufgaben) (?:habe ich(?!.*(?:gemacht|erledigt|geschafft))|gibt es)",
    agendaNoun: "(?:mein )?(?:kalender|terminplan)|(?:meine )?termine|offene aufgaben",
    how: "wie (?:laufe ich|lauft|laeuft|war (?:die|meine|der|mein|letzte)|lief|steht es um)|wie ?viele aufgaben habe ich\\b.*(?:gemacht|erledigt|geschafft)", howNoun: "(?:gib mir |zeig mir )?(?:eine |die |meine )?(?:zusammenfassung|bilanz|ubersicht|statistik(?:en)?)",
    when: "wann (?:ist|sind|habe ich|hab ich|beginnt|fangt|muss ich)|um wie ?viel uhr (?:ist|habe ich|beginnt)|an welchem tag (?:ist|habe ich)",
    ask: "wer|wo|wie|warum|wieso|welche|welcher|welches|was|wohin", askMark: "wann|ist|sind|kannst du mir sagen",
    hello: "hallo|hi|guten (?:morgen|tag|abend)|servus|moin|wie geht(?:'?s| es dir)", thanks: "danke(?: schon| sehr)?|vielen dank|perfekt|super(?: danke)?", help: "hilfe|was kannst du(?: alles)?(?: machen)?|wie funktionierst du", cancel: "nichts|vergiss es|egal|abbrechen|nein|lass (?:es|mal|gut sein)|schon gut|das ist alles",
  },
};

// Moneda: euros. «15 €», «15 euros», «15 eur», «15 pavos» (coloquial en España)
const CUR = "(?:€|euros?|eur|pavos|euritos|eu)";
const AMOUNT = '(\\d{1,6}(?:[.,]\\d{1,2})?)';

// Tiempo (en todos los idiomas a la vez; las palabras apenas chocan)
const T = {
  yesterday2: "anteayer|antes de ayer|the day before yesterday|avant-hier|anteontem|l'altro ieri|altroieri|vorgestern|abans-d'ahir|abans d'ahir",
  yesterday: "ayer|yesterday|hier|ontem|ieri|gestern|ahir",
  today: "hoy|today|aujourd'hui|aujourd hui|hoje|oggi|heute|avui",
  dayAfter: "pasado manana|day after tomorrow|apres-demain|apres demain|depois de amanha|dopodomani|ubermorgen|dema passat|passat dema",
  tomorrow: "manana(?! por)|tomorrow|demain|amanha|domani|morgen(?!s)|dema(?! passat)",
  nextWeek: "(?:la )?semana que viene|(?:la )?proxima semana|next week|(?:la )?semaine prochaine|semana que vem|(?:la )?prossima settimana|(?:die )?nachste woche|nachster woche|(?:la )?setmana (?:que ve|vinent)|(?:la )?(?:propera|proxima) setmana",
  weekend: "fin(?:de)? de semana|finde|weekend|week-end|fim de semana|fine settimana|wochenende|cap de setmana",
  lastWeek: "(?:semana|ultima semana) pasada|pasada semana|last week|semaine (?:derniere|passee)|semana passada|settimana scorsa|scorsa settimana|(?:letzte|letzten|letzter|vergangene|vergangenen) woche|setmana passada",
  week: "semana|week|semaine|settimana|woche|setmana",
  month: "mes|month|mois|mese|monat",
};
const DAYNAMES = [
  'lunes|monday|lundi|segunda|lunedi|montag|dilluns',
  'martes|tuesday|mardi|terca|martedi|dienstag|dimarts',
  'miercoles|wednesday|mercredi|quarta|mercoledi|mittwoch|dimecres',
  'jueves|thursday|jeudi|quinta|giovedi|donnerstag|dijous',
  'viernes|friday|vendredi|sexta|venerdi|freitag|divendres',
  'sabado|saturday|samedi|sabato|samstag|dissabte',
  'domingo|sunday|dimanche|domenica|sonntag|diumenge',
];

// Categorías por palabras (las de serie; si creaste otras, también se buscan por su nombre)
const CAT_WORDS = {
  comida: 'comida|comer|cena|cenar|almuerzo|desayuno|merienda|super|supermercado|restaurante|bar|cafe|pizza|hamburguesa|food|lunch|dinner|breakfast|groceries|grocery|restaurant|coffee|snack|nourriture|repas|diner|dejeuner|courses|resto|jantar|almoco|pequeno-almoco|mercearia|cibo|pranzo|colazione|ristorante|essen|abendessen|mittagessen|fruhstuck|lebensmittel|kaffee|menjar|sopar|dinar|esmorzar|berenar',
  transporte: 'transporte|transportes|bus|autobus|metro|taxi|tren|gasolina|uber|cabify|parking|billete|abono|transport|train|fuel|petrol|essence|billet|bilhete|combustivel|comboio|gasolina|trasporto|trasporti|treno|benzina|biglietto|verkehr|fahrt|zug|benzin|tanken|fahrkarte|benzina|bitllet|abonament|aparcament',
  ocio: 'ocio|bolera|bolos|bowling|karting|billar|cine|pelicula|concierto|juego|videojuego|entradas|fiesta|copas|leisure|fun|movie|movies|cinema|concert|game|tickets|party|drinks|loisirs|jeu|soiree|lazer|filme|jogo|festa|svago|film|gioco|freizeit|kino|spiel|oci|festa|joc|entrades|copes|bitlles|pel·licula',
  compras: 'compras|ropa|zapatillas|zapatos|camiseta|shopping|clothes|shoes|vetements|chaussures|roupa|sapatos|vestiti|scarpe|kleidung|schuhe|einkaufen|compres|roba|sabates|sabatilles|samarreta',
  casa: 'casa|luz|agua|alquiler|hogar|internet|home|rent|electricity|bills|maison|loyer|electricite|aluguel|renda|affitto|bollette|miete|strom|wohnung|llum|aigua|lloguer',
  salud: 'salud|farmacia|medico|dentista|gimnasio|gym|health|pharmacy|doctor|dentist|sante|pharmacie|medecin|saude|salute|palestra|gesundheit|apotheke|arzt|zahnarzt|fitness|salut|metge|gimnas',
  regalos: 'regalo|regalos|cumpleanos|gift|gifts|present|birthday|cadeau|cadeaux|anniversaire|presente|prenda|aniversario|compleanno|geschenk|geburtstag|regal|regals|aniversari',
};

// El nombre de cada categoría de serie en los 7 idiomas (si la nota es solo eso, sobra)
const CAT_NAMES = {
  comida: 'comida|food|nourriture|alimentation|cibo|essen|menjar', transporte: 'transporte|transportes|transport|transports|trasporto|trasporti|verkehr',
  ocio: 'ocio|leisure|loisirs|lazer|svago|tempo libero|freizeit|oci', compras: 'compras|shopping|achats|acquisti|einkaufe|einkaufen|compres',
  casa: 'casa|home|maison|haus|zuhause', salud: 'salud|health|sante|saude|salute|gesundheit|salut',
  regalos: 'regalos|gifts|cadeaux|presentes|regali|geschenke|regals', otros: 'otros|other|others|autres|outros|altro|altri|sonstiges|altres',
};

const rx = (src, flags = 'u') => new RegExp(src, flags);
const has = (src, s) => rx(`(?:^|[^\\p{L}])(?:${src})(?![\\p{L}])`).test(s);
const strip = (src, s) => s.replace(rx(`(?:^|(?<=[^\\p{L}]))(?:${src})(?![\\p{L}])`, 'gu'), ' ');

const toNumber = (n) => Math.round(parseFloat(String(n).replace(',', '.')) * 100) / 100;

/** Las reglas del idioma de la app y, por si acaso, las de español. */
const vocabs = (lang) => [...new Set([lang, 'es'])].map((l) => VOCAB[l]).filter(Boolean);
const any = (lang, kind) => vocabs(lang).map((v) => v[kind]).join('|');

/** ¿Lo que queda de la frase es solo un día o un periodo («de mañana», «this week»)? */
const LINKS = "de|del|la|el|los|las|mi|mis|para|por|en|esta|este|tengo|hay|the|my|for|of|this|on|i have|du|des|le|les|ma|mon|mes|pour|cette|ce|da|do|das|dos|minha|meu|desta|deste|della|dello|mia|mio|questa|questo|di|per|von|fur|diese|dieser|diesen|meine|meiner|meines|der|die|am|por favor|please|gracias|aquest|aquesta|els|dels|meva|meu|meves|meus|tinc|hi ha|per|d|l|si us plau";
const onlyWhen = (s) => !/[\p{L}\d]/u.test(strip(LINKS, strip([...Object.values(T), ...DAYNAMES].join('|'), ` ${s} `)));

/** Lo que sobra al buscar algo: «¿cuándo es la cita con el dentista?» → dentista. */
const LOOKUP = `${LINKS}|el|un|una|unos|unas|que|con|al|a|y|cita|proximo|proxima|siguiente|a|an|with|next|to|appointment|un|une|avec|l|d|prochain|prochaine|rdv|rendez-vous|o|os|as|um|uma|com|proximo|il|lo|gli|uno|con|prossimo|prossima|appuntamento|ein|eine|einen|mein|meinen|mit|nachste|nachster|nachsten|termin|beim|zum|amb|els|cita|hora|proper|propera|vinent`;

/** ¿Es una pregunta? Con las tildes puestas («cuándo», no «cuando») o con su signo de interrogación. */
function isQuestion(raw, lang) {
  const s = raw.toLowerCase().replace(/[’`´]/g, "'").replace(/^[¿\s]+/, ''), v = VOCAB[lang] || VOCAB.es, lead = '(?:(?:oye|y|e|et|and|und|hey|rit|i|ei|escolta)[,\\s]+)*¿?';
  return rx(`^${lead}(?:${v.ask})(?![\\p{L}])`).test(s) || (/[¿?]/.test(raw) && rx(`^${lead}(?:${v.askMark})(?![\\p{L}])`).test(fold(s)));
}

/** De qué se puede preguntar con «¿cómo voy…?», además del día o la semana. */
const HOW_ABOUT = 'a|o|as|os|es|s|tareas|cosas|todo|pasada|ultima|hechas?|con|yo|ir|tasks|things|doing|going|go|gone|last|been|did|do|done|completed|taches|derniere|passee|faites|tarefas|passada|feitas|correr|attivita|scorsa|andando|andata|fatto|aufgaben|letzte|letzten|letzter|vergangene|gelaufen|erledigt|gemacht|geschafft|so|tasques|coses|tot|passada|fetes|anant|anat|jo';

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
 *   { kind: 'how', period: 'week'|'month', last } last: true, la semana pasada
 *   { kind: 'when', words, text }              «¿cuándo es la peluquería?»: words, lo que hay que buscar
 *   { kind: 'chat', what: 'hello'|'thanks'|'help'|'cancel' }
 *   { kind: 'unknown' }                        una pregunta que no sabe contestar
 *   null  → no es ninguna de estas (Rit lo trata como evento o tarea)
 */
export function readIntent(text, { lang = 'es', now = new Date(), categories = [] } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const f = fold(raw).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim();
  const start = (kind) => rx(`^${LEAD}(?:${any(lang, kind)})(?![\\p{L}])`).test(f);
  const noun = (kind) => { const m = rx(`^${LEAD}(?:${any(lang, kind)})(?![\\p{L}])`).exec(f); return !!m && onlyWhen(f.slice(m[0].length)); };

  // Charla: solo si es la frase entera
  const talk = ['cancel', 'thanks', 'help', 'hello'].find((k) => rx(`^${LEAD}(?:${any(lang, k)})(?: rit| ritmo)?$`).test(f.replace(/[.,]/g, '')));
  if (talk) return { kind: 'chat', what: talk };

  // Preguntas (siempre al principio de la frase, para no confundir «comprar los pendientes de Ana» con una pregunta)
  if (start('spent')) return { kind: 'spent', period: spentPeriod(f), categoryId: guessCategory(f, categories, { strict: true }) };
  // «¿Cómo fue el examen?» no es una pregunta sobre tu semana: detrás solo puede ir un periodo o las tareas
  const how = rx(`^${LEAD}(?:${any(lang, 'how')})(?![\\p{L}])`).exec(f);
  if ((how && onlyWhen(strip(HOW_ABOUT, ` ${f.slice(how[0].length)} `))) || noun('howNoun')) return has(T.month, f) ? { kind: 'how', period: 'month' } : { kind: 'how', period: 'week', ...(has(T.lastWeek, f) ? { last: true } : null) };
  if (start('agenda') || noun('agendaNoun')) return { kind: 'agenda', ...agendaRange(f, now) };
  const when = rx(`^${LEAD}(?:${any(lang, 'when')})(?![\\p{L}])`).exec(f);
  if (when) {
    const words = strip(LOOKUP, f.slice(when[0].length)).split(/[^\p{L}\d]+/u).filter((w) => w.length > 1);
    return words.length ? { kind: 'when', words, text: raw.split(/[^\p{L}\d]+/u).filter((w) => words.includes(fold(w))).join(' ') } : null; // a medias: «¿cuándo es…»
  }

  // Gastos: un importe con un verbo de gastar, o una frase que empieza por el importe en euros
  const amountCur = rx(`${AMOUNT}\\s?${CUR}(?![\\p{L}])`).exec(f) || rx(`${CUR}\\s?${AMOUNT}(?![\\d])`).exec(f);
  const amountAny = amountCur || rx(`(?<![\\d:])${AMOUNT}(?![\\d:]|\\s?(?:h|am|pm|horas?|hores|hours?|heures?|ore|uhr|min))`).exec(f);
  const verb = has(any(lang, 'spend'), f);
  const leadsWithAmount = amountCur && rx(`^${LEAD}(?:${CUR}\\s?)?\\d`).test(f);
  if (!(amountAny && verb) && !leadsWithAmount) return isQuestion(raw, lang) ? { kind: 'unknown' } : null;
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
  const PREP = "(?:em|di|ao|aos|au|ai|en|de|del|para|por|con|el|la|los|las|un|una|on|for|in|at|the|a|an|pour|dans|au|aux|le|les|du|des|pra|no|na|nos|nas|do|da|o|per|nel|nella|al|alla|il|lo|i|gli|fur|im|in|beim|bei|fürs|furs|zum|zur|den|die|das|der|ein|eine|amb|els|dels|als|pel|pels|per a|uns|unes)";
  for (let i = 0; i < 3; i++) note = note.replace(rx(`^${PREP}\\s+${lang === 'ca' ? "|^[ld]'" : ''}`), '').replace(rx(`\\s+${PREP}$`), '');
  note = note.replace(/^(?:y|and|et|e|und|i)\s+/, '').trim();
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
