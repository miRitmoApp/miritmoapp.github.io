// Motor de la escena de Inicio: carga las fotos de cada hora, mueve el sol con el dedo y pinta en el lienzo.
// Las fotos (carpeta scene/) se guardan en el teléfono una sola vez y valen para varias versiones de la app.
import { VERTEX, FRAGMENT } from './shader.js';
import { sunTimes, track, frameAt, orbAt } from './day.js';

const BASE = new URL('../../scene/', import.meta.url).href;
export const SCENE_CACHE = 'ritmo-paisaje-1'; // el mismo nombre que en sw.js: súbelo en los dos si cambian las fotos
const UNIFORMS = ['res', 'px', 'time', 'bgA', 'bgB', 'fgA', 'fgB', 'hills', 'shape', 'mixAB', 'geo', 'bgBox', 'fgBox', 'focal', 'eye', 'orb', 'orbCol', 'orbGlow', 'moon', 'lit', 'deep', 'stars', 'calm', 'grain', 'haze', 'rip', 'drift'];
const DPR = [3, 2.2, 1.6, 1.2]; // calidades: si el teléfono no llega, baja a la siguiente y lo recuerda
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/* ---------- Los archivos ---------- */

const files = new Map(), keep = async () => { try { return await caches.open(SCENE_CACHE); } catch (e) { return null; } }; // en navegación privada puede no haber copia
/** Un archivo de la escena: de la copia del teléfono o, la primera vez, de la red. */
export function file(name) {
  if (!files.has(name)) files.set(name, (async () => {
    const url = BASE + name, store = await keep();
    let res = store && await store.match(url).catch(() => null);
    if (!res) { res = await fetch(url); if (!res.ok) throw new Error(`${name}: ${res.status}`); if (store) store.put(url, res.clone()).catch(() => {}); }
    return res.blob();
  })().catch((e) => { files.delete(name); throw e; }));
  return files.get(name);
}
export const loadMeta = async () => JSON.parse(await (await file('escena.json')).text());

/** La foto abierta y lista para usar. createImageBitmap la abre fuera del hilo principal: el dedo no lo nota. */
export async function picture(name) {
  const blob = await file(name);
  if (globalThis.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) {} }
  const im = new Image(), url = URL.createObjectURL(blob);
  try { im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}

/* ---------- La escena ---------- */

