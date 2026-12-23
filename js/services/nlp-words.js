// El vocabulario con el que Rit entiende lo que le dices (lo usa nlp.js). Todo va en minúsculas y sin tildes.
// Aquí solo hay palabras; las reglas de qué hacer con ellas están en nlp.js.
// Las órdenes («apúntame…», «remind me to…») se escriben una sola vez, en español: nlp-langs.js las pasa a español
// antes de leer. Lo que depende del idioma en que hablas (artículos, «ir a», comidas, exámenes…) va por idioma.

const any = (...lists) => lists.join('|');

/* ---------- Cómo se le habla a Rit: se quita, no forma parte de lo que hay que apuntar ---------- */

const GREET = 'oye|oyes|hey|ey|hola|buenas|buenos dias|buenas tardes|buenas noches|escucha|mira|perdona|vale|ok|okay';
/** Relleno al empezar: «oye, pues mira, en plan…». «Rit» a veces se transcribe como «read», «rid»… */
export const FILL = any(
  `(?:${GREET})[ ,]+(?:rit|ritmo|read|reed|rid|brit|grit|ritz|rick)`, 'rit', GREET,
  'a ver si', 'a ver', 'pues', 'bueno', 'venga', 'en plan', 'o sea', 'osea', 'nada', 'eh+', 'emm+', 'mm+', 'ah', 'es que', 'resulta que', 'entonces', 'tio', 'tia', 'bro', 'hermano',
  'por favor', 'porfa', 'porfavor', 'porfi', 'cuando puedas', 'si puedes', 'de acuerdo', 'y', 'de que', 'que', 'no se', 'la verdad(?: es que)?', 'creo que', 'luego', 'mas tarde', 'ademas', 'tambien',
);
/** «Read» solo es Rit si va seguido de una orden («read apúntame…»). */
export const CALLED = '(?:read|reed|rid|brit|grit)(?=,? (?:apunta|anota|anade|pon|crea|agenda|recuerda|avisa|quiero que))';

const SUBJ = 'apuntes|anotes|pongas|crees|anadas|agregues|recuerdes|agendes|metas|guardes|programes|avises|registres';
const THING = 'tarea|recordatorio|pendiente|cosa|evento|plan|rutina|cita|quedada|alarma|aviso';
/** Peticiones: «quiero que me apuntes que», «¿puedes ponerme…?». */
export const REQUEST = any(
  `(?:quiero|necesito|quisiera|querria|me gustaria|puedes|podrias|haz el favor de|te importa|hace falta) (?:que )?(?:me |lo |me lo )?(?:${SUBJ})`,
  `(?:me )?(?:puedes|podrias|quiero|necesito|quisiera|querria|me gustaria|hay que|vamos a|voy a) (?:apuntar|anotar|anadir|agendar)(?:me|lo|melo)?(?! al? )`,
  `(?:me )?(?:puedes|podrias) (?:poner|crear|recordar|meter|guardar|programar|avisar)(?:me|lo|melo)?`,
  `(?:quiero|necesito|quisiera|querria|me gustaria|hay que|vamos a|voy a) (?:poner|crear|meter|guardar|programar|hacer)(?:me)?(?= (?:un|una|otro|otra) (?:nuev[oa] )?(?:${THING})\\b)`,
  `(?:me )?(?:${SUBJ})`,
  'me (?:apuntas|anotas|pones|creas|anades|agregas|recuerdas|agendas|metes|guardas|programas|avisas)(?: de)?',
);
/** Órdenes: «apúntame», «ponme», «recuérdame»… «Pon la lavadora» no es una orden para Rit: es la tarea. */
export const ORDER = any(
  '(?:apunta|anota|anade|agrega|agenda|registra|programa|crea)(?:me|nos)?(?:lo|la|los|las)?',
  '(?:apuntar|anotar|anadir|agendar)(?= (?:que|una?|:)\\b)',
  '(?:pon|mete|guarda)(?:me|nos)(?:lo|la|los|las)?', '(?:pon|mete|guarda)(?! (?:el|la|los|las|mi|mis|tu)\\b)',
  `haz(?:me)?(?= (?:un|una|otro|otra) (?:nuev[oa] )?(?:${THING})\\b)`,
);
/** Recordar: «recuérdame…», «ponme un recordatorio de…», «que no se me olvide…». Si va con hora, el aviso es a esa hora. */
export const REMIND = any(
  '(?:(?:quiero|necesito|quisiera|querria|me gustaria|hace falta|te importa) )?(?:que )?me (?:lo )?(?:recuerdes|avises|recuerdas|avisas)', '(?:me )?(?:puedes|podrias) (?:recordar|avisar)(?:me|melo)?',
  '(?:pon(?:me)?|crea(?:me)?|haz(?:me)?|anade(?:me)?|apunta(?:me)?|programa(?:me)?|dame|manda(?:me)?|envia(?:me)?|quiero|necesito) (?:(?:un|el|otro) )?(?:nuevo )?(?:recordatorio|aviso)(?: nuevo)?(?= (?:de|del|para|que)\\b|[ ]*[,:]| [a-zñ]+(?:ar|er|ir)\\b)',
  '(?:(?:un|otro) )?(?:nuevo )?recordatorio(?: nuevo)?(?= (?:de|del|para|que)\\b|[ ]*[,:]| [a-zñ]+(?:ar|er|ir)\\b)',
  'recuerda(?:me|nos)?(?:lo|la)?', 'acuerda(?:te|me)', 'avisa(?:me|nos)(?:lo)?', 'recordar(?:me)?(?! al? )', 'acordar(?:me|se)?(?= de)', 'que me acuerde(?= de)', 'me acuerde(?= de)',
  'no se me puede olvidar', '(?:que )?no se me olvide', 'no te olvides', 'no olvides', 'no me puedo olvidar', 'no olvidar(?:me)?', 'no olvidarse',
  'me tengo que acordar', 'tengo que acordarme', 'tengo que recordar',
);

