// Página de presentación de Ritmo: animaciones suaves, lista de espera de Pro y contador de visitas.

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

/* ─── Barra superior con línea al hacer scroll ─── */
const nav = document.querySelector('.nav');
const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ─── Aparición al entrar en pantalla ─── */
const items = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => io.observe(el));
} else items.forEach((el) => el.classList.add('is-in'));

/* ─── Rit: cada frase enseña su pantalla ─── */
const says = [...document.querySelectorAll('.say')];
const stage = document.querySelector('.rit-stage');
const showSay = (btn) => {
  says.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  stage.querySelectorAll('picture').forEach((p) => p.classList.toggle('is-on', p.dataset.shot === btn.dataset.shot));
};
let demo = 0; // temporizador de la demo automática
says.forEach((btn) => btn.addEventListener('click', () => {
  clearTimeout(demo); demo = -1;
  showSay(btn);
  stage.scrollIntoView({ block: 'nearest' });
}));
// La primera vez que se ve, enseña las tres frases sola una vez. Si tocas una, mandas tú.
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    if (demo) return;
    stage.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; });
    const turns = [...says.slice(1), says[0]];
    const next = () => { showSay(turns.shift()); if (turns.length) demo = setTimeout(next, 2800); };
    demo = setTimeout(next, 2800);
  }, { threshold: .6 });
  io.observe(stage);
}

/* ─── Lista de espera ─── */
const form = document.getElementById('waitlist');
const soon = document.getElementById('waitlist-soon');
const msg = form.querySelector('.form-msg');
const DONE_KEY = 'ritmo:waitlist';
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function showDone() {
  form.classList.add('is-done');
  form.replaceChildren();
  const box = document.createElement('div');
  box.className = 'done';
  const b = document.createElement('b'); b.textContent = '¡Estás en la lista!';
  const s = document.createElement('span'); s.textContent = 'Te avisaremos en cuanto Ritmo Pro esté listo.';
  box.append(b, s);
  form.append(box);
}

if (WAITLIST.action) {
  form.hidden = false;
  soon.hidden = true;
  if (localStorage.getItem(DONE_KEY)) showDone();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const email = String(data.get('email') || '').trim();
  msg.className = 'form-msg';
  if (!emailOk(email)) { msg.textContent = 'Revisa el correo: parece que falta algo.'; msg.classList.add('bad'); form.email.focus(); return; }
  if (!data.get('ok')) { msg.textContent = 'Marca la casilla de abajo para poder apuntarte.'; msg.classList.add('bad'); return; }

  const body = new URLSearchParams();
  body.append(WAITLIST.email, email);
  data.getAll('interest').forEach((v) => body.append(WAITLIST.interest, v));
  if (data.get('price')) body.append(WAITLIST.price, data.get('price'));

  const btn = form.querySelector('button');
  btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    // Google Forms no deja leer la respuesta desde otra web (no-cors): si la petición sale, se da por buena.
    await fetch(WAITLIST.action, { method: 'POST', mode: 'no-cors', body });
    localStorage.setItem(DONE_KEY, '1');
    showDone();
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Apuntarme';
    msg.textContent = 'No se ha podido enviar. ¿Tienes conexión? Prueba otra vez.';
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
