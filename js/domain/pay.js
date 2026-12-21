// Pagos con Apple Pay que se apuntan solos en Gastos.
// Cómo llega el pago: una automatización de la app Atajos («Transacción») crea, al pagar, un evento en tu
// Google Calendar titulado «Pago Ritmo · 4,50 € · Mercadona». Ritmo lo lee al abrirse, lo apunta como gasto
// y borra ese evento auxiliar (nunca toca ningún otro evento). Así funciona sin servidor y sin dar datos a nadie.
import { get, update } from '../core/store.js';
import { uid } from '../core/dom.js';
import { key, addDays } from '../core/dates.js';
import * as G from '../services/google.js';

export const PAY_TAG = 'Pago Ritmo';
export const isPayTitle = (t) => /^\s*pago ritmo\b/i.test(t || '');
export const payOn = () => !!get().settings.payAuto;
export const setPayOn = (v) => update((s) => { s.settings.payAuto = !!v; });

/** «Pago Ritmo · 1.234,50 € · Mercadona» → { amount: 1234.5, merchant: 'Mercadona' } */
export function parsePay(title) {
  const rest = String(title || '').replace(/^\s*pago ritmo\s*/i, '');
  const m = /-?\d[\d.\s']*(?:[.,]\d{1,2})?/.exec(rest);
  let amount = null;
  if (m) {
    let n = m[0].replace(/[\s']/g, '');
    if (n.includes(',') && n.includes('.')) n = n.lastIndexOf(',') > n.lastIndexOf('.') ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
    else if (n.includes(',')) n = n.replace(',', '.');
    else if (/\.\d{3}$/.test(n)) n = n.replace(/\./g, '');
    amount = Math.abs(Math.round(parseFloat(n) * 100) / 100);
    if (!(amount > 0)) amount = null;
  }
  const merchant = (m ? rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length) : rest)
    .replace(/€|eur(os)?\b|\$|usd\b/gi, ' ').replace(/[·|:;\-–—]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { amount, merchant };
}

// Categoría según el comercio. Primero lo que Ritmo ha aprendido de ti (si un día cambiaste «Bolera Ocio Center»
// a Ocio, los siguientes pagos allí ya van a Ocio); si no, por el nombre: marcas conocidas y palabras típicas
// (restaurante, bolera, farmacia…). Apple Pay solo le pasa a Atajos el importe y el nombre del comercio: ni la
// ubicación ni la categoría de Wallet, así que esto es todo lo que se puede saber del pago.
const RULES = [
  ['comida', /mercadona|lidl|carrefour|\bdia\b|aldi|eroski|alcampo|consum|hipercor|ahorramas|bonpreu|caprabo|gadis|froiz|covirán|coviran|spar\b|supercor|supermerc|super\b|hiper|mcdonald|burger|kfc|telepizza|domino|pizz|starbucks|glovo|just ?eat|uber ?eats|deliveroo|restaur|\brest\b|asador|\bbar\b|bares\b|tasca|taberna|cervece|meson|mesón|bocater|sandwich|heladeri|helados|churrer|pasteler|panader|horno\b|bakery|cafe|caffe|coffee|cafeter|food|kebab|doner|sushi|ramen|wok\b|poke|taco|tgb|vips|goiko|montaditos|foster|ginos|tagliatella|five guys|popeyes|subway|dunkin|granier|rodilla|tapas|sidrer|marisquer|brasa|grill|cocina|comida|pollos?\b|frutas|fruteria|carnicer|pescader|charcuter|alimenta|ultramarinos/i],
  ['transporte', /renfe|metro|\bemt\b|\btmb\b|alsa|bus\b|cabify|uber(?! ?eats)|bolt|free ?now|taxi|gasolin|estaci[oó]n de servicio|repsol|cepsa|moeve|\bbp\b|galp|shell|petronor|ballenoil|plenoil|parking|aparcamiento|\bparq|bicing|iryo|ouigo|ryanair|vueling|iberia|peaje|autopista|telpark|empark/i],
  ['ocio', /cine|yelmo|cinesa|kinepolis|ocine|netflix|spotify|steam|playstation|psn|xbox|nintendo|ticketmaster|entradas|bolera|bowling|bolos|karting|escape|laser|billar|recreativ|arcade|parque|zoo|acuario|aquarium|discoteca|disco\b|pub\b|club\b|sala\b|padel|pádel|piscina|golf|paintball|trampolin|jump|feria|museo|teatro|concierto|festival|disney|hbo|prime video|twitch|app store|google play|apple\.com\/bill|juguet|game|ocio|fun\b|park\b/i],
  ['salud', /farmacia|parafarm|\bfarma|clinica|clínica|dentist|dental|hospital|optica|óptica|fisio|gimnas|basic.?fit|mcfit|\bgym|fitness|dir |holmes|sanitas|adeslas|veterinar|medic|médic|salud/i],
  ['casa', /ikea|leroy|bricomart|bricor|bricodepot|ferreter|bazar|chino\b|iberdrola|endesa|naturgy|holaluz|repsol luz|vodafone|movistar|orange|digi|jysk|maisons du monde|tiger|action\b|normal\b|lavander|tintorer|hogar/i],
  ['regalos', /regal|floris|flores|detalles|gift/i],
  ['compras', /amazon|zara|primark|shein|h ?& ?m|pull ?& ?bear|bershka|stradivarius|mango|lefties|kiabi|decathlon|corte ingl|mediamarkt|fnac|worten|pccomponentes|aliexpress|temu|apple|vinted|wallapop|nike|adidas|foot ?locker|jd sports|sprinter|sephora|druni|primor|douglas|kiko|tienda|shop|store|outlet|moda|zapater|calzado|libreri|papeler/i],
];

/** El comercio, en limpio, para recordar su categoría: «BOLERA OCIO CENTER S.L. 1234» → «bolera ocio center» */
export function merchantKey(m) {
  return String(m || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(s\.?\s?l\.?|s\.?\s?a\.?|s\.?\s?l\.?\s?u\.?|sl|sa|slu|ltd|inc|gmbh|sas|srl)\b\.?/g, ' ')
    .replace(/[\d*#/\\.,:;·'"()\-–—_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function guessCategory(merchant) {
  const cats = get().categories.map((c) => c.id);
  const learned = (get().settings.merchantCats || {})[merchantKey(merchant)];
  if (learned && cats.includes(learned)) return learned;
  const hit = RULES.find(([, re]) => re.test(merchant || ''));
  const id = hit ? hit[0] : 'otros';
  return cats.includes(id) ? id : cats.includes('otros') ? 'otros' : cats[0];
}

/**
 * Cuando cambias a mano la categoría de un pago de Apple Pay, Ritmo lo recuerda para ese comercio
 * y corrige los demás pagos de ese mismo sitio que se habían quedado en «Otros». Devuelve cuántos ha corregido.
 */
export function learnMerchant(merchant, categoryId) {
  const k = merchantKey(merchant);
  if (!k || k === 'apple pay') return 0;
  let fixed = 0;
  update((s) => {
    s.settings.merchantCats = { ...(s.settings.merchantCats || {}), [k]: categoryId };
    // Que no crezca sin fin: se guardan los últimos 300 comercios
    const keys = Object.keys(s.settings.merchantCats);
    if (keys.length > 300) for (const old of keys.slice(0, keys.length - 300)) delete s.settings.merchantCats[old];
    for (const e of s.expenses) if (e.source === 'applepay' && e.categoryId === 'otros' && merchantKey(e.note) === k && e.categoryId !== categoryId) { e.categoryId = categoryId; fixed++; }
  });
  return fixed;
}

/** Al actualizar: los pagos de Apple Pay que se quedaron en «Otros» se vuelven a mirar con las reglas nuevas. */
export function recategorizeOthers() {
  const list = get().expenses.filter((e) => e.source === 'applepay' && e.categoryId === 'otros' && !e.catByHand);
  const changes = list.map((e) => [e.id, guessCategory(e.note)]).filter(([, c]) => c !== 'otros');
  if (!changes.length) return 0;
  const map = new Map(changes);
  update((s) => s.expenses.forEach((e) => { if (map.has(e.id)) e.categoryId = map.get(e.id); }), { silent: true });
  return changes.length;
}

let busy = false;
/** Busca pagos nuevos en Google Calendar y los apunta. Devuelve la lista de gastos añadidos. */
export async function syncPayments() {
  if (!payOn() || busy || !G.isConfigured() || !G.wasConnected() || !G.hasToken() || !navigator.onLine) return [];
  busy = true;
  try {
    const now = new Date();
    const found = (await G.listEvents(addDays(now, -45), addDays(now, 2), { q: PAY_TAG })).filter((e) => isPayTitle(e.title));
    if (!found.length) return [];
    const seen = new Set(get().settings.payImported || []);
    const added = [], toDelete = [];
    for (const e of found) {
      toDelete.push(e.id);
      if (seen.has(e.id)) continue;
      const { amount, merchant } = parsePay(e.title);
      seen.add(e.id);
      if (!amount) continue;
      const when = e.start instanceof Date ? e.start : new Date(e.start);
      added.push({ id: uid(), amount, categoryId: guessCategory(merchant), note: merchant || 'Apple Pay', date: key(when), createdAt: when.toISOString(), source: 'applepay' });
    }
    update((s) => {
      s.expenses.push(...added);
      s.settings.payImported = [...seen].slice(-300);
      s.settings.payLastSync = Date.now();
      if (added.length) s.settings.payLastAdded = Date.now();
    }, { silent: !added.length });
    // El evento auxiliar ya no hace falta: se quita del calendario (solo los «Pago Ritmo»)
    for (const id of toDelete) { try { await G.deleteEvent(id); } catch (e) { /* se reintentará la próxima vez */ } }
    return added;
  } catch (e) { return []; }
  finally { busy = false; }
}
