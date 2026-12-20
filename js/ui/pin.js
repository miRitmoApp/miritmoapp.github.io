// Teclado de código de 4 números (código de padres del modo niños).
import { h, haptic, fill } from '../core/dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';

const LEN = 4;

/** Código de recuperación: 8 letras y números fáciles de leer (sin 0/O ni 1/I). */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRecovery() {
  const r = new Uint32Array(8); crypto.getRandomValues(r);
  const s = [...r].map((n) => ABC[n % ABC.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
export const cleanRecovery = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/I/g, '1');
export const hashRecovery = (t) => hashPin(`rec:${cleanRecovery(t)}`);
export const validEmail = (t) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(t || '').trim());

/** Convierte el código en una huella (no se guarda el número tal cual). */
export async function hashPin(pin) {
  const text = `ritmo-padres:${pin}`;
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let x = 5381; for (const c of text) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0;
  return `h${x.toString(16)}`;
}

/**
 * Hoja con teclado numérico.
 * onDone(pin) devuelve (o resuelve) true si vale, false si es un error (tiembla), o 'again' para pedir otro sin error.
 * Devuelve una promesa que se resuelve con el código aceptado, o null si se cierra.
 */
export function pinPad({ title, sub, onDone, extra }) {
  return new Promise((resolve) => {
    let value = '', busy = false, result = null;
    const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' });
    const subEl = h('p', { class: 'pin-sub' }, sub || '');
    const live = h('div', { class: 'sr-only', 'aria-live': 'polite' });
    const draw = () => fill(dots, ...Array.from({ length: LEN }, (_, i) => h('span', { class: `pin-dot ${i < value.length ? 'on' : ''}` })));
    const press = async (d) => {
      if (busy) return;
      if (d === 'del') { value = value.slice(0, -1); haptic(4); draw(); return; }
      if (value.length >= LEN) return;
      value += d; haptic(6); draw();
      if (value.length < LEN) return;
      busy = true;
      await new Promise((r) => setTimeout(r, 120));
      const ok = await onDone(value, api);
      if (ok === 'again') { value = ''; draw(); busy = false; return; }
      if (ok) { result = value; haptic(16); sh.close('ok'); return; }
      haptic(30);
      dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
      setTimeout(() => { value = ''; draw(); busy = false; }, 380);
    };
    const key = (d) => h('button', { class: 'pin-key', onclick: () => press(d) }, d);
    const keys = h('div', { class: 'pin-keys' },
      ...'123456789'.split('').map((d) => key(d)), h('span'), key('0'), h('button', { class: 'pin-key pin-del', 'aria-label': 'Borrar', onclick: () => press('del') }, icon('left')));
    const onKey = (e) => { if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); press('del'); } };
    document.addEventListener('keydown', onKey);
    draw();
    const sh = openSheet({ title, body: [h('div', { class: 'pin' }, subEl, dots, live, keys, extra || null)], onClose: () => { document.removeEventListener('keydown', onKey); resolve(result); } });
    const api = { setSub: (t) => { subEl.textContent = t; live.textContent = t; }, close: () => sh.close(), sheet: sh };
  });
}

/** Pide un código nuevo dos veces. Devuelve el código o null. */
export function createPin({ title = 'Código de padres', sub = 'Elige 4 números. Los pedirá para entrar en «Padres» y para salir del modo niños.' } = {}) {
  let first = null;
  return pinPad({ title, sub, onDone: (pin, api) => {
    if (!first) { first = pin; api.setSub('Repítelo para confirmar'); return 'again'; }
    if (pin === first) return true;
    first = null; api.setSub('No coincide. Vuelve a elegirlo');
    return false;
  } });
}
