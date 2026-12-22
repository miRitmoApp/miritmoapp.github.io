// Qué es un comercio, por su nombre: «Xurreria L'Àvia» → comida. Todo se mira en el teléfono, sin preguntar a nadie.
import { SIGNS } from '../data/merchants.js';

/** El comercio, en limpio, para recordar su categoría: «BOLERA OCIO CENTER S.L. 1234» → «bolera ocio center» */
export function merchantKey(m) {
  return String(m || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(s\.?\s?l\.?|s\.?\s?a\.?|s\.?\s?l\.?\s?u\.?|sl|sa|slu|ltd|inc|gmbh|sas|srl)\b\.?/g, ' ')
    .replace(/[\d*#/\\.,:;·'"()\-–—_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const CHAR = '[a-z&]';
const pattern = (w) => w.replace(/^\*/, `${CHAR}+`).replace(/\*$/, `${CHAR}*`);
const words = (list) => `(?:${list.map(pattern).join('|')})(?= |$)`;
let signs = null;
const load = () => (signs ||= SIGNS.map(([force, cat, text]) => {
  const all = text.trim().split(/\s*,\s*/), start = all.filter((w) => w[0] === '^').map((w) => w.slice(1)), any = all.filter((w) => w[0] !== '^');
  return { force, cat, re: new RegExp([start.length && `^${words(start)}`, any.length && `(?:^| )${words(any)}`].filter(Boolean).join('|')) };
}));

/** El nombre, listo para buscar palabras. Con «&» de dos maneras: «Pull & Bear» es una marca y «Café & Bar» son dos palabras. */
function spellings(merchant) {
  const name = merchantKey(String(merchant || '').replace(/[’`´]/g, "'").replace(/ß/g, 'ss')).replace(/[^a-z& ]+/g, ' ').replace(/ ?& ?/g, '&').replace(/ +/g, ' ').trim()
    .replace(/^(?:www|https?) /, '').replace(/^(?:paypal|sumup|zettle|izettle|klarna|mollie|stripe|sq|tst) (?=[a-z])/, ''); // «PAYPAL *STEAM»: cuenta la tienda, no quien cobra
  return name.includes('&') ? [name, name.replace(/&/g, ' ').trim()] : [name];
}

/** El nombre en palabras sueltas y sin «S.L.U.», «C.B.»…: así se busca en la lista de lugares (domain/places.js). */
export const plainWords = (merchant) => { const all = spellings(merchant); return all[all.length - 1].replace(LEGAL, '$1'); };
const LEGAL = /^(.*?[a-z]{2}.*?)(?: (?:u|s ?[lac](?: ?[upl])?|c ?b|s ?l ?n ?e|s ?coop(?: (?:and|mad|v|c))?))+$/;

/** La categoría que dicen las palabras del nombre: { cat, force, word }, o null si no hay ninguna pista. */
export function byWords(merchant) {
  let best = null;
  for (const name of spellings(merchant)) for (const { force, cat, re } of load()) {
    const m = re.exec(name);
    if (m && (!best || force > best.force || (force === best.force && m.index < best.at))) best = { cat, force, at: m.index, word: m[0].trim() };
  }
  return best && { cat: best.cat, force: best.force, word: best.word };
}
