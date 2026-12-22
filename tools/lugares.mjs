// Fabrica la lista de lugares que Ritmo lleva al teléfono (data/lugares-XX-N.bin) a partir de una tabla de comercios.
//   node --max-old-space-size=12000 tools/lugares.mjs tabla.tsv data/lugares-es-1.bin
// La tabla la saca tools/lugares.py de Overture Maps: una línea por comercio, «nombre TAB rama de Overture TAB ciudad».
// Con los 2,9 millones de España tarda un par de minutos. Solo entran los nombres que las palabras no resuelven
// (js/domain/merchants.js) y que casi siempre son lo mismo: si «Mondo» es a medias bar y gimnasio, se queda fuera.
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { byWords, plainWords } from '../js/domain/merchants.js';
import { mark, joined, withoutCity, CATS, EXACT, START, CITY, WORD } from '../js/domain/places.js';
import { categoryOf } from './lugares-categorias.mjs';

/**
 * Cuándo se fía de un nombre. Los números salen de apartar 1 de cada 20 comercios y ver cuánto acierta con ellos.
 * own: cuánto vale el nombre propio sin «Bar» o «Restaurante» delante. exact, start, word: qué parte de los sitios con ese nombre tiene que ser de la misma categoría. Las palabras valen con menos
 * sitios (wordMin) si son casi seguras (wordSure). sure: desde esta fuerza mandan las palabras de Ritmo y no hace falta guardarlo.
 */
export const RULES = { own: 0.7, exact: 0.6, real: 0.4, start: 0.85, startMin: 4, word: 0.85, wordMin: 20, wordSure: 0.95, wordSureMin: 8, sure: 2 };

/** Lo a menudo que se paga con el móvil en cada tipo de sitio: a un bar se va a diario; al dentista, no. */
const OFTEN = { comida: 1, transporte: 0.8, ocio: 0.6, compras: 0.6, casa: 0.5, salud: 0.45, regalos: 0.4, otros: 1 };
const ALL = [...CATS, 'otros'];
const SMALL = new Set('el la los las els les l lo the o a os as un una de del d i y e and en al con da do di du by'.split(' '));
/** Finales que no son una ciudad, pero sobran igual: «mocka.es», «Mocka II», «Mocka TPV» */
const TAILS = 'es com cat net eu org tpv ii iii iv bcn mad vlc online spain espana centro center shop store'.split(' ');

/** Cuenta, para cada texto, cuántos sitios lo llevan y cuánto pesa cada categoría. */
class Tally {
  constructor() { this.ids = new Map(); this.n = new Uint32Array(1 << 16); this.w = new Float32Array(ALL.length << 16); this.top = new Float32Array(ALL.length << 16); }
  add(text, cat, weight, real) {
    let id = this.ids.get(text);
    if (id === undefined) {
      this.ids.set(text, (id = this.ids.size));
      if (id === this.n.length) for (const k of ['n', 'w', 'top']) { const more = new this[k].constructor(this[k].length * 2); more.set(this[k]); this[k] = more; }
    }
    const at = id * ALL.length + cat;
    this.n[id]++; this.w[at] += weight; if (real > this.top[at]) this.top[at] = real;
  }
  /** Por cada texto: cuántos sitios, la categoría que más pesa, qué parte se lleva y lo más seguro que es pagar allí. */
  *results() {
    for (const [text, id] of this.ids) {
      let best = 0, sum = 0; const at = id * ALL.length;
      for (let c = 0; c < ALL.length; c++) { sum += this.w[at + c]; if (this.w[at + c] > this.w[at + best]) best = c; }
      yield { text, n: this.n[id], cat: best, share: this.w[at + best] / sum, real: this.top[at + best] };
    }
  }
}

const types = new Map();
/** ¿Esta palabra dice qué tipo de sitio es? «restaurante», «peluquería», «tienda»… */
const isType = (word) => {
  if (!types.has(word)) { const g = byWords(word); types.set(word, TAILS.includes(word) || /^(tienda|botiga|grup)/.test(word) || !!(g && g.cat !== 'otros' && g.force >= 2)); }
  return types.get(word);
};

/** El nombre propio, sin el tipo de sitio: «Restaurante Avareo» → «avareo», «Gevsis Bar-Restaurante» → «gevsis» */
export function properName(words) {
  const w = words.split(' '); let a = 0, b = w.length;
  while (a < b - 1 && (isType(w[a]) || (a > 0 && /^(de|del|d|da|do|y|i|e)$/.test(w[a])))) a++;
  while (b - 1 > a && (isType(w[b - 1]) || (b < w.length && SMALL.has(w[b - 1])))) b--;
  return w.slice(a, b).join(' ');
}