/** «Una tarea», «un evento nuevo»… solo si detrás viene lo que es («que sea…», «de comprar…», «para…»). */
const LINK = '(?=$|[ ,:]*(?:$|:|,| (?:que|para|llamad[ao]|titulad[ao]|con el (?:titulo|nombre)|en (?:el|mi) (?:calendario|agenda)|a (?:las|mis) tareas)\\b| de [a-zñ]+(?:ar|er|ir)(?:me|lo|la|le|los|las|les|se)?\\b))';
const one = (w) => `(?:(?:una?|otr[oa]|el|la|est[ea]) )?(?:nuev[oa] )?(?:${w})(?: nuev[oa]| mas| pendiente)?${LINK}`;
export const A_TASK = any('(?:dos|tres|cuatro|cinco|varias|unas|estas|\\d) (?:tareas|cosas|cositas)(?: mas)?', one('tarea|pendiente|cosa|rutina|cosita'), '(?:una|otra) tarea(?= [a-zñ]+(?:ar|er|ir)\\b)', 'nuev[oa] (?:tarea|pendiente|rutina)(?! de)');
export const AN_EVENT = any('(?:dos|tres|cuatro|varios|unos|estos|\\d) (?:eventos|planes)', one('evento|plan|cita en el calendario'), '(?:un |otro )?(?:nuevo )?evento(?! de)');
export const TO_TASKS = '(?:en|a) (?:la |las |mi |mis )?(?:lista de tareas|lista de cosas|tareas|pendientes|to do)';
export const TO_CALENDAR = '(?:en|a|al) (?:el |la |mi )?(?:google calendar|calendario(?: de google)?|agenda)';
/** «…a la lista de la compra leche» → comprar leche. */
export const SHOPPING = '(?:en|a) (?:la|mi) lista de la compra';
/** «…que sea…», «…que se llame…», «…de…». */
export const NAMED = any('que (?:es|sea|sera|seria|diga|dice|ponga|pone|se llame|se llama|consiste en|consista en|trata de|va de|es de|sea de)', 'llamad[ao]', 'titulad[ao]', 'con (?:el )?(?:titulo|nombre)(?: de)?');

/** Relleno al terminar: «…y eso», «…¿sabes?», «…más o menos». */
export const TAIL = any('por favor', 'porfa', 'porfi', 'gracias', 'vale', 'sabes(?: lo que digo)?', 'me explico', 'me entiendes', 'y ya(?: esta)?', 'y eso', 'y tal', 'y cosas asi', 'y todo eso', 'o algo(?: asi)?', 'o asi', 'o por ahi', 'o lo que sea', 'mas o menos', 'y listo', 'y nada mas', 'nada mas', 'eso es todo', 'y punto', 'si o si', 'como sea', 'pase lo que pase', 'en plan', 'eh', 'no', 'si', 'creo', 'tal', 'y');
/** Relleno en medio de la frase. */
export const NOISE = /(?:^|(?<=[\s,]))[¿¡]?(?:por favor|porfa|o sea|osea|sabes|en plan|eh+|emm+|mm+|y tal|tal que asi|me explico|digamos|literalmente|tipo que)(?=$|[\s,.?!])[,?]?/gi;

/* ---------- De lo dicho al título ---------- */

