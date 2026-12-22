// La escena de Inicio, pintada por la tarjeta gráfica: paisaje de la hora + anillo + sol o luna + agua viva.
// El paisaje y el anillo son fotos hechas en 3D (carpeta scene/); el agua, las ondas y la luz del anillo se calculan aquí.
export const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

export const FRAGMENT = `
precision highp float;
uniform vec2 res;                      // tamaño del lienzo en píxeles
uniform float px, time;                // píxeles por punto; segundos
uniform sampler2D bgA, bgB, fgA, fgB, hills, shape;
uniform float mixAB;
uniform vec4 geo;                      // centro x, línea del horizonte, línea de flotación del anillo, radio (todo en px, y hacia abajo)
uniform vec4 bgBox, fgBox;             // dónde va cada foto: x, y, ancho, alto (px)
uniform float focal, eye;              // distancia focal en px y altura de los ojos en metros
uniform vec4 orb;                      // sol o luna: x, y, radio, cuánto se ve
uniform vec3 orbCol; uniform float orbGlow, moon;
uniform vec4 lit;                      // luz del anillo: fracción, fuerza, destello de la punta y halo (de día casi no hay)
uniform vec3 deep; uniform float stars, calm, grain, haze;
uniform vec4 rip[8];                   // ondas del dedo: x, z (metros), edad, fuerza
uniform vec2 drift;                    // paralaje: fondo y anillo

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// En pantallas más anchas que la foto, los lados continúan en espejo
vec2 fold(vec2 p) { vec2 u = (p - bgBox.xy) / bgBox.zw; u.x = 1. - abs(1. - abs(u.x)); return u; }
vec3 bgAt(vec2 p) { vec2 u = clamp(fold(p), vec2(.001), vec2(.999)); return mix(texture2D(bgA, u).rgb, texture2D(bgB, u).rgb, mixAB); }
float hill(vec2 p) { vec2 u = fold(p); return u.y < 0. ? 0. : texture2D(hills, clamp(u, vec2(.001), vec2(.999))).r; }

// La luz del anillo en el punto a: se enciende desde la izquierda según lo que llevas hecho. En el agua (soft) deslumbra más
vec3 glow(vec3 c, vec2 a, float soft) {
  vec2 k = vec2(a.x - geo.x, geo.z - a.y); if (lit.y < .001 || k.y < -2. * px) return c;
  float rr = length(k), ang = 1. - atan(max(k.y, 0.), k.x) / 3.14159265, any = step(.0005, lit.x);
  float dr = abs(rr - geo.w) / px, on = smoothstep(lit.x + .004, lit.x - .004, ang) * any;
  float over = max(ang - lit.x, 0.) * 3.14159265 * geo.w / px, dg = sqrt(dr * dr + over * over);
  float core = smoothstep(1.15 + soft * 1.5, .35 - soft * .5, dr) * on * (1. - .22 * soft), halo = exp(-dg / 3.2) * .55 + exp(-dg / 13.) * .24 + exp(-dg / 46.) * .085;
  c += vec3(1., .985, .96) * lit.y * lit.w * halo * any * (1. - .2 * soft); c = mix(c, vec3(1. + .8 * soft), min(1., core * lit.y * 1.4));
  float ta = 3.14159265 * (1. - lit.x); vec2 tip = vec2(cos(ta), sin(ta)) * geo.w; float dt = length(k - tip) / px;
  return c + lit.z * vec3(1., .98, .95) * (exp(-dt * dt / 7.) * .9 + exp(-dt / 11.) * .30 * lit.w);
}

// El paisaje que hay por encima del agua, en el punto q. «soft» desenfoca un poco lo que se ve reflejado
vec3 world(vec2 q, float soft) {
  vec2 b = q + vec2(drift.x, 0.);
  vec3 c = bgAt(b);
  float land = hill(b);
  // Estrellas: solo de noche, con un parpadeo lento
  if (stars > .01) {
    vec2 g = b / (px * 9.), id = floor(g), f = fract(g) - .5; float h = hash(id);
    if (h > .80) { vec2 o = vec2(hash(id + 7.), hash(id + 19.)) - .5; float d = length(f - o * .7) * 9.; float m = pow(hash(id + 3.), 5.); float tw = .75 + .25 * sin(time * (1. + 2. * h) + h * 60.);
      c += (1. - land) * stars * tw * (.16 + .95 * m) * smoothstep(.62 + .5 * m, .05, d) * smoothstep(geo.y + 4. * px, geo.y - 90. * px, q.y) * vec3(.92, .96, 1.) * (1. - soft * .75); }
  }
  // Sol o luna: disco y resplandor. Los montes lo tapan
  vec2 o = b - orb.xy; o.y *= mix(1., .34, soft); float r = length(o) / px, R = orb.z * (1. - .25 * soft);
  float disc = smoothstep(R + .7 + soft * 3., R - .7 - soft * 2., r) * (1. - land);
  float near_ = exp(-max(r - R, 0.) / 7.) * .55 + exp(-r / 30.) * .34 + .10 / (1. + r * r / 5200.);
  vec3 face = vec3(1.9, 1.85, 1.75);
  if (moon > .5) { vec2 m = o / (px * R); float s = noise(m * 2.3 + 4.) * .6 + noise(m * 5. + 9.) * .4; face = vec3(.90, .93, .98) * (.80 + .28 * s) * (.80 + .2 * sqrt(max(0., 1. - dot(m, m)))); }
  c += orbCol * near_ * orbGlow * orb.w * (1. - land * .55);
  c = mix(c, face, disc * orb.w);
  // Niebla de valle, justo detrás de lo que se lee dentro del anillo (solo con luz)
  float up = (geo.y - q.y) / px, vx = (q.x - geo.x) / (geo.w * .66), vy = (geo.y - q.y) / geo.w;
  if (haze > .01) c = mix(c, bgAt(vec2(geo.x + (q.x - geo.x) * .5, geo.y - geo.w * .36)), haze * exp(-vx * vx * vx * vx) * smoothstep(-.02, .10, vy) * smoothstep(.40, .16, vy));
  // Bruma que se mueve despacio a ras del agua
  float fog = exp(-max(up, 0.) / 9.) * (.35 + .65 * noise(vec2(q.x / (px * 90.) + time * .018, up / 26. - time * .01)));
  c = mix(c, bgAt(vec2(b.x, geo.y - 2. * px)), fog * .42);
  return c;
}
// La foto del anillo en el punto a, ya recortada (color y opacidad)
vec4 metal(vec2 a) { vec2 u = (a - fgBox.xy) / fgBox.zw; if (u.x <= 0. || u.x >= 1. || u.y <= 0. || u.y >= 1.) return vec4(0.); return vec4(mix(texture2D(fgA, u).rgb, texture2D(fgB, u).rgb, mixAB), texture2D(shape, u).r); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y); vec3 c;
  float below = p.y - geo.y;
  vec2 a = p + vec2(drift.y, 0.);
  if (below <= 0.) { vec4 f = metal(a); c = glow(world(p, 0.) * (1. - f.a) + f.rgb, a, 0.); }
  else {
    // Agua: cada píxel es un punto del suelo (x, z en metros) y refleja lo de arriba, torcido por las olas
    float z = focal * eye / max(below, .35 * px), x = (p.x - geo.x) * z / focal; vec2 w = vec2(x, z), n = vec2(0.);
    float far_ = smoothstep(60., 6., z);
    vec2 q1 = w * vec2(.55, 1.5) + vec2(time * .10, time * .32), q2 = w * vec2(1.7, 4.1) + vec2(-time * .22, time * .55), q3 = w * vec2(5., 11.) + vec2(time * .5, -time * .9);
    n.x += (noise(q1) - .5) * .010 + (noise(q2) - .5) * .008 * far_ + (noise(q3) - .5) * .005 * far_ * far_;
    n.y += (noise(q1 + 31.) - .5) * .020 + (noise(q2 + 17.) - .5) * .018 * far_ + (noise(q3 + 5.) - .5) * .012 * far_ * far_;
    n *= calm; float crest = 0.;
    for (int i = 0; i < 8; i++) { vec4 r = rip[i]; if (r.w <= 0.) continue; vec2 d = w - r.xy; float L = length(d) + 1e-3, front = 1.55 * r.z, s = .16 + .10 * r.z; float e = exp(-(L - front) * (L - front) / (2. * s * s * 3.)) * exp(-r.z * 1.15) * r.w / (1. + L * .35);
      float ph = (L - front) * 13.; n += d / L * cos(ph) * e * .075; crest += sin(ph) * e; }
    float k = 2. * focal; vec2 off = vec2(n.x, n.y * .9) * k * min(1., .20 + z * .022);
    vec2 up = vec2(p.x + off.x, 2. * geo.y - p.y + off.y), ur = vec2(p.x + off.x, 2. * geo.z - p.y + off.y);
    up.y = min(up.y, geo.y - .5); 
    float deepen = smoothstep(0., 130. * px, below), soft = .35 + .65 * deepen, blur = px * (.4 + 4.2 * deepen);
    float jit = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
    // El paisaje reflejado, con dos muestras; el anillo, con siete, para que se difumine como en agua de verdad
    vec2 e = vec2(n.y * 40. * px, blur); vec3 m = world(vec2(up.x + e.x * jit, min(up.y - e.y * jit, geo.y - .5)), soft); vec4 f = vec4(0.); ur.x += drift.y;
#ifdef SEDA
    m = (m + world(vec2(up.x - e.x * jit, min(up.y + e.y * jit, geo.y - .5)), soft)) * .5; float tot = 0.;
    for (int i = 0; i < 7; i++) { float t = (float(i) + jit) / 3.5 - 1., w = 1. - .7 * t * t; f += w * metal(ur + vec2(e.x, -e.y) * t); tot += w; } f /= tot;
#else
    f = metal(ur);
#endif
    m = glow(m * (1. - f.a) + f.rgb, ur, soft * 1.6);
    float cosT = below / sqrt(below * below + focal * focal), fr = mix(1., .02 + .98 * pow(1. - cosT, 5.), .42);
    c = mix(deep, m, fr * .97); c += crest * .10 * (.25 + m);
    c *= 1. - .10 * exp(-below / (5. * px));                  // línea de la orilla
    // El anillo de verdad tapa el agua que tiene detrás (entre el horizonte y su base)
    if (p.y < geo.z) { f = metal(a); c = glow(c * (1. - f.a) + f.rgb, a, 0.); }
  }
  c += (hash(p + fract(time) * 91.) - .5) * grain;           // grano fino: evita escalones en el cielo
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
