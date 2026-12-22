// Dictado en otros idiomas. El lector de frases de Ritmo (nlp.js) entiende español; aquí se pasan a español
// solo las palabras de fecha, hora y repetición («tomorrow at 5» → «mañana a las 5»). El resto de la frase
// (lo que hay que hacer) se queda tal cual, en tu idioma, y acaba siendo el título.

const L = '\\p{L}';
const W = (src) => new RegExp(`(?<![${L}\\d])(?:${src})(?:(?<![${L}])|(?![${L}]))`, 'giu'); // palabras enteras

const DAYS_ES = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Lo que cada idioma dice igual pero con otras palabras: «en 20 minutos», «una hora antes»… → español.
// NUM es un número (en cifra o en palabra). u.one: «an», «une»…, que también cuentan como 1.
function units(u) {
  const n = `(NUM|${u.one})${u.gap || ' '}`, end = `(?=\\s*(?:$|[,.;]|(?:${u.and})(?![\\p{L}])))`;
  return [
    [`(?:${u.half}) (?:${u.before})${end}`, 'media hora antes'], [`${n}(?:${u.min}) (?:${u.before})${end}`, '$1 minutos antes'],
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
const TASK = 'apunta una tarea que es', CAL = 'apunta en el calendario';
const LANGS = {
  en: {
    days: ['mondays?', 'tuesdays?', 'wednesdays?', 'thursdays?', 'fridays?', 'saturdays?', 'sundays?'],
    months: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
    nums: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
    and: 'and', no: 'no',
    rules: [
      ['(?:can|could|would|will) you (?:please )?(?=add|create|put|schedule|remind|set|make|note|write|wake)', ''], ['please', ''],
      ['(?:add|create|make|set|write down|note)(?: me)? (?:an? |the )?(?:new )?(?:task|reminder|to-?do)(?: called| named| that says)?', TASK], ['new (?:task|reminder)', TASK],
      ['(?:add|put|schedule|note)(?: this| it)? (?:to|in|on) (?:my |the )?(?:calendar|agenda)', CAL], ['(?:to|in|on) (?:my |the )?(?:calendar|agenda)', 'en el calendario'],
      ['(?:to|on) (?:my |the )?(?:shopping|grocery) list', 'en la lista de la compra'], ['(?:to|on) (?:my |the )?(?:to-?do list|task list|tasks)', 'a mis tareas'],
      ["(?:remind|notify|alert) me (?=(?:NUM|an?|half|the (?:day|night))\\b)", 'avisame '],
      ['remind me (?:to|that|about)', 'recuerdame que'], ['remind me', 'recuerdame'], ["(?:don'?t|do not) (?:let me )?forget (?:to|about)?", 'recuerdame que '],
      ['wake me(?: up)?', 'wake up'],
      ["i(?:'m| am) going to (?=the |an? |my )", 'go to '], ["i(?:'m| am) meeting(?: up)?(?: with)?", 'meet'], ["i(?:'m| am) having (?:an? )?", ''], ["i(?:'m| am) seeing", 'see'],
      ["i(?:'ve| have)? (?:got|have|need) to|i must|i should|i(?:'m| am) going to|i gotta|i(?:'m| am) supposed to", 'tengo que'], ['i want to|i(?:\'d| would) like to', 'quiero'],
      ["i(?:'ve| have) got an?|i have an?|there(?:'s| is) an?|we have an?", 'tengo '], ["i(?:'ve| have) got|i have|there(?:'s| is)|we have", 'tengo '],
      ['add|schedule|put|note down|create an event(?: for)?|(?:create |add )?(?:an? )?new event(?: for)?', 'apunta'],
      ...units({ one: 'an?', and: 'and', half: 'half an hour', more: '(?:an|one) hour and a half', min: 'min(?:ute)?s?', hour: 'hours?', day: 'days?', week: 'weeks?', month: 'months?', before: 'before(?:hand)?|in advance|earlier', eve: 'the day before', night: 'the night before', in: 'in' }),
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
      ["(?:ajoute|ajouter|cr[ée]e|cr[ée]er|note|noter|mets)(?:[- ]moi)? (?:une |la )?(?:nouvelle )?t[âa]che(?: qui s'appelle| nomm[ée]e)?", TASK], ['nouvelle t[âa]che|nouveau rappel', TASK],
      ['(?:ajoute|mets|note)(?:[- ]moi)? (?:au|dans le|dans mon|[àa] mon|sur le|sur mon) (?:calendrier|agenda)', CAL], ['(?:au|dans le|dans mon|[àa] mon|sur le|sur mon) (?:calendrier|agenda)', 'en el calendario'],
      ['(?:[àa]|sur|dans) (?:la|ma) liste (?:de|des) courses', 'en la lista de la compra'], ['(?:[àa]|dans) (?:mes t[âa]ches|ma liste de t[âa]ches)', 'a mis tareas'],
      ["(?:pr[ée]viens|avertis|rappelle|alerte)[- ]moi (?=(?:NUM|une?|le jour|la veille)\\b)", 'avisame '],
      ['rappelle[- ]moi (?:de|que)', 'recuerdame que'], ["rappelle[- ]moi d'", 'recuerdame que '], ['(?:rappelle|pr[ée]viens)[- ]moi', 'recuerdame'], ["n'oublie pas de|ne pas oublier de", 'recuerdame que'], ["n'oublie pas d'|ne pas oublier d'", 'recuerdame que '],
      ['r[ée]veille[- ]moi', 'me réveiller'],
      ["je vais (?=au |[àa] la |aux |chez )", 'aller '], ["je (?:vois|retrouve)", 'voir'], ["on se voit avec|je me vois avec", 'voir'], ["je d[îi]ne", 'dîner'], ["je d[ée]jeune", 'déjeuner'],
      ["je dois|il faut que je|il faut|j'ai besoin de|je vais", 'tengo que'], ["j'ai besoin d'", 'tengo que '], ['je veux|je voudrais', 'quiero'], ["(?:j'ai|on a|nous avons) (?:une? |le |la |les |l')?", 'tengo '], ["il y a (?:une? |le |la |les |l')?", 'tengo '],
      ['ajoute|note|nouvel [ée]v[ée]nement', 'apunta'],
      ...units({ one: 'une?', and: 'et', half: 'une demi-heure|une demi heure', more: 'une heure et demie', min: 'minutes?|min', hour: 'heures?', day: 'jours?', week: 'semaines?', month: 'mois', before: "avant|[àa] l'avance", eve: 'la veille|le jour avant|le jour d\'avant', night: 'la veille au soir', in: 'dans|d\'ici' }),
      ['apr[eè]s[- ]demain', 'pasado manana'], ['demain [àa] la premi[eè]re heure', 'manana a primera hora'], ['demain matin', 'manana por la manana'], ['demain apr[eè]s[- ]midi', 'manana por la tarde'], ['demain soir', 'manana por la noche'],
      ['demain', 'manana'], ["aujourd'?hui", 'hoy'], ['ce soir', 'esta noche'], ['ce matin', 'esta manana'], ['cet apr[eè]s[- ]midi', 'esta tarde'],
      ["apr[eè]s (?:les cours|l'[ée]cole|le lyc[ée]e|le coll[eè]ge|le travail|le boulot)", 'despues de clase'], ['apr[eè]s (?:manger|le d[ée]jeuner)', 'despues de comer'], ['apr[eè]s (?:d[îi]ner|le d[îi]ner)', 'despues de cenar'], ['avant (?:le )?d[îi]ner', 'antes de cenar'],
      ['tous les jours|chaque jour', 'cada dia'], ['tous les matins|chaque matin', 'cada manana'], ['tous les apr[eè]s[- ]midi', 'cada tarde'], ['tous les soirs|chaque soir|toutes les nuits', 'cada noche'], ['toutes les semaines|chaque semaine', 'cada semana'],
      ['le (\\d{1,2}|1er) (?:de chaque mois|du mois tous les mois)', 'el dia $1 de cada mes'], ['tous les mois|chaque mois', 'cada mes'], ['tous les ans|chaque ann[ée]e', 'cada ano'], ['tous les (NUM) jours', 'cada $1 dias'], ['toutes les (NUM) semaines', 'cada $1 semanas'],
      ['(?:le|du) matin', 'por la manana'], ["(?:l'|de l')apr[eè]s[- ]midi", 'por la tarde'], ['(?:le|du) soir', 'por la noche'], ['[àa] midi|midi', 'a mediodia'], ['[àa] minuit', 'a medianoche'],
      ['en semaine|du lundi au vendredi|les jours de semaine', 'entre semana'], ['tous les week-?ends|les week-?ends', 'los fines de semana'],
      ['ce week-?end|le week-?end', 'este fin de semana'], ['la semaine prochaine|semaine prochaine', 'la semana que viene'], ['le mois prochain', 'el mes que viene'],
      ['pour (?=(?:le )?(?:DAY))', 'para '],
      ['les (?:DAY)(?:(?:,| et) (?:les )?(?:DAY))*', habit],
      ['(?:tous les|chaque) (DAY)', 'todos los $1'], ['(DAY) prochain', 'el $1 que viene'], ['du (DAY) au (DAY)', 'de $1 a $2'], ['ce (DAY)', 'este $1'], ['le (DAY)', 'el $1'],
      ['du (\\d{1,2}|1er) au (\\d{1,2}) (MON)', 'del $1 al $2 de $3'], ['du (\\d{1,2}|1er) (MON) au (\\d{1,2}|1er) (MON)', 'del $1 de $2 al $3 de $4'],
      ['(?:le )?(\\d{1,2}|1er) (MON)', '$1 de $2'], ['le (\\d{1,2})(?![\\d:h])', 'el dia $1'],
      ['(NUM) ?h(?:eures?)? ?(\\d{2})', 'las $1:$2'], ['(NUM) ?(?:h|heures?)(?![\\p{L}])', 'las $1'],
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
      ['(?:adiciona|adicionar|cria|criar|anota|anotar|p[õo]e)(?:-me)? (?:uma |a )?(?:nova )?tarefa(?: chamada| que diga)?', TASK], ['nova tarefa|novo lembrete', TASK],
      ['(?:adiciona|p[õo]e|anota|marca)(?:-me)? (?:ao|no) (?:meu )?(?:calend[áa]rio|agenda)|(?:adiciona|p[õo]e|anota|marca)(?:-me)? (?:[àa]|na) (?:minha )?agenda', CAL], ['(?:ao|no) (?:meu )?calend[áa]rio|(?:[àa]|na) (?:minha )?agenda', 'en el calendario'],
      ['(?:[àa]|na) (?:minha )?lista (?:de|das|da) compras?', 'en la lista de la compra'], ['(?:[àa]s|nas) (?:minhas )?tarefas', 'a mis tareas'],
      ['(?:avisa|lembra|lembre|avise)[- ]me (?=(?:NUM|meia|no dia|na noite)\\b)', 'avisame '],
      ['lembra[- ]me (?:de|que)|lembre[- ]me (?:de|que)|me lembra (?:de|que)', 'recuerdame que'], ['(?:lembra|lembre|avisa)[- ]me', 'recuerdame'], ['n[ãa]o te esque[çc]as de|n[ãa]o esque[çc]a de|n[ãa]o esquecer de|n[ãa]o esquecer', 'recuerdame que'],
      ['acorda[- ]me', 'acordar'],
      ['vou (?=ao |[àa] |aos |[àa]s (?!\\d))', 'ir '], ['combinei(?: encontro)? com|marquei com|vou encontrar-me com|encontro-me com', 'encontro com'], ['janto com', 'jantar com'], ['almo[çc]o com', 'almoço com'],
      ['tenho (?:de|que)(?= )|preciso de|preciso|vou', 'tengo que'], ['quero|gostava de|queria', 'quiero'], ['tenho uma?', 'tengo '], ['tenho|h[áa] (?=uma? )|temos', 'tengo '],
      ['adiciona|anota|marca|agenda|novo evento', 'apunta'],
      ...units({ one: 'uma?', and: 'e', half: 'meia hora', more: 'uma hora e meia|hora e meia', min: 'minutos?|min', hour: 'horas?', day: 'dias?', week: 'semanas?', month: 'm[êe]s|meses', before: 'antes|de anteced[êe]ncia', eve: 'no dia antes|no dia anterior|na v[ée]spera', night: 'na noite antes|na noite anterior', in: 'daqui a|em|dentro de' }),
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
      ['(NUM) ?h ?(\\d{2})', 'las $1:$2'], ['(?<!(?:en|durante|cada) )(NUM) ?(?:h|horas)(?![\\p{L}]| antes)', 'las $1'],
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
      ["(?:aggiungi|aggiungere|crea|creare|segna|metti)(?:mi)? (?:una? |un'|la |l')?(?:nuova )?(?:attivit[àa]|cosa da fare|promemoria)(?: chiamat[ao])?", TASK], ['nuova attivit[àa]|nuovo promemoria', TASK],
      ['(?:aggiungi|metti|segna|inserisci)(?:mi)? (?:al|nel|sul) (?:mio )?calendario|(?:aggiungi|metti|segna|inserisci)(?:mi)? (?:in|nell\')agenda', CAL], ["(?:al|nel|sul) (?:mio )?calendario|in agenda", 'en el calendario'],
      ['(?:alla|nella) (?:mia )?lista della spesa', 'en la lista de la compra'], ['(?:alle|nelle) (?:mie )?attivit[àa]', 'a mis tareas'],
      ["(?:avvisami|ricordamelo|avvertimi|ricordami) (?=(?:NUM|un'|mezz'|il giorno|la sera)\\b|un'|mezz')", 'avisame '],
      ['ricordami (?:di|che)', 'recuerdame que'], ["ricordami d'", 'recuerdame que '], ['ricordami|avvisami', 'recuerdame'], ['non dimenticare di|non farmi dimenticare di|non dimenticarti di', 'recuerdame que'],
      ['svegliami', 'svegliarmi'],
      ["vado (?=al |alla |all'|dal |dalla |allo |ai )", 'andare '], ['mi vedo con|ci vediamo con|incontro', 'incontrare'], ['ceno con', 'cena con'], ['pranzo con', 'pranzo con'],
      ['devo|ho bisogno di|bisogna|vado a', 'tengo que'], ['voglio|vorrei', 'quiero'], ["ho (?:una?|un'|il|lo|la|l'|i|gli|le)(?![\\p{L}])", 'tengo '], ["c'[èe] (?:una?|un'|il|lo|la|l')?|abbiamo", 'tengo '], ['ho (?=\\p{L}+ (?:DAY|il|alle|domani|oggi))', 'tengo '],
      ['aggiungi|segna|metti|nuovo evento|inserisci', 'apunta'],
      ...units({ one: "un'|una?", gap: ' ?', and: 'e', half: "mezz'ora|mezzora", more: "un'ora e mezza", min: 'minut[oi]|min', hour: 'or[ae]', day: 'giorn[oi]', week: 'settiman[ae]', month: 'mes[ei]', before: 'prima|in anticipo', eve: 'il giorno prima', night: 'la sera prima', in: 'tra|fra' }),
      ['dopodomani', 'pasado manana'], ['domani mattina', 'manana por la manana'], ['domani pomeriggio', 'manana por la tarde'], ['domani sera', 'manana por la noche'],
      ['domani', 'manana'], ['stasera|questa sera', 'esta noche'], ['stamattina|stamani|questa mattina', 'esta manana'], ['oggi pomeriggio|questo pomeriggio', 'esta tarde'], ['oggi', 'hoy'],
      ['dopo (?:la )?(?:scuola|lezione|il lavoro)|dopo il lavoro', 'despues de clase'], ['dopo (?:il )?pranzo', 'despues de comer'], ['dopo (?:la )?cena', 'despues de cenar'], ['prima di cena', 'antes de cenar'],
      ['ogni giorno|tutti i giorni', 'cada dia'], ['ogni mattina|tutte le mattine', 'cada manana'], ['ogni pomeriggio', 'cada tarde'], ['ogni sera|ogni notte|tutte le sere', 'cada noche'], ['ogni settimana|settimanalmente', 'cada semana'],
      ['il (\\d{1,2}) di ogni mese', 'el dia $1 de cada mes'], ['ogni mese|mensilmente', 'cada mes'], ['ogni anno', 'cada ano'], ['ogni (NUM) giorni', 'cada $1 dias'],
      ['di mattina|la mattina|del mattino', 'por la manana'], ['di pomeriggio|il pomeriggio|del pomeriggio', 'por la tarde'], ['di sera|la sera|di notte|della sera', 'por la noche'], ['a mezzogiorno|mezzogiorno', 'a mediodia'], ['a mezzanotte', 'a medianoche'],
      ['nei giorni feriali|dal luned[iì] al venerd[iì]|durante la settimana', 'entre semana'], ['ogni fine settimana|ogni weekend|nei fine settimana', 'los fines de semana'],
      ['questo fine settimana|nel fine settimana|nel weekend|questo weekend', 'este fin de semana'], ['la prossima settimana|settimana prossima', 'la semana que viene'], ['il mese prossimo|il prossimo mese', 'el mes que viene'],
      ['(?:per|entro) (?=(?:il |la )?(?:DAY))', 'para '],
      ['il (?:DAY)(?:(?:,| e) (?:il |la )?(?:DAY))+', habit], ['di (?:DAY)(?:(?:,| e) (?:di )?(?:DAY))*', habit], ['(?:ogni|tutti i|tutte le) (DAY)', 'todos los $1'], ['(DAY) prossim[oa]|il prossimo (DAY)|la prossima (DAY)', 'el $1$2$3 que viene'], ['(?:da|dal) (DAY) a (DAY)|dal (DAY) al (DAY)', 'de $1$3 a $2$4'], ['(?:il|la) (DAY)', 'el $1'],
      ["dal(?:l')? ?(\\d{1,2}) al(?:l')? ?(\\d{1,2}) (MON)", 'del $1 al $2 de $3'], ["dal(?:l')? ?(\\d{1,2}) (MON) al(?:l')? ?(\\d{1,2}) (MON)", 'del $1 de $2 al $3 de $4'],
      ["(?:il |l')?(\\d{1,2}) (MON)", '$1 de $2'], ["(?:il |l')(\\d{1,2})(?![\\d:.])", 'el dia $1'],
      ['e mezza|e mezzo', 'y media'], ['e un quarto', 'y cuarto'], ['meno un quarto', 'menos cuarto'],
      ['prima delle (NUM)', 'antes de las $1'],
      ['dalle (NUM(?:[:.]\\d{2})?) alle (NUM(?:[:.]\\d{2})?)', 'de $1 a $2'], ["tra le (NUM(?:[:.]\\d{2})?) e le (NUM(?:[:.]\\d{2})?)", 'entre las $1 y las $2'],
      ["fino alle (NUM)", 'hasta las $1'], ["alle (NUM)|all'(una)|alle ore (NUM)", 'a las $1$2$3'], ['verso le (NUM)', 'sobre las $1'],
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
      ['(?:erstelle|erstell|neue|notiere|leg)(?: mir)? (?:eine |die )?(?:neue )?(?:aufgabe|erinnerung)(?: an)?', TASK], ['neue aufgabe', TASK],
      ['(?:trage?|schreibe?|setze?)(?: mir)? (?:in den|in meinen|im) kalender(?: ein)?', CAL], ['(?:in den|in meinen|im|in meinem|zum) kalender(?: ein(?:tragen)?| hinzuf[üu]gen)?', 'en el calendario'],
      ['(?:f[üu]ge?|setze?|schreibe?|packe?) (.+?) (?:zur|auf die|auf meine) einkaufsliste(?: hinzu)?', 'apunta $1 en la lista de la compra'], ['(?:zur|auf die|auf meine) einkaufsliste(?: hinzu(?:f[üu]gen)?)?', 'en la lista de la compra'],
      ['(?:f[üu]ge?|setze?) (.+?) (?:zu meinen|zu den) aufgaben(?: hinzu)?', 'apunta $1 a mis tareas'],
      ['(?:erinnere?|benachrichtige?|warne?) mich (?=(?:NUM|einen?|eine|einer|am (?:tag|abend))\\b)', 'avisame '],
      ['erinnere? mich(?: daran)?,?(?: (?:dass|zu|an))?', 'recuerdame que'], ['(?:vergiss|nicht vergessen) ?(?:nicht)?,?(?: (?:zu|dass))?', 'recuerdame que'],
      ['weck(?:e)? mich', 'aufstehen'],
      ['(?:ich gehe|gehe ich|ich fahre|fahre ich)', ''], ['(?:ich )?treffe (?:ich )?(?:mich )?(?:mit )?', 'Treffen mit '],
      ['ich muss|muss ich|ich sollte|sollte ich|ich werde|werde ich|ich soll|soll ich', 'tengo que'], ['ich will|will ich|ich m[öo]chte|m[öo]chte ich', 'quiero'], ['(?:ich habe|habe ich|wir haben|haben wir|es gibt|gibt es)(?: (?:einen|eine|ein|die|den|das))?', 'tengo '],
      ['(?:neuer|einen neuen) termin|trage? ein|notiere|f[üu]ge hinzu', 'apunta'],
      ...units({ one: 'einen|einer|einem|eine|ein', and: 'und', half: 'eine halbe stunde|einer halben stunde', more: 'eineinhalb stunden|anderthalb stunden', min: 'minuten?|min', hour: 'stunden?', day: 'tage?n?', week: 'wochen?', month: 'monate?n?', before: 'vorher|davor|fr[üu]her|im voraus', eve: 'am tag vorher|am tag davor|am vortag', night: 'am abend vorher|am abend davor|am vorabend', in: 'in' }),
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
  cache[id] = { rules, DAY, MON, NUM, toDay, toMon, toNum, one, and: c.and, no: c.no };
  return cache[id];
}

// Pasa a español una pieza capturada: días, meses y números en palabras
function fix(c, v, all = true) {
  if (v == null) return '';
  v = v.replace(new RegExp(`(?<![${L}])(?:${c.DAY})(?![${L}])`, 'giu'), (d) => c.toDay(d));
  if (!all) return v;
  if (c.one && c.one.test(v)) return '1';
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
      if (typeof r.out === 'function') return r.out(c, m[0]);
      return r.out.replace(/\$(\d)/g, (_, i) => fix(c, groups[+i - 1]));
    }).replace(/ {2,}/g, ' ');
  }
  // «HALB6» (alemán: «halb 6» son las 5:30)
  s = s.replace(/HALB(\d{1,2})/g, (_, n) => `las ${(+n + 11) % 12 || 12} y media`);
  // am / pm → partes del día
  s = s.replace(/las (\d{1,2}):(\d{2})?(am|pm)/g, (_, h, mm, ap) => `las ${h}${mm ? ':' + mm : ''} ${ap === 'am' ? (+h === 12 ? 'de la madrugada' : 'de la manana') : +h >= 8 && +h !== 12 ? 'de la noche' : 'de la tarde'}`)
    .replace(/(\d{1,2}):(am|pm)/g, (_, h, ap) => `${h} ${ap === 'am' ? 'de la manana' : 'de la tarde'}`)
    .replace(/(\d{1,2}):(?!\d)/g, '$1');
  // Días sueltos y «lunes and jueves» → «lunes y jueves»
  s = fix(c, s, false);
  s = s.replace(new RegExp(`(${DAYS_ES.join('|')})s?,? ${c.and} (?=(?:${DAYS_ES.join('|')}))`, 'giu'), '$1 y ')
    .replace(new RegExp(` ${c.and} (?=\\d{1,2} (?:minutos|horas|dias|semanas) antes)`, 'giu'), ' y ')
    // «at 5, no, at 6»
    .replace(new RegExp(`,? (?:${c.no}),? (?=(?:a |el |este )?(?:las|${DAYS_ES.join('|')}) ?)`, 'giu'), ', no, ');
  return s.replace(/\s+/g, ' ').trim();
}
