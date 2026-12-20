// Modo niños: perfiles, misiones con estrellas, niveles y premio. Sin compras.
// kids.list:     { id, name, avatar, stars, earned, prize:{ title, goal }, createdAt }
// kids.missions: { id, kidId, kind:'room'|'home', zone, emoji, title, stars, days:[1..7] (solo casa), done, doneAt, createdAt }
// kids.log:      { 'AAAA-MM-DD': [idMisiónDeCasa, …] }   (las de casa se repiten; las del cuarto usan done)
// kids.photos:   { id, kidId, stage:'before'|'after', week:'AAAA-MM-DD' (lunes), createdAt }
// Las misiones del cuarto se reinician solas cada día: done solo cuenta si doneDay es hoy.
// kids.weeks:    { idNiño: { 'AAAA-MM-DD' (lunes): { days: ['AAAA-MM-DD', …] } } }  días con el cuarto ordenado, para el álbum
import { get, update } from '../core/store.js';
import { uid } from '../core/dom.js';
import { todayKey, key, weekKey } from '../core/dates.js';

/** Avatares del principio: sencillos, con alguno guay. */
export const AVATARS = ['🐛', '🐌', '🐭', '🐷', '🐔', '🐟', '🐸', '🐢', '🐰', '🐶', '🐱', '🦊'];
/** Se desbloquean al ganar estrellas (las ganadas en total: canjear el premio no los quita). */
export const UNLOCKS = [
  { at: 45, list: ['🐼', '🐨'] },
  { at: 90, list: ['🦁', '🐯'] },
  { at: 150, list: ['🐙', '🦄'] },
  { at: 220, list: ['🦈', '🦖'] },
  { at: 300, list: ['🦅', '🦍'] },
  { at: 400, list: ['🤖', '👽'] },
  { at: 500, list: ['🐉', '🦸'] },
];
/** Todos los avatares con su estado para un niño: [{ a, at, open }] */
export const avatarsFor = (earned = 0) => [...AVATARS.map((a) => ({ a, at: 0, open: true })), ...UNLOCKS.flatMap((u) => u.list.map((a) => ({ a, at: u.at, open: earned >= u.at })))];
export const unlockedCount = (earned = 0) => UNLOCKS.filter((u) => earned >= u.at).length;
export const nextUnlock = (earned = 0) => UNLOCKS.find((u) => earned < u.at) || null;
/** El desbloqueo que se acaba de cruzar al pasar de `from` a `to` estrellas, si hay. */
export const crossed = (from, to) => UNLOCKS.find((u) => from < u.at && to >= u.at) || null;

export const ZONES = [
  { id: 'bed', emoji: '🛏️', label: 'Cama' },
  { id: 'toys', emoji: '🧸', label: 'Juguetes' },
  { id: 'clothes', emoji: '👕', label: 'Ropa' },
  { id: 'desk', emoji: '🗂️', label: 'Escritorio' },
  { id: 'floor', emoji: '🧹', label: 'Suelo' },
];
export const zoneOf = (id) => ZONES.find((z) => z.id === id) || ZONES[0];

/** Ideas para el cuarto, por zona. Frases cortas que un niño entiende solo. */
export const ROOM_IDEAS = {
  bed: [['🛏️', 'Estirar el edredón'], ['🧸', 'Peluches encima de la cama'], ['💤', 'Pijama debajo de la almohada']],
  toys: [['🧩', 'Recoger los juguetes del suelo'], ['📚', 'Libros a la estantería'], ['🧸', 'Peluches en su sitio']],
  clothes: [['🧺', 'Ropa sucia al cesto'], ['👟', 'Zapatos en fila'], ['🧥', 'Chaqueta en la percha']],
  desk: [['🗂️', 'Despejar el escritorio'], ['🎒', 'Mochila preparada para mañana'], ['🗑️', 'Papeles a la papelera']],
  floor: [['✨', 'Nada tirado en el suelo'], ['🧹', 'Barrer con ayuda']],
};

/** Ideas para ayudar en casa. */
export const HOME_IDEAS = [
  ['🍽️', 'Poner la mesa'], ['👕', 'Ayudar a doblar la ropa'], ['🧽', 'Quitar la mesa'], ['🧦', 'Emparejar los calcetines'],
  ['🍳', 'Ayudar a hacer la cena'], ['🍴', 'Vaciar el lavavajillas'], ['🛒', 'Guardar la compra'], ['🐶', 'Dar de comer a la mascota'],
  ['🧺', 'Llevar la ropa sucia al cesto'], ['🛁', 'Recoger el baño'], ['🗑️', 'Sacar la basura con papá o mamá'], ['🦷', 'Lavarme los dientes'],
];

