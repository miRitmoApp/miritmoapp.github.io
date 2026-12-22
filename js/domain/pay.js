// Pagos con Apple Pay que se apuntan solos en Gastos.
// Cómo llega el pago: una automatización de la app Atajos («Transacción») crea, al pagar, un evento en tu
// Google Calendar titulado «Pago Ritmo · 4,50 € · Mercadona». Ritmo lo lee al abrirse, lo apunta como gasto
// y borra ese evento auxiliar (nunca toca ningún otro evento). Así funciona sin servidor y sin dar datos a nadie.
import { get, update } from '../core/store.js';
import { uid } from '../core/dom.js';
import { key, addDays } from '../core/dates.js';
import * as G from '../services/google.js';
import { merchantKey, byWords } from './merchants.js';
import { byPlace, loadPlaces, placesReady } from './places.js';

export { merchantKey };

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

/**
 * Categoría según el comercio. Primero lo que Ritmo ha aprendido de ti (si un día cambiaste «Bolera Ocio Center» a Ocio,
 * los siguientes pagos allí ya van a Ocio); si no, por lo que dice su nombre: «Bar Tomás» (domain/merchants.js); si no dice
 * nada claro, por la lista de comercios: «La Lola» es un bar (domain/places.js); y si tampoco está, por una pista floja: «Casa Pepe».
 * Apple Pay solo le pasa a Atajos el importe y el nombre del comercio: ni la ubicación ni la categoría de Wallet.
 * Con spoken (un gasto dictado a Rit) la lista no se mira: «multa» o «chaqueta» son lo que has pagado, no el nombre de un bar.
 */
export function guessCategory(merchant, { spoken = false } = {}) {
  const cats = get().categories.map((c) => c.id), or = (id) => (cats.includes(id) ? id : null), words = byWords(merchant) || {};
  return or(learned(merchant)) || (words.force >= 2 && or(words.cat)) || (!spoken && or(byPlace(merchant))) || or(words.cat) || or('otros') || cats[0];
}

/** Lo que has enseñado tú. «Boldú» vale también para «Boldú Gran Via», pero «Bar» no vale para todos los bares. */
function learned(merchant) {
  const mine = get().settings.merchantCats || {}, name = merchantKey(merchant);
  if (mine[name]) return mine[name];
  const generic = (k) => [0.5, 1, 1.5, 3, 3.5].includes((byWords(k) || {}).force); // «restaurante», «tienda»: un tipo de sitio, no un nombre
  const same = Object.keys(mine).filter((k) => k.length > 4 && name.startsWith(`${k} `) && (k.includes(' ') || !generic(k)));
  return mine[same.sort((a, b) => b.length - a.length)[0]];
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
  update((s) => s.expenses.forEach((e) => { if (map.has(e.id)) e.categoryId = map.get(e.id); })); // sin silent: si estás en Gastos, se ve al momento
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
    await Promise.race([loadPlaces(), new Promise((ok) => setTimeout(ok, 4000))]); // la lista de comercios dice qué es cada uno; si tarda, no se espera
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
      if (!placesReady()) s.settings.recatAt = null; // apuntados sin la lista: se vuelven a mirar cuando llegue (main.js)
    }, { silent: !added.length });
    // El evento auxiliar ya no hace falta: se quita del calendario (solo los «Pago Ritmo»)
    for (const id of toDelete) { try { await G.deleteEvent(id); } catch (e) { /* se reintentará la próxima vez */ } }
    return added;
  } catch (e) { return []; }
  finally { busy = false; }
}
