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
  'a ver si', 'a ver', 'pues', 'bueno', 'venga', 'en plan', 'o sea', 'osea', 'nada', 'eh+', 'em+', 'mm+', 'ah', 'es que', 'resulta que', 'entonces', 'tio', 'tia', 'bro', 'hermano',
  'por favor', 'porfa', 'porfavor', 'porfi', 'cuando puedas', 'si puedes', 'de acuerdo', 'y', 'que', 'no se', 'la verdad(?: es que)?', 'creo que', 'luego', 'mas tarde', 'ademas', 'tambien',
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
);
/** Órdenes: «apúntame», «ponme», «recuérdame»… «Pon la lavadora» no es una orden para Rit: es la tarea. */
export const ORDER = any(
  '(?:apunta|anota|anade|agrega|agenda|registra|programa|crea)(?:me|nos)?(?:lo|la|los|las)?',
  '(?:apuntar|anotar|anadir|agendar)(?= (?:que|una?|:)\\b)',
  '(?:pon|mete|guarda)(?:me|nos)(?:lo|la|los|las)?', '(?:pon|mete|guarda)(?! (?:el|la|los|las|mi|mis|tu)\\b)',
  `haz(?:me)?(?= (?:un|una|otro|otra) (?:nuev[oa] )?(?:${THING})\\b)`,
);
/** Recordar: «recuérdame…», «avísame de…», «que no se me olvide…». Si va con hora, el aviso es a esa hora. */
export const REMIND = any(
  'recuerda(?:me|nos)?(?:lo|la)?', 'acuerda(?:te|me)', 'avisa(?:me|nos)(?:lo)?', 'recordar(?:me)?', 'acordar(?:me|se)?(?= de)', 'que me acuerde(?= de)', 'me acuerde(?= de)',
  'no se me puede olvidar', '(?:que )?no se me olvide', 'no te olvides', 'no olvides', 'no me puedo olvidar', 'no olvidar(?:me)?', 'no olvidarse',
  'me tengo que acordar', 'tengo que acordarme', 'tengo que recordar',
);

/** «Una tarea», «un evento nuevo»… solo si detrás viene lo que es («que sea…», «de comprar…», «para…»). */
const LINK = '(?=$|[ ,:]*(?:$|:|,| (?:que|para|llamad[ao]|titulad[ao]|con el (?:titulo|nombre)|en (?:el|mi) (?:calendario|agenda)|a (?:las|mis) tareas)\\b| de [a-zñ]+(?:ar|er|ir)(?:me|lo|la|le|los|las|les|se)?\\b))';
const one = (w) => `(?:(?:una?|otr[oa]|el|la|est[ea]) )?(?:nuev[oa] )?(?:${w})(?: nuev[oa]| mas| pendiente)?${LINK}`;
export const A_TASK = any('(?:dos|tres|cuatro|cinco|varias|unas|estas|\\d) (?:tareas|cosas|cositas)(?: mas)?', one('tarea|recordatorio|pendiente|cosa|rutina|cosita'), '(?:una?|otr[oa]) (?:tarea|recordatorio)(?= [a-zñ]+(?:ar|er|ir)\\b)', 'nuev[oa] (?:tarea|recordatorio|pendiente|rutina)(?! de)');
export const AN_EVENT = any('(?:dos|tres|cuatro|varios|unos|estos|\\d) (?:eventos|planes)', one('evento|plan|cita en el calendario'), '(?:un |otro )?(?:nuevo )?evento(?! de)');
export const TO_TASKS = '(?:en|a) (?:la |las |mi |mis )?(?:lista de tareas|lista de cosas|tareas|pendientes|to do)';
export const TO_CALENDAR = '(?:en|a|al) (?:el |la |mi )?(?:google calendar|calendario(?: de google)?|agenda)';
/** «…a la lista de la compra leche» → comprar leche. */
export const SHOPPING = '(?:en|a) (?:la|mi) lista de la compra';
/** «…que sea…», «…que se llame…», «…de…». */
export const NAMED = any('que (?:es|sea|sera|seria|diga|dice|ponga|pone|se llame|se llama|consiste en|consista en|trata de|va de|es de|sea de)', 'llamad[ao]', 'titulad[ao]', 'con (?:el )?(?:titulo|nombre)(?: de)?');

