// Sitios cuyo nombre no dice qué son: «La Lola» es un bar. La lista entera de comercios se baja una vez al teléfono
// y se mira aquí dentro: el nombre de dónde has pagado no se manda a ningún sitio, ni siquiera para preguntar.
// Los nombres no van escritos en la lista, sino su huella (un número): ocupa la décima parte y no se puede leer.
// La fabrica tools/lugares.mjs. De dónde salen los datos y sus licencias: data/LEEME.txt.
import { plainWords } from './merchants.js';

export const PLACES_FILE = 'data/lugares-es-1.bin'; // al cambiar la lista, cambia el número: así el teléfono se baja la nueva
export const PLACES_CACHE = 'ritmo-lugares'; // sw.js no la borra al actualizar la app
export const CATS = ['comida', 'transporte', 'ocio', 'compras', 'casa', 'salud', 'regalos'];
/** Qué guarda cada lista: el nombre entero, cómo empieza (tiendas de una misma casa), una ciudad o una palabra que ya dice qué es. */
export const EXACT = 0, START = 1, CITY = 2, WORD = 3;

/** La huella de un texto: 32 bits (FNV-1a con mezcla final). tools/lugares.mjs usa esta misma función. */
export function mark(kind, text) {
  let x = 0x811c9dc5 ^ kind;
  for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 0x01000193);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** «La Lola», «LALOLA» y «La-Lola» son el mismo nombre; y «Quimet y Quimet», el mismo que «Quimet & Quimet». */
export const joined = (words) => words.replace(/ (?:y|i|e|and|und|et|n) /g, ' ').replace(/ /g, '');

let lists = null, loading = null;

/**
 * Abre el archivo. Cada lista trae: qué guarda, su categoría, cuántas huellas (3 bytes), k, cuántos bytes ocupa (4) y las
 * huellas en orden, escritas como el salto de una a la siguiente: salto ÷ 2^k en palotes, y el resto en k bits.
 */
export function openPlaces(bytes) {
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2]) !== 'RL2') throw new Error('lista de lugares no válida');
  const out = []; let at = 4;
  for (let n = bytes[3]; n > 0; n--) {
    const kind = bytes[at], cat = CATS[bytes[at + 1]] || null, size = bytes[at + 2] | (bytes[at + 3] << 8) | (bytes[at + 4] << 16), k = bytes[at + 5];
    const length = bytes[at + 6] | (bytes[at + 7] << 8) | (bytes[at + 8] << 16) | (bytes[at + 9] << 24), marks = new Uint32Array(size); at += 10;
    let bit = at * 8; const next = () => { const b = (bytes[bit >> 3] >> (7 - (bit & 7))) & 1; bit++; return b; };
    for (let i = 0, last = 0; i < size; i++) {
      let gap = 0; while (next()) gap++;
      for (let j = 0; j < k; j++) gap = gap * 2 + next();
      marks[i] = last += gap;
    }
    at += length; out.push({ kind, cat, marks });
  }
  lists = out;
}

const has = (marks, x) => { let a = 0, b = marks.length - 1; while (a <= b) { const m = (a + b) >> 1; if (marks[m] === x) return true; if (marks[m] < x) a = m + 1; else b = m - 1; } return false; };
const find = (kind, text) => { const x = mark(kind, text), l = lists.find((l) => l.kind === kind && has(l.marks, x)); return l ? l.cat || true : null; };

const ARTICLE = /^(?:el|la|los|las|els|les|l|lo|the|o|a|os|as) (?=.)/;
/** Lo que queda suelto al quitar la ciudad: «Mocka de Tomares» → «mocka de» → «mocka» */
const tidy = (words) => words.replace(/(?: (?:de|del|d|en|by|y|i|e|a|al))+$/, '');

/** Las maneras de leer un nombre, de la más completa a la más corta: entero, y sin la ciudad del final («Mocka Tomares» → «mocka»). */
export function withoutCity(words, isCity) {
  const w = words.split(' '), out = [words];
  for (let end = w.length - 1; end > 0; end--) if (isCity(w.slice(end).join(' '))) out.push(tidy(w.slice(0, end).join(' ')));
  return out;
}

/**
 * La categoría de un sitio según la lista, o null si no está (o si la lista aún no ha llegado al teléfono).
 * Primero su nombre exacto; luego si empieza como otros de la misma casa («Demasié Born») o como un sitio conocido, con la
 * calle o el barrio detrás («La Flauta Aribau»); y al final, palabra a palabra.
 */
export function byPlace(merchant) {
  const words = lists ? plainWords(merchant) : '';
  if (words.length < 3) return null;
  for (const name of withoutCity(words, (tail) => find(CITY, tail))) {
    const cat = find(EXACT, joined(name)) || (ARTICLE.test(name) && !find(CITY, name) && find(EXACT, joined(name.replace(ARTICLE, '')))); // «A Coruña» no es «Coruña»
    if (cat) return cat;
  }
  const w = words.split(' ');
  for (let end = w.length - 1; end > 0; end--) { const cat = find(START, w.slice(0, end).join(' ')); if (cat) return cat; }
  for (let end = w.length - 1; end > 1; end--) { const name = joined(tidy(w.slice(0, end).join(' '))), cat = name.length > 6 && find(EXACT, name); if (cat) return cat; }
  for (const word of w) { const cat = find(WORD, word); if (cat) return cat; }
  return null;
}

export const placesReady = () => !!lists;

/** Trae la lista: la guardada si está, y si no, por internet una sola vez. Si falla no pasa nada: se reintenta al volver a abrir. */
export function loadPlaces() {
  if (lists) return Promise.resolve(true);
  return (loading ||= (async () => {
    const store = 'caches' in globalThis ? await caches.open(PLACES_CACHE).catch(() => null) : null; // sin copia también vale
    try {
      let res = store && await store.match(PLACES_FILE);
      if (!res) {
        res = await fetch(PLACES_FILE);
        if (!res.ok) return false;
        if (store) { for (const old of await store.keys()) await store.delete(old); await store.put(PLACES_FILE, res.clone()).catch(() => {}); }
      }
      openPlaces(new Uint8Array(await res.arrayBuffer()));
      return true;
    } catch (e) { if (store) store.delete(PLACES_FILE).catch(() => {}); return false; } // si llegó a medias, otro día se baja entera
    finally { loading = null; }
  })());
}
