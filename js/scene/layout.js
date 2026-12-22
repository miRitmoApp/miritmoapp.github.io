// Dónde va cada cosa en la portada de Inicio según el tamaño de la pantalla: así encaja igual en un iPhone SE,
// en uno grande, en un Android, en una tableta o en un ordenador.
const HEAD = 150, FOOT = 74; // lo que ocupa la cabecera hasta el anillo y el agua que queda debajo
export const LAP = 28;       // lo que sube la hoja de tarjetas sobre el agua
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** w: ancho de la app · screenH: alto de la pantalla · safe: la barra de estado. Devuelve centro, radio, pie del anillo, orilla y alto. */
export function sceneLayout(w, screenH, safe) {
  const fits = clamp(Math.min(w * .385, (screenH * .69 - safe - HEAD - FOOT) / 2), 96, 270);
  const r = Math.round(Math.max(fits, w * .137)); // en pantallas muy anchas, lo que dé de sí la foto
  const base = safe + HEAD + r + 4;
  return { cx: w / 2, r, base, horizon: base - r * .1264, height: base + r + FOOT };
}
