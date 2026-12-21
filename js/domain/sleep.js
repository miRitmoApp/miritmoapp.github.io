// Noche: horario de sueño, registro de cada noche y el «estudio» (puntuación, media, regularidad, deuda y consejos).
// sleep.log: { 'AAAA-MM-DD' (día en que te despiertas): { bed:'HH:MM', wake:'HH:MM', q:1..5|null } }
// Recomendaciones por edad: National Sleep Foundation / Academia Americana de Medicina del Sueño.
import { get, update } from '../core/store.js';
import { key, todayKey, fromKey, addDays } from '../core/dates.js';

export const AGES = [
  { id: 'teen', label: '13–17 años', min: 8, max: 10 },
  { id: 'young', label: '18–25 años', min: 7, max: 9 },
  { id: 'adult', label: '26–64 años', min: 7, max: 9 },
  { id: 'senior', label: '65 o más', min: 7, max: 8 },
];
export const QUALITY = [
  { q: 1, emoji: '😫', label: 'Fatal' },
  { q: 2, emoji: '😕', label: 'Regular' },
  { q: 3, emoji: '🙂', label: 'Bien' },
  { q: 4, emoji: '😄', label: 'Muy bien' },
  { q: 5, emoji: '🤩', label: 'Genial' },
];

const DEF = { setup: false, age: null, bed: '23:00', wake: '07:30', log: {}, routine: {}, reminder: null };
export const state = () => ({ ...DEF, ...(get().sleep || {}) });
export const isSetup = () => !!state().setup;
export const range = () => AGES.find((a) => a.id === state().age) || AGES[1];

export const toMin = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + m; };
export const fromMin = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** Minutos dormidos entre acostarse y despertarse (cruzando la medianoche). */
export const duration = (bed, wake) => { let d = toMin(wake) - toMin(bed); if (d <= 0) d += 1440; return d; };
export const hm = (min) => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return !h ? `${m} min` : m ? `${h} h ${m} min` : `${h} h`; };
export const hmShort = (min) => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return !h ? `${m} min` : `${h}h${m ? ` ${String(m).padStart(2, '0')}` : ''}`; };

export function saveSetup({ age, bed, wake }) {
  update((s) => { s.sleep = { ...state(), age, bed, wake, setup: true }; });
}
export function logNight(day, { bed, wake, q }) {
  update((s) => { const st = state(); st.log = { ...st.log, [day]: { bed, wake, q: q || null } }; s.sleep = st; });
}
export function removeNight(day) {
  update((s) => { const st = state(); const log = { ...st.log }; delete log[day]; st.log = log; s.sleep = st; });
}
export const night = (day) => state().log[day] || null;
export const setReminder = (r) => update((s) => { s.sleep = { ...state(), reminder: r }; }, { silent: true });

/** Rutina de esta noche: pequeñas cosas que ayudan (se reinician cada día). */
export const ROUTINE = [
  { id: 'screens', emoji: '📵', title: 'Pantallas fuera 30 min antes' },
  { id: 'prep', emoji: '🎒', title: 'Deja preparado lo de mañana' },
  { id: 'dim', emoji: '💡', title: 'Luz tenue y habitación fresca' },
  { id: 'read', emoji: '📖', title: 'Lee o relájate 10 minutos' },
];
export const routineDone = (id) => (state().routine[todayKey()] || []).includes(id);
export function toggleRoutine(id) {
  update((s) => {
    const st = state(); const k = todayKey();
    const list = st.routine[k] || [];
    st.routine = { [k]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] }; // solo se guarda hoy
    s.sleep = st;
  });
}

/** Las últimas 7 noches (la de hoy, a la derecha): así el lunes también se ve la semana entera. */
export function week(ref = new Date()) {
  const d = fromKey(key(ref));
  return Array.from({ length: 7 }, (_, i) => { const date = addDays(d, i - 6); const day = key(date); const n = night(day); return { day, dow: (date.getDay() + 6) % 7, n, min: n ? duration(n.bed, n.wake) : null, future: day > todayKey() }; });
}
/** Las últimas `days` noches registradas (de más reciente a más antigua). */
export function recent(days = 7) {
  const out = [];
  for (let i = 0; i < days; i++) { const day = key(addDays(new Date(), -i)); const n = night(day); if (n) out.push({ day, ...n, min: duration(n.bed, n.wake) }); }
  return out;
}

const sd = (xs) => { if (xs.length < 2) return 0; const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };
// La hora de acostarse cruzando la medianoche: 23:30 y 00:30 están a 60 min, no a 23 h
const bedAxis = (hhmm) => { const m = toMin(hhmm); return m < 12 * 60 ? m + 1440 : m; };

