// El recorrido del día: a qué hora corresponde cada foto de la escena y dónde está el sol (o la luna).
const RAD = Math.PI / 180;

// Zonas horarias donde el verano es en diciembre
const SOUTH = /^(Australia|Antarctica|America\/(Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|La_Paz|Lima|Sao_Paulo|Bahia|Cuiaba|Campo_Grande)|Africa\/(Johannesburg|Maputo|Harare|Windhoek|Luanda)|Pacific\/(Auckland|Fiji))/;
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };

/** Amanecer y anochecer aproximados, en horas del reloj. Sin pedir la ubicación: latitud media y la zona horaria del teléfono. */
export function sunTimes(date = new Date(), lat = SOUTH.test(zone()) ? -34 : 40.4) {
  const start = Date.UTC(date.getFullYear(), 0, 0), day = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 864e5;
  const decl = -23.44 * Math.cos((360 / 365) * (day + 10) * RAD), b = (360 / 365) * (day - 81) * RAD;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minutos
  const cosH = (Math.sin(-.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD)) / (Math.cos(lat * RAD) * Math.cos(decl * RAD));
  const half = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD / 15;
  // El huso del reloj en invierno es el de su meridiano, salvo en Europa occidental, que va adelantada
  const off = -date.getTimezoneOffset() / 60, winter = -Math.max(new Date(date.getFullYear(), 0, 1).getTimezoneOffset(), new Date(date.getFullYear(), 6, 1).getTimezoneOffset()) / 60;
  const lon = winter === 1 ? 2 : winter * 15, noon = 12 - lon / 15 + off - eot / 60;
  return { rise: noon - half, set: noon + half };
}

const DAY = [['d045', .045], ['d100', .10], ['d180', .18], ['d300', .30], ['d500', .5], ['d700', .70], ['d820', .82], ['d900', .90], ['d955', .955]];
/** Las fotos en orden de hora. Entre dos fotos se funden. */
export function track({ rise, set }) {
  const len = set - rise, n0 = set + 1.35, n1 = rise + 24 - 1.35, at = (h) => ((h % 24) + 24) % 24;
  return [['a3', rise - 1.05], ['a2', rise - .6], ['a1', rise - .25], ['d000', rise + .04], ...DAY.map(([k, u]) => [k, rise + u * len]), ['d1000', set - .04], ['o1', set + .25], ['o2', set + .6], ['o3', set + 1.05],
    ['n1', n0 + (n1 - n0) * .12], ['n2', n0 + (n1 - n0) * .5], ['n3', n0 + (n1 - n0) * .88]].map(([key, h]) => ({ key, h: at(h) })).sort((a, b) => a.h - b.h);
}
/** Las dos fotos que tocan a la hora h y cuánto hay de la segunda (0–1). */
export function frameAt(list, h) {
  h = ((h % 24) + 24) % 24; let i = list.findIndex((x) => x.h > h); if (i < 0) i = 0;
  const b = list[i], a = list[(i + list.length - 1) % list.length], span = (b.h - a.h + 24) % 24 || 24, f = ((h - a.h + 24) % 24) / span;
  return { a: a.key, b: b.key, f: f * f * (3 - 2 * f) };
}
/** Posición del sol o la luna sobre el anillo (0 = base izquierda, 1 = base derecha) y cuánto se ve. */
export function orbAt({ rise, set }, h) {
  h = ((h % 24) + 24) % 24; const u = (h - rise) / (set - rise);
  if (u > -.035 && u < 1.035) return { moon: false, u, seen: Math.min(1, Math.max(0, Math.min(u + .035, 1.035 - u) / .05)) };
  const n0 = set + .8, n1 = rise + 24 - .8, k = ((h < rise ? h + 24 : h) - n0) / (n1 - n0);
  return { moon: true, u: k, seen: Math.min(1, Math.max(0, Math.min(k, 1 - k) / .06)) };
}
