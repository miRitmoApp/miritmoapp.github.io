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

// Categoría según el comercio (se puede cambiar luego tocando el gasto)
const RULES = [
  ['comida', /mercadona|lidl|carrefour|\bdia\b|aldi|eroski|alcampo|consum|hipercor|supermerc|super\b|mcdonald|burger|kfc|telepizza|domino|pizza|starbucks|glovo|just ?eat|uber ?eats|deliveroo|restaur|\bbar\b|cafe|cafeter|panader|bakery|food|kebab|sushi|taco|tgb|vips|goiko|100 montaditos/i],
  ['transporte', /renfe|metro|\bemt\b|\btmb\b|alsa|bus\b|cabify|uber(?! ?eats)|bolt|free ?now|taxi|gasolin|repsol|cepsa|\bbp\b|galp|shell|parking|aparcamiento|bicing|iryo|ouigo|ryanair|vueling|iberia|peaje/i],
  ['ocio', /cine|yelmo|cinesa|netflix|spotify|steam|playstation|psn|xbox|nintendo|ticketmaster|entradas|bolera|museo|teatro|concierto|parque|disney|hbo|prime video|twitch|app store|google play/i],
  ['salud', /farmacia|clinica|clínica|dentist|hospital|optica|óptica|fisio|gimnas|basic.?fit|mcfit|dir |holmes|sanitas|adeslas/i],
  ['casa', /ikea|leroy|bricomart|bricor|iberdrola|endesa|naturgy|holaluz|vodafone|movistar|orange|digi|jysk|maisons du monde/i],
  ['compras', /amazon|zara|primark|shein|h ?& ?m|pull ?& ?bear|bershka|stradivarius|mango|decathlon|corte ingl|mediamarkt|fnac|aliexpress|apple|vinted|wallapop|nike|adidas|foot ?locker|jd sports|sephora|druni|primor|tienda/i],
];
function guessCategory(merchant) {
  const cats = get().categories.map((c) => c.id);
  const hit = RULES.find(([, re]) => re.test(merchant || ''));
  const id = hit ? hit[0] : 'otros';
  return cats.includes(id) ? id : cats.includes('otros') ? 'otros' : cats[0];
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
