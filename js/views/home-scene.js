// La portada de Inicio: un anillo gigante sobre un lago, con la luz de la hora que es. El anillo se enciende con
// tus tareas hechas y, al deslizar el dedo, pasan las horas y se ve lo que tienes en cada una.
// Aquí están los textos y los gestos; el dibujo lo hace js/scene/.
import { h, haptic, fill } from '../core/dom.js';
import { get } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { longDate, mediumDate, greeting, hhmm } from '../core/dates.js';
import * as Events from '../domain/events.js';
import { isEventDone } from '../domain/tasks.js';
import { sunTimes, track, frameAt } from '../scene/day.js';
import { sceneLayout, LAP } from '../scene/layout.js';
import { LOOK } from '../scene/look.js';
import { openEventForm } from './event-sheet.js';
import { openSettings } from './settings.js';
import { openSearch } from './search.js';
import { streakPill } from './streak.js';

const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hourOf = (d) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
const tip = { seen: () => { try { return localStorage.getItem('ritmo:scene-tip') === '1'; } catch (e) { return false; } }, done: () => { try { localStorage.setItem('ritmo:scene-tip', '1'); } catch (e) {} } };

/* ---------- Los colores de cada hora ---------- */

const DAYPARTS = track(sunTimes());
const blend = (hour, pick) => { const { a, b, f } = frameAt(DAYPARTS, hour), A = pick(LOOK[a]), B = pick(LOOK[b]); return A.map((v, i) => v + (B[i] - v) * f); };
const rgb = (hour, i) => `rgb(${blend(hour, (x) => x.sky[i]).map(Math.round)})`;
/** Color del cielo de ahora arriba del todo, y hasta dónde llega el paisaje al bajar: lo usa la barra de estado (main.js). */
export const sceneBar = () => (el && el.isConnected && L ? { color: rgb(view.hour, 0), until: L.height - LAP - safeTop() - 44 } : null);

/* ---------- La portada ---------- */

let el = null, parts = null, L = null, ctx = null, engine = null, starting = false, clock = 0, day = '';
let data = { events: [], done: 0, total: 0, name: '' };
const view = { hour: hourOf(new Date()), dragging: false, back: null };
const live = () => (engine && !engine.still ? engine : null), goal = () => (data.total ? data.done / data.total : 0), idle = () => !view.dragging && !view.back;

/** Devuelve la portada con los datos de ahora. Es siempre la misma, para no perder el lienzo cada vez que se repinta Inicio. */
export function homeScene(context, now, { done, total, line }) {
  ctx = context; if (!el) build();
  day = now.toDateString(); data = { events: Events.on(now).filter((e) => !e.allDay && !isEventDone(e.id)), done, total, name: get().settings.name || '' };
  const date = h('div', { class: 'eyebrow' }, longDate(now));
  requestAnimationFrame(() => { if (date.scrollWidth > date.clientWidth) date.textContent = mediumDate(now); fit(date, 10.5); });
  fill(parts.top, date, h('div', { class: 'home-actions' }, streakPill(),
    h('button', { class: 'icon-btn sc-glass', 'aria-label': 'Buscar', onclick: () => { haptic(); openSearch({ go: ctx.go }); } }, icon('search')),
    h('button', { class: 'icon-btn sc-glass', 'aria-label': 'Ajustes', onclick: () => openSettings() }, icon('gear'))));
  fill(parts.tasks, line);
  if (idle()) view.hour = hourOf(now);
  place(); shown = null; paint(); start(); tick();
  // Al volver a colgar el lienzo hay que pintarlo antes de que se vea, o parpadearía
  if (live()) { engine.state.target = goal(); engine.wake(); queueMicrotask(() => { if (live() && el.isConnected) engine.draw(); }); }
  return el;
}

function build() {
  parts = {
    canvas: canvas(), top: h('div', { class: 'sc-top' }), hello: h('h1', { class: 'h1 sc-hello' }), time: h('div', { class: 'sc-time num' }), next: h('button', { class: 'sc-next' }),
    tasks: h('button', { class: 'sc-tasks', onclick: () => { if (!moved) { haptic(); ctx.go('tasks'); } } }), hint: h('div', { class: 'sc-hint', hidden: tip.seen() }, 'Desliza para recorrer tu día'),
  };
  el = h('section', { class: 'sc', 'aria-label': 'Tu día', 'aria-live': 'off' }, parts.canvas, h('div', { class: 'sc-ring', 'aria-hidden': 'true' }), h('div', { class: 'sc-head' }, parts.top, parts.hello), h('div', { class: 'sc-in' }, parts.time, parts.next), h('div', { class: 'sc-low' }, parts.tasks), parts.hint);
  gestures(); addEventListener('resize', () => { if (el.isConnected) { place(); shown = null; paint(); fit(parts.hello, 21); } });
}
const canvas = () => h('canvas', { class: 'sc-canvas', 'aria-hidden': 'true' });