/** El estudio: todo lo que se puede decir de tus últimas 7 noches. */
export function study() {
  const r = range();
  const list = recent(7);
  const n = list.length;
  if (!n) return { n: 0, range: r };
  const avg = list.reduce((a, x) => a + x.min, 0) / n;
  const beds = list.map((x) => bedAxis(x.bed));
  const regularity = sd(beds); // minutos de diferencia típica
  const qs = list.filter((x) => x.q).map((x) => x.q);
  const quality = qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : null;
  const debt = list.reduce((a, x) => a + Math.max(0, r.min * 60 - x.min), 0); // cada noche por debajo del mínimo suma
  const wk = list.filter((x) => { const d = fromKey(x.day).getDay(); return d !== 0 && d !== 6; });
  const we = list.filter((x) => { const d = fromKey(x.day).getDay(); return d === 0 || d === 6; });
  const mid = (xs) => xs.reduce((a, x) => a + bedAxis(x.bed) + x.min / 2, 0) / xs.length;
  const socialJetlag = wk.length && we.length ? Math.abs(mid(we) - mid(wk)) : null;
  // Puntuación de 0 a 100: duración (50), regularidad (25) y cómo te sientes (25)
  const TOL = 10 / 60; // 10 minutos de margen: 7 h 55 cuenta como 8 h
  const h = avg / 60;
  const dur = h >= r.min - TOL && h <= r.max + TOL ? 50 : h < r.min ? Math.max(0, 50 - (r.min - h) * 25) : Math.max(20, 50 - (h - r.max) * 12);
  const reg = regularity <= 30 ? 25 : Math.max(5, 25 - (regularity - 30) / 3);
  const qual = quality == null ? 17 : ((quality - 1) / 4) * 25;
  const score = Math.round(dur + reg + qual);
  const label = score >= 85 ? 'Excelente' : score >= 70 ? 'Buena' : score >= 50 ? 'Mejorable' : 'Baja';
  return { n, avg, regularity, quality, debt, socialJetlag, score, label, range: r, inRange: h >= r.min - TOL && h <= r.max + TOL, short: h < r.min - TOL };
}

/** Consejos según tus datos (los más importantes primero) y unos generales para rellenar. */
export function tips(st = study()) {
  const s = state();
  const out = [];
  if (st.n) {
    if (st.short) out.push({ emoji: '⏰', title: `Te faltan ${hm(st.range.min * 60 - st.avg)} cada noche`, text: `A tu edad se recomiendan ${st.range.min}–${st.range.max} h. Adelanta la hora de acostarte 15 minutos cada noche hasta llegar a las ${s.bed}.` });
    if (st.regularity > 45) out.push({ emoji: '🎯', title: 'Acuéstate siempre a la misma hora', text: `Tu hora de dormir cambia ±${Math.round(st.regularity)} min. Intenta que no varíe más de 30 min, también el finde: el cuerpo se cansa antes y duermes mejor.` });
    if (st.socialJetlag != null && st.socialJetlag > 75) out.push({ emoji: '🛫', title: 'Tienes «jet lag» de fin de semana', text: `El finde duermes desplazado ${hm(st.socialJetlag)} respecto a diario. Es como cambiar de país cada lunes. Despiértate como mucho 1 h más tarde.` });
    if (st.quality != null && st.quality < 3) out.push({ emoji: '📵', title: 'Descansas peor de lo que duermes', text: 'La luz del móvil retrasa el sueño. Deja la pantalla 30 min antes y baja el brillo por la noche.' });
    if (st.debt > 180) out.push({ emoji: '🧮', title: `Deuda de sueño: ${hm(st.debt)} esta semana`, text: 'No se recupera de golpe durmiendo 12 h el domingo. Mejor 30–60 min más durante varios días.' });
    if (st.inRange && st.regularity <= 45) out.push({ emoji: '🏆', title: '¡Vas genial!', text: 'Duermes lo que toca y con horario estable. Así se nota en la memoria, el humor y el deporte.' });
  }
  const general = [
    { emoji: '☕', title: 'Cafeína, solo por la mañana', text: 'Café, té, cola y bebidas energéticas siguen haciendo efecto 6 horas después. Nada a partir de las 17:00.' },
    { emoji: '☀️', title: 'Luz nada más despertarte', text: 'Abre la persiana o sal 10 minutos: la luz de la mañana pone en hora tu reloj interno y por la noche te entra sueño antes.' },
    { emoji: '🌡️', title: 'Habitación fresca y oscura', text: 'Entre 18 y 20 °C se duerme mejor. Oscuridad total o antifaz.' },
    { emoji: '🍽️', title: 'Cena ligera y 2 h antes', text: 'Las cenas copiosas o muy tarde hacen el sueño más ligero.' },
    { emoji: '🏃', title: 'Ejercicio, mejor antes de las 20:00', text: 'El deporte mejora el sueño profundo, pero muy tarde activa demasiado.' },
    { emoji: '😴', title: 'Siestas cortas', text: 'Si echas siesta, que sea de 20 minutos y antes de las 17:00.' },
  ];
  const day = Math.floor(Date.now() / 86400000);
  for (let i = 0; out.length < 4 && i < general.length; i++) out.push(general[(day + i) % general.length]);
  return out.slice(0, 4);
}

/** Cuánto falta para la hora de acostarse (en minutos, puede ser negativo si ya pasó). */
export function toBed(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  let d = toMin(state().bed) - m;
  if (d < -360) d += 1440;
  return d;
}
