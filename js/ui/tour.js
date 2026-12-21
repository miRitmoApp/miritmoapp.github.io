// Tutorial de primera vez: oscurece la pantalla, ilumina una parte y explica qué es, paso a paso.
// Un dedito animado enseña el gesto (tocar, deslizar…). Cada sección tiene el suyo (js/ui/tours.js)
// y solo sale la primera vez: queda apuntado en settings.tours y no vuelve a salir.
import { h, haptic } from '../core/dom.js';
import { get, update } from '../core/store.js';

let running = null;

export const seen = (id) => !!(get().settings.tours || {})[id];
export const isTouring = () => !!running;
const markSeen = (id) => update((s) => { s.settings.tours = { ...(s.settings.tours || {}), [id]: true }; }, { silent: true });
export const resetTours = () => update((s) => { s.settings.tours = {}; }, { silent: true });
/** Cierra el tutorial abierto sin darlo por visto (por ejemplo, si se cambia de sección). */
export const stopTour = () => running && running.cancel();
/** Cierra el tutorial dándolo por visto (como «Saltar»). Lo usa el botón «atrás» de Android. */
export const skipTour = () => { if (!running) return false; running.skip(); return true; };

const find = (sel) => (typeof sel === 'function' ? sel() : sel ? document.querySelector(sel) : null);
const visible = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };

/**
 * steps: [{ sel?, title, text, emoji?, gesture?: 'tap'|'swipe-left'|'swipe-x'|'hold', pad? }]
 * Un paso sin sel sale centrado (bienvenida). Se saltan los pasos cuyo elemento no esté en pantalla.
 * Devuelve true si se ha mostrado.
 */
