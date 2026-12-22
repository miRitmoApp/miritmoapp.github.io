// El lago de la página de presentación. Es el paisaje de la app (las mismas fotos de ../scene/) con cuatro cosas más:
// el título, que sale por detrás de los montes y se refleja; la cámara, que se mueve al bajar por la página; el reflejo
// del móvil en el agua, y un velo oscuro donde hay texto. El recorrido (qué se ve en cada momento) está en viaje.js.
import { track, frameAt, orbAt } from '../js/scene/day.js';

const FOTOS = new URL('../scene/', import.meta.url).href;
const COPIA = 'ritmo-paisaje-1';                    // la misma copia que usa la app: quien viene de aquí ya tiene el paisaje
export const SOL = { rise: 6.9, set: 21.45 };       // un día de mayo, como en las capturas
const HORAS = new Set(['a2', 'a1', 'd000', 'd045', 'd100', 'd180', 'd500', 'd820', 'd955', 'o1', 'o3', 'n1', 'n2']);
export const RECORRIDO = track(SOL).filter((x) => HORAS.has(x.key));
const CALIDAD = [1, .8, .64, .5];                   // si el equipo no llega, se pinta con menos puntos y se recuerda
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

const VERTICES = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const PIXELES = `
precision highp float;
uniform vec2 res; uniform float px, time;             // lienzo en píxeles; píxeles por punto; segundos
uniform sampler2D bgA, bgB, fgA, fgB, hills, shape, word, tel;
uniform float mixAB;
uniform vec4 geo, bgBox, fgBox;                       // centro x, horizonte, pie del anillo, radio · dónde va cada foto
uniform float focal, eye;
uniform vec4 orb; uniform vec3 orbCol; uniform float orbGlow, moon;
uniform vec4 lit; uniform vec3 deep; uniform float stars, grain;
uniform vec4 rip[8]; uniform vec2 drift;
uniform vec4 wordBox; uniform vec2 wordOn;            // el título: dónde va · cuánto se ve y cuánto se refleja
uniform vec4 telBox; uniform vec3 telIn;              // el móvil: dónde va la foto entera · línea de flotación, inclinación y cuánto se ve
uniform vec4 velo;                                    // sombra para leer: arriba, abajo, izquierda, derecha
uniform vec4 fuga; uniform float fugaOn;              // estrella fugaz: dónde va la cabeza y hacia dónde queda la cola
float letra = 0., jit = 0.;                           // cuánto título hay en este punto (el velo no lo oscurece) · tamiz para alisar reflejos
#ifdef SEDA
#define MIRADAS 4
#else
#define MIRADAS 3
#endif

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec2 fold(vec2 p) { vec2 u = (p - bgBox.xy) / bgBox.zw; u.x = 1. - abs(1. - abs(u.x)); return u; }
vec3 photo(vec2 u) { return mix(texture2D(bgA, u).rgb, texture2D(bgB, u).rgb, mixAB); }
// Por encima de la foto el cielo sigue: el mismo color, sin rayas y cada vez más profundo
vec3 bgAt(vec2 p) {
  vec2 u = fold(p); vec3 c = photo(clamp(u, vec2(.001), vec2(.999))); if (u.y > .12) return c;
  vec3 s = (photo(vec2(.12, .004)) + photo(vec2(.37, .004)) + photo(vec2(.63, .004)) + photo(vec2(.88, .004))) * .25;
  return mix(c, s * (1. - .30 * smoothstep(0., -.9, u.y)), smoothstep(.12, -.10, u.y));
}
float hill(vec2 p) { vec2 u = fold(p); return u.y < 0. ? 0. : texture2D(hills, clamp(u, vec2(.001), vec2(.999))).r; }

vec3 glow(vec3 c, vec2 a, float soft) {
  vec2 k = vec2(a.x - geo.x, geo.z - a.y); if (lit.y < .001 || k.y < -2. * px) return c;
  float rr = length(k), ang = 1. - atan(max(k.y, 0.), k.x) / 3.14159265, any = step(.0005, lit.x);
  float dr = abs(rr - geo.w) / px, on = smoothstep(lit.x + .004, lit.x - .004, ang) * any;
  float over = max(ang - lit.x, 0.) * 3.14159265 * geo.w / px, dg = sqrt(dr * dr + over * over);
  float core = smoothstep(1.35 + soft * 1.5, .45 - soft * .5, dr) * on * (1. - .22 * soft), halo = exp(-dg / 3.2) * .55 + exp(-dg / 13.) * .24 + exp(-dg / 46.) * .085;
  c += vec3(1., .985, .96) * lit.y * lit.w * halo * any * (1. - .2 * soft); c = mix(c, vec3(1. + .8 * soft), min(1., core * lit.y * 1.4));
  float ta = 3.14159265 * (1. - lit.x); vec2 tip = vec2(cos(ta), sin(ta)) * geo.w; float dt = length(k - tip) / px;
  return c + lit.z * vec3(1., .98, .95) * (exp(-dt * dt / 7.) * .9 + exp(-dt / 11.) * .30 * lit.w);
}

float vuelta(int i) { return (float(i) + jit) * 2. / float(MIRADAS) - 1.; }
// Lo que hay detrás del anillo. En el agua (soft > 0) se mira varias veces de arriba abajo, repartidas en «e», y queda liso
vec3 world(vec2 q, float soft, vec2 e) {
  vec2 b = q + vec2(drift.x, 0.); vec3 c = vec3(0.); float land = 0.;
  if (soft < .01) { c = bgAt(b); land = hill(b); }
  else { for (int i = 0; i < MIRADAS; i++) { vec2 k = b + e * vuelta(i); k.y = min(k.y, geo.y - .5); c += bgAt(k); land += hill(k); } c /= float(MIRADAS); land /= float(MIRADAS); }
  if (stars > .01) {
    vec2 g = b / (px * 9.), id = floor(g), f = fract(g) - .5; float h = hash(id);
    if (h > .80) { vec2 o = vec2(hash(id + 7.), hash(id + 19.)) - .5; float d = length(f - o * .7) * 9.; float m = pow(hash(id + 3.), 5.); float tw = .75 + .25 * sin(time * (1. + 2. * h) + h * 60.);
      c += (1. - land) * stars * tw * (.16 + .95 * m) * smoothstep(.62 + .5 * m, .05, d) * smoothstep(geo.y + 4. * px, geo.y - 90. * px, q.y) * vec3(.92, .96, 1.) * (1. - soft * .75); }
  }
  if (fugaOn > .001) {
    vec2 g = q - fuga.xy; float k = clamp(dot(g, fuga.zw) / dot(fuga.zw, fuga.zw), 0., 1.), d = length(g - fuga.zw * k) / px;
    c += (1. - land) * fugaOn * (1. - k) * (1. - k) * vec3(.93, .96, 1.) * (exp(-d * d / 1.5) * 1.3 + exp(-d / 4.5) * .20) * (1. - .4 * soft);
  }
  // El título está en el cielo, delante de las nubes y detrás de los montes y del sol
  if (wordOn.x > .001) {
    vec2 u = (q - wordBox.xy) / wordBox.zw;
    if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) {
      float w = 0.;
      if (soft < .01) w = texture2D(word, u).a;
      else {
        vec2 lado = vec2(1.5 * soft * px, 0.);
        for (int i = 0; i < MIRADAS; i++) { vec2 k = e * 1.35 * vuelta(i); w += texture2D(word, u + (k + lado) / wordBox.zw).a + texture2D(word, u + (k - lado) / wordBox.zw).a; }
        w *= .5 / float(MIRADAS) * mix(1., wordOn.y, soft) * smoothstep(-.12, .80, u.y);
      }
      w *= wordOn.x * (1. - land); if (soft < .01) letra = w;
      c = mix(c, vec3(1.), w);
    }
  }
  vec2 o = b - orb.xy; o.y *= mix(1., .34, soft); float r = length(o) / px, R = orb.z * (1. - .25 * soft);
  float disc = smoothstep(R + .7 + soft * 3., R - .7 - soft * 2., r) * (1. - land);
  float near_ = exp(-max(r - R, 0.) / 7.) * .55 + exp(-r / 30.) * .34 + .10 / (1. + r * r / 5200.);
  vec3 face = vec3(1.9, 1.85, 1.75);
  if (moon > .5) { vec2 m = o / (px * R); float s = noise(m * 2.3 + 4.) * .6 + noise(m * 5. + 9.) * .4; face = vec3(.90, .93, .98) * (.80 + .28 * s) * (.80 + .2 * sqrt(max(0., 1. - dot(m, m)))); }
  c += orbCol * near_ * orbGlow * orb.w * (1. - land * .55); c = mix(c, face, disc * orb.w);
  float up = (geo.y - q.y) / px, fog = exp(-max(up, 0.) / 9.) * (.35 + .65 * noise(vec2(q.x / (px * 90.) + time * .018, up / 26. - time * .01)));
  return mix(c, bgAt(vec2(b.x, geo.y - 2. * px)), fog * .42);
}
vec4 metal(vec2 a) { vec2 u = (a - fgBox.xy) / fgBox.zw; if (u.x <= 0. || u.x >= 1. || u.y <= 0. || u.y >= 1.) return vec4(0.); return vec4(mix(texture2D(fgA, u).rgb, texture2D(fgB, u).rgb, mixAB), texture2D(shape, u).r); }
vec4 phone(vec2 a, float line) { vec2 u = (a - telBox.xy) / telBox.zw; if (a.y > line || u.x <= 0. || u.x >= 1. || u.y <= 0. || u.y >= 1.) return vec4(0.); return texture2D(tel, u); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), a = p + vec2(drift.y, 0.); vec3 c; float below = p.y - geo.y;
  if (below <= 0.) { vec4 f = metal(a); c = glow(world(p, 0., vec2(0.)) * (1. - f.a) + f.rgb, a, 0.); }
  else {
    float z = focal * eye / max(below, .35 * px), x = (p.x - geo.x) * z / focal; vec2 w = vec2(x, z), n = vec2(0.);
    float far_ = smoothstep(60., 6., z);
    vec2 q1 = w * vec2(.55, 1.5) + vec2(time * .10, time * .32), q2 = w * vec2(1.7, 4.1) + vec2(-time * .22, time * .55), q3 = w * vec2(5., 11.) + vec2(time * .5, -time * .9);
    n.x += (noise(q1) - .5) * .010 + (noise(q2) - .5) * .008 * far_ + (noise(q3) - .5) * .005 * far_ * far_;
    n.y += (noise(q1 + 31.) - .5) * .020 + (noise(q2 + 17.) - .5) * .018 * far_ + (noise(q3 + 5.) - .5) * .012 * far_ * far_;
    float crest = 0.;
    for (int i = 0; i < 8; i++) { vec4 r = rip[i]; if (r.w <= 0.) continue; vec2 d = w - r.xy; float L = length(d) + 1e-3, front = 1.55 * r.z, s = .16 + .10 * r.z; float e = exp(-(L - front) * (L - front) / (2. * s * s * 3.)) * exp(-r.z * 1.15) * r.w / (1. + L * .35);
      float ph = (L - front) * 13.; n += d / L * cos(ph) * e * .075; crest += sin(ph) * e; }
    float k = 2. * focal; vec2 off = vec2(n.x, n.y * .9) * k * min(1., .20 + z * .022);
    vec2 up = vec2(p.x + off.x, 2. * geo.y - p.y + off.y), ur = vec2(p.x + off.x + drift.y, 2. * geo.z - p.y + off.y);
    float deepen = smoothstep(0., 130. * px, below), soft = .35 + .65 * deepen, blur = px * (.4 + 4.2 * deepen);
    jit = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
    vec2 e = vec2(n.y * 40. * px, blur); vec3 m = world(vec2(up.x, min(up.y, geo.y - .5)), soft, vec2(e.x, -e.y)); vec4 f = vec4(0.);
#ifdef SEDA
    float tot = 0.;
    for (int i = 0; i < 7; i++) { float t = (float(i) + jit) / 3.5 - 1., g = 1. - .7 * t * t; f += g * metal(ur + vec2(e.x, -e.y) * t); tot += g; } f /= tot;
#else
    f = metal(ur);
#endif
    m = glow(m * (1. - f.a) + f.rgb, ur, soft * 1.6);
    // El móvil está más cerca que el anillo: su reflejo lo tapa
    float line = telIn.x + telIn.y * (p.x - telBox.x - telBox.z * .5), wet = p.y - line, foot = 0.;
    if (telIn.z > .001 && wet > -1. * px) {
      float far2 = clamp(wet / (240. * px), 0., 1.); vec4 t = vec4(0.); float tot2 = 0.;
      for (int i = 0; i < 5; i++) { float s = (float(i) + jit) / 2.5 - 1., g = 1. - .6 * s * s; t += g * phone(vec2(p.x + off.x * 1.15 + s * (n.y * 60. + far2 * 3.) * px, line - wet + off.y * .8 - s * px * (.5 + 7. * far2)), line); tot2 += g; }
      t *= telIn.z / tot2 * (1. - .35 * far2); m = m * (1. - t.a) + t.rgb;
      float inside = smoothstep(telBox.z * .5, telBox.z * .5 - 10. * px, abs(p.x - telBox.x - telBox.z * .5) + telBox.z * .055); foot = inside * exp(-max(wet, 0.) / (3.2 * px)) * telIn.z;
    }
    float cosT = below / sqrt(below * below + focal * focal), fr = mix(1., .02 + .98 * pow(1. - cosT, 5.), .42);
    c = mix(deep, m, fr * .97); c += crest * .10 * (.25 + m); c *= 1. - .10 * exp(-below / (5. * px)); c *= 1. - .55 * foot;
    if (p.y < geo.z) { f = metal(a); c = glow(c * (1. - f.a) + f.rgb, a, 0.); }
  }
  vec2 v = p / res; float sh = max(velo.x * smoothstep(.62, .0, v.y), velo.y * smoothstep(.48, 1., v.y)); sh = max(sh, max(velo.z * smoothstep(.60, .0, v.x), velo.w * smoothstep(.40, 1., v.x)));
  c = mix(c, c * vec3(.10, .12, .20), clamp(sh, 0., 1.) * (1. - letra)); c += (hash(p + fract(time) * 91.) - .5) * grain;
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
const DATOS = ['res', 'px', 'time', 'bgA', 'bgB', 'fgA', 'fgB', 'hills', 'shape', 'word', 'tel', 'mixAB', 'geo', 'bgBox', 'fgBox', 'focal', 'eye', 'orb', 'orbCol', 'orbGlow', 'moon', 'lit', 'deep', 'stars', 'grain', 'rip', 'drift', 'wordBox', 'wordOn', 'telBox', 'telIn', 'velo', 'fuga', 'fugaOn'];

/* ---------- Las fotos ---------- */

const archivos = new Map(), copia = async () => { try { return await caches.open(COPIA); } catch (e) { return null; } };
export function archivo(nombre) {
  if (!archivos.has(nombre)) archivos.set(nombre, (async () => {
    const url = FOTOS + nombre, store = await copia(); let res = store && await store.match(url).catch(() => null);
    if (!res) { res = await fetch(url); if (!res.ok) throw new Error(`${nombre}: ${res.status}`); if (store) store.put(url, res.clone()).catch(() => {}); }
    return res.blob();
  })().catch((e) => { archivos.delete(nombre); throw e; }));
  return archivos.get(nombre);
}
async function abre(nombre) {
  const blob = await archivo(nombre); if (globalThis.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) {} }
  const im = new Image(), url = URL.createObjectURL(blob); try { im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}

/* ---------- El lago ---------- */

/** Prepara el lago en un <canvas>. Devuelve null si el equipo no puede con él: entonces la página usa una foto fija. */
export async function crearLago(canvas, { radioMinimo, alPerder, horas = [7.3] } = {}) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false }); if (!gl) return null;
  const M = JSON.parse(await (await archivo('escena.json')).text());
  let calidad = clamp(+lee('ritmo:lago-q') || 0, 0, CALIDAD.length - 1);
  const pieza = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, pieza(gl.VERTEX_SHADER, VERTICES)); gl.attachShader(prog, pieza(gl.FRAGMENT_SHADER, (calidad > 1 ? '' : '#define SEDA\n') + PIXELES)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog); const U = Object.fromEntries(DATOS.map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const en = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(en); gl.vertexAttribPointer(en, 2, gl.FLOAT, false, 0, 0);

  const orden = RECORRIDO.map((x) => x.key);
  // Todo lo que la página puede mover, en puntos: hora, luz del anillo, cámara (L), título, móvil y velo
  const S = { hora: horas[0], hecho: 0, luz: 0, destello: 0, deriva: 0, rip: [], w: 0, h: 0, dpr: 1, L: { cx: 200, r: 150, horizon: 400 }, titulo: { x: 0, y: 0, w: 1, h: 1, on: 0, reflejo: .6 }, movil: { x: 0, y: 0, w: 1, h: 1, linea: 0, cuesta: 0, on: 0 }, velo: [0, 0, 0, 0], fuga: null };
  let vivo = true, listo = false, visible = true, raf = 0, despierto = 0, ultimo = 0, antes = 0, paso = null, nuevas = 0;

  const tex = new Map(), espera = new Map(), cola = []; let juego = 'f';
  const montes = () => (juego === 'w' ? 'montes-w.webp' : 'montes.webp'), nombres = (k) => [`${juego}-${k}.webp`, `a-${k}.webp`], hay = (k) => nombres(k).every((n) => tex.has(n)), pide = (k) => Promise.all(nombres(k).map(carga));
  function textura(fuente, formato = gl.RGB, t = gl.createTexture()) {
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, formato, formato, gl.UNSIGNED_BYTE, fuente);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function carga(nombre) {
    if (tex.has(nombre)) return Promise.resolve();
    if (!espera.has(nombre)) espera.set(nombre, abre(nombre).then((foto) => new Promise((ok) => { cola.push([nombre, foto, ok]); if (listo) pideCuadro(); else sube(9); })).catch((e) => { espera.delete(nombre); throw e; }));
    return espera.get(nombre);
  }
  // Como mucho una foto por fotograma: subirlas todas a la vez haría saltar el movimiento
  function sube(n = 1) { while (n-- && cola.length && vivo) { const [nombre, foto, ok] = cola.shift(); tex.set(nombre, textura(foto)); nuevas = 3; if (foto.close) foto.close(); espera.delete(nombre); ok(); } }
  const cerca = (h, n) => { const i = orden.indexOf(frameAt(RECORRIDO, h).a), out = []; for (let d = 1 - n; d <= n; d++) out.push(orden[(i + d + orden.length) % orden.length]); return out; };
  const suelta = (n) => { const quedan = new Set([montes(), 'forma.webp', ...cerca(S.hora, n).flatMap(nombres)]); for (const [k, t] of tex) if (!quedan.has(k)) { gl.deleteTexture(t); tex.delete(k); } };
  const parecida = (k) => { if (hay(k)) return k; const i = orden.indexOf(k), n = orden.length; for (let d = 1; d < n; d++) for (const j of [i - d, i + d]) { const c = orden[(j + n) % n]; if (hay(c)) return c; } return null; };
  const pon = (unidad, t, u) => { gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, unidad); };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const vacia = () => { const c = document.createElement('canvas'); c.width = c.height = 2; return c; };
  const letras = textura(vacia(), gl.RGBA), espejo = textura(vacia(), gl.RGBA);

  function mide() {
    const c = canvas.getBoundingClientRect(); if (!c.width) return; S.w = c.width; S.h = c.height;
    const tope = matchMedia('(pointer: coarse)').matches ? 2.3e6 : 3.6e6; S.dpr = Math.min(window.devicePixelRatio || 1, 2.6, Math.sqrt(tope / (S.w * S.h))) * CALIDAD[calidad];
    const W = Math.round(S.w * S.dpr), H = Math.round(S.h * S.dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    const otro = S.w / ((radioMinimo ? radioMinimo(S.w, S.h) : 140) * M.focal) > M.sets.f.w * .99 ? 'w' : 'f'; if (otro !== juego) { juego = otro; if (listo) Promise.all([carga(montes()), ...cerca(S.hora, 1).map(pide)]).catch(() => {}); }
    if (listo) { pinta(performance.now()); pideCuadro(); }
  }
  // Dónde va la foto del paisaje: centrada en el anillo, pero sin dejar huecos a los lados (se corre o se amplía lo justo)
  const caja = () => { const L = S.L, G = M.sets[juego], F = L.r * M.focal, borde = Math.min(24, S.w * .03), z = Math.max(1, (S.w + 2 * borde) / (G.w * F)), w = G.w * F * z, h = G.h * F * z; return { x: clamp(L.cx - w / 2, S.w + borde - w, -borde), y: L.horizon - h, w, h, z: F * z }; };
  const despejado = (x, y) => { const c = caja(), K = M.sets[juego].skyline, i = clamp((x - c.x) / c.w) * (K.length - 1), s = lerp(K[Math.floor(i)], K[Math.ceil(i)], i % 1) * c.z; return clamp((S.L.horizon - y - s) / 10 + .5); };
  /** Pie del anillo con esta cámara: queda un poco por debajo del horizonte. */
  const pie = (L = S.L) => L.horizon + L.r * M.focal * M.eye / M.dist;

  function pinta(ahora) {
    if (!vivo || !S.w) return false; const { a, b, f } = frameAt(RECORRIDO, S.hora); pide(a).catch(() => {}); pide(b).catch(() => {});
    const A = parecida(a), B = parecida(b); if (!A || !tex.has(montes()) || !tex.has('forma.webp')) return false;
    const d = S.dpr, L = S.L, F = L.r * M.focal, ka = M.keys[a], kb = M.keys[b], base = pie(), fondo = caja(), g = M.fg, T = S.titulo, P = S.movil;
    pon(0, tex.get(nombres(A)[0]), U.bgA); pon(1, tex.get(nombres(B)[0]), U.bgB); pon(2, tex.get(nombres(A)[1]), U.fgA); pon(3, tex.get(nombres(B)[1]), U.fgB); pon(4, tex.get(montes()), U.hills); pon(5, tex.get('forma.webp'), U.shape); pon(6, letras, U.word); pon(7, espejo, U.tel);
    gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform1f(U.px, d); gl.uniform1f(U.time, ahora / 1000 % 3600); gl.uniform1f(U.mixAB, f);
    gl.uniform4f(U.geo, L.cx * d, L.horizon * d, base * d, L.r * d); gl.uniform1f(U.focal, F * d); gl.uniform1f(U.eye, M.eye);
    gl.uniform4f(U.bgBox, fondo.x * d, fondo.y * d, fondo.w * d, fondo.h * d); gl.uniform4f(U.fgBox, (L.cx + g.x * F) * d, (L.horizon - g.top * F) * d, g.w * F * d, g.h * F * d);
    const o = orbAt(SOL, S.hora), an = Math.PI * (1 - o.u), ox = L.cx + Math.cos(an) * L.r, oy = base - Math.sin(an) * L.r, libre = despejado(ox, oy), bajo = 1 - clamp((base - oy) / L.r * 1.6);
    gl.uniform4f(U.orb, ox * d, oy * d, (o.moon ? 8.5 : 5.5 + 4 * bajo) * Math.max(L.r, 110) / 125, o.seen); gl.uniform1f(U.moon, o.moon ? 1 : 0);
    gl.uniform3fv(U.orbCol, o.moon ? [.62, .74, .95] : mix3([1, .97, .92], [1, .62, .30], bajo)); gl.uniform1f(U.orbGlow, (o.moon ? .42 : lerp(.40, .95, bajo)) * (.35 + .65 * libre));
    gl.uniform4f(U.lit, S.hecho, S.luz, S.destello, lerp(1, .16, lerp(ka.tone, kb.tone, f))); gl.uniform3fv(U.deep, mix3(ka.deep, kb.deep, f)); gl.uniform1f(U.stars, lerp(ka.stars, kb.stars, f)); gl.uniform1f(U.grain, 2.4 / 255);
    const rip = new Float32Array(32); S.rip = S.rip.filter((r) => ahora - r.t < 4200).slice(-8); S.rip.forEach((r, i) => rip.set([r.x, r.z, Math.max(0, ahora - r.t) / 1000, ahora < r.t ? 0 : r.a], i * 4)); gl.uniform4fv(U.rip, rip);
    gl.uniform2f(U.drift, -S.deriva * .25 * d, S.deriva * d);
    gl.uniform4f(U.wordBox, T.x * d, T.y * d, T.w * d, T.h * d); gl.uniform2f(U.wordOn, T.on, T.reflejo);
    gl.uniform4f(U.telBox, P.x * d, P.y * d, P.w * d, P.h * d); gl.uniform3f(U.telIn, P.linea * d, P.cuesta, P.on); gl.uniform4fv(U.velo, S.velo);
    const s = S.fuga, k = s ? (ahora - s.t) / s.ms : 2; if (k >= 0 && k <= 1) { const v = 1 - (1 - k) ** 1.7, cola = Math.sin(Math.PI * Math.min(1, k * 1.15)) * s.cola + 1; gl.uniform4f(U.fuga, (s.x + s.dx * v) * d, (s.y + s.dy * v) * d, -s.dx / s.largo * cola * d, -s.dy / s.largo * cola * d); gl.uniform1f(U.fugaOn, Math.min(1, k * 9) * (1 - k) ** .8); } else gl.uniform1f(U.fugaOn, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  }

  const pideCuadro = () => { if (vivo && listo && visible && !raf) raf = requestAnimationFrame(bucle); };
  function bucle(ahora) {
    raf = 0; if (!vivo || !listo || !visible) return; sube(); const rapido = paso ? paso(ahora) : false, dt = ahora - antes; antes = ahora;
    if (rapido || ahora - ultimo > 31) { ultimo = ahora; pinta(ahora); }
    if (nuevas > 0) nuevas--; else if (rapido && dt < 200) adapta(dt);
    if (rapido || cola.length || ahora < despierto) pideCuadro(); else suelta(1);
  }
  // Si va lento de forma continuada baja la calidad; si así no mejora (ahorro de batería), la deja como estaba
  let media = 16, lento = 0, prueba = null, veces = 0, fija = false;
  function adapta(dt) {
    media = media * .9 + dt * .1; lento = lento * .92 + (dt > 24 ? .08 : 0);
    if (prueba && ++veces > 40) { if (media > prueba.media * .85) { calidad = prueba.calidad; fija = true; mide(); } else guarda('ritmo:lago-q', calidad); prueba = null; lento = 0; }
    else if (!prueba && !fija && lento > .7 && calidad < CALIDAD.length - 1) { prueba = { calidad, media }; calidad++; veces = 0; lento = 0; mide(); }
  }
  const despierta = (ms = 40000) => { despierto = Math.max(despierto, performance.now() + ms); pideCuadro(); };
  const alVolver = () => { if (!document.hidden) despierta(); }, ro = new ResizeObserver(mide), perdido = (e) => { e.preventDefault(); vivo = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', alVolver); if (alPerder) alPerder(); };
  document.addEventListener('visibilitychange', alVolver); canvas.addEventListener('webglcontextlost', perdido); ro.observe(canvas);

  mide(); const primeras = horas.slice(1).flatMap((h) => cerca(h, 1)).map(pide); await Promise.all([carga(montes()), carga('forma.webp'), ...cerca(S.hora, 1).map(pide)]);
  // Las demás horas del amanecer, antes de empezar; pero si la conexión va lenta, no se espera más de un segundo y medio
  await Promise.race([Promise.allSettled(primeras), new Promise((ok) => setTimeout(ok, 1500))]); listo = true;
  return {
    S, M, pie, mide, despierta, pinta: () => pinta(performance.now()), fotos: () => [...tex.keys()],
    alPaso: (fn) => { paso = fn; pideCuadro(); },
    muestra: (si) => { if (visible === si) return; visible = si; canvas.style.visibility = si ? '' : 'hidden'; if (si) { antes = performance.now(); despierta(); } },
    /** Abre las fotos de las horas pedidas (sin prisa: una por fotograma). */
    prepara: async (horas) => { for (const h of horas) for (const k of cerca(h, 1)) if (vivo) await pide(k).catch(() => {}); },
    /** Baja a la copia del teléfono las que faltan. */
    baja: async () => { for (const k of orden) if (vivo) await Promise.all(nombres(k).map(archivo)).catch(() => {}); },
    afloja: () => suelta(3),
    titulo: (lienzo) => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); textura(lienzo, gl.RGBA, letras); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); pideCuadro(); },
    reflejo: (lienzo) => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); textura(lienzo, gl.RGBA, espejo); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); pideCuadro(); },
    /** 1 si en ese punto se ve cielo, 0 si hay monte. */
    despejado,
    /** Una estrella fugaz que sale de (x, y) y recorre (dx, dy). Se ve en el cielo y en el agua. */
    fugaz: (x, y, dx = -Math.max(120, S.w * .34), dy = Math.max(46, S.h * .085)) => { S.fuga = { x, y, dx, dy, largo: Math.hypot(dx, dy), cola: Math.min(260, S.w * .36), t: performance.now(), ms: 1150 }; despierta(4000); },
    /** Una onda en el agua donde se toca. */
    onda: (x, y, fuerza = 1, retraso = 0) => { const L = S.L, F = L.r * M.focal, abajo = y - L.horizon; if (abajo < 3) return false; const z = F * M.eye / abajo; S.rip.push({ x: (x - L.cx) * z / F, z, t: performance.now() + retraso, a: fuerza }); despierta(6000); return true; },
  };
}
function lee(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function guarda(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