/** Relleno al terminar: «…y eso», «…¿sabes?», «…más o menos». */
export const TAIL = any('por favor', 'porfa', 'porfi', 'gracias', 'vale', 'sabes(?: lo que digo)?', 'me explico', 'me entiendes', 'y ya(?: esta)?', 'y eso', 'y tal', 'y cosas asi', 'y todo eso', 'o algo(?: asi)?', 'o asi', 'o por ahi', 'o lo que sea', 'mas o menos', 'y listo', 'y nada mas', 'nada mas', 'eso es todo', 'y punto', 'en plan', 'eh', 'no', 'si', 'creo', 'tal', 'y');
/** Relleno en medio de la frase. */
export const NOISE = /(?:^|(?<=[\s,]))[¿¡]?(?:por favor|porfa|o sea|osea|sabes|en plan|eh+|em+|mm+|y tal|tal que asi|me explico|digamos|literalmente|tipo que)(?=$|[\s,.?!])[,?]?/gi;

/* ---------- De lo dicho al título ---------- */

/** Obligaciones y ganas: «tengo que», «me gustaría»… Lo importante es lo que viene después. */
export const LEADS = any(
  'tendria que', 'tendre que', 'tengo que', 'tenemos que', 'tienes que', 'tiene que', 'hay que', 'habria que', 'habra que', 'he de', 'hemos de', 'debo', 'debemos', 'deberia', 'tocaria', 'me tocaria',
  'me gustaria', 'quisiera', 'querria', 'voy a', 'vamos a', 'pienso', 'he pensado en', 'tengo pensado', 'intentar', 'intenta', 'a ver si puedo',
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
  [/^(?:salgo|salimos)(?= |$)/, 'Salir'], [/^(?:recojo|recogemos)(?= |$)/, 'Recoger'], [/^(?:llevo|llevamos)(?= |$)/, 'Llevar'],
  [/^(?:me voy|nos vamos|voy|vamos|ire|iremos|vaya)(?= |$)/, 'Ir'], [/^(?:despiertame|desperta(?:rme|dme))(?= |$)/, 'Despertarme'], [/^levantame(?= |$)/, 'Levantarme'],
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
  'weil', 'damit', 'sonst', 'aber', 'denn', 'und dann',
];
export const BRANDS = ['vinted', 'wallapop', 'amazon', 'correos', 'mercadona', 'ikea', 'zara', 'netflix', 'spotify', 'google', 'apple', 'iphone', 'whatsapp', 'instagram', 'tiktok', 'youtube', 'lidl', 'carrefour', 'decathlon', 'primark', 'shein', 'aliexpress', 'seur', 'mrw', 'gls', 'dhl', 'ups', 'renfe', 'navidad', 'ritmo', 'discord', 'zoom', 'alcampo', 'aldi', 'fnac', 'bizum', 'paypal', 'gmail', 'classroom', 'nochebuena', 'nochevieja'];

