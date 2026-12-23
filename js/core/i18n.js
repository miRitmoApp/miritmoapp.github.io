// Idiomas de Ritmo. La app está escrita en español; los demás idiomas son diccionarios (js/i18n/xx.js)
// que traducen el texto justo antes de que se vea. Así el código de cada sección sigue igual.
//
// Para añadir un texto nuevo: escríbelo en español como siempre y añade su traducción a cada diccionario.
// Si lleva datos que cambian (números, nombres…), la clave usa huecos: «Te quedan {n} tareas» → «{n} tasks left».
//   {n}  = un número (12, 3,5, 1.200)
//   {}   = cualquier texto (también se traduce, si está en el diccionario)
//   En la traducción, {1}, {2}… cambian el orden de los huecos si hace falta.

export const LANGS = [
  { id: 'es', name: 'Español', locale: 'es-ES' },
  { id: 'ca', name: 'Català', locale: 'ca-ES' },
  { id: 'en', name: 'English', locale: 'en-GB' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' },
  { id: 'pt', name: 'Português', locale: 'pt-PT' },
  { id: 'it', name: 'Italiano', locale: 'it-IT' },
  { id: 'de', name: 'Deutsch', locale: 'de-DE' },
];
const KEY = 'ritmo:lang';

function readLang() {
  try {
    const l = (JSON.parse(localStorage.getItem('ritmo:v1') || '{}').settings || {}).lang || localStorage.getItem(KEY);
    if (LANGS.some((x) => x.id === l)) return l;
  } catch (e) {}
  return 'es';
}

const LANG = readLang();
export const lang = () => LANG;
export const locale = () => LANGS.find((x) => x.id === LANG).locale;
export const isSpanish = () => LANG === 'es';
/** Entre comillas, como se escriben en cada idioma: «…», “…”, „…“ */
export const quote = (s) => ({ en: `“${s}”`, de: `„${s}“`, fr: `«\u00a0${s}\u00a0»` }[LANG] || `«${s}»`);

/** Guarda el idioma y recarga la app para que todo salga en el idioma nuevo. */
export function setLang(id) {
  try { localStorage.setItem(KEY, id); } catch (e) {}
}

/* ---------- Diccionario ---------- */
let exact = new Map();     // «Ajustes» → «Settings»
let patterns = [];         // [{ re, out, holes }]
const cache = new Map();
// Para revisar traducciones: en la consola, localStorage.setItem('ritmo:i18n-debug', '1') y recarga.
// Lo que salga sin traducir se apunta en window.ritmoMissing (incluye también textos del usuario).
const DEBUG = (() => { try { return !!localStorage.getItem('ritmo:i18n-debug'); } catch (e) { return false; } })();
const missing = new Set();
if (DEBUG && typeof window !== 'undefined') window.ritmoMissing = missing;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NUM = '([-+−]?\\d[\\d.,:]*)';

function compile(dict) {
  for (const [k, v] of Object.entries(dict)) {
    if (!/\{n?\}/.test(k)) { exact.set(norm(k), v); continue; }
    const holes = [];
    const src = k.split(/(\{n?\})/).map((part) => {
      if (part === '{}') { holes.push('t'); return '(.+?)'; }
      if (part === '{n}') { holes.push('n'); return NUM; }
      return esc(part.replace(/\s+/g, ' '));
    }).join('');
    // Cuanto más texto fijo tiene una clave, antes se prueba (es más concreta)
    patterns.push({ re: new RegExp(`^${src.trim()}$`, 's'), out: v, holes, weight: k.replace(/\{n?\}/g, '').length });
  }
  patterns.sort((a, b) => b.weight - a.weight);
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();

/** En catalán, «de», «el», «del» y «al» se apostrofan según lo que venga: «d'octubre», «l'11», «de l'1». */
const APOS = { de: "d'", el: "l'", del: "de l'", al: "a l'" };
const aposVowel = (v) => /^(?:h?[aeiouàèéíòóú]|11?(?![\d.,:]))/i.test(v) && !/^h?[iu][aeou]/i.test(v);
function elide(out, vals) {
  let i = 0;
  return out.replace(/(?:(?<![\p{L}'])(de|el|del|al) )?\{(\d?)n?\}/giu, (all, w, d) => {
    const v = String((d ? vals[+d - 1] : vals[i++]) ?? '');
    if (!w || !(w.toLowerCase() === 'de' ? aposVowel(v) : /^11?(?![\d.,:])/.test(v))) return w ? `${w} ${v}` : v;
    const a = APOS[w.toLowerCase()]; return (/^\p{Lu}/u.test(w) ? a[0].toUpperCase() + a.slice(1) : a) + v;
  });
}

function fillOut(out, vals) {
  if (LANG === 'ca') return elide(out, vals);
  let i = 0;
  return out.replace(/\{(\d?)n?\}/g, (_, d) => { const v = d ? vals[+d - 1] : vals[i++]; return v == null ? '' : v; });
}

function translate(s, depth) {
  if (exact.has(s)) return exact.get(s);
  if (depth > 3) return null;
  for (const p of patterns) {
    const m = p.re.exec(s);
    if (!m) continue;
    const vals = m.slice(1).map((v, i) => (p.holes[i] === 'n' ? v : (translate(norm(v), depth + 1) ?? v)));
    return fillOut(p.out, vals);
  }
  // Trozos sueltos: «3 tareas», «Hoy · 2 eventos», «🛏️ Mi cuarto»
  let m = /^(.+?) · (.+)$/s.exec(s);
  if (m) { const a = translate(m[1], depth + 1), b = translate(m[2], depth + 1); if (a != null || b != null) return `${a ?? m[1]} · ${b ?? m[2]}`; }
  m = /^([-+]?\d[\d.,]*|[\p{Extended_Pictographic}\uFE0F\u200D]+) (.+)$/su.exec(s);
  if (m) { const b = translate(m[2], depth + 1); if (b != null) return `${m[1]} ${b}`; }
  m = /^(.+?) ([\p{Extended_Pictographic}\uFE0F\u200D]+)$/su.exec(s);
  if (m) { const a = translate(m[1], depth + 1); if (a != null) return `${a} ${m[2]}`; }
  m = /^(.+?)([.:…!?]+)$/s.exec(s);
  if (m && !/\{/.test(m[1])) { const a = exact.get(m[1]); if (a != null) return `${a}${LANG === 'fr' && /^[:!?]/.test(m[2]) ? '\u00a0' : ''}${m[2]}`; }
  return null;
}

/** Traduce un texto escrito en español al idioma elegido. Si no lo conoce, lo deja igual. */
export function t(s) {
  if (LANG === 'es' || s == null) return s;
  const str = String(s);
  if (!/\p{L}/u.test(str)) return str;
  if (cache.has(str)) return cache.get(str);
  const lead = /^\s*/.exec(str)[0], tail = /\s*$/.exec(str)[0];
  const core = norm(str);
  const tr = translate(core, 0);
  const res = tr == null ? str : lead + tr + tail;
  if (tr == null && DEBUG && /[a-záéíóúñ]{2,}/i.test(core)) missing.add(core);
  if (cache.size > 4000) cache.clear();
  cache.set(str, res);
  return res;
}

/* ---------- Traducción de la pantalla ---------- */
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const done = new WeakMap(); // nodo de texto → lo último que escribimos en él
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'svg', 'path']);

// Lo que no se separa al cambiar de línea: «17:00 – 18:00», «12 €» y, en francés, el espacio de «?», «!», «:» y las comillas.
// En catalán, el mismo apóstrofo curvo que usa el sistema en las fechas («d’octubre»)
function tidy(s) {
  const r = s.replace(/(\d) – (?=\d+:\d)/g, '$1\u00a0–\u00a0').replace(/(\d) (?=[€%])/g, '$1\u00a0');
  if (LANG === 'ca') return r.replace(/(?<=\p{L})'(?=[\p{L}\d«])/gu, '’');
  return LANG === 'fr' ? r.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0') : r;
}

function doText(n) {
  const v = n.data;
  if (done.get(n) === v) return;
  const p = n.parentNode;
  if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('[data-no-i18n]'))) return;
  const tr = tidy(t(v));
  if (tr !== v) n.data = tr;
  done.set(n, n.data);
}
function doAttrs(el) {
  if (el.closest && el.closest('[data-no-i18n]')) return;
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const v = el.getAttribute(a), tr = t(v);
    if (tr !== v) el.setAttribute(a, tr);
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doAttrs(root);
  if (SKIP.has(root.nodeName)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = tw.nextNode())) n.nodeType === 3 ? doText(n) : doAttrs(n);
}

/** Carga el diccionario y empieza a traducir lo que aparece en pantalla. Se llama una vez, antes que nada. */
export async function initI18n() {
  document.documentElement.lang = LANG;
  if (LANG === 'es') return;
  try {
    const mod = await import(`../i18n/${LANG}.js`);
    compile(mod.default);
  } catch (e) { console.error('No se pudo cargar el idioma', e); return; }
  const obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.body);
}
