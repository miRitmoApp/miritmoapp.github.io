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
let signs = null;
const load = () => (signs ||= SIGNS.map(([force, cat, words]) => ({ force, cat, re: new RegExp(`(?:^| )(?:${words.trim().split(/\s*,\s*/).map(pattern).join('|')})(?= |$)`) })));

/** La categoría que dicen las palabras del nombre: { cat, force }, o null si no hay ninguna pista. */
export function byWords(merchant) {
  const name = merchantKey(String(merchant || '').replace(/[’`´]/g, "'").replace(/ß/g, 'ss')).replace(/ ?& ?/g, '&');
  let best = null;
  for (const { force, cat, re } of load()) {
    const m = re.exec(name);
    if (m && (!best || force > best.force || (force === best.force && m.index < best.at))) best = { cat, force, at: m.index };
  }
  return best && { cat: best.cat, force: best.force };
}