function place() {
  const w = document.documentElement.clientWidth, typing = innerHeight < 500 && w < 500; // con el teclado abierto la ventana encoge: manda la pantalla
  L = sceneLayout(w, typing ? screen.height : innerHeight, safeTop());
  const st = el.style; st.setProperty('--r', `${L.r}px`); st.setProperty('--base', `${L.base}px`); st.height = `${L.height}px`;
  if (!el.classList.contains('is-live')) wash(view.hour);
}
/** El cielo de esa hora en un degradado: es lo que se ve mientras llegan las fotos, o si no hay. */
function wash(hour) { el.style.background = `linear-gradient(${rgb(hour, 0)}, ${rgb(hour, 1)} ${Math.round(L.horizon / L.height * 100)}%, ${rgb(hour, 2)})`; el.style.setProperty('--done', goal()); }
let probe = null;
function safeTop() { if (!probe) { probe = h('div', { style: { position: 'fixed', top: '0', height: 'var(--safe-top)', width: '0', visibility: 'hidden' } }); document.body.append(probe); } return probe.offsetHeight; }

// La fecha y el saludo van siempre en una línea: si no caben, la letra se ajusta (y si ni así, puntos suspensivos)
function fit(x, min) {
  x.style.fontSize = x.style.overflow = ''; const full = x.scrollWidth, room = x.clientWidth; if (!room || full <= room) return;
  const size = Math.floor(parseFloat(getComputedStyle(x).fontSize) * room / full * 2) / 2; x.style.fontSize = `${Math.max(min, size)}px`; if (size < min) x.style.overflow = 'hidden';
}
function hello(d) { const t = `${greeting(d)}${data.name ? `, ${data.name}` : ''}`; if (parts.hello.textContent !== t) { parts.hello.textContent = t; requestAnimationFrame(() => fit(parts.hello, 21)); } }

/** Lo que hay a una hora: lo que está pasando o lo siguiente. */
function at(hour) {
  const d = new Date(); d.setHours(0, 0, 0, 0); const t = d.getTime() + hour * 36e5;
  const cur = data.events.find((e) => e.start <= t && e.end > t), next = data.events.find((e) => e.start > t);
  if (cur && (!idle() || !next || t - cur.start < 9e5)) return { e: cur, now: true }; // en reposo, a los 15 minutos ya interesa más lo siguiente
  return next ? { e: next } : cur ? { e: cur, now: true } : null;
}

let shown = null, sky = ''; // lo que se ve ahora mismo, para tocar la pantalla solo cuando cambia
function paint() {
  const now = new Date(), still = idle(), hour = still ? hourOf(now) : view.hour, when = new Date(now); if (still) view.hour = hour; else when.setHours(0, Math.round(hour * 12) * 5, 0, 0);
  const time = hhmm(when); if (parts.time.textContent !== time) parts.time.textContent = time; hello(when);
  const x = at(hour), key = x ? `${x.e.id || x.e.title}|${+x.e.start}|${!!x.now}` : '-';
  if (key !== shown) {
    if (view.dragging && shown !== null) haptic(6); shown = key;
    fill(parts.next, x ? [h('b', { 'data-no-i18n': true }, x.e.title), h('span', { class: 'num' }, x.now ? `${hhmm(x.e.start)}–${hhmm(x.e.end)}` : hhmm(x.e.start))] : h('span', null, data.events.length ? 'Nada más hoy' : 'Nada en la agenda hoy'));
    parts.next.onclick = x ? () => { if (!moved) { haptic(); openEventForm({ event: x.e }); } } : null; parts.next.disabled = !x;
  }
  blend(hour, (k) => k.tone).forEach((t, i) => { const v = t > .5 ? 'dark' : 'light', n = ['top', 'ring', 'low', 'foot'][i]; if (el.dataset[n] !== v) el.dataset[n] = v; });
  if (engine && engine.still) engine.draw(hour, goal()); else if (!engine && el.classList.contains('is-flat')) wash(hour);
  const top = still ? rgb(hour, 0) : sky; if (top !== sky) { sky = top; dispatchEvent(new Event('ritmo:sky')); } // la barra de estado cambia con el cielo
}
/** El reloj del anillo cambia al empezar cada minuto, aunque no se toque nada. */
function tick() {
  clearTimeout(clock); clock = setTimeout(() => {
    if (el.isConnected && !document.hidden) { if (new Date().toDateString() !== day) return ctx.rerender(); if (idle()) { paint(); if (live()) engine.wake(1500); } }
    tick();
  }, 60040 - (Date.now() % 60000));
}

/* ---------- El movimiento ---------- */

