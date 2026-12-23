// El viaje de la página de presentación: al bajar pasa un día entero en el lago y en cada parada sale del agua el móvil
// con una función. Aquí se decide qué se ve en cada momento (hora, cámara, móvil, luz del anillo); pintar lo hace lago.js.
import { crearLago, SOL } from './lago.js';
import { t as enIdioma } from './idiomas.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const raiz = document.documentElement, viaje = $('#viaje'), escena = $('#escena'), lienzo = $('#lago'), movil = $('#movil'), foto = $('.movil-foto'), estrellas = $('#estrellas'), pro = $('#pro'), proLago = $('#pro-lago');
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const hacia = (v, meta, dt, ms) => v + (meta - v) * (1 - Math.exp(-dt / ms));

/* La foto del móvil (movil/*.webp): dónde está el móvil dentro de ella, en partes de su ancho y su alto */
const FOTO = { razon: 1665 / 820, alto: .0563, pie: .9664, cuesta: .0118 };
const TRAMO = 1.2;                                  // pantallas que se bajan entre parada y parada

const paradas = $$('.parada').map((el, i) => ({ el, i, id: el.id, hora: +el.dataset.hora, texto: $('.texto', el), mando: $('.mando', el), reloj: $('.reloj', el), izquierda: el.dataset.lado === 'izquierda', fotos: new Map($$('.foto', el).map((im) => [im.dataset.foto, im])), foto: $('.foto', el)?.dataset.foto || null, luz: [0, .25, .25, .25, .5, .75, 1][i] }));
const porId = Object.fromEntries(paradas.map((p) => [p.id || 'portada', p])), ULTIMA = paradas.length - 1;
const ALTOS = 9.6;                                  // lo que mide el recorrido, en pantallas (el mismo número que en web.css)
let lago = null, W = 0, H = 0, PASO = 1000, ancha = false, R0 = { r: 150 };

/* ───────── Medidas: la cámara y el móvil se ajustan al hueco que deja el texto en cada pantalla ───────── */

const horizonte = (pie, r) => pie - r * .1264;      // el pie del anillo queda un poco por debajo del horizonte
// En otros idiomas el título puede ser más largo: se encoge lo justo para que quepa
function encaja() {
  const h1 = $('h1', paradas[0].el), st = getComputedStyle(paradas[0].el), hueco = paradas[0].el.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight); h1.style.fontSize = '';
  const sobra = h1.scrollWidth / hueco; if (sobra > 1.002) h1.style.fontSize = `${parseFloat(getComputedStyle(h1).fontSize) / sobra * .99}px`;
}
function mide() {
  const antes = W; W = escena.clientWidth; encaja(); H = paradas[0].el.clientHeight; PASO = viaje.offsetHeight / ALTOS * TRAMO; ancha = matchMedia('(min-width: 860px), (min-width: 600px) and (max-height: 520px)').matches;      // la misma condición que en web.css
  const lado = Math.min(W * .2, 280);
  for (const p of paradas) {
    const fin = p.texto ? p.texto.offsetTop + p.texto.offsetHeight : 0, mando = p.mando && !ancha ? p.mando.offsetTop : H - (ancha ? 0 : 20), cx = ancha ? W / 2 + (p.izquierda ? -lado : lado) : W / 2;
    if (!p.i) {
      const h1 = $('h1', p.el), pie = h1.offsetTop + h1.offsetHeight, letra = parseFloat(getComputedStyle(h1).fontSize), bajo = $('.portada-bajo', p.el).offsetTop, techo = pie - letra * (ancha ? .16 : .20);
      const r = clamp((bajo - 10 - techo) / (ancha ? 1.75 : 2.06), 84, ancha ? Math.min(W * .17, H * .30) : W * .41), sobra = Math.max(0, bajo - techo - r * 2.06), base = techo + r + sobra * .3;
      p.cam = { cx: W / 2, r, horizon: horizonte(base, r) }; p.velo = [.22, .62, 0, 0];
    } else if (p.fotos.size) {
      const linea = ancha ? H * .865 : mando - clamp(H * .07, 30, 78), hueco = linea - (ancha ? Math.max(66, H * .08) : fin + 20);
      const alto = Math.min(hueco / (ancha ? .84 : lerp(.62, .80, clamp((H - 600) / 260))), (ancha ? W * .36 : W * .80) * FOTO.razon),      // en pantallas bajas asoma menos móvil, pero más grande
         r = ancha ? Math.min(W * .19, H * .36) : Math.min(W * .43, H * .24);
      p.cam = { cx, r, horizon: linea - r * (ancha ? .30 : .40) }; p.mov = { cx, linea, alto, ancho: alto / FOTO.razon, reposo: Math.max(alto * .035, alto * (FOTO.pie - FOTO.alto) - hueco) };
      p.velo = ancha ? (p.izquierda ? [.10, .20, 0, .72] : [.10, .20, .72, 0]) : [.62, .42, 0, 0];
    } else {
      const r = ancha ? Math.min(W * .2, H * .34) : clamp((mando - fin - 26) / 1.42, 90, W * .41), base = ancha ? H * .60 : fin + 16 + r + Math.max(0, (mando - fin - 26 - r * 1.42) * .5);
      p.cam = { cx, r, horizon: horizonte(base, r) }; p.velo = ancha ? [.10, .15, .80, 0] : [.60, .40, 0, 0];
      p.cuenta = $('.cuenta', p.el); if (p.cuenta) p.cuenta.style.setProperty('--r', `${r}px`);
    }
  }
  R0 = paradas[0].cam; if (W !== antes) for (const p of paradas) { p.camV = { ...p.cam }; if (p.mov) p.movV = { ...p.mov }; }
}
// Si cambia el alto (la barra de Safari se esconde o vuelve), la cámara y el móvil van a su sitio nuevo sin saltar
function acomoda(dt) { let falta = 0; for (const p of paradas) for (const [v, m] of [[p.camV, p.cam], [p.movV, p.mov]]) if (m) for (const k in m) { const d = m[k] - v[k]; v[k] = Math.abs(d) < .05 ? m[k] : v[k] + d * (1 - Math.exp(-dt / 170)); falta = Math.max(falta, Math.abs(d)); } return falta > .05; }
const radioMinimo = (w) => { if (!W) mide(); return Math.min(...paradas.map((p) => p.cam.r), w * .4); };

