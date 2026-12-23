// La web en 7 idiomas: la presentación, la privacidad y los términos. El español está escrito en cada página; los demás son
// diccionarios con la misma idea que los de la app (la clave es el texto en español, trozo a trozo) y su carpeta la dice cada
// página en <html data-textos>. Qué idioma toca se decide al principio de la página, antes de pintarla: el que se elija abajo
// del todo, el de la app si ya se usa o el del teléfono.
//
// Al cambiar un texto, cambia también su clave en cada diccionario (node tests/run.mjs avisa si falta alguna).

const raiz = document.documentElement;
export const IDIOMAS = { es: 'Español', ca: 'Català', en: 'English', fr: 'Français', pt: 'Português', it: 'Italiano', de: 'Deutsch' };
export const idioma = raiz.lang in IDIOMAS ? raiz.lang : 'es';
const lee = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, guarda = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

let dicc = {};
/** El texto en el idioma de la página. Los huecos {} se rellenan en orden: t('{} de {}', 1, 4). */
export const t = (s, ...datos) => { let i = 0; return (dicc[s] || s).replace(/\{\}/g, () => datos[i++]); };

const clave = (s) => s.replace(/\s+/g, ' ').trim();
// Se respetan los espacios de alrededor, menos delante de una coma o un punto y detrás de un apóstrofo (nell’informativa)
const cambia = (s, v) => (/^[,.:;]/.test(v) ? '' : s.match(/^\s*/)[0]) + v + (/’$/.test(v) ? '' : s.match(/\s*$/)[0]);

/** Pone la página en su idioma. Se llama una vez, antes de que empiece el viaje. */
export async function traduce() {
  try {
    if (idioma !== 'es') {
      dicc = (await import(new URL(raiz.dataset.textos + idioma + '.js', document.baseURI).href)).default;
      const paso = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), nodos = []; while (paso.nextNode()) nodos.push(paso.currentNode);
      for (const n of nodos) { const v = dicc[clave(n.data)]; if (v) n.data = cambia(n.data, v); }
      for (const [donde, at] of [['[alt]', 'alt'], ['[aria-label]', 'aria-label'], ['[placeholder]', 'placeholder'], ['meta[name=description]', 'content']]) for (const el of document.querySelectorAll(donde)) { const v = dicc[clave(el.getAttribute(at))]; if (v) el.setAttribute(at, v); }
      document.title = t(document.title);
      // Las capturas de la app también están en cada idioma: movil/ini-a.webp → movil/en/ini-a.webp
      for (const at of ['src', 'srcset']) for (const el of document.querySelectorAll(`[${at}^="movil/"], [${at}^="capturas/"]`)) el.setAttribute(at, el.getAttribute(at).replace('/', `/${idioma}/`));
      if (!lee('ritmo:v1') && !lee('ritmo:lang')) guarda('ritmo:lang', idioma); // quien abra la app por primera vez la verá en este mismo idioma
    }
  } catch (e) { raiz.lang = 'es'; } // sin diccionario, se queda en español
  raiz.classList.remove('traduciendo');
}

// El botón del idioma: se ve su nombre y, encima, la lista del teléfono (transparente)
const elige = document.querySelector('.idioma'), lista = elige.querySelector('select'); elige.querySelector('span').textContent = IDIOMAS[idioma];
lista.append(...Object.entries(IDIOMAS).map(([id, nombre]) => new Option(nombre, id, id === idioma, id === idioma))); elige.hidden = false;
lista.addEventListener('change', () => {
  guarda('ritmo:web-lang', lista.value); if (!lee('ritmo:v1')) guarda('ritmo:lang', lista.value);
  if (location.search) location.replace(location.pathname); else location.reload();
});
