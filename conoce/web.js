// Página de presentación de Ritmo: el idioma (idiomas.js), el viaje por el lago (viaje.js), la aparición de cada bloque, la
// lista de espera de Pro y el contador de visitas.
import { traduce, t } from './idiomas.js';
import { arranca } from './viaje.js';

/* ─── Ajustes (rellenar una vez) ───────────────────────────────────────────
   WAITLIST: formulario de Google Forms donde se guardan los correos de la lista de espera.
     action: la dirección del formulario acabada en /formResponse
     email, interest, price: los «entry.NNN» de cada pregunta
   Mientras action esté vacío, el formulario no se enseña y sale «abre en unos días».
   ANALYTICS_TOKEN: token de Cloudflare Web Analytics (sin cookies). Vacío = sin contador. */
const WAITLIST = {
  action: 'https://docs.google.com/forms/d/e/1FAIpQLSfangwniHDIxlNzeJxxpxou8xv6NSECmchh1v7mgtl4AUBLKQ/formResponse',
  email: 'entry.1912995387', interest: 'entry.1431646044', price: 'entry.502546574',
};
const ANALYTICS_TOKEN = '';

const traducida = traduce(); traducida.then(arranca);

// Los pasos para instalar dicen la dirección en la que está la página: si algún día cambia, no hay que tocarlos
if (location.hostname.includes('.') && !/^[\d.]+$/.test(location.hostname)) document.querySelectorAll('.direccion').forEach((el) => { el.textContent = location.host; });

/* ─── Aparición al entrar en pantalla ─── */
const items = document.querySelectorAll('.reveal');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(el) { // la racha sube hasta su número
  const to = +el.dataset.hasta, t0 = performance.now(), step = (t) => { const k = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  if (!calm) requestAnimationFrame(step);
}
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (!e.isIntersecting) return; e.target.classList.add('is-in'); io.unobserve(e.target); e.target.querySelectorAll('[data-hasta]').forEach(countUp); }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => io.observe(el));
} else items.forEach((el) => el.classList.add('is-in'));

/* ─── «Pruébala ahora»: el anillo de Ritmo se cierra según se baja ─── */
const aro = document.querySelector('.aro');
function cierraAro() { const c = aro.getBoundingClientRect(), k = Math.min(1, Math.max(0, (innerHeight * .96 - c.top) / (innerHeight * .34 + c.height * .5))); aro.style.setProperty('--falta', (100 * (1 - k)).toFixed(2)); }
if (!calm) { addEventListener('scroll', cierraAro, { passive: true }); addEventListener('resize', cierraAro); cierraAro(); }

/* ─── Lista de espera ─── */
const form = document.getElementById('waitlist');
const soon = document.getElementById('waitlist-soon');
const msg = form.querySelector('.form-msg');
const DONE_KEY = 'ritmo:waitlist';
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function showDone(recien) {
  if (recien) form.style.minHeight = `${form.offsetHeight}px`; // la tarjeta no encoge: nada salta mientras se cierra el anillo
  form.classList.add('is-done');
  form.replaceChildren();
  const box = document.createElement('div');
  box.className = 'done';
  box.innerHTML = '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" pathLength="100"/><path d="m26 41.5 9.5 9.5L54.5 31" pathLength="100"/></svg><b></b><span></span>';
  box.querySelector('b').textContent = t('¡Estás en la lista!'); box.querySelector('span').textContent = t('Te avisaremos en cuanto Ritmo Pro esté listo.');
  form.append(box);
  if (recien) form.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
}

if (WAITLIST.action) {
  form.hidden = false;
  soon.hidden = true;
  try { if (localStorage.getItem(DONE_KEY)) traducida.then(() => showDone()); } catch (e) {}
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const email = String(data.get('email') || '').trim();
  msg.className = 'form-msg';
  if (!emailOk(email)) { msg.textContent = t('Revisa el correo: parece que falta algo.'); msg.classList.add('bad'); form.email.focus(); return; }
  if (!data.get('ok')) { msg.textContent = t('Marca la casilla de abajo para poder apuntarte.'); msg.classList.add('bad'); return; }

  const body = new URLSearchParams();
  body.append(WAITLIST.email, email);
  data.getAll('interest').forEach((v) => body.append(WAITLIST.interest, v));
  if (data.get('price')) body.append(WAITLIST.price, data.get('price'));

  const btn = form.querySelector('button');
  btn.disabled = true; btn.textContent = t('Enviando…');
  try {
    // Google Forms no deja leer la respuesta desde otra web (no-cors): si la petición sale, se da por buena.
    await fetch(WAITLIST.action, { method: 'POST', mode: 'no-cors', body });
    try { localStorage.setItem(DONE_KEY, '1'); } catch (err) {}
    showDone(true);
  } catch (err) {
    btn.disabled = false; btn.textContent = t('Apuntarme');
    msg.textContent = t('No se ha podido enviar. ¿Tienes conexión? Prueba otra vez.');
    msg.classList.add('bad');
  }
});

/* ─── Contador de visitas sin cookies (Cloudflare Web Analytics) ─── */
if (ANALYTICS_TOKEN) {
  const s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.dataset.cfBeacon = JSON.stringify({ token: ANALYTICS_TOKEN });
  document.head.append(s);
}