/* ───────── El título: se escribe en un lienzo y el lago lo pone detrás de los montes ───────── */

const titulo = { x: 0, y: 0, w: 1, h: 1, alba: 0 };
async function escribeTitulo() {
  const h1 = $('h1', paradas[0].el), st = getComputedStyle(h1), letra = parseFloat(st.fontSize), fuente = `${st.fontWeight} ${letra}px ${st.fontFamily}`, dpr = lago.S.dpr * 1.05, m = letra * .16;
  try { await document.fonts.load(fuente, 'Tu día'); } catch (e) {}
  const s = escena.getBoundingClientRect(), caja = h1.getBoundingClientRect(), c = document.createElement('canvas'), x = c.getContext('2d');
  Object.assign(titulo, { x: caja.left - s.left - m, y: caja.top - s.top - m, w: caja.width + 2 * m, h: caja.height + 2 * m });
  c.width = Math.ceil(titulo.w * dpr); c.height = Math.ceil(titulo.h * dpr); x.scale(dpr, dpr); x.font = fuente; x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  const enBloque = 'letterSpacing' in x; if (enBloque) x.letterSpacing = st.letterSpacing;
  const sube = x.measureText('T').fontBoundingBoxAscent || letra * .95, tramo = document.createRange();
  for (const span of $$('span', h1)) {
    const t = span.firstChild; for (let i = 0; i < (enBloque ? 1 : t.length); i++) { tramo.setStart(t, i); tramo.setEnd(t, enBloque ? t.length : i + 1); const b = tramo.getBoundingClientRect(); x.fillText(enBloque ? t.data : t.data[i], b.left - caja.left + m, b.top - caja.top + m + sube); }
  }
  lago.titulo(c);
  titulo.base = titulo.y + titulo.h - m - letra * .14; asoma();
}
// Con el título quieto y el cielo limpio detrás, encima va el texto de verdad: se lee nítido en cualquier pantalla
function asoma() {
  const { base } = titulo, L = lago.S.L, antes = { ...L }; Object.assign(L, R0); titulo.libre = lago.pie(R0) - R0.r - 6 > base;
  for (let k = 0; k <= 24; k++) if (lago.despejado(titulo.x + titulo.w * k / 24, base) < .98) titulo.libre = false;
  Object.assign(L, antes); vista.nitido = null;
}

/* ───────── El móvil: se hunde, cambia de pantalla bajo el agua y vuelve a salir ───────── */

const mov = { parada: null, foto: null, fase: 'hundido', desde: 0, s: 1 }, espejo = document.createElement('canvas'); espejo.width = 246; espejo.height = 500;
const listas = new Map();
function trae(p, nombre) {
  if (!listas.has(nombre)) { const im = p.fotos.get(nombre); im.loading = 'eager'; im.removeAttribute('loading'); foto.append(im); listas.set(nombre, im.decode().catch(() => {}).then(() => im)); }
  return listas.get(nombre);
}
function refleja(im) { const x = espejo.getContext('2d'); x.clearRect(0, 0, 246, 500); x.drawImage(im, 0, 0, 246, 500); if (lago) lago.reflejo(espejo); }
async function ensena(p, nombre) { const im = await trae(p, nombre); if (mov.foto !== nombre) return; for (const o of $$('img', foto)) o.classList.toggle('is-on', o === im); refleja(im); }
function salpica(p, fuerza) { if (!lago || !p || !p.mov || quieto) return; const { cx, linea, ancho } = p.mov; for (const [d, f, t] of [[0, 1, 0], [-.36, .7, 60], [.36, .7, 110], [0, .5, 330]]) lago.onda(cx + ancho * d, linea + 3, f * fuerza, t); }