/** Prepara la escena en un <canvas>. Devuelve null si el teléfono no puede: entonces se pone la foto fija (still.js). */
export async function createScene(canvas, { layout, onLost } = {}) {
  const M = await loadMeta();
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
  if (!gl) return null;
  let quality = clamp(+read('ritmo:scene-q') || 0, 0, DPR.length - 1);
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, (quality > 1 ? '' : '#define SEDA\n') + FRAGMENT)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  const sun = sunTimes(), list = track(sun), order = list.map((x) => x.key);
  const S = { view: 12, done: 0, light: 0, flash: 0, drift: 0, rip: [], calm: 1, w: 0, h: 0, dpr: 1, L: null };
  let alive = true, on = false, visible = true, raf = 0, awake = 0, last = 0, before = 0, step = null, fresh = 0;

  /* Texturas. Abiertas ocupan mucho, así que en reposo solo se quedan las de la hora; al tocar se abren las demás */
  const tex = new Map(), wait = new Map(), queue = [];
  let set = 'f'; // f: fotos de teléfono · w: más anchas, para tabletas y ordenadores
  const hills = () => (set === 'w' ? 'montes-w.webp' : 'montes.webp'), bg = () => M.sets[set], names = (k) => [`${set}-${k}.webp`, `a-${k}.webp`];
  const has = (k) => names(k).every((n) => tex.has(n)), want = (k) => Promise.all(names(k).map(load));
  function load(name) {
    if (tex.has(name)) return Promise.resolve();
    if (!wait.has(name)) wait.set(name, picture(name).then((pic) => new Promise((ok) => { queue.push([name, pic, ok]); if (on) ask(); else upload(9); })).catch((e) => { wait.delete(name); throw e; }));
    return wait.get(name);
  }
  // Como mucho una foto por fotograma: subirlas a la tarjeta gráfica de golpe haría saltar el movimiento
  function upload(n = 1) {
    while (n-- && queue.length && alive) {
      const [name, pic, ok] = queue.shift(), t = gl.createTexture(); fresh = 3;
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic); if (pic.close) pic.close();
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      tex.set(name, t); wait.delete(name); ok();
    }
  }
  const drop = (keep) => { for (const [n, t] of tex) if (!keep.has(n)) { gl.deleteTexture(t); tex.delete(n); } };
  const rest = () => { const { a, b } = frameAt(list, S.view); drop(new Set([...names(a), ...names(b), hills(), 'forma.webp'])); };
  const bind = (unit, name, u) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex.get(name)); gl.uniform1i(u, unit); };
  /** La hora ya abierta que más se parece, mientras llega la buena. */
  const nearest = (k) => { if (has(k)) return k; const i = order.indexOf(k), n = order.length; for (let d = 1; d < n; d++) for (const j of [i - d, i + d]) { const c = order[(j + n) % n]; if (has(c)) return c; } return null; };

  function size() {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    S.w = r.width; S.h = r.height; S.dpr = Math.min(window.devicePixelRatio || 1, DPR[quality]); S.L = layout(S.w, S.h);
    const W = Math.round(S.w * S.dpr), H = Math.round(S.h * S.dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    const next = S.w / (S.L.r * M.focal) > M.sets.f.w * .99 ? 'w' : 'f'; if (next !== set) { set = next; if (on) { const { a, b } = frameAt(list, S.view); Promise.all([load(hills()), want(a), want(b)]).catch(() => {}); } }
    ask(); if (on) draw(performance.now()); // cambiar el tamaño borra el lienzo
  }
  // Altura de los montes en cada punto, para que el sol salga de detrás de la cumbre
  const behind = (x, y) => { const L = S.L, f = L.r * M.focal, G = bg(), K = G.skyline, u = (x - L.cx) / (G.w * f) + .5, i = clamp(u) * (K.length - 1), s = lerp(K[Math.floor(i)], K[Math.ceil(i)], i % 1) * f; return clamp((L.horizon - y - s) / 10 + .5); };

  function draw(now) {
    if (!alive || !S.L) return false;
    const { a, b, f } = frameAt(list, S.view); want(a).catch(() => {}); want(b).catch(() => {});
    const A = nearest(a), B = nearest(b); if (!A || !tex.has(hills()) || !tex.has('forma.webp')) return false;
    const d = S.dpr, L = S.L, F = L.r * M.focal, ka = M.keys[a], kb = M.keys[b];
    bind(0, names(A)[0], U.bgA); bind(1, names(B)[0], U.bgB); bind(2, names(A)[1], U.fgA); bind(3, names(B)[1], U.fgB); bind(4, hills(), U.hills); bind(5, 'forma.webp', U.shape);
    gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform1f(U.px, d); gl.uniform1f(U.time, now / 1000 % 3600); gl.uniform1f(U.mixAB, f);
    const base = L.horizon + F * M.eye / M.dist, bw = bg().w * F, bh = bg().h * F, g = M.fg;
    gl.uniform4f(U.geo, L.cx * d, L.horizon * d, base * d, L.r * d); gl.uniform1f(U.focal, F * d); gl.uniform1f(U.eye, M.eye);
    gl.uniform4f(U.bgBox, (L.cx - bw / 2) * d, (L.horizon - bh) * d, bw * d, bh * d); gl.uniform4f(U.fgBox, (L.cx + g.x * F) * d, (L.horizon - g.top * F) * d, g.w * F * d, g.h * F * d);
    const o = orbAt(sun, S.view), an = Math.PI * (1 - o.u), ox = L.cx + Math.cos(an) * L.r, oy = base - Math.sin(an) * L.r, free = behind(ox, oy), low = 1 - clamp((base - oy) / L.r * 1.6);
    gl.uniform4f(U.orb, ox * d, oy * d, (o.moon ? 8.5 : 5.5 + 4 * low) * L.r / 125, o.seen); gl.uniform1f(U.moon, o.moon ? 1 : 0);
    gl.uniform3fv(U.orbCol, o.moon ? [.62, .74, .95] : mix3([1, .97, .92], [1, .62, .30], low)); gl.uniform1f(U.orbGlow, (o.moon ? .42 : lerp(.40, .95, low)) * (.35 + .65 * free));
    gl.uniform4f(U.lit, S.done, S.light, S.flash, lerp(1, .16, lerp(ka.tone, kb.tone, f))); gl.uniform3fv(U.deep, mix3(ka.deep, kb.deep, f)); gl.uniform1f(U.stars, lerp(ka.stars, kb.stars, f));
    gl.uniform1f(U.calm, S.calm); gl.uniform1f(U.grain, 2.4 / 255); gl.uniform1f(U.haze, .62 * clamp(lerp(ka.t[1], kb.t[1], f)));
    const rip = new Float32Array(32); S.rip = S.rip.filter((r) => now - r.t < 4200).slice(-8); S.rip.forEach((r, i) => rip.set([r.x, r.z, (now - r.t) / 1000, r.a], i * 4)); gl.uniform4fv(U.rip, rip);
    gl.uniform2f(U.drift, -S.drift * .25 * d, S.drift * d); gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  }

  /* Bucle: solo mientras se ve y hay algo que mover. En reposo el agua va a 30 imágenes por segundo y luego se para */
  const ask = () => { if (alive && on && visible && !raf) raf = requestAnimationFrame(loop); };
  function loop(now) {
    raf = 0; if (!alive || !on || !visible) return;
    upload(); const fast = step ? step(now) : false, dt = now - before; before = now;
    if (fast || now - last > 31) { last = now; draw(now); }
    if (fresh > 0) fresh--; else if (fast && dt < 200) adapt(dt); // los fotogramas en que se sube una foto no cuentan
    if (fast || queue.length || now < awake) ask(); else rest();
  }
  // Si el movimiento va lento de forma continuada, se baja la calidad. Si así no mejora (el ahorro de batería del iPhone
  // limita a 30 imágenes por segundo), se deja como estaba y no se vuelve a probar
  let avg = 16, slow = 0, probe = null, tries = 0, fixed = false;
  function adapt(dt) {
    avg = avg * .9 + dt * .1; slow = slow * .92 + (dt > 24 ? .08 : 0);
    if (probe && ++tries > 40) { if (avg > probe.avg * .85) { quality = probe.quality; fixed = true; size(); } else save('ritmo:scene-q', quality); probe = null; slow = 0; }
    else if (!probe && !fixed && slow > .7 && quality < DPR.length - 1) { probe = { quality, avg }; quality++; tries = 0; slow = 0; size(); }
  }
  const wake = (ms = 14000) => { awake = Math.max(awake, performance.now() + ms); ask(); };

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }), ro = new ResizeObserver(size), vis = () => { if (!document.hidden) wake(); };
  const lost = (e) => { e.preventDefault(); destroy(); if (onLost) onLost(); };
  function destroy() { alive = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', vis); canvas.removeEventListener('webglcontextlost', lost); }
  io.observe(canvas); ro.observe(canvas); document.addEventListener('visibilitychange', vis); canvas.addEventListener('webglcontextlost', lost);

  size(); await Promise.all([load(hills()), load('forma.webp')]); on = true;
  return {
    state: S, sun, list, wake, size, destroy, draw: () => draw(performance.now()),
    setStep: (fn) => { step = fn; ask(); },
    ready: (h) => { const { a, b } = frameAt(list, h); return Promise.all([want(a), want(b)]); },
    /** Baja las fotos que falten (sin abrirlas): así deslizar es inmediato y funciona sin conexión. */
    fetchAll: async () => { for (const k of order) if (alive) await Promise.all(names(k).map(file)).catch(() => {}); },
    /** Abre las fotos de las demás horas, primero las más cercanas a la que se ve. */
    openAll: async () => { const i = order.indexOf(frameAt(list, S.view).a), n = order.length; for (let d = 0; d <= n / 2; d++) if (alive) await Promise.all([want(order[(i + d) % n]), want(order[(i - d + n) % n])]).catch(() => {}); },
    /** Una onda en el agua donde se toca. */
    ripple: (x, y, a = 1) => { const L = S.L, F = L.r * M.focal, below = y - L.horizon; if (below < 3) return false; const z = F * M.eye / below; S.rip.push({ x: (x - L.cx) * z / F, z, t: performance.now(), a }); wake(6000); return true; },
  };
}
function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
