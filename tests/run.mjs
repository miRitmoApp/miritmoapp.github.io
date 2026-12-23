// Pruebas automáticas de Ritmo (sin instalar nada): `node tests/run.mjs`
// Comprueban lo que no se ve a simple vista: que Rit entiende las frases en los 7 idiomas, que los pagos de
// Apple Pay caen en su categoría, que el dictado lee bien fechas y horas, y que los 5 diccionarios de idiomas
// están completos (la regla de Ritmo: todo lo nuevo, traducido a todos los idiomas).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ROOT = new URL('../', import.meta.url);
const PART = process.env.RITMO_TEST_PART;

// Lo mínimo del navegador que usan los módulos al cargarse
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (k === 'ritmo:lang' ? process.env.RITMO_LANG || 'es' : mem.get(k) ?? null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.window = { addEventListener() {} };
/** Lo mínimo de una pantalla para que el traductor arranque. */
const fakeScreen = () => {
  globalThis.document = { documentElement: {}, body: {}, createTreeWalker: () => ({ nextNode: () => null }) };
  globalThis.MutationObserver = class { observe() {} };
};
if (!globalThis.navigator) Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

let fails = 0, passes = 0;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, got, want) {
  const ok = typeof want === 'function' ? want(got) : eq(got, want);
  if (ok) passes++; else { fails++; console.log(`✗ ${name}\n    obtenido: ${JSON.stringify(got)}\n    esperado: ${typeof want === 'function' ? want.toString() : JSON.stringify(want)}`); }
}
const imp = (p) => import(new URL(p, ROOT).href);