/** Artículos y «ir a» de cada idioma: sobran al principio de un título («la peluquería» → «Peluquería»). */
export const LANG = {
  es: { art: 'el|la|los|las|un|una|unos|unas', go: '(?:ir|irme|pasar|pasarme|acudir|asistir) (?:al|a la|a los|a las|a un|a una)', inf: /^(?!(?:bar|mar|par|lugar|mujer|taller|alquiler|hogar|collar|escolar|familiar|super|poster|lider|hamster|trailer|cualquier|ayer|azar|altar|titular|popular|militar|particular|placer|alfiler|cancer|laser|elixir)$)(?:[a-zñ]+(?:ar|er|ir)|ir)(?:le|la|lo|les|las|los|me|te|se|nos|melo|selo)?$/, at: 'en', atArt: 'el|la|los|las', home: 'casa' },
  en: { art: 'the|a|an|my', go: 'go to (?:the |a |my )?', inf: /^(?:buy|call|send|clean|do|study|finish|pay|pick|take|bring|write|read|wash|cook|prepare|return|book|ask|email|text|check|fix|water|feed|walk|practi[cs]e|review|submit|order|get|make|tidy|print|find|look|learn|tell|give|put|throw|iron|charge|update|cancel|renew|sign|start|work|go)$/, at: 'at', atArt: 'the', home: "[\\p{L}]+'s (?:place|house|home|flat)" },
  fr: { art: "le|la|les|un|une|mon|ma|mes", go: '(?:aller|passer) (?:au|a la|aux|chez le|chez la|chez l\')', inf: /^(?!(?:diner|gouter|anniversaire|theatre|concours|foire|mer|soir)$)[a-z]{2,}(?:er|ir|oir|re)$/, at: 'chez|au|a la|dans', atArt: 'le|la|les', home: '$^' },
  pt: { art: 'o|os|as|um|uma|meu|minha', go: 'ir (?:ao|a|aos|as)', inf: /^(?!(?:jantar|bar|lugar|mar)$)[a-z]{2,}(?:ar|er|ir|or)(?:-?(?:me|lhe|lo|la|se))?$/, at: 'no|na|em', atArt: 'o|a|os|as', home: 'casa' },
  it: { art: 'il|lo|la|i|gli|le|un|uno|una|mio|mia', go: 'andare (?:al|alla|dal|dalla|dallo|ai|alle)', inf: /^(?!(?:mare|cellulare)$)[a-z]{2,}(?:are|ere|ire|rre|ar|er|ir)(?:gli|le|lo|la|mi|si|ci)?$/, at: 'al|alla|da|dal|in|a', atArt: 'il|la|lo', home: 'casa' },
  de: { art: 'der|die|das|den|dem|ein|eine|einen|einem|mein|meine|meinen', go: '(?:zum|zur) (?=.* gehen$)', inf: null, at: 'im|in der|beim|bei', atArt: 'der|die|das|dem', home: '$^' },
};
/** Sin el sitio no se entienden: «Reserva en el Goiko». */
export const NEEDS_PLACE = /^(?:reserva|mesa|table|reservation|booking|tisch|tavolo|prenotazione|visita|visite|besuch|visit)$/;
/** Lo que viene detrás de «en» y no es un sitio: «en inglés», «en coche», «en serio»… */
export const NOT_PLACE = /^(?:su|sus|ingles|frances|espanol|aleman|italiano|catalan|euskera|gallego|serio|punto|coche|bici|bicicleta|metro|bus|autobus|tren|avion|moto|taxi|patinete|linea|persona|grupo|pareja|familia|directo|concreto|general|total|parte|cuanto|seguida|orden|silencio|blanco|limpio|papel|efectivo|mente|vez|caso|principio|teoria|plan|marcha|contra|comun|all|once|least|work on)\b/;

/* ---------- Pistas para acertar con la hora y con el sitio donde va ---------- */