export function startTour(id, steps, { force = false, onEnd } = {}) {
  if (running || (!force && seen(id))) return false;
  const list = steps.filter((s) => !s.sel || visible(find(s.sel)));
  if (!list.some((s) => s.sel)) return false;
  let i = 0, timer = 0, ticker = 0;

  const hole = h('div', { class: 'tour-hole' });
  const hand = h('div', { class: 'tour-hand', 'aria-hidden': 'true' }, h('span', { class: 'tour-ripple' }), h('span', { class: 'tour-finger' }, '👆'));
  const emoji = h('div', { class: 'tour-emoji', 'aria-hidden': 'true' });
  const title = h('div', { class: 'tour-title' });
  const text = h('div', { class: 'tour-text' });
  const count = h('div', { class: 'tour-count num' });
  const dots = h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, ...list.map(() => h('span')));
  const next = h('button', { class: 'btn btn-primary tour-next' });
  const skip = h('button', { class: 'tour-skip' }, 'Saltar');
  const card = h('div', { class: 'tour-card', role: 'dialog', 'aria-modal': 'true', 'aria-live': 'polite' },
    h('div', { class: 'tour-top' }, emoji, count), title, text,
    h('div', { class: 'tour-foot' }, dots, h('div', { class: 'tour-btns' }, skip, next)));
  const layer = h('div', { class: 'tour' }, hole, hand, card);
  // Los toques fuera de la tarjeta no hacen nada (para no tocar la app sin querer); la tarjeta se mueve un poco para avisar
  const block = (e) => { if (card.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); };
  layer.addEventListener('click', (e) => { if (card.contains(e.target)) return; block(e); card.classList.remove('nudge'); void card.offsetWidth; card.classList.add('nudge'); });
  layer.addEventListener('touchmove', block, { passive: false });
  document.body.append(layer);
  document.body.classList.add('touring');

  // Coloca el hueco, el dedo y la tarjeta. Se vuelve a medir a menudo porque la pantalla se repinta sola
  // (por ejemplo, cuando llegan los eventos de Google) y el elemento puede cambiar o moverse.
  function measure() {
    const s = list[i];
    const el = s.sel ? find(s.sel) : null;
    const H = window.innerHeight;
    if (!el || !visible(el)) {
      layer.classList.add('center');
      Object.assign(hole.style, { left: '50%', top: `${H / 2}px`, width: '0px', height: '0px' });
      card.style.top = `${Math.max(16, (H - card.offsetHeight) / 2)}px`; card.style.bottom = '';
      return;
    }
    layer.classList.remove('center');
    const r = el.getBoundingClientRect(), pad = s.pad ?? 8, cs = getComputedStyle(el);
    const br = cs.borderRadius === '50%' ? r.width / 2 + pad : (parseFloat(cs.borderRadius) || 12) + pad / 2;
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`, borderRadius: `${Math.min(br, (r.height + pad * 2) / 2)}px` });
    // El dedo solo aparece donde ayuda y no estorba: sobre los botones pequeños (en su centro) y, para
    // enseñar a deslizar una fila, en su lado derecho, que suele estar libre. En lo grande (tarjetas,
    // el mes, misiones) basta el borde que late: así el dedo nunca tapa texto.
    const small = r.width <= 120 && r.height <= 80;
    const swipeRow = s.gesture === 'swipe-left' && r.height <= 90;
    const showHand = small || swipeRow;
    const hx = swipeRow && !small ? r.right - 40 : r.left + r.width / 2;
    const hy = r.top + r.height / 2;
    Object.assign(hand.style, { left: `${hx}px`, top: `${hy}px` });
    hand.classList.toggle('hide', !showHand);
    // La tarjeta: debajo si cabe (dejando sitio al dedo); si no, encima; si no, abajo del todo
    const ch = card.offsetHeight || 200;
    const below = Math.max(r.bottom + pad + 14, showHand ? hy + 70 : 0), above = r.top - pad - 14 - ch;
    card.style.bottom = '';
    if (below + ch < H - 12) card.style.top = `${below}px`;
    else if (above > 12) card.style.top = `${above}px`;
    else { card.style.top = ''; card.style.bottom = '16px'; }
  }

  function show() {
    const s = list[i];
    emoji.textContent = s.emoji || '👉';
    title.textContent = s.title; text.textContent = s.text;
    count.textContent = `${i + 1} de ${list.length}`;
    next.textContent = i === list.length - 1 ? '¡Entendido!' : 'Siguiente';
    skip.hidden = i === list.length - 1;
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
    hand.className = `tour-hand ${s.sel && s.gesture ? `g-${s.gesture}` : ''}`; hand.classList.add('hide');
    card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
    const el = s.sel ? find(s.sel) : null;
    if (el) {
      // Solo se desplaza si lo que hay que ver no está ya entero en pantalla
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > window.innerHeight - 250) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    clearTimeout(timer);
    measure();
    timer = setTimeout(() => { measure(); layer.classList.add('on'); }, 360);
  }

  function close(done) {
    clearTimeout(timer); clearInterval(ticker);
    window.removeEventListener('resize', measure);
    window.removeEventListener('scroll', measure, true);
    if (done) markSeen(id);
    running = null;
    document.body.classList.remove('touring');
    layer.classList.remove('on'); layer.classList.add('out');
    setTimeout(() => layer.remove(), 320);
    if (done && onEnd) onEnd();
  }
  next.onclick = () => { haptic(8); if (i < list.length - 1) { i += 1; show(); } else close(true); };
  skip.onclick = () => { haptic(6); close(true); };
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', measure, true);
  ticker = setInterval(measure, 300);
  running = { id, cancel: () => close(false), skip: () => close(true) };
  // Se da por visto nada más salir: si se cierra la app a medias (o con «atrás» en Android), no vuelve a salir.
  // Se puede ver otra vez desde Ajustes › Ayuda.
  markSeen(id);
  // Una entrada en el historial para que «atrás» de Android cierre el tutorial en vez de salir de la app
  try { history.pushState(history.state, '', location.href); } catch (e) {}
  show();
  setTimeout(() => next.focus({ preventScroll: true }), 400);
  return true;
}
