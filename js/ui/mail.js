// Correos ya escritos, a falta de enviarlos: la ayuda y el código de recuperación del modo niños.
import { isIOS, isAndroid } from '../core/device.js';

const HERE = isIOS ? 'ios' : isAndroid ? 'android' : 'web';
const enc = (v) => encodeURIComponent(v).replaceAll('%40', '@'); // la @, tal cual: así la entienden todas las apps
const query = (o) => Object.entries(o).map(([k, v]) => `${k}=${enc(v)}`).join('&');

/**
 * Los dos enlaces de un correo: { gmail, other }.
 * gmail: su app en el iPhone y gmail.com en el ordenador. Es null en Android, donde «mailto» ya abre Gmail.
 * other: «mailto», que abre la app de correo que esté puesta por defecto (en el iPhone es Mail, aunque no la uses).
 * Antes de cada salto de línea va un espacio: si la app de Gmail se los salta, las palabras no se quedan pegadas.
 */
export function mailLinks({ to, subject, text }, on = HERE) {
  const body = text.replace(/\n+/g, (m) => ` ${'\r\n'.repeat(m.length)}`);
  const gmail = {
    ios: `googlegmail:///co?${query({ to, subject, body })}`,
    web: `https://mail.google.com/mail/?${query({ view: 'cm', fs: 1, to, su: subject, body })}`,
  };
  return { gmail: gmail[on] || null, other: `mailto:${enc(to)}?${query({ subject, body })}` };
}

/**
 * Lo que lleva un <a> para abrir Gmail. onTap: qué más hacer al tocarlo.
 * onStay: en el iPhone, si a los 3 segundos Ritmo sigue delante (una web no puede saber si la app de Gmail está instalada).
 */
export function gmailLink(href, { onTap = () => {}, onStay = () => {} } = {}) {
  if (!isIOS) return { href, target: '_blank', rel: 'noopener', onclick: onTap };
  return { href, onclick: () => {
    onTap();
    const timer = setTimeout(onStay, 3000);
    document.addEventListener('visibilitychange', () => clearTimeout(timer), { once: true });
  } };
}
