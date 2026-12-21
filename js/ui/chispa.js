// «Chispa»: la mascota del modo niños. Un personajito propio, dibujado en SVG y animado con CSS.
// Flota, parpadea, mira a los lados, salta cuando se completa una misión y se duerme por la noche.
import { h, haptic } from '../core/dom.js';
import { t as tr } from '../core/i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  kids.forEach((c) => c && el.append(c));
  return el;
};

function drawing() {
  const uidp = `c${Math.random().toString(36).slice(2, 7)}`;
  return s('svg', { viewBox: '0 -12 120 136', class: 'chispa-svg', 'aria-hidden': 'true' },
    s('defs', {},
      s('radialGradient', { id: `${uidp}b`, cx: '38%', cy: '30%', r: '75%' },
        s('stop', { offset: '0%', 'stop-color': '#8FB4FF' }),
        s('stop', { offset: '60%', 'stop-color': '#6C7BFF' }),
        s('stop', { offset: '100%', 'stop-color': '#5A4FE0' })),
      s('radialGradient', { id: `${uidp}s`, cx: '50%', cy: '50%', r: '50%' },
        s('stop', { offset: '0%', 'stop-color': '#FFE680' }),
        s('stop', { offset: '100%', 'stop-color': '#FFB800' }))),
    s('ellipse', { class: 'ch-shadow', cx: 60, cy: 117, rx: 30, ry: 4.5 }),
    s('g', { class: 'ch-body' },
      // antena con estrella
      s('path', { class: 'ch-antenna', d: 'M60 30 C 58 20, 64 16, 62 8', fill: 'none', stroke: '#5A4FE0', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      s('g', { class: 'ch-star' }, s('path', { d: 'M62 -2 l3.2 6.6 7.2 1 -5.2 5 1.3 7.2 -6.5 -3.4 -6.5 3.4 1.3 -7.2 -5.2 -5 7.2 -1z', fill: `url(#${uidp}s)`, stroke: '#F0A500', 'stroke-width': 1, 'stroke-linejoin': 'round' })),
      // pies y brazos
      s('ellipse', { cx: 44, cy: 107, rx: 10, ry: 6, fill: '#4B41C8' }),
      s('ellipse', { cx: 76, cy: 107, rx: 10, ry: 6, fill: '#4B41C8' }),
      s('ellipse', { class: 'ch-arm l', cx: 20, cy: 74, rx: 7, ry: 10, fill: '#5A4FE0' }),
      s('ellipse', { class: 'ch-arm r', cx: 100, cy: 74, rx: 7, ry: 10, fill: '#5A4FE0' }),
      // cuerpo
      s('ellipse', { cx: 60, cy: 68, rx: 42, ry: 40, fill: `url(#${uidp}b)` }),
      s('ellipse', { cx: 60, cy: 84, rx: 24, ry: 16, fill: '#fff', opacity: '.22' }),
      s('ellipse', { cx: 44, cy: 44, rx: 10, ry: 6, fill: '#fff', opacity: '.35', transform: 'rotate(-25 44 44)' }),
      // ojos (abiertos)
      s('g', { class: 'ch-eyes' },
        s('ellipse', { cx: 45, cy: 62, rx: 9.5, ry: 11, fill: '#fff' }),
        s('ellipse', { cx: 75, cy: 62, rx: 9.5, ry: 11, fill: '#fff' }),
        s('g', { class: 'ch-pupils' },
          s('circle', { cx: 46, cy: 64, r: 5.5, fill: '#1B1640' }),
          s('circle', { cx: 76, cy: 64, r: 5.5, fill: '#1B1640' }),
          s('circle', { cx: 48, cy: 61.5, r: 1.8, fill: '#fff' }),
          s('circle', { cx: 78, cy: 61.5, r: 1.8, fill: '#fff' }))),
      // ojos cerrados (dormido / contento)
      s('g', { class: 'ch-eyes-closed', fill: 'none', stroke: '#1B1640', 'stroke-width': 3, 'stroke-linecap': 'round' },
        s('path', { d: 'M37 63 q8 6 16 0' }), s('path', { d: 'M67 63 q8 6 16 0' })),
      s('g', { class: 'ch-eyes-happy', fill: 'none', stroke: '#1B1640', 'stroke-width': 3, 'stroke-linecap': 'round' },
        s('path', { d: 'M37 64 q8 -8 16 0' }), s('path', { d: 'M67 64 q8 -8 16 0' })),
      // mofletes
      s('ellipse', { cx: 33, cy: 78, rx: 6, ry: 3.6, fill: '#FF8FB1', opacity: '.75' }),
      s('ellipse', { cx: 87, cy: 78, rx: 6, ry: 3.6, fill: '#FF8FB1', opacity: '.75' }),
      // boca
      s('path', { class: 'ch-mouth', d: 'M52 80 q8 7 16 0', fill: 'none', stroke: '#1B1640', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      s('path', { class: 'ch-mouth-open', d: 'M51 78 q9 14 18 0 z', fill: '#1B1640' }),
      s('path', { class: 'ch-mouth-sleep', d: 'M56 82 q4 3 8 0', fill: 'none', stroke: '#1B1640', 'stroke-width': 2.6, 'stroke-linecap': 'round' })),
    s('g', { class: 'ch-zzz', fill: '#8A93B8', 'font-weight': 800, 'font-family': 'inherit' },
      s('text', { x: 92, y: 30, 'font-size': 14 }, document.createTextNode('z')),
      s('text', { x: 101, y: 18, 'font-size': 11 }, document.createTextNode('z')),
      s('text', { x: 108, y: 8, 'font-size': 9 }, document.createTextNode('z'))));
}

/**
 * Crea a Chispa con su bocadillo. Devuelve { el, say(text), cheer(text), setMood(mood) }.
 * mood: 'idle' | 'happy' | 'sleep'
 */
export function createChispa({ onTap } = {}) {
  const fig = h('button', { class: 'chispa-fig', 'aria-label': 'Chispa, tu mascota. Tócala' }, drawing());
  const text = h('span', { class: 'chispa-text' });
  const bubble = h('div', { class: 'chispa-bubble', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'chispa-name' }, 'Chispa'), text);
  const el = h('div', { class: 'chispa mood-idle' }, fig, bubble);
  let mood = 'idle', jumpT = null, typeT = null;

  const setMood = (m) => { mood = m; el.classList.remove('mood-idle', 'mood-happy', 'mood-sleep'); el.classList.add(`mood-${m}`); };
  const say = (t) => {
    t = tr(t); // se traduce antes de escribirlo letra a letra
    if (text.dataset.full === t) return;
    text.dataset.full = t;
    clearInterval(typeT);
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    // Se escribe letra a letra, como si hablara
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { text.textContent = t; return; }
    let i = 0; text.textContent = '';
    typeT = setInterval(() => { i += 2; text.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typeT); }, 28);
  };
  const jump = () => {
    el.classList.remove('jump'); void el.offsetWidth; el.classList.add('jump');
    clearTimeout(jumpT); jumpT = setTimeout(() => el.classList.remove('jump'), 900);
  };
  const cheer = (t) => {
    const before = mood;
    setMood('happy'); jump(); if (t) say(t);
    setTimeout(() => { if (mood === 'happy') setMood(before === 'happy' ? 'idle' : before); }, 2200);
  };
  fig.addEventListener('click', () => { haptic(8); if (mood === 'sleep') { setMood('idle'); } jump(); onTap && onTap(); });
  return { el, say, cheer, setMood, jump, get mood() { return mood; } };
}