async function start() {
  if (engine || starting) return; starting = true;
  try { const { createScene } = await import('../scene/scene.js'); engine = await createScene(parts.canvas, { layout: () => L, onLost: again }); if (engine) await enter(); else await fixed(); }
  catch (e) { console.error('Paisaje', e); if (engine && engine.destroy) engine.destroy(); engine = null; await fixed().catch(() => el.classList.add('is-flat')); } // sin fotos ni gráficos queda el degradado del cielo
  finally { starting = false; }
}
// Entrada: la luz llega desde hace un par de horas hasta ahora mientras el anillo se enciende
async function enter() {
  const S = engine.state, hour = hourOf(new Date()), before = hour - 2.2; await engine.ready(hour);
  const move = !calmMotion.matches && await Promise.race([engine.ready(before).then(() => true, () => false), new Promise((ok) => setTimeout(ok, 450, false))]);
  view.hour = hour; S.view = move ? before : hour; S.target = goal(); S.done = calmMotion.matches ? S.target : 0; S.light = calmMotion.matches ? 1 : 0; S.calm = calmMotion.matches ? .6 : 1;
  engine.setStep(step); paint(); engine.draw(); engine.wake(); el.classList.remove('is-flat'); requestAnimationFrame(() => el.classList.add('is-live')); setTimeout(() => { if (live()) engine.fetchAll(); }, 1800);
}
async function fixed() { const c = canvas(); parts.canvas.replaceWith(c); parts.canvas = c; const { createStill } = await import('../scene/still.js'), s = await createStill(c, { layout: () => L }); await s.draw(hourOf(new Date()), goal()); engine = s; el.classList.remove('is-flat'); el.classList.add('is-live'); }
// El iPhone puede quitarle los gráficos a una app en segundo plano: se prepara otro lienzo y se sigue
function again() { engine = null; const c = canvas(); parts.canvas.replaceWith(c); parts.canvas = c; el.classList.remove('is-live'); place(); const go = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', go); setTimeout(start, 60); } }; if (document.hidden) document.addEventListener('visibilitychange', go); else go(); }

/** Un paso de animación: el sol persigue al dedo (o vuelve a la hora de ahora) y la luz del anillo, a tus tareas. */
let prev = 0;
function step(now) {
  const S = engine.state, dt = Math.min(.05, (now - prev) / 1000 || .016), ease = (k) => 1 - Math.exp(-dt * k); prev = now;
  if (view.back) { const k = clamp((now - view.back.t) / view.back.ms, 0, 1), e = 1 - Math.pow(1 - k, 3), home = hourOf(new Date()); view.hour = view.back.from + (home - view.back.from) * e; if (k >= 1) { view.back = null; el.classList.remove('is-moving'); } paint(); }
  else if (!view.dragging) view.hour = hourOf(new Date());
  const gap = view.hour - S.view; S.view += gap * ease(view.dragging ? 16 : 5);
  const target = S.target || 0, full = target === 1 && S.done > .995; S.done += (target - S.done) * ease(2.6); S.light += (1 - S.light) * ease(2.6); S.flash += ((target && !full ? .75 : 0) - S.flash) * ease(2.6);
  S.drift += ((view.dragging ? clamp(gap * 9, -11, 11) : 0) - S.drift) * ease(7);
  return view.dragging || !!view.back || Math.abs(gap) > .004 || Math.abs(target - S.done) > .002 || S.light < .995 || Math.abs(S.drift) > .1 || S.rip.length > 0;
}

let moved = false;
function gestures() {
  let id = null, x0 = 0, y0 = 0, h0 = 0, side = null, wet = 0, speed = 0, lx = 0, lt = 0;
  const spot = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const soft = (hour) => (hour < 0 ? -1.4 * (1 - Math.exp(hour / 2.4)) : hour > 24 ? 24 + 1.4 * (1 - Math.exp((24 - hour) / 2.4)) : hour); // tope blando a medianoche
  el.addEventListener('pointerdown', (e) => {
    if (id !== null || e.button) return; id = e.pointerId; x0 = lx = e.clientX; y0 = e.clientY; lt = e.timeStamp; side = null; moved = false; speed = 0;
    if (live()) { engine.wake(); engine.openAll(); if (!e.target.closest('button')) engine.ripple(...spot(e), 1.1); }
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!side) {
      if (Math.hypot(dx, dy) < 7) return; side = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (side === 'y') return;
      moved = true; h0 = view.back ? view.hour : hourOf(new Date()); view.back = null; view.dragging = true; x0 = e.clientX; el.classList.add('is-moving'); haptic(8); try { el.setPointerCapture(id); } catch (err) {}
      if (!parts.hint.hidden) { parts.hint.classList.add('is-gone'); tip.done(); }
    }
    if (side !== 'x') return; view.hour = soft(h0 + (e.clientX - x0) * 13.5 / Math.min(L.cx * 2, 620));
    speed = (e.clientX - lx) / Math.max(1, e.timeStamp - lt); lx = e.clientX; lt = e.timeStamp;
    if (live()) { engine.wake(); if (e.timeStamp - wet > 85 && engine.ripple(...spot(e), clamp(Math.abs(speed) * .9, .25, .9))) wet = e.timeStamp; } paint();
  });
  const end = (e) => {
    if (e.pointerId !== id) return; id = null; if (side !== 'x') return; view.dragging = false;
    if (live()) { view.back = { from: view.hour, t: performance.now() + 900, ms: 1500 }; engine.wake(); } else { el.classList.remove('is-moving'); paint(); }
    setTimeout(() => { moved = false; }, 60);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
