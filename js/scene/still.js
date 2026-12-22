// La misma escena, pero fija y pintada en un lienzo normal: para teléfonos sin gráficos 3D disponibles.
import { loadMeta, picture } from './scene.js';
import { sunTimes, track, frameAt } from './day.js';
import { LOOK } from './look.js';

export async function createStill(canvas, { layout }) {
  const M = await loadMeta(), list = track(sunTimes()), ctx = canvas.getContext('2d'); if (!ctx) return null;
  const shape = await picture('forma.webp'), rings = new Map(); let shown = '', turn = 0;

  /** El anillo recortado: el color va en una foto y la transparencia en otra. */
  async function ring(k) {
    if (rings.has(k)) return rings.get(k);
    const pic = await picture(`a-${k}.webp`), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = pic.width; c.height = pic.height;
    x.drawImage(shape, 0, 0); const mask = x.getImageData(0, 0, c.width, c.height).data; x.drawImage(pic, 0, 0); const im = x.getImageData(0, 0, c.width, c.height), p = im.data;
    for (let i = 0; i < p.length; i += 4) { const al = mask[i]; for (let j = 0; j < 3; j++) p[i + j] = al ? p[i + j] * 255 / al : 0; p[i + 3] = al; }
    x.putImageData(im, 0, 0); rings.set(k, c); return c;
  }

  async function draw(hour, done) {
    const { a, b, f } = frameAt(list, hour), k = f < .5 ? a : b, box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), key = [k, done.toFixed(3), box.width, box.height, dpr].join();
    if (key === shown || !box.width) return; shown = key; const mine = ++turn, [sky, metal] = await Promise.all([picture(`f-${k}.webp`), ring(k)]); if (mine !== turn) return;
    canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr); ctx.scale(dpr, dpr);
    const L = layout(), F = L.r * M.focal, base = L.horizon + F * M.eye / M.dist, G = M.sets.f, w = Math.max(G.w * F, box.width), h = G.h * F * w / (G.w * F), g = M.fg, deep = `rgb(${M.keys[k].deep.map((v) => Math.round(v * 255))})`;
    const land = () => ctx.drawImage(sky, L.cx - w / 2, L.horizon - h, w, h);
    const arc = (alpha) => { ctx.drawImage(metal, L.cx + g.x * F, L.horizon - g.top * F, g.w * F, g.h * F); if (done > 0) { ctx.globalAlpha *= alpha; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.shadowColor = 'rgba(255,255,255,.9)'; ctx.shadowBlur = 14 * dpr; ctx.beginPath(); ctx.arc(L.cx, base, L.r, Math.PI, Math.PI * (1 + Math.min(1, done))); ctx.stroke(); } };
    // Niebla del valle detrás de la letra pequeña, como en la escena
    const mist = () => { const m = .62 * M.keys[k].t[1], c = LOOK[k].sky[1].join(), g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, L.r * .95); g2.addColorStop(0, `rgba(${c},${m})`); g2.addColorStop(.6, `rgba(${c},${m * .75})`); g2.addColorStop(1, `rgba(${c},0)`); ctx.translate(L.cx, L.horizon - L.r * .19); ctx.scale(1, .26); ctx.fillStyle = g2; ctx.fillRect(-L.r, -L.r, 2 * L.r, 2 * L.r); };
    const mirror = (y, paint) => { ctx.save(); ctx.translate(0, 2 * y); ctx.scale(1, -1); paint(); ctx.restore(); };
    ctx.fillStyle = deep; ctx.fillRect(0, 0, box.width, box.height); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, box.width, L.horizon); ctx.clip(); land(); mist(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, L.horizon, box.width, box.height); ctx.clip(); ctx.fillStyle = deep; ctx.fillRect(0, L.horizon, box.width, box.height);
    mirror(L.horizon, () => { ctx.globalAlpha = .8; land(); }); ctx.beginPath(); ctx.rect(0, base, box.width, box.height); ctx.clip(); mirror(base, () => { ctx.globalAlpha = .7; arc(.9); });
    const dim = ctx.createLinearGradient(0, L.horizon, 0, box.height); dim.addColorStop(0, 'rgba(0,0,0,0)'); dim.addColorStop(1, deep); ctx.globalAlpha = .55; ctx.fillStyle = dim; ctx.fillRect(0, L.horizon, box.width, box.height); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, box.width, base); ctx.clip(); arc(1); ctx.restore();
  }
  return { still: true, draw, destroy() {} };
}