/** Obligaciones y ganas: «tengo que», «me gustaría»… Lo importante es lo que viene después. */
export const LEADS = any(
  'tendria que', 'tendre que', 'tengo que', 'tenemos que', 'tienes que', 'tiene que', 'hay que', 'habria que', 'habra que', 'he de', 'hemos de', 'debo', 'debemos', 'deberia', 'tocaria', 'me tocaria',
  '(?:(?:el|la|mi|los|las|mis) [a-zñ]+(?: de [a-zñ]+)? )?(?:me |nos )?(?:ha|han|dice|dicen)(?: dicho)? que', // «el profe ha dicho que…»
  '(?:(?:el|la) (?:profe|profesor|profesora|maestro|maestra) )?(?:me |nos )?(?:ha|han) (?:puesto|mandado|dado|cambiado|movido|pasado|aplazado|retrasado|adelantado)',
  'me gustaria', 'quisiera', 'querria', '(?:voy|vamos) a(?= [a-zñ]*(?:ar|er|ir)(?:me|lo|la|le|los|las|les|se|nos)?\\b)', 'pienso', 'he pensado en', 'tengo pensado', 'intentar', 'intenta', 'a ver si puedo',
  '(?:quiero|necesito|queria|necesitaria)(?= [a-zñ]*(?:ar|er|ir)(?:me|lo|la|le|los|las|les|se|nos)?\\b)',
  'me han invitado a', 'estoy invitad[oa] a', 'me toca', 'nos toca', 'toca', 'va a haber', 'habra', 'hay', 'tengo', 'tenemos', 'tendre', 'tendremos', 'es', 'son', 'sera', 'seria', 'lo del?', 'algo de', 'de', 'para',
);
/** «Ceno con mis primos» → «Cena con mis primos». */
export const CONJ = [
  [/^(?:ceno|cenamos|cenare|cenaremos|he quedado (?:para|a) cenar|hemos quedado (?:para|a) cenar|quedamos (?:para|a) cenar|quedo (?:para|a) cenar)(?= |$)/, 'Cena'],
  [/^(?:como|comemos|comere|comeremos)(?= (?:con|en|fuera|junt))/, 'Comida'],
  [/^(?:he|hemos) quedado (?:para|a) comer(?= |$)/, 'Comida'],
  [/^(?:meriendo|merendamos)(?= |$)/, 'Merienda'],
  [/^(?:he quedado|hemos quedado|habia quedado|quedo|quedamos|quede|quedare|quedaremos)(?= |$)/, 'Quedar'],
  [/^(?:juego|jugamos|jugare)(?= |$)/, 'Jugar'], [/^(?:entreno|entrenamos|entrenare)(?= con| en|$)/, 'Entrenar'],
  ...Object.entries({ 'duermo|dormimos': 'Dormir', 'compro|compramos': 'Comprar', 'llamo|llamamos': 'Llamar', 'viajo|viajamos': 'Viajar', 'vuelvo|volvemos': 'Volver', 'hago|hacemos': 'Hacer', 'veo|vemos': 'Ver', 'grabo|grabamos': 'Grabar', 'entrego|entregamos': 'Entregar', 'expongo|exponemos': 'Exponer', 'presento|presentamos': 'Presentar', 'cuido|cuidamos': 'Cuidar', 'actuo|actuamos': 'Actuar', 'corro|corremos': 'Correr', 'visito|visitamos': 'Visitar', 'celebro|celebramos': 'Celebrar', 'empiezo|empezamos': 'Empezar', 'subo|subimos': 'Subir', 'pago|pagamos': 'Pagar', 'entro|entramos': 'Entrar', 'acompano|acompanamos': 'Acompañar', 'tengo que estar': 'Estar' })
    .map(([k, v]) => [new RegExp(`^(?:${k})(?= )`), v]),
  [/^(?:aviso|avisamos)(?= al? )/, 'Avisar'], [/^(?:salgo|salimos)(?= |$)/, 'Salir'], [/^(?:recojo|recogemos)(?= |$)/, 'Recoger'], [/^(?:llevo|llevamos)(?= |$)/, 'Llevar'],
  [/^(?:me voy|nos vamos|voy|vamos|ire|iremos|vaya)(?= |$)/, 'Ir'], [/^(?:despiertame|desperta(?:rme|dme))(?= |$)/, 'Despertarme'], [/^levantame(?= |$)/, 'Levantarme'],
  // «Mi madre dice que recoja la habitación» → «Recoger la habitación»
  ...Object.entries({ haga: 'Hacer', recoja: 'Recoger', compre: 'Comprar', llame: 'Llamar', saque: 'Sacar', limpie: 'Limpiar', ponga: 'Poner', vaya: 'Ir', lleve: 'Llevar', estudie: 'Estudiar', ordene: 'Ordenar', baje: 'Bajar', suba: 'Subir', traiga: 'Traer', friegue: 'Fregar', tienda: 'Tender', pague: 'Pagar', mande: 'Mandar', envie: 'Enviar', pase: 'Pasar', saque: 'Sacar', cuide: 'Cuidar', recoga: 'Recoger' })
    .map(([k, v]) => [new RegExp(`^${k}(?= (?:el|la|los|las|un|una|unos|unas|mi|mis|al?|por|en) )`), v]),
  // Dicho como orden: «haz los deberes» → «Hacer los deberes»
  ...Object.entries({ haz: 'Hacer', pon: 'Poner', mete: 'Meter', guarda: 'Guardar', compra: 'Comprar', llama: 'Llamar', saca: 'Sacar', limpia: 'Limpiar', estudia: 'Estudiar', manda: 'Mandar', envia: 'Enviar', paga: 'Pagar', recoge: 'Recoger', lleva: 'Llevar', trae: 'Traer', lava: 'Lavar', ordena: 'Ordenar', escribe: 'Escribir', busca: 'Buscar', pregunta: 'Preguntar', entrega: 'Entregar', devuelve: 'Devolver', prepara: 'Preparar', termina: 'Terminar' })
    .map(([k, v]) => [new RegExp(`^${k}(?= (?:el|la|los|las|un|una|unos|unas|mi|mis|al?) )`), v]),
];
/** «Me tengo que levantar» → «Levantarme». */
export const SELF = /^(me|nos) (?:tengo que|tenemos que|voy a|vamos a|quiero|tendria que|debo) ([a-zñ]+(?:ar|er|ir))(?= |$)/;
/** Verbos que se quedan colgando al quitar la fecha: «el cumple de Ana es [el 14 de marzo]», «el vuelo sale [a las 7]». */
export const TRAILING = ' (?:es|sera|son|cae|sale|llega|empieza|comienza|is|est|e|ist)$';
/** «Las clases empiezan [el 8]» → «Empiezan las clases». Con hora sobra: «la peli empieza [a las 9]» → «Peli». */
export const BEGINS = /^((?:el|la|los|las|mi|mis) .+?) (empieza|empiezan|comienza|comienzan|termina|terminan|acaba|acaban|abre|abren|cierra|cierran|sale|salen|llega|llegan)$/;
/** Donde empieza la explicación (el porqué, el cómo…): a partir de ahí, a la nota. */
export const CUTS = [
  'porque', 'ya que', 'para que', 'pero', 'aunque', 'asi que', 'antes de que', 'cuando', 'si no', 'sino', 'que si', 'que me', 'que le', 'que te', 'que nos', 'que es', 'que esta', 'que tengo', 'que hay', 'que se', 'que lo', 'que la', 'que ya', 'es decir', 'y luego', 'y despues', 'y asi',
  'because', 'so that', 'otherwise', 'but', 'since', 'or else', 'and then',
  'parce que', 'pour que', 'sinon', 'mais', 'et apres', 'et ensuite',
  'senao', 'mas', 'e depois', 'ja que',
  'perche', 'altrimenti', 'pero', 'cosi', 'e poi',
  'perque', 'encara que', 'i despres', 'i llavors', 'i aixi',
  'weil', 'damit', 'sonst', 'aber', 'denn', 'und dann',
];
export const WHY = /^(?:que|porque|pues|pero|para|si|cuando|asi|because|so|but|when|if|car|mais|parce|quand|mas|quando|perche|pero|weil|aber|wenn|damit|perque|quan|encara)(?![a-z])/;
export const BRANDS = ['vinted', 'wallapop', 'amazon', 'correos', 'mercadona', 'ikea', 'zara', 'netflix', 'spotify', 'google', 'apple', 'iphone', 'whatsapp', 'instagram', 'tiktok', 'youtube', 'lidl', 'carrefour', 'decathlon', 'primark', 'shein', 'aliexpress', 'seur', 'mrw', 'gls', 'dhl', 'ups', 'renfe', 'navidad', 'ritmo', 'discord', 'zoom', 'alcampo', 'aldi', 'fnac', 'bizum', 'paypal', 'gmail', 'classroom', 'nochebuena', 'nochevieja'];