export const LEVELS = [
  { min: 0, emoji: '🐣', name: 'Aprendiz' },
  { min: 15, emoji: '🧹', name: 'Ayudante' },
  { min: 50, emoji: '🦸', name: 'Súper ayudante' },
  { min: 120, emoji: '🚀', name: 'Capitán del orden' },
  { min: 250, emoji: '🏆', name: 'Héroe de casa' },
];
export function levelOf(earned = 0) {
  let i = 0; LEVELS.forEach((l, k) => { if (earned >= l.min) i = k; });
  const next = LEVELS[i + 1] || null;
  return { ...LEVELS[i], index: i, next, toNext: next ? next.min - earned : 0, progress: next ? (earned - LEVELS[i].min) / (next.min - LEVELS[i].min) : 1 };
}

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export { weekKey };
export const photoWeek = (p) => p.week || weekKey(new Date(p.createdAt));
const isoDow = (d = new Date()) => ((d.getDay() + 6) % 7) + 1;

export const state = () => get().kids;

/* Código de padres: se guarda su huella, nunca el número. locked = el teléfono está en modo niños. */
export const hasPin = () => !!state().pin;
export const setPin = (hash) => update((s) => { s.kids.pin = hash; }, { silent: true });
export const checkPin = (hash) => state().pin === hash;
/* Recuperación: el correo de los padres y la huella del código de recuperación que se les manda. */
export const recovery = () => ({ email: state().email || '', has: !!state().recovery });
export const setRecovery = (email, hash) => update((s) => { s.kids.email = email; s.kids.recovery = hash; }, { silent: true });
export const checkRecovery = (hash) => !!state().recovery && state().recovery === hash;
export const isLocked = () => !!state().locked && hasPin() && kids().length > 0;
export const setLocked = (v) => { if (!!state().locked !== !!v) update((s) => { s.kids.locked = !!v; }, { silent: true }); };
export const kids = () => state().list;
export const kidById = (id) => kids().find((k) => k.id === id) || null;
export const activeKid = () => kidById(state().active) || kids()[0] || null;
export const setActive = (id) => update((s) => { s.kids.active = id; });

export const roomMissions = (kidId) => state().missions.filter((m) => m.kidId === kidId && m.kind === 'room');
export const homeMissions = (kidId) => state().missions.filter((m) => m.kidId === kidId && m.kind === 'home');
/** Misiones de casa que tocan hoy. */
export const homeToday = (kidId, d = new Date()) => homeMissions(kidId).filter((m) => (m.days && m.days.length ? m.days : ALL_DAYS).includes(isoDow(d)));
export const doneToday = (m, k = todayKey()) => (state().log[k] || []).includes(m.id);
export const isDone = (m) => (m.kind === 'room' ? !!m.done && (m.doneDay || (m.doneAt ? key(new Date(m.doneAt)) : '')) === todayKey() : doneToday(m));

/** Crea un perfil con unas misiones de ejemplo para que no empiece vacío. */
export function addKid({ name, avatar }) {
  const id = uid();
  const now = new Date().toISOString();
  update((s) => {
    s.kids.list.push({ id, name: name.trim(), avatar, stars: 0, earned: 0, prize: { title: '', goal: 30 }, createdAt: now });
    s.kids.active = id;
    const room = [['bed', 0], ['clothes', 0], ['desk', 0], ['desk', 1], ['floor', 0]];
    room.forEach(([z, i], n) => { const [emoji, title] = ROOM_IDEAS[z][i]; s.kids.missions.push({ id: uid(), kidId: id, kind: 'room', zone: z, emoji, title, stars: 1, done: false, createdAt: new Date(Date.now() + n).toISOString() }); });
    [0, 1, 2].forEach((i, n) => { const [emoji, title] = HOME_IDEAS[i]; s.kids.missions.push({ id: uid(), kidId: id, kind: 'home', emoji, title, stars: 2, days: [...ALL_DAYS], createdAt: new Date(Date.now() + 10 + n).toISOString() }); });
  });
  return id;
}

export function saveKid(id, data, opts) { update((s) => { Object.assign(s.kids.list.find((k) => k.id === id), data); }, opts); }

export function removeKid(id) {
  const st = state();
  const snap = { list: [...st.list], missions: [...st.missions], photos: [...st.photos], active: st.active };
  update((s) => {
    s.kids.list = s.kids.list.filter((k) => k.id !== id);
    s.kids.missions = s.kids.missions.filter((m) => m.kidId !== id);
    s.kids.photos = s.kids.photos.filter((p) => p.kidId !== id);
    if (s.kids.active === id) s.kids.active = s.kids.list[0] ? s.kids.list[0].id : null;
  });
  return () => update((s) => Object.assign(s.kids, snap));
}