if (!PART) {
  /* ---------- Rit: gastos y preguntas (services/intent.js) ---------- */
  const { readIntent } = await imp('js/services/intent.js');
  const cats = ['comida', 'transporte', 'ocio', 'compras', 'casa', 'salud', 'regalos', 'otros'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));
  const now = new Date(2026, 11, 21, 18, 0); // lunes
  const R = (lang, text) => readIntent(text, { lang, now, categories: cats });
  const exp = (lang, text, amount, categoryId, note) => {
    const r = R(lang, text);
    check(`[${lang}] gasto «${text}»`, r && [r.kind, r.amount, r.categoryId, r.note], ['expense', amount, categoryId, note]);
  };
  const kind = (lang, text, k, extra = {}) => {
    const r = R(lang, text);
    check(`[${lang}] «${text}» es ${k}`, r && { kind: r.kind, ...Object.fromEntries(Object.keys(extra).map((x) => [x, x === 'from' ? r.from.getDate() : r[x]])) }, { kind: k, ...extra });
  };
  const none = (lang, text) => check(`[${lang}] «${text}» no es gasto ni pregunta`, R(lang, text), null);

  exp('es', '15 euros en transporte', 15, 'transporte', '');
  exp('es', 'he gastado 12 en la cena con Laura', 12, 'comida', 'Cena con Laura');
  exp('es', '12€ cena', 12, 'comida', 'Cena');
  exp('es', 'gasto de 8,50 en el metro', 8.5, 'transporte', 'Metro');
  exp('es', 'he pagado 20 pavos de gasolina', 20, 'transporte', 'Gasolina');
  exp('es', 'ayer gasté 30 euros en la bolera', 30, 'ocio', 'Bolera');
  check('[es] «ayer» pone el gasto ayer', R('es', 'ayer gasté 30 euros en la bolera').date.getDate(), 20);
  exp('en', 'I spent 12 euros on lunch', 12, 'comida', 'Lunch');
  exp('en', '15 € on transport', 15, 'transporte', '');
  exp('fr', "j'ai dépensé 12 euros au restaurant", 12, 'comida', 'Restaurant');
  exp('pt', 'gastei 12 euros no jantar', 12, 'comida', 'Jantar');
  exp('pt', '15 € em transporte', 15, 'transporte', '');
  exp('ca', 'he gastat 12 euros en el sopar amb la Laura', 12, 'comida', 'Sopar amb la Laura');
  exp('ca', '15 € en transport', 15, 'transporte', '');
  exp('ca', "vaig pagar 6 euros per l'esmorzar", 6, 'comida', 'Esmorzar');
  exp('it', 'ho speso 12 euro al ristorante', 12, 'comida', 'Ristorante');
  exp('de', 'ich habe 12 Euro für Abendessen ausgegeben', 12, 'comida', 'Abendessen');
  exp('de', '15 € für Benzin', 15, 'transporte', 'Benzin');

  kind('es', '¿qué tengo mañana?', 'agenda', { label: 'tomorrow', days: 1, from: 22 });
  kind('es', 'oye, ¿qué tengo el viernes?', 'agenda', { days: 1, from: 25 });
  kind('es', 'qué me queda esta semana', 'agenda', { label: 'week', days: 7 });
  kind('es', 'qué tengo la semana que viene', 'agenda', { label: 'nextWeek', from: 28 });
  kind('es', 'qué tengo este fin de semana', 'agenda', { label: 'weekend', from: 26, days: 2 });
  kind('es', 'cuánto he gastado este mes', 'spent', { period: 'month', categoryId: null });
  kind('es', 'cuánto he gastado en comida', 'spent', { categoryId: 'comida' });
  kind('es', 'cuánto llevo gastado esta semana', 'spent', { period: 'week' });
  kind('es', 'cómo voy esta semana', 'how', { period: 'week' });
  kind('es', 'dame un resumen del mes', 'how', { period: 'month' });
  kind('en', 'what do I have tomorrow', 'agenda', { label: 'tomorrow' });
  kind('en', 'how much money have I spent today', 'spent', { period: 'today' });
  kind('en', 'how am I doing this week', 'how');
  kind('fr', "qu'est-ce que j'ai demain", 'agenda', { label: 'tomorrow' });
  kind('fr', 'combien j’ai dépensé ce mois', 'spent', { period: 'month' });
  kind('pt', 'o que tenho amanhã', 'agenda', { label: 'tomorrow' });
  kind('pt', 'quanto gastei este mês', 'spent');
  kind('ca', 'què tinc demà?', 'agenda', { label: 'tomorrow' });
  kind('ca', 'què he de fer divendres?', 'agenda', { days: 1, from: 25 });
  kind('ca', 'quines coses em queden aquesta setmana', 'agenda', { label: 'week' });
  kind('ca', 'quant he gastat en menjar aquest mes', 'spent', { period: 'month', categoryId: 'comida' });
  kind('ca', 'com vaig aquesta setmana', 'how', { period: 'week' });
  kind('ca', "com m'ha anat la setmana passada", 'how', { last: true });
  kind('it', 'cosa ho domani', 'agenda', { label: 'tomorrow' });
  kind('it', 'quanto ho speso questo mese', 'spent');
  kind('de', 'was habe ich morgen', 'agenda', { label: 'tomorrow' });
  kind('de', 'wie viel habe ich diesen Monat ausgegeben', 'spent');
  kind('de', 'wie läuft meine Woche', 'how');

  kind('es', '¿cómo me fue la semana pasada?', 'how', { period: 'week', last: true });
  kind('es', 'cuántas tareas he hecho esta semana', 'how', { period: 'week' });
  kind('en', 'how was last week', 'how', { last: true });
  kind('de', 'wie viele Aufgaben habe ich diese Woche erledigt', 'how');
  kind('es', '¿Cuándo es la peluquería?', 'when', { words: ['peluqueria'], text: 'peluquería' });
  kind('es', '¿a qué hora es la cena con Laura?', 'when', { words: ['cena', 'laura'] });
  kind('en', "when's my dentist appointment", 'when', { words: ['dentist'] });
  kind('fr', "quand est-ce que j'ai dentiste", 'when', { words: ['dentiste'] });
  kind('pt', 'a que horas tenho dentista', 'when', { words: ['dentista'] });
  kind('ca', 'quan és la perruqueria?', 'when', { words: ['perruqueria'] });
  kind('ca', "a quina hora tinc l'entrenament", 'when', { words: ['entrenament'] });
  kind('it', 'quando è il parrucchiere?', 'when', { words: ['parrucchiere'] });
  kind('de', 'wann habe ich Zahnarzt', 'when', { words: ['zahnarzt'] });
  for (const [lang, hello, thanks, cancel] of [['es', 'Hola, Rit', 'muchas gracias', 'nada, déjalo'], ['en', 'hi', 'thanks a lot', 'never mind'], ['fr', 'salut', 'merci beaucoup', 'laisse tomber'], ['pt', 'olá', 'obrigado', 'esquece'], ['it', 'ciao', 'grazie mille', 'lascia stare'], ['ca', 'bon dia, Rit', 'moltes gràcies', 'res, deixa-ho'], ['de', 'hallo', 'danke schön', 'vergiss es']]) {
    kind(lang, hello, 'chat', { what: 'hello' }); kind(lang, thanks, 'chat', { what: 'thanks' }); kind(lang, cancel, 'chat', { what: 'cancel' });
  }
  for (const [lang, q] of [['es', '¿Quién ganó el mundial?'], ['es', '¿Cómo fue el examen?'], ['en', 'who won the world cup'], ['fr', 'où est la gare'], ['pt', 'quem ganhou'], ['it', 'chi ha vinto'], ['ca', 'qui ha guanyat el partit'], ['ca', "com va ser l'examen?"], ['de', 'wer hat gewonnen']]) kind(lang, q, 'unknown');

  none('es', 'cuando llegue a casa llamar a mamá');
  none('es', '¿Puedes apuntarme dentista mañana a las 5?');
  none('en', 'When I get home call mom');
  none('es', 'mañana comprar pan');
  none('es', 'el jueves dentista a las 5');
  none('es', 'comprar entradas de 30 euros el viernes');
  none('es', 'pagar 50 euros de luz mañana');
  none('es', 'comprar los pendientes de Ana');
  none('en', 'buy bread tomorrow');
  none('de', 'morgen Brot kaufen');

  /* ---------- Apple Pay: importe, comercio y categoría (domain/pay.js) ---------- */
  const P = await imp('js/domain/pay.js');
  const S = await imp('js/core/store.js');
  check('pago «Pago Ritmo · 1.234,50 € · Mercadona»', P.parsePay('Pago Ritmo · 1.234,50 € · Mercadona'), { amount: 1234.5, merchant: 'Mercadona' });
  check('pago con guiones', P.parsePay('Pago Ritmo - 4,50 € - TGB Gran Vía'), { amount: 4.5, merchant: 'TGB Gran Vía' });
  const cat = { 'BOLERA OCIO CENTER S.L.': 'ocio', 'RESTAURANTE LA TAGLIATELLA': 'comida', 'Bowling Palace': 'ocio', 'Rest. Casa Pepe': 'comida', 'ESTACION DE SERVICIO': 'transporte', 'Farmacia Lda Garcia': 'salud', 'Mercadona': 'comida', 'Cafetería Luna': 'comida', 'ZARA': 'compras', 'Kaymo': 'otros', 'Floristería Rosa': 'regalos' };
  for (const [m, c] of Object.entries(cat)) check(`categoría de «${m}»`, P.guessCategory(m), c);
  check('comercio en limpio', P.merchantKey('BOLERA OCIO CENTER S.L. 1234'), 'bolera ocio center');
  // Más de 500 comercios de verdad, cada uno en su categoría (tests/comercios.txt)
  for (const line of readFileSync(new URL('comercios.txt', import.meta.url), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'))) {
    const [c, names] = line.split(/:(.*)/);
    for (const m of names.split('|')) check(`categoría de «${m.trim()}»`, P.guessCategory(m.trim()), c);
  }
  // Ciudades, barrios, apellidos y nombres no dicen qué es una tienda («Hospitalet» no es un hospital ni «Zaragoza» es Zara)
  const { byWords } = await imp('js/domain/merchants.js');
  const neutral = readFileSync(new URL('neutros.txt', import.meta.url), 'utf8').split('\n').filter((l) => !l.startsWith('#')).join(',').split(',').map((x) => x.trim()).filter(Boolean);
  check('ciudades y apellidos no despistan', neutral.filter((n) => byWords(n)), []);
  // La lista de comercios: sitios cuyo nombre no dice qué son (tests/lugares.txt). Sin ella no se adivina; con ella, cada uno a lo suyo
  const L = await imp('js/domain/places.js'), B = await imp('tools/lugares.mjs');
  const expected = (file) => readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).flatMap((l) => { const [c, names] = l.split(/:(.*)/); return names.split('|').map((n) => [n.trim(), c]); });
  check('sin la lista no se inventa nada', P.guessCategory('El Xampanyet'), 'otros');
  L.openPlaces(new Uint8Array(readFileSync(new URL(L.PLACES_FILE, ROOT))));
  for (const [m, c] of expected('lugares.txt')) check(`lista: «${m}»`, P.guessCategory(m), c);
  check('con la lista, lo que ya se sabía sigue igual', expected('comercios.txt').filter(([m, c]) => c !== 'otros' && P.guessCategory(m) !== c), []);
  check('un gasto dictado no se busca en la lista: «multa» no es un bar', ['Multa', 'Chaqueta', 'Vuelo', 'Maleta', 'Comisión'].filter((m) => P.guessCategory(m, { spoken: true }) !== 'otros'), []);
  // La lista se fabrica y se lee igual (tools/lugares.mjs → js/domain/places.js), con comercios inventados
  const shops = [['Restaurante Brulana', 'food_and_drink>restaurant', 'Tomares'], ['Trulo & Gomila', 'food_and_drink>restaurant', 'Vigo'], ['Trikitraka', 'shopping>fashion_and_apparel_store', 'Vigo'], ['Trikitraka', 'shopping>fashion_and_apparel_store', 'Tomares'], ['Trikitraka', 'food_and_drink>restaurant', 'Reus'], ...['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'].map((x) => [`Zumbalú ${x}`, 'shopping>fashion_and_apparel_store', 'Tomares'])];
  L.openPlaces(B.build(await B.read(shops.map((s) => s.join('\t')))).bytes);
  check('lista: el nombre sin «Restaurante», sin la ciudad, todo junto o con «y»', ['Brulana', 'BRULANA TOMARES S.L.', 'La Brulana', 'TRULOGOMILA', 'Trulo y Gomila'].map(L.byPlace), ['comida', 'comida', 'comida', 'comida', 'comida']);
  check('lista: otra tienda de la misma casa', L.byPlace('Zumbalú Eixample'), 'compras');
  check('lista: si unos son bar y otros tienda, no se elige', L.byPlace('Trikitraka'), null);
  check('lista: la ciudad sola no es un sitio', L.byPlace('Tomares'), null);
  const many = (start) => [...Array(3000)].map((_, i) => start + [...String(i)].map((d) => 'bcdfghjlmn'[d]).join('a'));
  L.openPlaces(B.build(await B.read(many('zuk').map((n) => `${n}\tfood_and_drink>restaurant\t`))).bytes);
  check('lista: están todos los que se guardan y ninguno más', [many('zuk').filter((n) => L.byPlace(n) !== 'comida').length, many('xok').filter((n) => L.byPlace(n)).length], [0, 0]);
  L.openPlaces(B.pack([]));
  // Aprender: cambias Kaymo a Comida y los pagos de allí que estaban en Otros se corrigen
  S.update((s) => { s.expenses = [{ id: 'a', amount: 30, categoryId: 'otros', note: 'KAYMO S.L.', date: '2026-12-20', createdAt: '', source: 'applepay' }, { id: 'b', amount: 5, categoryId: 'otros', note: 'Otro sitio', date: '2026-12-20', createdAt: '', source: 'applepay' }]; });
  check('aprende el comercio y corrige los pagos de allí', P.learnMerchant('Kaymo', 'comida'), 1);
  check('lo aprendido manda en los pagos nuevos', P.guessCategory('Kaymo'), 'comida');
  check('los demás pagos no se tocan', S.get().expenses.find((e) => e.id === 'b').categoryId, 'otros');
  P.learnMerchant('Boldú', 'ocio'); P.learnMerchant('Bar', 'ocio'); P.learnMerchant('Restaurante', 'ocio'); P.learnMerchant('Tienda', 'regalos');
  check('lo aprendido vale para otra tienda del mismo sitio', P.guessCategory('BOLDU GRAN VIA 12'), 'ocio');
  check('una palabra suelta no arrastra a las demás', ['Bar Tomás', 'Restaurante Luna', 'Tienda Norte'].map((m) => P.guessCategory(m)), ['comida', 'comida', 'compras']);

  /* ---------- Borrar algo que ya no existe no borra otra cosa ---------- */
  const T = await imp('js/domain/tasks.js');
  S.update((s) => { s.tasks = [{ id: 'x', title: 'A', repeat: { type: 'none', days: [] }, createdAt: '' }]; });
  T.remove('no-existe');
  check('borrar una tarea que no existe', S.get().tasks.length, 1);

  /* ---------- Dictado en español (services/nlp.js) ---------- */
  const N = await imp('js/services/nlp.js');
  const ev = N.parseEvent('el jueves dentista a las 5', now);
  check('evento: día y hora', [ev.start.getDate(), ev.start.getHours(), ev.allDay], [24, 17, false]);
  check('evento: título', ev.title.toLowerCase(), (x) => x.includes('dentista'));
  const tk = N.parseTask('todos los lunes y jueves sacar la basura', now);
  check('tarea que se repite', [tk.repeat, tk.days], ['custom', [1, 4]]);

  /* ---------- Tu mes (domain/month.js) ---------- */
  const M = await imp('js/domain/month.js');
  check('los 3 primeros días se enseña el mes anterior', M.featured(new Date(2027, 0, 2)), { y: 2026, m: 11, closed: true });
  check('después, el mes en curso', M.featured(new Date(2026, 11, 21)), { y: 2026, m: 11, closed: false });
  const st = M.stats(2026, 11, now);
  check('tu mes: gastado', st.money.spent, 35);

  /* ---------- Los diccionarios de idiomas ---------- */
  const dir = fileURLToPath(new URL('js/i18n/', ROOT));
  const dicts = {};
  for (const f of readdirSync(dir)) dicts[f.replace('.js', '')] = (await imp(`js/i18n/${f}`)).default;
  const langs = Object.keys(dicts);
  check('el tutorial no busca nada por su texto, que cambia con el idioma', /aria-label|title=|placeholder/.test(readFileSync(new URL('js/ui/tours.js', ROOT), 'utf8')), false);
  check('hay 6 idiomas además del español', langs.sort(), ['ca', 'de', 'en', 'fr', 'it', 'pt']);
  const all = new Set(langs.flatMap((l) => Object.keys(dicts[l])));
  for (const l of langs) {
    const missing = [...all].filter((k) => !(k in dicts[l]));
    check(`[${l}] tiene todas las frases`, missing.slice(0, 5), []);
    const holes = Object.entries(dicts[l]).filter(([k, v]) => (k.match(/\{n?\}/g) || []).length !== (v.match(/\{\d?n?\}/g) || []).length).map(([k]) => k);
    check(`[${l}] huecos {n} y {} bien puestos`, holes.slice(0, 5), []);
    const empty = Object.entries(dicts[l]).filter(([, v]) => !String(v).trim()).map(([k]) => k);
    check(`[${l}] sin traducciones vacías`, empty.slice(0, 5), []);
  }

  /* ---------- Sin conexión: el iPhone guarda todos los archivos de la app ---------- */
  const shell = [...readFileSync(new URL('sw.js', ROOT), 'utf8').split('const SHELL')[1].split('];')[0].matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
  const code = ['js/', 'css/'].flatMap((d) => readdirSync(new URL(d, ROOT), { recursive: true }).map((f) => `${d}${f.replaceAll('\\', '/')}`)).filter((f) => /\.(js|css)$/.test(f));
  check('sw.js guarda todos los archivos', code.filter((f) => !shell.includes(f)), []);
  check('sw.js no pide archivos que no existen', shell.filter((f) => !existsSync(new URL(f, ROOT))), []);
  // El paisaje de Inicio (js/scene/): cada hora de cualquier día tiene sus fotos, y todo cabe en cualquier pantalla
  const D = await imp('js/scene/day.js'), { sceneLayout, LAP } = await imp('js/scene/layout.js'), { LOOK } = await imp('js/scene/look.js'), { SCENE_CACHE } = await imp('js/scene/scene.js');
  const long = (m, d, lat) => { const s = D.sunTimes(new Date(2026, m, d), lat); return Math.round(s.set - s.rise); };
  check('paisaje: días cortos en invierno, largos en verano, y al revés en el sur', [long(11, 22, 40.4), long(5, 21, 40.4), long(11, 22, -34), long(5, 21, -34)], [9, 15, 14, 10]);
  const photos = D.track(D.sunTimes()).map((x) => x.key), lights = JSON.parse(readFileSync(new URL('scene/escena.json', ROOT), 'utf8')).keys;
  check('paisaje: están todas las fotos, sus medidas y sus colores', photos.filter((k) => !LOOK[k] || !lights[k] || ['f', 'w', 'a'].some((s) => !existsSync(new URL(`scene/${s}-${k}.webp`, ROOT)))), []);
  const wrong = [];
  for (let d = 0; d < 365; d += 5) { // en ningún día del año se salta una foto ni se cruza el orden de las horas
    const list = D.track(D.sunTimes(new Date(2026, 0, 1 + d))), start = list.findIndex((x) => x.key === 'a3'), order = list.map((_, i) => list[(start + i) % list.length].key).join();
    if (order !== 'a3,a2,a1,d000,d045,d100,d180,d300,d500,d700,d820,d900,d955,d1000,o1,o2,o3,n1,n2,n3') wrong.push([d, order]);
    for (let t = -2; t < 26; t += .25) { const { a, b, f } = D.frameAt(list, t); if (!a || !b || a === b || !(f >= 0 && f <= 1)) wrong.push([d, t]); }
  }
  check('paisaje: las horas van seguidas todo el año', wrong.slice(0, 3), []);
  const tight = [];
  for (const [w, h, safe] of [[320, 568, 20], [360, 640, 24], [360, 800, 32], [375, 667, 20], [375, 812, 50], [393, 852, 59], [412, 915, 36], [430, 932, 59], [440, 956, 62], [768, 1024, 24], [820, 1180, 24], [1024, 1366, 24], [1440, 900, 0], [1920, 1080, 0]]) {
    const x = sceneLayout(w, h, safe); // el anillo no toca los lados ni la cabecera, y siempre asoma la primera tarjeta por encima de los botones
    if (x.r * 2 > w - 48 || x.base - x.r < safe + 140 || x.horizon >= x.base || x.height - LAP > h - 84 - 56) tight.push([w, h, x]);
  }
  check('paisaje: cabe en todos los teléfonos, tabletas y ordenadores', tight, []);
  // sw.js en marcha, con un navegador de mentira: qué archivos sirve él y qué copias borra al actualizar
  const on = {}, kept = new Set(['ritmo-1.0.0', L.PLACES_CACHE, 'ritmo-paisaje-0', SCENE_CACHE]);
  runInNewContext(readFileSync(new URL('sw.js', ROOT), 'utf8'), { URL, location: { origin: 'https://ritmo.app' }, self: { addEventListener: (type, f) => { on[type] = f; }, clients: { claim() {} } }, fetch: async () => ({ ok: false }),
    caches: { keys: async () => [...kept], delete: async (k) => kept.delete(k), open: async () => ({ match: async () => 'copia' }) } });
  const serves = (f) => { let yes = false; on.fetch({ request: { method: 'GET', url: `https://ritmo.app/${f}` }, respondWith() { yes = true; } }); return yes; };
  check('sin conexión, sw.js sirve todos los archivos de la app', shell.filter((f) => !serves(f)), []);
  check('sw.js no toca la lista de comercios, las fotos del paisaje ni la web de presentación', [L.PLACES_FILE, 'scene/f-d500.webp', 'scene/escena.json', 'conoce/index.html', 'plans/plan.json'].filter(serves), []);
  await new Promise((done) => on.activate({ waitUntil: (p) => p.then(done) }));
  check('al actualizar, se borra la versión vieja y se quedan la lista de comercios y el paisaje', [...kept], [L.PLACES_CACHE, SCENE_CACHE]);
  // boot.js trae main.js con la página ya cargada: si solo se espera a «load», la app nueva no abre sin conexión
  check('sw.js se registra aunque la página ya haya cargado', /readyState === 'complete'\) register\(\); else window\.addEventListener\('load', register\)/.test(readFileSync(new URL('js/main.js', ROOT), 'utf8')), true);

  /* ---------- La página de presentación (conoce/) ---------- */
  const web = readFileSync(new URL('conoce/index.html', ROOT), 'utf8'), webCss = readFileSync(new URL('conoce/web.css', ROOT), 'utf8'), webJs = readFileSync(new URL('conoce/web.js', ROOT), 'utf8'), viaje = readFileSync(new URL('conoce/viaje.js', ROOT), 'utf8');
  const usa = [...web.matchAll(/(?:src|href|srcset)="([^"#]+)"/g)].map((m) => m[1]).filter((f) => !/^https?:/.test(f)), falta = usa.filter((f) => !existsSync(new URL(f.split('#')[0] || '.', new URL('conoce/', ROOT))));
  check('presentación: todo lo que enlaza existe', [usa.length > 30, falta], [true, []]);
  check('presentación: cada botón tiene la foto de su móvil', [...web.matchAll(/<button[^>]*data-foto="([^"]+)"/g)].map((m) => m[1]).filter((n) => !web.includes(`<img class="foto" data-foto="${n}"`)), []);
  check('presentación: el recorrido mide lo mismo en web.css y en viaje.js', viaje.match(/ALTOS = ([\d.]+)/)[1], webCss.match(/\.viaje \{[^}]*100svh \* ([\d.]+)/)[1]);
  const { RECORRIDO } = await imp('conoce/lago.js');
  check('presentación: usa las fotos y la copia del paisaje de la app', [RECORRIDO.filter(({ key }) => ['f', 'w', 'a'].some((s) => !existsSync(new URL(`scene/${s}-${key}.webp`, ROOT)))), readFileSync(new URL('conoce/lago.js', ROOT), 'utf8').includes(`'${SCENE_CACHE}'`)], [[], true]);
  // Lo que Google revisa en esta página: para qué se usa su cuenta, y los enlaces a la privacidad y a los términos
  check('presentación: sigue diciendo lo que revisa Google', ['href="../privacy.html"', 'href="../terminos.html"', 'ver y crear eventos en tu Google Calendar', 'guardar una copia de seguridad en un espacio privado de tu Google Drive'].filter((t) => !web.includes(t)), []);
  check('presentación: la lista de espera llega a su formulario', [/action: 'https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse'/.test(webJs), (webJs.match(/'entry\.\d+'/g) || []).length], [true, 3]);

  /* ---------- La web en 7 idiomas (conoce/idiomas.js): presentación, privacidad y términos ---------- */
  const lee = (f) => readFileSync(new URL(f, ROOT), 'utf8'), [priv, term] = ['privacy.html', 'terminos.html'].map(lee);
  check('web: las tres páginas eligen el idioma igual', new Set([web, priv, term].map((h) => h.match(/\/\/ El idioma:[\s\S]*?<\/script>/)[0].replace(/\s+/g, ' '))).size, 1);
  check('web: está en los mismos idiomas que la app, y los buscadores lo saben', [lee('conoce/idiomas.js').match(/IDIOMAS = \{(.*?)\}/)[1].match(/\w+(?=:)/g).join(), [...web.matchAll(/hreflang="(\w\w)" href="[^"]+\?lang=\1"/g)].map((m) => m[1]).join()].map((x) => x.split(',').sort().join()), Array(2).fill(['es', ...langs].sort().join()));
  const junta = (x) => x.replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  // Lo que no se traduce: números y signos, nombres, direcciones y el saludo de «En 7 idiomas»
  const igual = (x) => !/\p{L}/u.test(x) || /^\S+\.\S+$/.test(x) || /^(?:[←·©\d ]*Ritmo(?: Pro\.)?|Netflix|iPhone \(Safari\)|Android \(Chrome\)|Hola|Hello|Salut|Olá|Ciao|Hallo)$/.test(x);
  const textos = (h) => {
    const x = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|svg)\b[\s\S]*?<\/\1>/g, '<>').replace(/<section class="en"[\s\S]*?<\/section>/, '');
    return [...x.slice(x.indexOf('<body>')).split(/<[^>]*>/), ...[...x.matchAll(/ (?:alt|aria-label|placeholder)="([^"]+)"|name="description" content="([^"]+)"|<title>([^<]+)/g)].map((m) => m[1] || m[2] || m[3])].map(junta);
  };
  const dichos = [...`${webJs}${viaje}`.matchAll(/\b(?:t|enIdioma)\((?:q \? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap((m) => m.slice(1).filter(Boolean));
  const fotos = [...web.matchAll(/"((?:movil|capturas)\/[^"]+\.webp)"/g)].map((m) => m[1]);
  check('web: hay textos y fotos que comprobar', [textos(web).length > 150, textos(priv).length > 60, textos(term).length > 30, dichos.length, fotos.length], [true, true, true, 12, 18]);
  for (const l of langs) for (const [que, carpeta, hacen] of [['presentación', 'conoce/idiomas/', [...textos(web), ...dichos]], ['privacidad y términos', 'conoce/idiomas/legal/', [...textos(priv), ...textos(term)]]]) {
    const d = (await imp(`${carpeta}${l}.js`)).default, claves = Object.keys(d);
    check(`[${l}] ${que}: ni un texto sin traducir, ni uno de sobra`, [hacen.filter((x) => !d[x] && !igual(x)), claves.filter((x) => !hacen.includes(x))], [[], []]);
    check(`[${l}] ${que}: nada en español ni huecos perdidos`, claves.filter((x) => /[¿¡ñ]/.test(d[x]) || (d[x].match(/\{\}/g) || []).length !== (x.match(/\{\}/g) || []).length), []);
  }
  check('web: cada foto de la app está en los 7 idiomas', langs.flatMap((l) => fotos.map((f) => `conoce/${f.replace('/', `/${l}/`)}`)).filter((f) => !existsSync(new URL(f, ROOT))), []);

  /* ---------- Correos ya escritos: en Gmail y en la app que haya ---------- */
  const { mailLinks } = await imp('js/ui/mail.js');
  const mail = { to: 'ayuda@ejemplo.com', subject: 'Ayuda & más', text: 'Hola:\n\n¿100 % bien?\nSí' };
  const read = (url) => Object.fromEntries(url.slice(url.indexOf('?') + 1).split('&').map((x) => x.split('=').map(decodeURIComponent)));
  const body = 'Hola: \r\n\r\n¿100 % bien? \r\nSí';
  check('correo en el iPhone: abre la app de Gmail', mailLinks(mail, 'ios').gmail.split('?')[0], 'googlegmail:///co');
  check('correo en el iPhone: llega entero', read(mailLinks(mail, 'ios').gmail), { to: mail.to, subject: mail.subject, body });
  check('correo en el ordenador: abre gmail.com', mailLinks(mail, 'web').gmail.split('?')[0], 'https://mail.google.com/mail/');
  check('correo en el ordenador: llega entero', read(mailLinks(mail, 'web').gmail), { view: 'cm', fs: '1', to: mail.to, su: mail.subject, body });
  check('correo en Android: basta con «mailto»', mailLinks(mail, 'android').gmail, null);
  check('correo en otra app: llega entero', [mailLinks(mail, 'ios').other.split('?')[0], read(mailLinks(mail, 'ios').other)], ['mailto:ayuda@ejemplo.com', { subject: mail.subject, body }]);

  // Lo que necesita la app en otro idioma va en otro proceso
  const inLang = (part, lang) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ: 'Europe/Madrid', RITMO_TEST_PART: part, RITMO_LANG: lang }, encoding: 'utf8' });
    process.stderr.write(r.stderr);
    const m = /fin:(\d+):(\d+)/.exec(r.stdout); process.stdout.write(r.stdout.replace(/fin:\d+:\d+\n/, ''));
    if (m) { passes += +m[1]; fails += +m[2]; } else fails++;
  };
  inLang('google', 'es');                            // avisos del mismo día y tareas en Google Calendar
  inLang('i18n', 'en');                              // la traducción en pantalla
  for (const l of langs) inLang('compuestas', l);    // frases hechas de varios trozos
  for (const l of ['es', ...langs]) inLang('frases', l); // lo que entiende Rit, frase a frase

  console.log(fails ? `\n${fails} fallos, ${passes} bien` : `\nTodo bien: ${passes} pruebas`);
  process.exit(fails ? 1 : 0);
} else if (PART === 'google') {
  /* ---------- Con un Google Calendar de mentira (tests/google.mjs): avisos del mismo día y tareas en el calendario ---------- */
  const { makeGoogle } = await import('./google.mjs');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  const S = await imp('js/core/store.js'), E = await imp('js/domain/events.js'), B = await imp('js/services/day-alerts.js'), R = await imp('js/domain/reminders.js'), G = await imp('js/services/google.js');
  const T = await imp('js/domain/tasks.js'), C = await imp('js/domain/task-calendar.js'), { key, addDays, startOfDay } = await imp('js/core/dates.js');
  let g; const today = startOfDay(new Date()), day = (n) => addDays(today, n), m0 = day(3);
  const wait = () => new Promise((r) => setTimeout(r, 30));
  const load = async (d = m0) => { await E.refreshMonth(d.getFullYear(), d.getMonth()); await wait(); await wait(); };
  const fresh = () => { g = makeGoogle(); globalThis.fetch = g.fetch; E.clearCache(); mem.delete('ritmo:gbells'); };
  localStorage.setItem('ritmo:gconnected', '1'); localStorage.setItem('ritmo:gtoken', JSON.stringify({ token: 'x', exp: Date.now() + 5e6 }));
  const hhmm = (x) => { const d = new Date(x); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const bells = () => g.all().filter((e) => e.summary.startsWith('🔔')).map((e) => [e.summary, key(new Date(e.start.dateTime)), hhmm(e.start.dateTime)]);
  const single = () => g.all().filter((e) => !e.summary.startsWith('🔔')).map((e) => e.summary);
  const add = (title, d, reminders, extra = {}) => E.create({ title, start: d, end: addDays(d, 1), allDay: true, location: '', note: '', reminders, ...extra });
  const rem = (d, title) => { const e = E.on(d).find((x) => x.title === title); return e && e.rem && e.rem.list; };

  check('todo el día: «el mismo día a las 9» se escribe en negativo', [R.fromDayParts(0, '09:00'), R.dayParts(-540), R.dayParts(900), R.dayParts(0), R.clean([-540, 900, -1440, 99999])], [-540, { days: 0, time: '09:00' }, { days: 1, time: '09:00' }, { days: 0, time: '00:00' }, [900, -540]]);
  check('todo el día: en una línea', R.summaryDay([900, -540]), '1 día antes, a las 09:00 · El mismo día, a las 09:00');
  check('todo el día: el aviso llega a su hora', hhmm(R.at(m0, -615)), '10:15');
  check('todo el día: el segundo aviso acompaña al primero', [R.partner(900, true), R.partner(-600, true), R.partner(-600, true, today)], (x) => x[0] === -540 && x[1] === 900 && x[2] < 0);

  fresh(); let ev = await add('Cumple', m0, [900, -540]);
  check('aviso del mismo día: crea su recordatorio', [bells(), ev.rem.list, ev.late], [[['🔔 Cumple', key(m0), '09:00']], [900, -540], undefined]);
  check('aviso del mismo día: a Google no se le manda en negativo', g.log[0].body.reminders.overrides.map((r) => r.minutes), [900]);
  await load(); check('al leerlo, es un aviso del evento y no otro evento', [E.on(m0).length, rem(m0, 'Cumple')], [1, [900, -540]]);
  check('buscarlo no enseña el recordatorio', (await E.find(day(-9), day(40), { q: 'cumple' })).map((e) => [e.title, e.rem.list]), [['Cumple', [900, -540]]]);
  ev = E.on(m0)[0]; ev = await E.edit(ev, { title: 'Cumple de Ana', start: day(4), end: day(5), allDay: true, location: '', note: '' });
  check('si lo mueves o le cambias el nombre, el recordatorio va detrás', bells(), [['🔔 Cumple de Ana', key(day(4)), '09:00']]);
  ev = await E.edit(ev, { title: 'Cumple de Ana', start: day(4), end: day(5), allDay: true, reminders: [-600, -1080] });
  check('dos avisos el mismo día', bells().map((b) => b[2]).sort(), ['10:00', '18:00']);
  const at11 = new Date(day(4)); at11.setHours(11);
  ev = await E.edit(ev, { title: 'Cumple de Ana', start: at11, end: new Date(+at11 + 36e5), allDay: false, reminders: [60] });
  await load(day(4)); check('si pasa a tener hora, los recordatorios se quitan', [bells(), rem(day(4), 'Cumple de Ana')], [[], [60]]);
  ev = await E.edit(E.on(day(4))[0], { title: 'Cumple de Ana', start: day(4), end: day(5), allDay: true, reminders: [-540] });
  await E.remove(ev); check('al borrarlo, también se borra', g.all(), []);

  fresh(); ev = await add('Viaje', m0, [-540]); g.touch(ev.id, { start: { date: key(day(5)) }, end: { date: key(day(6)) }, summary: 'Viaje a Roma' });
  await load(day(5)); await load(m0); await load(day(5)); check('si lo mueves en Google Calendar, el recordatorio se pone en su sitio', bells(), [['🔔 Viaje a Roma', key(day(5)), '09:00']]);
  g.erase(ev.id); await load(day(5)); await load(m0); check('si lo borras en Google Calendar, desaparece', g.all(), (x) => !x.length || day(5).getMonth() !== day(3).getMonth());
  fresh(); g.handle('POST', 'https://g/calendars/primary/events', { summary: '🔔 Viejo', start: { dateTime: new Date(+today - 15 * 36e5).toISOString() }, end: { dateTime: new Date(+today - 14 * 36e5).toISOString() }, extendedProperties: { private: { ritmoAlertOf: 'nadie' } } });
  await load(day(-1)); check('los de días pasados se quitan solos', g.all(), []);

  fresh(); const boom = g.fetch; let left = 1; globalThis.fetch = async (u, i) => { if (/ritmoAlertOf/.test(String(u)) && left-- > 0) throw new TypeError('corte'); return boom(u, i); };
  ev = await add('Boda', m0, [-600]); check('si falla la conexión a mitad, lo dice', [ev.late, bells().length], [true, 0]);
  await load(); check('mientras tanto, el evento sigue enseñando su aviso', rem(m0, 'Boda'), [-600]);
  await E.flushQueue(); check('y se pone después', bells(), [['🔔 Boda', key(m0), '10:00']]);

  fresh(); ev = await add('Basura', m0, [-480], { rrule: 'RRULE:FREQ=WEEKLY' }); await wait(); await load(); await load(day(10));
  check('serie: un recordatorio cada semana', bells().slice(0, 3).map((b) => b[1]), [key(m0), key(day(10)), key(day(17))]);
  check('serie: cada día enseña el suyo', [rem(m0, 'Basura'), rem(day(10), 'Basura')], [[-480], [-480]]);
  await E.edit(E.on(day(10))[0], { title: 'Basura', start: day(11), end: day(12), allDay: true }); await load(day(11));
  check('serie: mover un día mueve solo ese', [bells().slice(0, 3).map((b) => b[1]), rem(day(11), 'Basura')], [[key(m0), key(day(11)), key(day(17))], [-480]]);
  await load(m0); await E.setSeriesReminders(E.on(m0)[0], [900, -600]); await load(m0);
  check('serie: cambiarlo todos los días', [rem(m0, 'Basura'), bells()[0][2]], [[900, -600], '10:00']);
  await load(day(17)); await E.removeRecurring(E.on(day(17))[0], 'following');
  check('serie: borrar este y los siguientes', [single().length, bells().every((b) => b[1] < key(day(17)))], [2, true]);
  await load(m0); await E.removeRecurring(E.on(m0)[0], 'all'); check('serie: borrar todos', g.all(), []);
  fresh(); ev = await add('Clase', m0, [-480], { rrule: 'RRULE:FREQ=WEEKLY' }); g.touch(ev.id, { start: { date: key(day(4)) }, end: { date: key(day(5)) } });
  await load(m0); await load(day(4)); await load(day(4)); check('serie: si la cambias de día en Google Calendar, los avisos van con ella', bells().slice(0, 2).map((b) => b[1]), [key(day(4)), key(day(11))]);

  /* Tareas */
  const sum = () => g.all().map((e) => [e.summary, e.start.date]).sort(), once = { type: 'none', days: [] };
  fresh(); S.update((s) => { s.tasks = []; s.taskCal = {}; s.events = []; });
  C.start(); T.save({ title: 'Pan', date: key(m0), repeat: once }); T.save({ title: 'Leer', repeat: { type: 'daily', days: [] } }); T.save({ title: 'Vieja', date: key(day(-3)), repeat: once });
  await C.sync(); const pan = S.get().tasks[0], leer = S.get().tasks[1];
  check('tareas: las que tienen día van al calendario; rutinas y pasadas, no', sum(), [['○ Pan', key(m0)]]);
  check('tareas: no avisan ni te marcan como ocupado', [g.all()[0].reminders, g.all()[0].transparency], [{ useDefault: false, overrides: [] }, 'transparent']);
  check('tareas: en Ritmo no salen repetidas como evento', E.on(m0).length, 0);
  check('tareas: si nada cambia, no se manda nada', C.changes(), []);
  T.toggle(pan.id); await C.sync(); check('tareas: al hacerla, sale hecha', sum(), [['✓ Pan', key(m0)]]);
  T.toggle(pan.id); T.moveTo([pan.id], key(day(4))); await C.sync(); check('tareas: si la mueves, se mueve', sum(), [['○ Pan', key(day(4))]]);
  const id = S.get().taskCal[pan.id].id; g.touch(id, { summary: 'Pan integral', start: { date: key(day(5)) }, end: { date: key(day(6)) } }); await load(day(5)); await C.sync();
  check('tareas: si la cambias en Google Calendar, Ritmo te sigue', [S.get().tasks[0].title, S.get().tasks[0].date, sum()], ['Pan integral', key(day(5)), [['○ Pan integral', key(day(5))]]]);
  g.touch(id, { summary: '✓ Pan integral' }); await load(day(5)); check('tareas: marcarla con ✓ en Google Calendar la da por hecha', S.get().tasks[0].done, true);
  S.update((s) => { s.taskCal = {}; s.tasks[0].done = false; }); await C.sync(); check('tareas: si se pierde la nota de dónde estaba, no se duplica', sum().length, 1);
  S.update((s) => { s.tasks[1].cal = true; }); await C.sync(); check('rutinas: se pueden poner, una cada día', sum().filter((x) => x[0] === '↻ Leer').length, (n) => n > 300);
  T.save({ id: leer.id, repeat: once, date: key(m0) }); await C.sync(); await C.sync(); check('rutina que pasa a ser de un solo día', sum().filter((x) => /Leer/.test(x[0])), [['○ Leer', key(m0)]]);
  g.erase(S.get().taskCal[pan.id].id); await load(day(5)); await C.sync();
  check('tareas: si la quitas de Google Calendar, sigue en Ritmo y no vuelve', [S.get().tasks[0].cal, S.get().tasks.length, sum().map((x) => x[0])], [false, 3, ['○ Leer']]);
  T.remove(leer.id); await C.sync(); check('tareas: al borrarla, se borra', sum(), []);
  T.save({ title: 'Otra', date: key(m0), repeat: once }); await C.sync(); S.update((s) => { s.settings.tasksToCalendar = false; }); await C.sync(); check('tareas: al apagarlo, se quitan todas', sum(), []);
  console.log(`fin:${passes}:${fails}`); process.exit(0);
} else if (PART === 'compuestas') {
  /* ---------- Frases que se montan con trozos: no puede quedar ninguna palabra en español ---------- */
  const l = process.env.RITMO_LANG, dict = (await imp(`js/i18n/${l}.js`)).default, I = await imp('js/core/i18n.js');
  fakeScreen();
  await I.initI18n();
  const words = (x) => x.toLowerCase().match(/\p{L}{3,}/gu) || [], own = new Set(Object.values(dict).flatMap(words));
  const spanish = new Set(Object.keys(dict).flatMap(words).filter((w) => !own.has(w))); // las que solo salen en español
  const left = ['Mañana: 1 evento', 'Mañana: 2 tareas', 'Tareas · 3', '2 eventos', 'El mismo día, a las 09:00', '1 día antes, a las 09:00 · El mismo día, a las 17:30', 'Todo el día · Zoo', 'Mañana: 1 evento y 2 tareas', 'Mañana: 2 eventos y 1 tarea · empiezas a las 11:00', '1 de 4 hechas · 3 pendientes',
    'Ahora: Zoo, hasta las 21:00', 'Te quedan 3 tareas', 'Lo siguiente: Zoo a las 21:00 · 1 tarea pendiente', 'Lo siguiente: Zoo a las 21:00 · 3 tareas pendientes', 'Es tarde. Mañana seguimos con la tarea que queda', 'Es tarde. Mañana seguimos con las 3 tareas',
    'Última copia: hoy a las 20:10', 'Última copia: ayer a las 20:10', 'Hoy a las 20:10', 'Copia de hoy a las 20:10. Lo que tienes ahora en este teléfono se sustituirá.',
    '¡Tu racha de 1 día 🔥 te espera! Solo 1 misión más', '¡Tu racha de 3 días 🔥 te espera! Haz 2 misiones más', '¡Solo te faltan 4 estrellas para Zoo!', 'Te faltan 3 misiones para encenderla hoy', 'faltan 3',
    '1 semana guardada', '3 semanas guardadas', '3 fotos guardadas', 'Foto de después', '12,50 € apuntados', '2 por subir', 'iOS 18.6 o más nuevo', '30 min antes, a las 22:30', 'L: sin apuntar',
    '22: día perfecto', '22: entraste', '22: no entraste', '13–17 años: 8–10 h', '65 o más: 7–8 h', '3 enero, 1 evento', '3 enero, 2 eventos', 'También se borrará su tarea.',
    '12,50 € más que el mes anterior · +71 %', '12,50 € menos que el mes anterior (por ahora) · −7 %'].map((x) => I.t(x)).filter((x) => words(x).some((w) => spanish.has(w) && w !== 'enero'));
  check(`[${l}] frases compuestas enteras`, left, []);
  console.log(`fin:${passes}:${fails}`);
} else if (PART === 'frases') {
  /* ---------- Rit: frases dictadas y lo que tiene que entender (tests/frases/<idioma>.txt) ----------
     Cada frase lleva debajo su resultado. Para añadir más: se escriben en el archivo, se ejecuta
     `ESCRIBE=es node tests/run.mjs` para que apunte lo que entiende ahora y se revisan a ojo los cambios. */
  const { understandAll } = await imp('js/services/nlp.js');
  const lang = process.env.RITMO_LANG, now = new Date(2026, 11, 22, 0, 40), file = new URL(`frases/${lang}.txt`, import.meta.url); // martes
  const two = (n) => String(n).padStart(2, '0'), hour = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = (d) => (d ? `${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}` : 'sin día');
  const show = ({ kind, event: e, task: k }) => (kind === 'event'
    ? ['EVENTO', `«${e.title}»`, e.location && `en ${e.location}`, day(e.start), e.allDay ? `todo el día${e.end - e.start > 9e7 ? ` hasta ${day(e.end)}` : ''}` : e.start && `${hour(e.start)}–${hour(e.end)}`,
      e.alt && `¿o ${hour(e.alt)}?`, e.vague && `(${e.vague})`, e.rrule && e.rrule.replace('RRULE:FREQ=', ''), e.reminders && `avisos [${e.reminders}]`, e.needs && `falta ${e.needs}`, e.detail && `nota: ${e.detail}`]
    : ['TAREA', `«${k.title}»`, k.repeat !== 'none' ? `${k.repeat} [${k.days}]` : day(k.date), k.time, k.moment && `(${k.moment})`, k.detail && `nota: ${k.detail}`]).filter(Boolean).join(' ');
  const blocks = readFileSync(file, 'utf8').split('\n').filter((x) => x.trim()).reduce((l, x) => { if (x.startsWith('  ')) l[l.length - 1][1].push(x.trim()); else l.push([x.trim(), []]); return l; }, []);
  if (process.env.ESCRIBE === lang) writeFileSync(file, `${blocks.map(([f]) => [f, ...understandAll(f, now).map((x) => `  ${show(x)}`)].join('\n')).join('\n')}\n`);
  else {
    const { readIntent } = await imp('js/services/intent.js');
    for (const [f, want] of blocks) check(`[${lang}] «${f}»`, understandAll(f, now).map(show), want);
    const { onDays } = await imp('js/core/dates.js');
    check(`[${lang}] los días que se repite`, [onDays([1, 4]), onDays([6])], { es: ['Los lunes y jueves', 'Los sábados'], en: ['Every Monday and Thursday', 'Every Saturday'], fr: ['Tous les lundis et jeudis', 'Tous les samedis'],
      pt: ['Todas as segundas e quintas', 'Todos os sábados'], it: ['Ogni lunedì e giovedì', 'Ogni sabato'], ca: ['Els dilluns i dijous', 'Els dissabtes'], de: ['Jeden Montag und Donnerstag', 'Jeden Samstag'] }[lang]);
    check(`[${lang}] ninguna se toma por una pregunta o un gasto`, blocks.map(([f]) => f).filter((f) => readIntent(f, { lang, now })), []);
  }
  console.log(`fin:${passes}:${fails}`);
} else {
  fakeScreen();
  const I = await imp('js/core/i18n.js');
  await I.initI18n();
  check('[en] frase fija', I.t('Ajustes'), 'Settings');
  check('[en] con número', I.t('Te quedan 3 tareas'), (x) => /3/.test(x) && !/quedan/.test(x));
  check('[en] Rit: agenda', I.t('Mañana: 2 cosas por hacer'), (x) => /Tomorrow/.test(x) && /2/.test(x));
  check('[en] Rit: gasto', I.t('¡Apuntado! 12,00 € en Comida'), (x) => /Food/.test(x) && !/Apuntado/.test(x));
  check('[en] Tu mes', I.t('Tu mes'), (x) => x !== 'Tu mes');
  check('[en] avisos', I.t('1 día antes · 1 hora antes'), '1 day before · 1 hour before');
  check('[en] aviso de todo el día', I.t('1 día antes, a las 20:00'), '1 day before at 20:00');
  check('[en] coincide', I.t('Coincide con Dentist (17:00)'), 'Clashes with Dentist (17:00)');
  check('[en] cuándo es', I.t('Mañana, a las 11:00'), 'Tomorrow at 11:00');
  check('[en] la semana pasada', I.t('La semana pasada: 5 de 7 tareas hechas'), 'Last week: 5 of 7 tasks done');
  console.log(`fin:${passes}:${fails}`);
}