/**
 * Recados: detrás de una cita («dentista a las 5 y comprar pan») son otra cosa. «Llevar los papeles» o «pedir la receta»
 * no están porque suelen ser parte de la cita. En alemán el verbo va al final.
 */
export const ERRAND = {
  ca: /^(?:comprar|trucar|netejar|endrecar|ordenar|recollir|estudiar|repassar|fer|acabar|entregar|lliurar|enviar|escriure|pagar|rentar|posar|estendre|fregar|escombrar|planxar|baixar|llencar|treure|imprimir|preparar|cuinar|regar|passejar|reservar|tornar)$/,
  es: /^(?:comprar|llamar|sacar|limpiar|ordenar|recoger|estudiar|repasar|hacer|terminar|acabar|entregar|enviar|mandar|escribir|pagar|lavar|poner|tender|fregar|barrer|planchar|bajar|tirar|imprimir|preparar|cocinar|regar|pasear|reservar|devolver)(?:le|la|lo|les|las|los)?$/,
  en: /^(?:buy|call|phone|text|email|clean|tidy|study|revise|finish|send|write|pay|wash|print|cook|water|walk|book|submit|prepare|iron|vacuum|do|make|pick|return|collect)$/,
  fr: /^(?:acheter|appeler|nettoyer|ranger|etudier|reviser|faire|finir|terminer|rendre|envoyer|ecrire|payer|laver|sortir|imprimer|preparer|cuisiner|arroser|promener|reserver|recuperer)$/,
  pt: /^(?:comprar|ligar|telefonar|limpar|arrumar|estudar|rever|fazer|acabar|terminar|entregar|enviar|mandar|escrever|pagar|lavar|imprimir|preparar|cozinhar|regar|passear|reservar|buscar|devolver|estender|aspirar)$/,
  it: /^(?:comprare|chiamare|telefonare|pulire|riordinare|sistemare|studiare|ripassare|fare|finire|consegnare|inviare|mandare|scrivere|pagare|lavare|stampare|preparare|cucinare|annaffiare|prenotare|ritirare|stendere|stirare)$/,
  de: /(?:^| )(?:kaufen|einkaufen|anrufen|putzen|aufraumen|lernen|machen|erledigen|schicken|abschicken|schreiben|bezahlen|zahlen|waschen|drucken|ausdrucken|kochen|gie(?:ss|ß)en|buchen|reservieren|abgeben|abholen|vorbereiten|saugen|bugeln|wiederholen)$/,
};