/** De noche: «cena a las 9» son las 21:00. */
export const EVENING = any(
  'cena|cenar|ceno|cenamos|cine|peli|pelicula|fiesta|copas|cubatas|discoteca|disco|botellon|concierto|nochevieja|nochebuena|karaoke|ver (?:el |un )?partido|partido (?:del?|de la) (?:real )?(?:madrid|barca|barcelona|atleti|atletico|betis|sevilla|valencia|athletic|champions|seleccion|espana|copa)|clasico|cerveza|cervezas|canas|cotillon',
  'dinner|movie|movies|cinema|party|drinks|concert|club|gig|pub',
  'diner|film|fete|soiree|boite|reveillon|cine', 'jantar|filme|festa|concerto|discoteca|passagem de ano',
  'cena|film|festa|concerto|discoteca|capodanno', 'abendessen|kino|film|party|feier|konzert|silvester|kneipe',
);
/** De mañana: «despertarme a las 7» son las 07:00. */
export const MORNING = any(
  'despertar(?:me|nos|se|le|la|lo)?|despiert[ao](?:me)?|alarma|levantar(?:me|nos|se)?|levanto|madrugar|desayun(?:o|ar|amos)|cole|colegio|insti|instituto|vuelo|avion|aeropuerto|autobus|autocar|ruta|misa|analisis|extraccion|entro a trabajar|trabajar|currar|turno',
  'wake|get up|breakfast|school|flight|plane|airport|bus|shift|work', 'reveil|lever|reveiller|petit dejeuner|ecole|lycee|college|vol|avion|aeroport|travail|travailler',
  'acordar|levantar|pequeno-almoco|escola|voo|aviao|aeroporto|autocarro|trabalho|trabalhar', 'sveglia|svegliarmi|alzarmi|colazione|scuola|volo|aereo|aeroporto|lavoro|lavorare',
  'aufstehen|aufwachen|wecken|wecker|fruhstuck|schule|flug|flughafen|arbeit|arbeiten|bus',
);
/** De día seguro: el dentista «a las 9» no son las 21:00. */
export const OFFICE = any(
  'peluqueria|barberia|dentista|medico|medica|doctor|doctora|pediatra|ortodoncista|oculista|fisio|fisioterapeuta|hospital|clinica|banco|ayuntamiento|dni|examen|examenes|clase|clases|cole|reunion|tutoria|cita|correos|misa|revision|entrevista|notario|gestoria|taller|itv|veterinario|excursion|analisis|juicio|oficina|biblioteca|partido|psicologo|examen',
  'dentist|doctor|haircut|hairdresser|barber|exam|class|lesson|meeting|appointment|bank|office|interview|hospital|clinic|vet', 'dentiste|medecin|docteur|coiffeur|examen|cours|reunion|rendez-vous|banque|entretien|hopital',
  'dentista|medico|cabeleireiro|exame|aula|reuniao|consulta|banco|entrevista|hospital', 'dentista|medico|dottore|parrucchiere|esame|lezione|riunione|appuntamento|banca|colloquio|ospedale',
  'zahnarzt|arzt|friseur|prufung|unterricht|besprechung|termin|bank|krankenhaus|vorstellungsgesprach',
);
/** Puede ser temprano: «el tren a las 7» lo mismo es por la mañana que por la tarde. */
export const MAYBE_EARLY = 'gimnasio|gym|tren|ave|correr|salida|salimos|excursion|viaje|medico|analitica|train|run|running|trip|treno|comboio|zug|laufen|courir|correre';
/** Quedar, cenar, comer con alguien: aunque sean verbos, son citas. */
export const MEET = 'quedar|cenar|merendar|almorzar|quedada|meet|rencontrer|voir|encontrar|jantar|incontrare|incontrarmi|treffen';
/** Sitios a los que se va con cita o con hora: «ir al médico» va al calendario; «ir al banco» es una tarea. */
export const VISIT = 'peluqueria|barberia|dentista|medico|medica|doctor|doctora|pediatra|ortodoncista|oculista|fisio|fisioterapeuta|psicologo|hospital|cine|teatro|concierto|partido|veterinario|dentist|doctor|hairdresser|cinema|coiffeur|medecin|cabeleireiro|parrucchiere|zahnarzt|arzt|friseur|kino';
/** «Ir al gimnasio a las 6» se apunta como «Gimnasio». */
export const OUTING = 'gimnasio|gym|clase|clases|cole|colegio|insti|instituto|piscina|playa|misa|academia|class|school|pool|beach|church|cours|ecole|piscine|plage|aula|escola|praia|ginasio|lezione|scuola|palestra|spiaggia|unterricht|schule|fitnessstudio|schwimmbad';
/** Avisar justo a la hora, no antes. */
export const ALARM = 'alarma|despertar(?:me)?|despiertame|levantarme|levantame|alarm|wake me up|wecker';
/** Con comida de por medio, «a mediodía» son las 14:00. */
export const LUNCH = 'comer|comida|como|comemos|almorzar|almuerzo|lunch|dejeuner|almoco|almocar|pranzo|pranzare|mittagessen';
/** Cosas que son del calendario aunque no se diga la hora: exámenes, cumpleaños, viajes, bodas… */
export const DAY_EVENT = any(
  'examen|examenes|parcial|selectividad|ebau|cumpleanos|cumple|aniversario|boda|bautizo|comunion|viaje|vacaciones|excursion|concierto|festival|partido|torneo|graduacion|entierro|funeral|puente|festivo|fiestas|vuelo|mudanza|cita|entrevista|revision|operacion|campamento|fiesta|obra de teatro|carrera popular|recital|reunion|tutoria|clase|clases|empiezan? las? clases?|entreno|entrenamiento|quedar con|quedada|cena|comida (?:con|de|en|familiar)|barbacoa|visita|cabalgata|nochebuena|nochevieja|reyes magos',
  'exam|exams|test|birthday|anniversary|wedding|trip|holidays?|vacation|concert|festival|match|tournament|graduation|funeral|flight|appointment|interview|party|meeting|dinner|camp',
  'examen|controle|anniversaire|mariage|voyage|vacances|concert|festival|match|tournoi|remise des diplomes|enterrement|vol|rendez-vous|entretien|fete|reunion|sortie scolaire|bapteme',
  'exame|teste|aniversario|casamento|viagem|ferias|concerto|festival|jogo|torneio|formatura|funeral|voo|consulta|entrevista|festa|reuniao|visita de estudo|batizado',
  'esame|verifica|compleanno|anniversario|matrimonio|viaggio|vacanze|vacanza|concerto|festival|partita|torneo|laurea|funerale|volo|appuntamento|colloquio|festa|riunione|gita|battesimo',
  'prufung|klausur|klassenarbeit|geburtstag|jahrestag|hochzeit|reise|urlaub|ferien|konzert|festival|spiel|turnier|abschlussfeier|beerdigung|flug|termin|vorstellungsgesprach|party|feier|treffen|ausflug|taufe|besprechung',
);
/** Cada año el mismo día. */
export const YEARLY = 'cumpleanos|cumple|aniversario|birthday|anniversary|anniversaire|compleanno|geburtstag|jahrestag';
/** Citas que se repiten («clase de inglés los miércoles a las 5»): van al calendario, no a rutinas. */
export const CLASS_EVENT = 'clase|clases|reunion|entreno|entrenamiento|extraescolar|academia|tutoria|ensayo|catequesis|terapia|psicologo|logopeda|partido|lesson|class|classes|meeting|training|practice|rehearsal|therapy|cours|entrainement|repetition|aula|aulas|treino|ensaio|reuniao|lezione|allenamento|prove|riunione|unterricht|kurs|besprechung|probe';

/** Si lo dicho acaba en una de estas, la frase está a medias: se espera un poco más antes de dar por terminado. */
export const HANGING = new Set((
  'a al el la los las un una unos unas de del en con para por que y e o u mi mis tu su sus sobre desde hasta entre como si porque tengo tengo-que voy quiero necesito '
  + 'at to the an my with for and or of in on because that i '
  + 'le les du des au aux et ou dans avec pour sur mon ma mes je '
  + 'os as um uma do da no na em com e meu minha '
  + 'il lo gli i di da con per tra mio mia ho '
  + 'der die das den dem ein eine einen und oder mit fur zu um am im von ich mein meine'
).split(/\s+/));