/** Lee la tabla: de cada comercio, su nombre en limpio y su categoría; y las ciudades que hay. */
export async function read(lines) {
  const rows = [], cities = new Map(), clean = new Map(), kinds = new Map();
  const once = (map, k, f) => { let v = map.get(k); if (v === undefined) map.set(k, (v = f(k))); return v; };
  for await (const line of lines) {
    const [name, path, city] = line.split('\t'), words = plainWords(name || ''), town = once(clean, city || '', plainWords);
    if (town.length > 2) cities.set(town, (cities.get(town) || 0) + 1);
    const c = once(kinds, path || '', categoryOf);
    if (c && words.length > 2 && words.length < 60) rows.push([words, ALL.indexOf(c.cat), c.weight]);
  }
  return { rows, cities };
}

export function build({ rows, cities }, rules = RULES) {
  const towns = new Set([...cities].filter(([, n]) => n >= 5).map(([t]) => t).concat(TAILS)), isCity = (t) => towns.has(t);
  const big = new Set([...cities].filter(([, n]) => n > 300).map(([t]) => joined(t))); // «Sevilla» a secas no es el nombre de un bar
  const exact = new Tally(), start = new Tally(), word = new Tally(), spaced = new Map();
  for (const [words, cat, real] of rows) {
    const weight = real * OFTEN[ALL[cat]], names = withoutCity(words, isCity), name = names[names.length - 1], own = properName(name);
    const add = (text, w, r) => { const k = joined(text); if (big.has(k)) return; if (!spaced.has(k)) spaced.set(k, text); exact.add(k, cat, w, r); };
    for (const text of new Set(names)) if (text.length > 2) add(text, weight, real);
    // Lo que queda sin «Bar» o «Restaurante» vale un poco menos: puede ser otro sitio que se llame igual
    if (!names.includes(own) && own.length > 3 && !towns.has(own) && !SMALL.has(own)) add(own, weight * rules.own, real * 0.7);
    const w = name.split(' ');
    for (let k = 1; k <= Math.min(w.length, 4); k++) if (!SMALL.has(w[k - 1]) && w.slice(0, k).join('').length > 3) start.add(w.slice(0, k).join(' '), cat, weight, real);
    for (const x of new Set(w)) if (x.length > 2 && !SMALL.has(x) && !towns.has(x)) word.add(x, cat, weight, real);
  }
  const parts = [], known = (text, cat) => { const g = byWords(text); return g && (g.force >= rules.sure || g.cat === ALL[cat]); };
  const pick = (kind, tally, good) => {
    const out = CATS.map(() => []);
    for (const t of tally.results()) if (t.cat < CATS.length && t.real >= rules.real && good(t) && !known(kind === EXACT ? spaced.get(t.text) : t.text, t.cat)) out[t.cat].push(mark(kind, t.text));
    out.forEach((marks, cat) => marks.length && parts.push([kind, cat, marks]));
  };
  pick(EXACT, exact, (t) => t.share >= rules.exact);
  pick(START, start, (t) => t.share >= rules.start && t.n >= rules.startMin);
  pick(WORD, word, (t) => (t.share >= rules.word && t.n >= rules.wordMin) || (t.share >= rules.wordSure && t.n >= rules.wordSureMin));
  parts.push([CITY, 255, [...towns].map((t) => mark(CITY, t))]);
  return { bytes: pack(parts), parts };
}

/** El archivo, tal como lo abre openPlaces() en js/domain/places.js. */
export function pack(parts) {
  const out = [82, 76, 50, parts.length];
  for (const [kind, cat, list] of parts) {
    const marks = [...new Set(list)].sort((a, b) => a - b), k = Math.max(0, Math.floor(Math.log2((2 ** 32 / Math.max(marks.length, 1)) * Math.LN2)));
    const body = []; let byte = 0, bits = 0, last = 0;
    const put = (b) => { byte = (byte << 1) | b; if (++bits === 8) { body.push(byte); byte = bits = 0; } };
    for (const m of marks) {
      const gap = m - last; last = m;
      for (let q = Math.floor(gap / 2 ** k); q > 0; q--) put(1);
      put(0);
      for (let j = k - 1; j >= 0; j--) put(Math.floor(gap / 2 ** j) % 2);
    }
    while (bits) put(0);
    const bytes = (n, size) => { for (let i = 0; i < size; i++) out.push((n >>> (8 * i)) & 255); };
    out.push(kind, cat); bytes(marks.length, 3); out.push(k); bytes(body.length, 4);
    for (const b of body) out.push(b);
  }
  return Uint8Array.from(out);
}

if (process.argv[1] && process.argv[1].endsWith('tools/lugares.mjs')) {
  const [, , from, to] = process.argv, t0 = Date.now();
  const data = await read(createInterface({ input: createReadStream(from, 'utf8'), crlfDelay: Infinity }));
  const { bytes, parts } = build(data);
  writeFileSync(to, bytes);
  const count = (kind) => parts.filter((p) => p[0] === kind).reduce((n, p) => n + p[2].length, 0);
  console.log(`${data.rows.length} comercios → ${to}: ${(bytes.length / 1024).toFixed(0)} KB (${count(EXACT)} nombres, ${count(START)} principios, ${count(WORD)} palabras, ${count(CITY)} ciudades) en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