/**
 * Lo propio de cada idioma. art y go sobran al principio de un título («la peluquería», «ir a la peluquería»);
 * inf: así empieza algo que se hace; at: así empieza un sitio; and: une dos cosas; pre: lo que unía la fecha a la
 * frase («para el jueves»); link: lo que va detrás de «recuérdame»; buy: cómo se dice que hay que comprar algo.
 */
export const LANG = {
  es: { art: 'el|la|los|las|un|una|unos|unas', go: '(?:ir|irme|pasar|pasarme|acudir|asistir) (?:al|a la|a los|a las|a un|a una)', inf: /^(?!(?:bar|mar|par|lugar|mujer|taller|alquiler|hogar|collar|escolar|familiar|super|poster|lider|hamster|trailer|cualquier|ayer|azar|altar|titular|popular|militar|particular|placer|alfiler|cancer|laser|elixir)$)(?:[a-zñ]+(?:ar|er|ir)|ir)(?:le|la|lo|les|las|los|me|te|se|nos|melo|selo)?$/, at: 'en', atArt: 'el|la|los|las', and: 'y|e', pre: 'para|de|del|en|el|a|al|desde|hacia|sobre|por|y|este', link: 'de que|de|que', buy: 'comprar {}' },
  ca: { art: 'el|la|els|les|un|una|uns|unes', go: "(?:anar|passar) (?:al|als|a la|a les|a un|a una|a l')", inf: /^(?!(?:bar|mar|car|far|llar|clar|lloc|sopar|dinar|esmorzar|berenar|pilar|altar|atzar|collar|popular|militar|familiar|escolar|particular|titular|souvenir|elixir)$)(?:[a-z·]{2,}(?:ar|ir)|(?:des|re|satis)?fer|ser|saber|poder|voler|haver|valer|temer|[a-z]*(?:correr|eixer|encer|enyer|orcer)|[a-z]*(?:veure|beure|treure|creure|seure|jeure|riure|viure|escriure|criure|coure|moure|ploure|cloure|caure|prendre|vendre|cendre|tendre|fendre|rendre|pondre|fondre|tondre|perdre|batre|rebre|rompre|metre|soldre|moldre))(?:[-'](?:me|m|te|t|se|s|nos|ns|vos|lo|l|la|los|ls|les|li|ho|hi|ne|n))*$/, at: "(?<!\\b(?:per|cap|fins|com|gran|junt|amb|de|a) )(?:al|als|a la|a les|en|a(?! l')|a(?= l'))", atArt: 'el|la|els|les', and: 'i', pre: "per a la|per a l'|per als?|per a|per|de la|de l'|del|de|d'|en|el|la|l'|els|al|a la|a l'|a|cap a|des de|fins a|i|aquest|aquesta|dia", link: "que|de|d'|per a|per|a", buy: 'comprar {}', trailing: ' (?:es|sera|cau|surt|arriba|comenca|comencen|acaba)$' },
  en: { art: 'the|a|an|my', go: 'go to (?:the |a |my )?', inf: /^(?:buy|arrive|leave|call|send|clean|do|study|finish|pay|pick|take|bring|write|read|wash|cook|prepare|return|book|ask|email|text|check|fix|water|feed|walk|practi[cs]e|review|revise|submit|order|get|make|tidy|print|find|look|learn|tell|give|put|throw|iron|charge|update|cancel|renew|sign|start|work|go|pack|watch|visit|play|drop|collect|organi[sz]e|vacuum|sweep|mop|dust|fold|hang|draw|paint|record|upload|download|apply|memori[sz]e|hand|run|swim|drink|eat|change|move|post|reply|help|build|sell|turn|empty|set|wrap|wake|leave)$/, at: 'at', atArt: 'the', and: 'and', pre: 'for|by|on|at|to|from|the|this|and|is|of|before', link: 'to|that|about|for', buy: 'buy {}' },
  fr: { art: "le|la|les|un|une|mon|ma|mes", go: '(?:aller|passer) (?:au|a la|aux|chez le|chez la|chez l\')', inf: /^(?!(?:diner|dejeuner|gouter|anniversaire|theatre|concours|foire|mer|soir|hiver|cahier|papier|atelier|chantier|dossier|loyer|livre|notre|votre|autre|quatre|arbre|chambre|lettre|octobre|decembre|novembre|septembre|centre|rire|verre|frere|mere|pere|terre|guerre)$)(?:me |m'|se |s')?[a-z]{2,}(?:er|ir|oir|re)$/, at: 'chez|au|a la|dans', atArt: 'le|la|les', and: 'et', pre: 'pour|de|du|le|la|les|au|a|en|et|ce|des|avant', link: "de|d'|que|pour|a", buy: 'acheter {}' },
  pt: { art: 'o|os|as|um|uma|meu|minha', go: 'ir (?:ao|a|aos|as)', inf: /^(?!(?:jantar|bar|lugar|mar)$)[a-z]{2,}(?:ar|er|ir|or)(?:-?(?:me|lhe|lo|la|se))?$/, at: 'no|na|em', atArt: 'o|a|os|as', and: 'e', pre: 'para|de|do|da|no|na|em|o|a|as|os|e|ate|pela|dia', link: 'de|que|para', buy: 'comprar {}' },
  it: { art: 'il|lo|la|i|gli|le|un|uno|una|mio|mia', go: "andare (?:al|alla|dal|dalla|dallo|ai|alle|all'|dall')", inf: /^(?!(?:mare|cellulare|parrucchiere|barbiere|infermiere|cameriere|quartiere|mestiere|cantiere|bicchiere|carabiniere|genere|consigliere)$)[a-z]{2,}(?:are|ere|ire|rre|ar|er|ir)(?:gli|le|lo|la|mi|si|ci)?$/, at: 'al|alla|da|dal|in|a', atArt: 'il|la|lo', and: 'e', pre: 'per|di|del|il|la|le|al|alle|in|e|da|dal|entro|nel', link: "di|che|per|d'|a", buy: 'comprare {}' },
  de: { art: 'der|die|das|den|dem|ein|eine|einen|einem|mein|meine|meinen', go: '(?:zum|zur|zu den|ins|in die)', inf: null, at: 'im|in der|beim|bei', atArt: 'der|die|das|dem', and: 'und', pre: 'fur|am|um|an|im|in|der|den|dem|bis|und|von|vom|ab|zum|vor', link: 'dass|daran|zu|an', buy: '{} kaufen' },
};
/** Sin el sitio no se entienden: «Reserva en el Goiko». */
export const NEEDS_PLACE = /^(?:reserva|mesa|table|reservation|booking|tisch|tavolo|prenotazione|visita|visite|besuch|visit|taula)$/;
/** Lo que viene detrás de «en» y no es un sitio: «en inglés», «en coche», «en serio»… */
export const NOT_PLACE = /^(?:su|sus|ingles|frances|espanol|aleman|italiano|catalan|euskera|gallego|serio|punto|coche|bici|bicicleta|metro|bus|autobus|tren|avion|moto|taxi|patinete|linea|persona|grupo|pareja|familia|directo|concreto|general|total|parte|cuanto|seguida|orden|silencio|blanco|limpio|papel|efectivo|mente|vez|caso|principio|teoria|plan|marcha|contra|comun|all|once|least|work on|angles|frances|castella|catala|alemany|serio|cotxe|peu|temps|punt|mitges|parella|linia|directe|primera hora)\b/;

/* ---------- Pistas para acertar con la hora y con el sitio donde va ---------- */

/** De noche: «cena a las 9» son las 21:00. */
export const EVENING = any(
  'cena|cenar|ceno|cenamos|cine|peli|pelicula|fiesta|copas|cubatas|discoteca|disco|botellon|concierto|nochevieja|nochebuena|karaoke|ver (?:el |un )?partido|partido (?:del?|de la) (?:real )?(?:madrid|barca|barcelona|atleti|atletico|betis|sevilla|valencia|athletic|champions|seleccion|espana|copa)|clasico|cerveza|cervezas|canas|cotillon',
  'dinner|movie|movies|cinema|party|drinks|concert|club|gig|pub',
  'diner|film|fete|soiree|boite|reveillon|cine', 'jantar|filme|festa|concerto|discoteca|passagem de ano',
  'cena|film|festa|concerto|discoteca|capodanno', 'abendessen|kino|film|party|feier|konzert|silvester|kneipe',
  'sopar|sopem|pel·licula|festa|copes|revetlla|cap d\'any|nit de nadal|concert|partit (?:del?|de la) (?:barca|girona|espanyol|madrid|champions|seleccio)',
);
/** De madrugada o muy pronto: «despertarme a las 5», «el vuelo a las 6» son de la mañana. */
export const DAWN = any(
  'despertar(?:me|nos|se|le|la|lo)?|despiert[ao](?:me)?|alarma|levantar(?:me|nos|se)?|levanto|madrugar|vuelo|avion|aeropuerto|turno|entro a trabajar',
  'wake|wake up|get up|alarm|flight|plane|airport|shift', 'alarme|reveil|lever|reveiller|me reveiller|vol|avion|aeroport', 'acordar|levantar|voo|aviao|aeroporto',
  'sveglia|svegliarmi|alzarmi|volo|aereo|aeroporto', 'aufstehen|aufwachen|wecken|wecker|flug|flughafen',
  'despertar-me|llevar-me|matinar|vol|avio|aeroport|torn',
);
/** De mañana a partir de las 7: «cole a las 8» son las 08:00. */
export const MORNING = any(
  DAWN, 'desayun(?:o|ar|amos)|cole|colegio|insti|instituto|autobus|autocar|ruta|misa|analisis|extraccion|trabajar|currar',
  'breakfast|school|bus|work', 'petit dejeuner|ecole|lycee|college|travail|travailler', 'pequeno-almoco|escola|autocarro|trabalho|trabalhar',
  'colazione|scuola|lavoro|lavorare', 'fruhstuck|schule|arbeit|arbeiten|bus',
  'esmorzar|esmorzem|escola|institut|col·legi|missa|treballar|feina|analisi',
);
/** Gente, no sitios: «los del insti», «amigos del cole». No dicen nada de la hora. */
export const PEOPLE = /\b(?:los|las|gente|amig[oa]s?|companer[oa]s?|alguien|cena|comida|fiesta) del? (?:la |los |las )?[a-zñ]+/g;
/** De día seguro: el dentista «a las 9» no son las 21:00. */
export const OFFICE = any(
  'peluqueria|barberia|dentista|medico|medica|doctor|doctora|pediatra|ortodoncista|oculista|fisio|fisioterapeuta|hospital|clinica|banco|ayuntamiento|dni|examen|examenes|clase|clases|cole|reunion|tutoria|cita|correos|misa|revision|entrevista|notario|gestoria|taller|itv|veterinario|excursion|analisis|juicio|oficina|biblioteca|psicologo',
  'dentist|orthodontist|optician|physio|therapist|check-up|checkup|doctor|haircut|hairdresser|barber|exam|exams|test|class|lesson|meeting|appointment|bank|office|interview|hospital|clinic|vet|library',
  'dentiste|medecin|docteur|coiffeur|orthodontiste|kine|ophtalmo|veterinaire|examen|controle|interro|cours|reunion|rendez-vous|banque|mairie|entretien|hopital|garage|bibliotheque',
  'dentista|medico|cabeleireiro|barbeiro|ortodontista|fisioterapeuta|veterinario|exame|teste|aula|reuniao|consulta|banco|entrevista|hospital|oficina|biblioteca',
  'dentista|medico|dottore|parrucchiere|barbiere|ortodontista|fisioterapista|veterinario|esame|verifica|interrogazione|lezione|riunione|appuntamento|banca|comune|colloquio|ospedale|officina|biblioteca',
  'zahnarzt|arzt|hausarzt|augenarzt|tierarzt|kieferorthopade|friseur|physio|[a-z]*prufung|[a-z]*klausur|klassenarbeit|mathearbeit|schularbeit|unterricht|besprechung|[a-z]*termin|bank|krankenhaus|vorstellungsgesprach|werkstatt|bibliothek',
  'perruqueria|barber|metge|metgessa|doctora|psicoleg|psicologa|oculista|clinica|banc|ajuntament|examens|classe|classes|reunio|hora|revisio|entrevista|taller|veterinari|excursio|col·legi|escola',
);
/** Partidos y entrenos: entre semana «a las 9» son más bien las 21:00; el fin de semana, las 9:00. */
export const MATCH = 'partido|entreno|entrenamiento|match|game|training|entrainement|jogo|treino|partita|allenamento|spiel|training|partit|entrenament';
/** Puede ser temprano: «el tren a las 7» lo mismo es por la mañana que por la tarde. */
export const MAYBE_EARLY = 'gimnasio|gym|tren|ave|correr|salida|salimos|excursion|viaje|medico|analitica|train|run|running|trip|treno|comboio|zug|laufen|courir|correre|gimnas|sortida|excursio|viatge|metge|correr';
/** Quedar, cenar, comer con alguien: aunque sean verbos, son citas. */
export const MEET = 'quedar|cenar|merendar|almorzar|quedada|meet|rencontrer|voir|encontrar|jantar|incontrare|incontrarmi|treffen|sopar|dinar|berenar|esmorzar|trobar-me|trobar-nos';
/** Sitios a los que se va con cita o con hora: «ir al médico» va al calendario; «ir al banco» es una tarea. */
export const VISIT = any(
  'peluqueria|barberia|dentista|medico|medica|doctor|doctora|pediatra|ortodoncista|oculista|fisio|fisioterapeuta|psicologo|hospital|cine|teatro|concierto|partido|veterinario',
  'dentist|doctor|hairdresser|barber|haircut|orthodontist|optician|physio|therapist|vet|cinema|theatre|check-up|checkup',
  'dentiste|coiffeur|medecin|orthodontiste|kine|ophtalmo|veterinaire|cine', 'cabeleireiro|ortodontista|fisioterapeuta|medico|cinema',
  'parrucchiere|medico|ortodontista|fisioterapista|veterinario|cinema', 'zahnarzt|arzt|friseur|kieferorthopade|augenarzt|tierarzt|hausarzt|kino|theater',
  'perruqueria|barber|metge|metgessa|psicoleg|psicologa|clinica|veterinari|teatre|concert|partit',
);
/** «Ir al gimnasio a las 6» se apunta como «Gimnasio». */
export const OUTING = 'gimnasio|gym|clase|clases|cole|colegio|insti|instituto|piscina|playa|misa|academia|class|school|pool|beach|church|cours|ecole|piscine|plage|aula|escola|praia|ginasio|lezione|scuola|palestra|spiaggia|unterricht|schule|fitnessstudio|schwimmbad|gimnas|classe|classes|escola|institut|col·legi|piscina|platja|missa';
/** Avisar justo a la hora, no antes. */
export const ALARM = 'alarma|alarme|sveglia|despertador|reveil|despertar(?:me)?|despiertame|levantarme|levantame|alarm|wake up|get up|reveiller|me reveiller|acordar|svegliarmi|aufstehen|wecker|despertar-me|llevar-me';
/** Con comida de por medio, «a mediodía» son las 14:00. */
export const LUNCH = 'comer|comida|como|comemos|almorzar|almuerzo|lunch|dejeuner|almoco|almocar|pranzo|pranzare|mittagessen|dinar';
/** Cosas que son del calendario aunque no se diga la hora: exámenes, cumpleaños, viajes, bodas… */
export const DAY_EVENT = any(
  'examen|examenes|parcial|selectividad|ebau|cumpleanos|cumple|aniversario|boda|bautizo|comunion|viaje|vacaciones|excursion|concierto|festival|partido|torneo|graduacion|entierro|funeral|puente|festivo|fiestas|vuelo|mudanza|cita|entrevista|revision|operacion|campamento|fiesta|obra de teatro|carrera popular|recital|reunion|tutoria|clase|clases|empiezan? las? clases?|entreno|entrenamiento|quedar con|quedada|cena|comida (?:con|de|en|familiar)|barbacoa|visita|cabalgata|nochebuena|nochevieja|reyes magos',
  'exam|exams|test|birthday|anniversary|wedding|trip|holidays?|vacation|concert|festival|match|tournament|graduation|funeral|flight|appointment|interview|party|meeting|dinner|camp',
  'examen|controle|interro|anniversaire|mariage|voyage|vacances|concert|festival|match|tournoi|remise des diplomes|enterrement|vol|rendez-vous|entretien|fete|reunion|sortie scolaire|bapteme',
  'exame|teste|aniversario|casamento|viagem|ferias|concerto|festival|jogo|torneio|formatura|funeral|voo|consulta|entrevista|festa|reuniao|visita de estudo|batizado',
  'esame|verifica|compleanno|anniversario|matrimonio|viaggio|vacanze|vacanza|concerto|festival|partita|torneo|laurea|funerale|volo|appuntamento|colloquio|festa|riunione|gita|battesimo',
  '[a-z]*prufung|[a-z]*klausur|klassenarbeit|mathearbeit|schularbeit|[a-z]*geburtstag|jahrestag|hochzeit|[a-z]*reise|urlaub|[a-z]*ferien|[a-z]*konzert|festival|[a-z]*spiel|[a-z]*turnier|beerdigung|flug|[a-z]*termin|vorstellungsgesprach|[a-z]*party|[a-z]*feier|[a-z]*treffen|ausflug|taufe|besprechung|abendessen mit|mittagessen mit',
  'examens|aniversari|casament|bateig|comunio|viatge|vacances|excursio|concert|partit|torneig|graduacio|enterrament|pont|vol|mudanca|revisio|operacio|colonies|festa|reunio|classe|classes|entrenament|sopar|dinar (?:amb|de|d\'|a|familiar)|visita|cavalcada|nit de nadal|cap d\'any|castanyada|calcotada|correfoc',
);
/** Algo que pasa, no algo que haces: «me quitan los brackets», «llega el paquete», «no hay cole». */
export const HAPPENS = /^(?:(?:me|nos|te|le|les) [a-zñ]+n|vienen?|llegan?|empiezan?|acaban?|terminan?|abren?|cierran?|salen?|juegan?|estrenan?|cumplen?|no hay|no tengo|no tenemos|es fiesta|hacen?)(?= |$)/;
/** Cada año el mismo día. */
export const YEARLY = 'cumpleanos|cumple|aniversario|birthday|anniversary|anniversaire|compleanno|[a-z]*geburtstag|jahrestag|aniversari';
/** Citas que se repiten («clase de inglés los miércoles a las 5»): van al calendario, no a rutinas. */
export const CLASS_EVENT = 'clase|clases|reunion|entreno|entrenamiento|extraescolar|academia|tutoria|ensayo|catequesis|terapia|psicologo|logopeda|partido|lesson|class|classes|meeting|training|practice|rehearsal|therapy|cours|entrainement|repetition|aula|aulas|treino|ensaio|reuniao|lezione|allenamento|prove|riunione|unterricht|kurs|besprechung|probe|classe|classes|reunio|entrenament|assaig|catequesi|psicoleg|psicologa|partit';

/** Si lo dicho acaba en una de estas, la frase está a medias: se espera un poco más antes de dar por terminado. */
export const HANGING = new Set((
  'a al el la los las un una unos unas de del en con para por que y e o u mi mis tu su sus sobre desde hasta entre como si porque tengo tengo-que voy quiero necesito '
  + 'at to the an my with for and or of in on because that i '
  + 'le les du des au aux et ou dans avec pour sur mon ma mes je '
  + 'os as um uma do da no na em com e meu minha '
  + 'il lo gli i di da con per tra mio mia ho '
  + 'els amb per dels als pel tinc haig vull necessito '
  + 'der die das den dem ein eine einen und oder mit fur zu um am im von ich mein meine'
).split(/\s+/));