/** Marca o desmarca una misión. Devuelve las estrellas ganadas (o perdidas, en negativo). */
export function toggle(m) {
  const k = todayKey();
  let delta = 0;
  update((s) => {
    const kid = s.kids.list.find((x) => x.id === m.kidId);
    const mm = s.kids.missions.find((x) => x.id === m.id);
    if (!kid || !mm) return;
    let nowDone;
    if (mm.kind === 'room') {
      nowDone = !isDone(mm);
      mm.done = nowDone; mm.doneAt = nowDone ? new Date().toISOString() : null; mm.doneDay = nowDone ? k : null; delete mm.doneWeek;
      // resumen de la semana para el álbum: días con el cuarto entero ordenado
      const room = s.kids.missions.filter((x) => x.kidId === mm.kidId && x.kind === 'room');
      const all = room.every((x) => isDone(x));
      const weeks = (s.kids.weeks[mm.kidId] || (s.kids.weeks[mm.kidId] = {}));
      const w = weeks[weekKey()] && weeks[weekKey()].days ? weeks[weekKey()] : (weeks[weekKey()] = { days: [] });
      w.days = w.days.filter((d) => d !== k);
      if (all) w.days.push(k);
    }
    else {
      const list = s.kids.log[k] || (s.kids.log[k] = []);
      const i = list.indexOf(mm.id);
      if (i >= 0) list.splice(i, 1); else list.push(mm.id);
      nowDone = i < 0;
    }
    delta = nowDone ? mm.stars : -mm.stars;
    kid.stars = Math.max(0, (kid.stars || 0) + delta);
    kid.earned = Math.max(0, (kid.earned || 0) + delta);
  });
  return delta;
}

export function saveMission(data) {
  update((s) => {
    if (data.id) Object.assign(s.kids.missions.find((m) => m.id === data.id), data);
    else s.kids.missions.push({ id: uid(), done: false, createdAt: new Date().toISOString(), ...data });
  });
}

export function removeMission(id) {
  const m = state().missions.find((x) => x.id === id);
  const idx = state().missions.indexOf(m);
  update((s) => { s.kids.missions = s.kids.missions.filter((x) => x.id !== id); });
  return () => update((s) => { s.kids.missions.splice(idx, 0, m); });
}

/** Vuelve a dejar el cuarto por hacer (las estrellas ganadas se quedan). */
export function restartRoom(kidId) {
  update((s) => { s.kids.missions.forEach((m) => { if (m.kidId === kidId && m.kind === 'room') { m.done = false; m.doneAt = null; m.doneDay = null; } }); });
}

/** Semanas con fotos de un niño, de la más reciente a la más antigua: [{ week, before, after, done, total }] */
export function album(kidId) {
  const photos = state().photos.filter((p) => p.kidId === kidId);
  const byWeek = new Map();
  photos.forEach((p) => { const w = photoWeek(p); if (!byWeek.has(w)) byWeek.set(w, []); byWeek.get(w).push(p); });
  const last = (list, stage) => list.filter((p) => p.stage === stage).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
  const sum = (state().weeks[kidId] || {});
  return [...byWeek.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([week, list]) => ({ week, before: last(list, 'before'), after: last(list, 'after'), ...(sum[week] || {}) }));
}

/** Canjea el premio: gasta las estrellas de la meta. Los niveles no bajan. */
export function redeem(kidId) {
  update((s) => { const k = s.kids.list.find((x) => x.id === kidId); k.stars = Math.max(0, k.stars - (k.prize.goal || 0)); k.redeemed = (k.redeemed || 0) + 1; });
}

/** Borra marcas de casa de hace más de 60 días. */
// Ideas que se han quitado y su sustituta, para perfiles que ya existían.
const RENAMED = {
  'Juguetes a su caja': { zone: 'desk', emoji: '🗂️', title: 'Despejar el escritorio' },
  'Lápices a su bote': { zone: 'desk', emoji: '🎒', title: 'Mochila preparada para mañana' },
  'Regar las plantas': { emoji: '👕', title: 'Ayudar a doblar la ropa' },
};

export function prune() {
  const lim = new Date(); lim.setDate(lim.getDate() - 60);
  const cut = key(lim);
  update((s) => {
    Object.keys(s.kids.log).forEach((k) => { if (k < cut) delete s.kids.log[k]; });
    s.kids.missions.forEach((m) => { const n = RENAMED[m.title]; if (n && !s.kids.missions.some((x) => x.kidId === m.kidId && x.title === n.title)) Object.assign(m, n); });
  }, { silent: true });
}
