// «Rit»: el asistente del modo normal. Es el anillo del logo de Ritmo con carita.
// Estados: idle (respira y parpadea), listen (el anillo late), think (gira), happy (el anillo se cierra y sonríe).
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  kids.forEach((c) => c && el.append(c));
  return el;
};

const R = 38, C = 2 * Math.PI * R;

export function createRit({ size = 64 } = {}) {
  const el = s('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'rit rit-idle', 'aria-hidden': 'true' },
    s('circle', { class: 'rit-track', cx: 50, cy: 50, r: R, fill: 'none', 'stroke-width': 3 }),
    s('g', { class: 'rit-spin' },
      s('circle', { class: 'rit-arc', cx: 50, cy: 50, r: R, fill: 'none', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-dasharray': `${C}`, 'stroke-dashoffset': `${C * 0.25}`, transform: 'rotate(-90 50 50)' })),
    s('g', { class: 'rit-face' },
      s('g', { class: 'rit-eyes' }, s('ellipse', { cx: 40, cy: 46, rx: 4.6, ry: 5.4 }), s('ellipse', { cx: 60, cy: 46, rx: 4.6, ry: 5.4 })),
      s('g', { class: 'rit-eyes-happy', fill: 'none', 'stroke-width': 3.6, 'stroke-linecap': 'round' }, s('path', { d: 'M35 48 q5 -7 10 0' }), s('path', { d: 'M55 48 q5 -7 10 0' })),
      s('path', { class: 'rit-mouth', d: 'M43 59 q7 6 14 0', fill: 'none', 'stroke-width': 3.6, 'stroke-linecap': 'round' }),
      s('ellipse', { class: 'rit-mouth-o', cx: 50, cy: 60, rx: 4, ry: 4.6 })));
  const set = (state) => { el.setAttribute('class', `rit rit-${state}`); };
  return { el, set };
}