// Un brillo cruza el cristal mientras el móvil sale. La pantalla está girada: se recorta con sus cuatro esquinas
const brillo = $('.movil-brillo'), ESQUINAS = [[.0956, .1002], [.8972, .0700], [.8972, .9577], [.0956, .9534]];
function brilla(p) {
  if (quieto || !brillo.animate) return; const e = p.izquierda ? ESQUINAS.map(([x, y]) => [1 - x, y]) : ESQUINAS; brillo.style.clipPath = `polygon(${e.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(', ')})`;
  brillo.firstElementChild.animate([{ transform: 'translateX(-90%)' }, { transform: 'translateX(90%)' }], { duration: 1500, delay: 380, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
}
function mueveMovil(ahora, p) {
  const cerca = Math.abs(vista.p - p.i) < .30, quiere = p.mov && cerca ? p.foto : null, t = (ahora - mov.desde) / 1000;
  if (mov.fase !== 'hundido' && mov.parada === p && quiere && quiere !== mov.foto) { mov.foto = quiere; ensena(p, quiere); salpica(p, .8); }
  if ((mov.fase === 'fuera' || mov.fase === 'sube') && (mov.parada !== p || !cerca)) { mov.fase = 'baja'; mov.desde = ahora; mov.s0 = mov.s; salpica(mov.parada, .7); }
  else if (mov.fase === 'baja') { mov.s = mov.s0 + (1 - mov.s0) * clamp(t / .42) ** 2; if (mov.parada === p && cerca && t < .3) { mov.fase = 'sube'; mov.desde = ahora - 200; } else if (t >= .42) { mov.fase = 'hundido'; mov.s = 1; } }
  else if (mov.fase === 'hundido' && quiere) {
    const im = p.fotos.get(quiere); trae(p, quiere);
    if (im.complete && im.naturalWidth) { mov.parada = p; mov.foto = quiere; mov.fase = 'sube'; mov.desde = ahora; for (const o of $$('img', foto)) { o.style.transition = 'none'; o.classList.toggle('is-on', o === im); } refleja(im); requestAnimationFrame(() => $$('img', foto).forEach((o) => { o.style.transition = ''; })); salpica(p, 1.1); brilla(p); }
  } else if (mov.fase === 'sube') { mov.s = quieto ? 0 : Math.exp(-3.3 * t) * Math.cos(2.5 * t); if (t > 2.4 || quieto) { mov.fase = 'fuera'; mov.s = 0; } }
  const q = mov.parada, M = lago ? lago.S.movil : {}; if (!q || mov.s >= .999) { movil.style.visibility = 'hidden'; M.on = 0; return; }
  // El móvil está clavado en el lago: si la cámara se mueve, se mueve con el paisaje
  const L = vista.L, C = q.camV, z = L.r / C.r, { cx, linea, alto, ancho, reposo } = q.movV, h = alto * z, w = ancho * z, agua = L.horizon + (linea - C.horizon) * z, vaiven = quieto ? 0 : Math.sin(ahora / 900) * h * .0032;
  const hundido = lerp(reposo * z, h * .93, mov.s) + vaiven, x = L.cx + (cx - C.cx) * z - w / 2 + vista.lado * -5, y = agua - h * FOTO.pie, cuesta = q.izquierda ? -FOTO.cuesta : FOTO.cuesta, corte = h * FOTO.pie;
  movil.style.visibility = 'visible'; movil.style.width = `${w}px`; movil.style.height = `${h}px`; movil.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  movil.style.clipPath = `polygon(-10% -20%, 110% -20%, 110% ${corte + w * cuesta * .5}px, -10% ${corte - w * cuesta * .5}px)`; foto.style.transform = `translate3d(0, ${hundido}px, 0)`;
  Object.assign(M, { x, y: y + hundido, w, h, linea: agua, cuesta, on: 1 });
}

/* ───────── Qué se ve en cada momento ───────── */

const vista = { p: 0, i: -1, L: { cx: 0, r: 100, horizon: 0 }, lado: 0, ladoMeta: 0, arrastre: 0, coge: false, luz: 0, hecho: 0, destello: 0, amanece: quieto ? 1 : 0, desde: 0, nitido: null };
const bajado = () => clamp(-viaje.getBoundingClientRect().top / PASO, 0, ULTIMA);
const enHoras = (h) => { h = ((h % 24) + 24) % 24; const m = Math.floor(h * 60 / 5) * 5; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

function cambiaParada(i) {
  const antes = vista.i; vista.i = i;
  estrellas.classList.toggle('is-on', i >= porId.ninos.i); $('.baja').classList.toggle('is-on', i === 0 && vista.amanece >= 1);
  const p = paradas[i], sig = paradas[i + 1]; if (p.foto) trae(p, p.foto); if (sig && sig.foto) trae(sig, sig.foto);
  if (lago) lago.prepara([p.hora, sig ? sig.hora : 1.6]); p.llega?.(antes);
}

let ahoraAntes = 0;
function paso(ahora) {
  const dt = Math.min(80, ahora - ahoraAntes || 16); ahoraAntes = ahora; if (donde !== 'viaje') return pasoPro(ahora, dt);
  const seMueve = acomoda(dt), meta = bajado(); vista.p = quieto ? meta : hacia(vista.p, meta, dt, 110); if (Math.abs(vista.p - meta) < .0004) vista.p = meta;
  const i = Math.round(vista.p); if (i !== vista.i) cambiaParada(i);
  // Entre medias queda el paisaje solo: el texto se va antes de que se mueva la cámara, y el móvil, antes todavía
  const lejos = Math.abs(vista.p - i), lee = lejos < .40 ? i : -1; if (lee !== vista.lee || i !== vista.leeEn) { vista.lee = lee; vista.leeEn = i; paradas.forEach((q, j) => { q.el.classList.toggle('is-on', j === lee); q.el.classList.toggle('va-arriba', j < vista.p); }); }
  // Entre dos paradas la cámara viaja; cerca de cada una se queda quieta para poder leer
  const a = Math.floor(vista.p), b = Math.min(a + 1, ULTIMA), f = suave((vista.p - a - .12) / .76), A = paradas[a], B = paradas[b], L = vista.L, p = paradas[i], S = lago ? lago.S : null;
  L.cx = lerp(A.camV.cx, B.camV.cx, f); L.r = lerp(A.camV.r, B.camV.r, f); L.horizon = lerp(A.camV.horizon, B.camV.horizon, f);
  if (!vista.coge) vista.arrastre = Math.abs(vista.arrastre) < .004 ? 0 : hacia(vista.arrastre, 0, dt, 260);
  if (vista.amanece < 1) vista.amanece = clamp(vista.amanece + dt / 3000 * (1 + vista.p * 9));      // si ya se está bajando, amanece más deprisa
  const alba = vista.amanece, destino = lerp(A.hora, B.hora, f), hora = (alba < 1 ? lerp(6.25, destino, 1 - (1 - alba) ** 2.2) : destino) + vista.arrastre; vista.hora = hora;
  p.sigue?.(ahora, hora); if (p.reloj) { const t = enHoras(hora); if (p.reloj.textContent !== t) p.reloj.textContent = t; }
  // El anillo: en la portada la luz da la vuelta entera y se queda, respirando; después marca lo que llevas hecho
  const enPortada = vista.p < .4, luzMeta = enPortada ? .80 + .12 * Math.cos((ahora - vista.desde) / 1900) : 1; if (alba < 1) vista.desde = ahora;
  vista.hecho = alba < 1 ? Math.max(vista.hecho, suave(alba / .62)) : hacia(vista.hecho, enPortada ? 1 : p.luz, dt, 340); vista.luz = alba < 1 ? 1 : hacia(vista.luz, luzMeta, dt, 420);
  vista.destello = hacia(vista.destello, 0, dt, 420); vista.lado = hacia(vista.lado, vista.ladoMeta, dt, 400);
  const cercaYa = lejos < .30, quietoYa = !seMueve && vista.p === meta && !vista.arrastre && alba >= 1 && vista.destello < .01 && Math.abs(vista.luz - luzMeta) < .02 && Math.abs(vista.hecho - (enPortada ? 1 : p.luz)) < .002 && (mov.fase === 'fuera' || (mov.fase === 'hundido' && !(p.mov && cercaYa))) && Math.abs(vista.lado - vista.ladoMeta) < .01;
  if (S) {
    S.hora = hora; S.hecho = vista.hecho; S.luz = vista.luz; S.destello = vista.destello; S.deriva = quieto ? 0 : Math.sin(ahora / 5200) * 2.5 + vista.lado * 4; Object.assign(S.L, L); for (let j = 0; j < 4; j++) S.velo[j] = lerp(A.velo[j], B.velo[j], f);
    // El título sale por detrás de los montes con el sol y, al bajar, se pone igual
    const sale = 1 - (1 - suave((alba - .30) / .70)) ** 1.6, seva = suave(vista.p / .62), z = L.r / R0.r, T = S.titulo, sobre = R0.horizon - titulo.y;
    Object.assign(T, { x: L.cx + (titulo.x - R0.cx) * z, y: L.horizon - sobre * z * (sale - seva * 1.04), w: titulo.w * z, h: titulo.h * z, on: clamp(sale * 4) * clamp((.72 - vista.p) * 8), reflejo: .62 });
  }
  if (p.cuenta) p.cuenta.style.transform = `translate(calc(${L.cx}px - 50%), calc(${L.horizon + L.r * (.1264 - .47)}px - 50%))`;      // la cuenta va clavada en el anillo
  if (a === 0) { const el = paradas[0].el; el.style.setProperty('--p', clamp(vista.p * 2.4).toFixed(3)); }
  if (alba >= .52 && !paradas[0].el.classList.contains('lista')) { paradas[0].el.classList.add('lista'); if (!vista.i) $('.baja').classList.add('is-on'); }
  const enReposo = alba >= 1 && vista.p < .002 && titulo.libre; if (enReposo !== vista.nitido) { vista.nitido = enReposo; paradas[0].el.classList.toggle('nitida', enReposo); }
  mueveMovil(ahora, p); return !quietoYa;
}

/* ───────── Ritmo Pro: el mismo lienzo se muda a esa sección, de noche y con todo el anillo encendido ───────── */

let donde = 'viaje', proDesde = 0;
function pasoPro(ahora) {
  const c = $('.pro-anillo').getBoundingClientRect(), m = proLago.getBoundingClientRect(), t = (ahora - proDesde) / 1000, S = lago.S, r = c.width / 2, base = c.bottom - m.top;
  Object.assign(S.L, { cx: c.left + r - m.left, r, horizon: horizonte(base, r) }); const visto = proDesde > 0; S.hora = 25.4; S.hecho = visto ? suave(t / 2.1) : 0; S.luz = visto ? 1 : 0; S.destello = visto && t > 2 ? Math.exp(-(t - 2) * 2.2) : 0; S.deriva = quieto ? 0 : Math.sin(ahora / 5200) * 2.5; S.titulo.on = 0; S.movil.on = 0; S.velo = [.1, .35, 0, 0];
  if (!visto && c.top < innerHeight * .82) proDesde = quieto ? 1 : ahora; return visto && t < 4;
}
// Si se suelta a medio camino entre dos paradas, la página acaba de llegar ella sola, siempre hacia donde ibas
let tocando = false, conRueda = false, ultimoGesto = -1e6, espera = 0, pAntes = 0, sentido = 1;
function asienta() {
  clearTimeout(espera); if (quieto) return; espera = setTimeout(() => {
    if (tocando || performance.now() - ultimoGesto > 6000) return; const q = bajado(), a = Math.floor(q), f = q - a, poco = conRueda ? .03 : .12; if (q >= ULTIMA || f < .012 || f > .988) return;
    irA(sentido > 0 ? (f > poco ? a + 1 : a) : (f < 1 - poco ? a : a + 1));
  }, 150);
}
for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, (e) => { tocando = e.touches.length > 0; conRueda = false; ultimoGesto = performance.now(); if (!tocando) asienta(); }, { passive: true });
for (const t of ['wheel', 'keydown']) addEventListener(t, () => { conRueda = true; ultimoGesto = performance.now(); }, { passive: true });
const barra = $('.nav'), hojas = $$('.hoja');
function alBajar() {
  const q = bajado(); if (Math.abs(q - pAntes) > .0005) sentido = q > pAntes ? 1 : -1; pAntes = q; asienta();
  const enHoja = (y) => hojas.some((h) => { const c = h.getBoundingClientRect(); return c.top <= y && c.bottom > y; }), alto = innerHeight; barra.classList.toggle('on-lago', !enHoja(34) && $('.foot').getBoundingClientRect().top > 34); barra.classList.toggle('con-fondo', $('.pro .lead').getBoundingClientRect().top < 70);
  if (!lago) return; const h = hojas[0].getBoundingClientRect(), cerca = pro.getBoundingClientRect(), visto = cerca.top < alto && cerca.bottom > 0;
  if (h.top > -30 && donde !== 'viaje') { donde = 'viaje'; lienzo.classList.remove('en-pro'); document.body.prepend(lienzo); lago.S.velo = [0, 0, 0, 0]; lago.mide(); }
  else if (h.top <= -30 && h.bottom < alto * 2.2 && donde !== 'pro') { donde = 'pro'; lienzo.classList.add('en-pro'); proLago.append(lienzo); movil.style.visibility = 'hidden'; lago.mide(); }
  lago.muestra(donde === 'viaje' ? h.top > 0 : visto || h.bottom < alto * 1.4 && cerca.bottom > 0); lago.despierta(); colorea();
}
// La barra de estado del teléfono va del color del cielo, y blanca o negra sobre la hoja
const tono = $('meta[name=theme-color]'); let LOOK = null, colorAntes = ''; import('../js/scene/look.js').then((m) => { LOOK = m.LOOK; }).catch(() => {});
function colorea() {
  const claro = barra.classList.contains('on-lago'); let c = getComputedStyle(raiz).getPropertyValue('--bg').trim();
  if (claro) { const h = donde === 'pro' ? 25 : vista.hora || 7, k = h > 22.5 || h < 6 ? 'n1' : h < 6.8 ? 'a2' : h < 9 ? 'd045' : h < 12 ? 'd180' : h < 17 ? 'd500' : h < 20 ? 'd820' : h < 21.3 ? 'd955' : 'o3', v = LOOK ? LOOK[k].sky[0].map((x) => Math.round(x * .82)) : [30, 42, 82]; c = `rgb(${v})`; }
  if (c !== colorAntes) { colorAntes = c; tono.content = c; }
}

/* ───────── Gestos: deslizar a los lados mueve las horas; tocar el agua hace ondas ───────── */

let dedo = null, ultimaOnda = 0; const esNoche = () => { const h = ((vista.hora % 24) + 24) % 24; return h > 22.3 || h < 5.6; };
escena.addEventListener('pointerdown', (e) => { if (e.target.closest('a, .says, .misiones') || e.button) return; dedo = { x: e.clientX, y: e.clientY, id: e.pointerId, base: vista.arrastre, va: false, boton: !!e.target.closest('button') }; if (lago && !dedo.boton && !quieto && !lago.onda(e.clientX, e.clientY, 1) && esNoche() && lago.despejado(e.clientX, e.clientY) > .9) lago.fugaz(e.clientX, e.clientY); });
escena.addEventListener('pointermove', (e) => {
  if (dedo && e.pointerId === dedo.id) {
    const dx = e.clientX - dedo.x, dy = e.clientY - dedo.y; if (!dedo.va && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.2) { dedo.va = true; dedo.x = e.clientX; vista.coge = true; try { escena.setPointerCapture(e.pointerId); } catch (err) {} escena.classList.add('is-moviendo'); }
    if (dedo.va) { vista.arrastre = dedo.base + (e.clientX - dedo.x) / Math.min(W, 700) * 14; if (lago) lago.despierta(); }
  }
  if (e.pointerType === 'mouse' && !quieto) { vista.ladoMeta = (e.clientX / W - .5) * 2; if (lago) { const t = performance.now(); if (t - ultimaOnda > 130 && Math.hypot(e.movementX, e.movementY) > 3) { ultimaOnda = t; lago.onda(e.clientX, e.clientY, .28); } lago.despierta(); } }
});
const suelta = (e) => { if (dedo && e.pointerId === dedo.id) { if (dedo.va) escena.addEventListener('click', (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true }); setTimeout(() => {}, 0); dedo = null; vista.coge = false; escena.classList.remove('is-moviendo'); if (lago) lago.despierta(); } };
for (const t of ['pointerup', 'pointercancel']) escena.addEventListener(t, suelta);

/* ───────── Lo que se puede tocar en cada parada ───────── */

const elige = (p, nombre) => { p.foto = nombre; $$('[data-foto]', p.mando).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.foto === nombre))); };
{ // Inicio a cuatro horas del día: con los botones o deslizando
  const p = porId.inicio, botones = $$('.horas button', p.el), LUZ = { 'ini-a': .25, 'ini-b': .5, 'ini-c': .75, 'ini-d': 1 }; let fijo = 0, manda = false;
  const mas = (h) => botones.reduce((m, b) => { const d = Math.abs(((h - b.dataset.hora + 36) % 24) - 12); return d < m.d ? { d, b } : m; }, { d: 99 }).b;
  botones.forEach((b) => b.addEventListener('click', () => { manda = true; const meta = b.dataset.hora - p.hora, desde = vista.arrastre, t0 = performance.now(); fijo++; const yo = fijo; vista.coge = true; const va = (t) => { if (yo !== fijo || dedo?.va || vista.i !== p.i) { if (yo === fijo) vista.coge = false; return; } const k = quieto ? 1 : suave((t - t0) / 1100); vista.arrastre = lerp(desde, meta, k); if (lago) lago.despierta(); requestAnimationFrame(va); }; requestAnimationFrame(va); }));
  p.sigue = (t, h) => { const b = mas(h); if (b && b.dataset.foto !== p.foto && Math.abs(vista.p - p.i) < .3) { elige(p, b.dataset.foto); p.luz = LUZ[p.foto]; } };
  p.llega = () => { p.fotos.forEach((_, n) => trae(p, n)); if (manda || quieto) return; manda = true; const guion = [1, 2, 3, 0]; let n = 0; const turno = () => { if (vista.i !== p.i || dedo) return; if (n < guion.length) { botones[guion[n++]].click(); setTimeout(turno, n === guion.length ? 0 : 2300); } }; setTimeout(turno, 2600); };
}
{ // Rit: cada frase enseña su pantalla. La primera vez pasan solas; si tocas una, mandas tú
  const p = porId.rit, frases = $$('.say', p.el); let demo = 0, tocado = false;
  const di = (b) => { elige(p, b.dataset.foto); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: quieto ? 'auto' : 'smooth' }); vista.destello = 1; };
  frases.forEach((b) => b.addEventListener('click', () => { clearTimeout(demo); tocado = true; di(b); }));
  p.llega = () => { p.fotos.forEach((_, n) => trae(p, n)); if (tocado || quieto) return; const turnos = [1, 2, 0]; const sigue = () => { if (vista.i !== p.i || tocado) return; if (turnos.length) { const b = frases[turnos.shift()]; elige(p, b.dataset.foto); b.parentElement.scrollTo({ left: b.offsetLeft - (b.parentElement.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); vista.destello = 1; demo = setTimeout(sigue, 3000); } else tocado = true; }; clearTimeout(demo); demo = setTimeout(sigue, 3200); };
}
{ // Tareas: cada una que marcas enciende un trozo del anillo gigante
  const p = porId.tareas, botones = $$('.tareas button', p.el), cuenta = $('.cuenta b', p.el), debajo = $('.cuenta span', p.el); let tocado = false;
  const pinta = (fiesta) => { const n = botones.filter((b) => b.getAttribute('aria-pressed') === 'true').length, q = botones.length - n; p.luz = n / botones.length; cuenta.textContent = q ? enIdioma('{} de {}', n, botones.length) : enIdioma('¡Hecho!'); debajo.textContent = q > 1 ? enIdioma('Te quedan {} tareas', q) : enIdioma(q ? 'Te queda 1 tarea' : 'Día completado'); if (fiesta) { vista.destello = q ? .8 : 1.6; if (!q && lago && !quieto) for (let k = 0; k < 4; k++) lago.onda(p.cam.cx + (k - 1.5) * p.cam.r * .62, lago.pie(p.cam) + 12, 1.1, k * 120); } if (lago) lago.despierta(); };
  const marca = (b) => { const si = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(si)); pinta(si); };
  botones.forEach((b) => b.addEventListener('click', () => { tocado = true; marca(b); }));
  p.llega = () => { if (!tocado && !quieto) setTimeout(() => { if (vista.i === p.i && !tocado) { tocado = true; marca(botones[1]); } }, 1500); };
}
{ // Gastos: los pagos entran solos, uno detrás de otro
  const p = porId.gastos, filas = $$('.pagos li', p.el); let n = 0, reloj = 0, vistos = false;
  const una = () => { if (vista.i !== p.i) return; if (ancha) { if (vistos) return; vistos = true; filas.forEach((f, i) => f.animate([{ opacity: 0, transform: 'translateY(26px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 450 + i * 420, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' })); return; }
    filas.forEach((f, i) => { const si = i === n % filas.length, era = f.dataset.on === '1'; f.dataset.on = si ? '1' : ''; f.style.visibility = si || era ? 'visible' : 'hidden'; if (si) f.animate([{ opacity: 0, transform: 'translateY(22px) scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' }); else if (era) f.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-16px) scale(.96)' }], { duration: 320, fill: 'forwards', easing: 'ease-in' }).finished.then((a) => { f.style.visibility = 'hidden'; a.cancel(); }).catch(() => {}); });
    if (n) salpica(p, .45); n++; clearTimeout(reloj); if (!quieto) reloj = setTimeout(una, 2600); };
  p.llega = () => una();
}
{ // Niños: cada misión da estrellas, que vuelan al cielo y se quedan hasta la noche
  const p = porId.ninos, botones = $$('.misiones button', p.el), SITIOS = { alto: [[.10, .47], [.91, .42], [.90, .60], [.09, .63]], ancho: [[.435, .16], [.93, .13], [.965, .34], [.47, .40]] }; let k = 0, tocado = false;
  const vuela = (desde) => { const [sx, sy] = SITIOS[ancha ? 'ancho' : 'alto'][k++ % 4], s = escena.getBoundingClientRect(), c = desde.getBoundingClientRect(), x0 = c.left + c.width / 2 - s.left, y0 = c.top + c.height / 2 - s.top, x1 = sx * W, y1 = sy * H, el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.setAttribute('viewBox', '0 0 24 24'); el.innerHTML = '<use href="#i-estrella"/>'; estrellas.append(el);
    el.animate([{ transform: `translate(${x0}px, ${y0}px) scale(.5)` }, { transform: `translate(${lerp(x0, x1, .45)}px, ${Math.min(y0, y1) - 40}px) scale(1.7) rotate(150deg)`, offset: .55 }, { transform: `translate(${x1}px, ${y1}px) scale(1) rotate(288deg)` }], { duration: quieto ? 1 : 1250, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'forwards' });
    if (!quieto) el.animate([{ opacity: 1 }, { opacity: .55 }, { opacity: 1 }], { duration: 2600 + k * 370, delay: 1300, iterations: Infinity }); };
  const gana = (b) => { if (b.getAttribute('aria-pressed') === 'true') return; b.setAttribute('aria-pressed', 'true'); const n = b.textContent.includes('+2') ? 2 : 1; for (let j = 0; j < n; j++) setTimeout(() => vuela($('em', b)), j * 170); vista.destello = 1; salpica(p, .5); if (lago) lago.despierta(); };
  botones.forEach((b) => b.addEventListener('click', () => { tocado = true; gana(b); }));
  p.llega = () => { if (!tocado && !quieto) setTimeout(() => { if (vista.i === p.i && !tocado) { tocado = true; gana(botones[0]); } }, 1700); };
}
{ // Noche: al llegar cruza el cielo una estrella fugaz. Después sale otra donde se toque el cielo
  const p = porId.noche; let hecha = false;
  p.llega = () => { if (hecha || quieto || !lago) return; hecha = true; setTimeout(() => { if (vista.i === p.i) if (ancha) lago.fugaz(W * .93, H * .13, -W * .30, H * .13); else { const y = p.texto.offsetTop + p.texto.offsetHeight; lago.fugaz(W * 1.04, y - 6, -W * .86, 22); } }, 1700); };
}
// Con el teclado se puede llegar a un botón de otra parada: la página va hasta ella
escena.addEventListener('focusin', (e) => { const i = paradas.findIndex((p) => p.el.contains(e.target)); if (i >= 0 && i !== vista.i && e.target.matches(':focus-visible')) irA(i, 'auto'); });
export function irA(i, behavior = quieto ? 'auto' : 'smooth') { scrollTo({ top: viaje.getBoundingClientRect().top + scrollY + i * PASO + 1, behavior }); }
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'), i = a ? paradas.findIndex((p) => p.id && `#${p.id}` === a.getAttribute('href')) : -1; if (i > 0) { e.preventDefault(); irA(i); history.replaceState(null, '', a.getAttribute('href')); } });

/* ───────── En marcha ───────── */

async function sinLago() { // Sin gráficos 3D: el paisaje fijo de la app, y el resto igual
  lago = null; raiz.classList.remove('con-lago'); raiz.classList.add('con-foto'); vista.amanece = 1; paradas[0].el.classList.add('lista'); let foto = null, ultima = '';
  try { const { createStill } = await import('../js/scene/still.js'), nuevo = lienzo.cloneNode(); lienzo.replaceWith(nuevo); foto = await createStill(nuevo, { layout: () => vista.L }); } catch (e) {}
  const cuadro = (t) => { paso(t); const i = vista.i, clave = `${i}|${paradas[i].foto}|${paradas[i].luz}|${W}`; if (foto && clave !== ultima) { ultima = clave; Object.assign(vista.L, paradas[i].cam); foto.draw(paradas[i].hora + (i === 1 ? vista.arrastre : 0), i ? paradas[i].luz : 1); } requestAnimationFrame(cuadro); }; requestAnimationFrame(cuadro);
}
export async function arranca() {
  mide(); const i = paradas.findIndex((p) => p.id && `#${p.id}` === location.hash); if (i > 0) irA(i, 'auto'); vista.p = bajado(); if (vista.p > .3) { vista.amanece = 1; paradas[0].el.classList.add('lista'); }
  addEventListener('scroll', alBajar, { passive: true });
  new ResizeObserver(() => {
    const w = W, h = H; mide(); if (!lago) return;
    if (W !== w) { escribeTitulo(); lago.mide(); } else if (H !== h) { asoma(); if (!quieto) $$('.mando, .portada-bajo').forEach((el) => el.animate([{ transform: `translateY(${h - H}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' })); }
    lago.despierta();
  }).observe(paradas[0].el);
  try { lago = await crearLago(lienzo, { radioMinimo, alPerder: sinLago, horas: vista.amanece < 1 ? [6.25, 6.6, 7.05] : [paradas[Math.round(vista.p)].hora] }); if (!lago) throw new Error('sin WebGL'); } catch (e) { await sinLago(); alBajar(); return; }
  await escribeTitulo(); raiz.classList.add('con-lago');
  lago.alPaso(paso); alBajar(); lago.despierta(); const luego = globalThis.requestIdleCallback || ((f) => setTimeout(f, 1200)); luego(() => lago && lago.baja());
}
if (location.search.includes('prueba')) globalThis.__viaje = { vista, paradas, mov, SOL, get lago() { return lago; } };
