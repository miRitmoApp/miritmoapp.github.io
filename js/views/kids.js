// Modo niños: misiones con estrellas para ordenar el cuarto y ayudar en casa.
// El niño solo puede marcar misiones. Todo lo demás está en la zona de padres (se abre manteniendo pulsado).
import { h, haptic, fill } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { get, subscribe } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { segmented } from '../ui/widgets.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { DOW_SHORT, weekKey, key, addDays, fromKey, todayKey } from '../core/dates.js';
import { albumSection, weekRange } from '../ui/album.js';
import * as DB from '../core/db.js';
import * as K from '../domain/kids.js';
import { createChispa } from '../ui/chispa.js';
import { scheduleTour } from '../ui/tours.js';
import { pinPad, createPin, hashPin, newRecovery, hashRecovery, cleanRecovery, validEmail } from '../ui/pin.js';
import { mailLinks, gmailLink } from '../ui/mail.js';
import { isIOS } from '../core/device.js';

let tab = 'room';
let picker = null, pendingPhoto = null; // { kidId, stage }
let leaving = null;
let pet = null, petKid = null, petTap = 0; // Chispa vive entre repintados para no cortar sus animaciones

export default {
  id: 'kids', label: 'Niños', icon: 'room', title: 'Modo niños', hidden: true,
  render(ctx) {
    document.body.classList.add('kids-mode');
    leaving = () => ctx.go('room');
    picker = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && pendingPhoto) savePhoto(f, pendingPhoto); } });
    ctx.setFab(picker);
    const kid = K.activeKid();
    K.setLocked(!!kid && K.hasPin());
    return h('div', { class: 'kids' }, topRow(kid), ...(kid ? kidHome(kid, ctx) : welcome()));
  },
  onLeave() { document.body.classList.remove('kids-mode'); },
};

/* ---------- Código de padres: hace falta para salir y para entrar en «Padres» ---------- */
let lockUntil = 0, fails = 0;

/** Pide el código (o lo crea si aún no hay) y, si es correcto, hace la acción. */
async function guard(action, why) {
  if (!K.kids().length) { action(); return; }
  if (!K.hasPin()) {
    const pin = await createPin({ sub: 'Para que el niño no pueda salir ni cambiar nada, elige 4 números que no sepa.' });
    if (!pin) return;
    K.setPin(await hashPin(pin));
    await new Promise((r) => setTimeout(r, 380));
    await openRecoverySetup({ first: true });
    action(); return;
  }
  let forgot = false;
  const ok = await pinPad({
    title: 'Código de padres',
    sub: why,
    extra: h('button', { class: 'link-btn pin-forgot', onclick: (e) => { forgot = true; e.currentTarget.closest('.sheet').querySelector('.sheet-head .icon-btn').click(); } }, '¿Lo has olvidado?'),
    onDone: async (pin, api) => {
      const wait = Math.ceil((lockUntil - Date.now()) / 1000);
      if (wait > 0) { api.setSub(`Demasiados intentos. Espera ${wait} s`); return false; }
      if (K.checkPin(await hashPin(pin))) { fails = 0; return true; }
      fails += 1;
      if (fails >= 5) { fails = 0; lockUntil = Date.now() + 30000; api.setSub('Demasiados intentos. Espera 30 s'); }
      else api.setSub('Código incorrecto. Prueba otra vez');
      return false;
    },
  });
  if (ok) { action(); return; }
  if (forgot) setTimeout(() => resetPin(action), 380);
}

/* ---------- Recuperación por correo ---------- */
const recoveryMail = (email, code) => mailLinks({ to: email, subject: t('Ritmo · Código de recuperación del modo niños'),
  text: [t('Tu código de recuperación es:'), code, t('Si olvidas el código de padres, pulsa «¿Lo has olvidado?» en el modo niños de Ritmo y escribe este código para poner uno nuevo.'), t('Guarda este correo y no se lo enseñes al niño.')].join('\n\n') });
const maskEmail = (e) => { const [u, d] = String(e).split('@'); return d ? `${u.slice(0, 2)}${'•'.repeat(Math.max(1, Math.min(6, u.length - 2)))}@${d}` : ''; };

/** Pide el correo de los padres, crea un código de recuperación y lo manda a su correo. */
function openRecoverySetup({ first = false } = {}) {
  return new Promise((resolve) => {
    const email = h('input', { class: 'input', type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: false, placeholder: 'tucorreo@gmail.com', value: K.recovery().email,
      oninput: () => { go.disabled = !validEmail(email.value); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } } });
    const go = h('button', { class: 'btn btn-primary btn-block', disabled: !validEmail(email.value) }, 'Continuar');
    let done = false;
    const sh = openSheet({ title: 'Por si lo olvidas', initialFocus: first ? null : 'input', onClose: () => { if (!done) resolve(false); }, body: [
      h('p', { class: 'pin-sub', style: { textAlign: 'left', margin: '0 4px 16px' } }, 'Escribe tu correo. Te mandaremos un código de recuperación para cambiar el código de padres si lo olvidas.'),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Correo de los padres'), email)], foot: [go] });
    go.onclick = async () => {
      if (!validEmail(email.value)) return;
      const code = newRecovery();
      K.setRecovery(email.value.trim(), await hashRecovery(code));
      done = true; sh.close();
      await new Promise((r) => setTimeout(r, 380));
      await showRecovery(email.value.trim(), code);
      resolve(true);
    };
  });
}

/** Enseña el código de recuperación y abre el correo para mandárselo. */
function showRecovery(email, code) {
  return new Promise((resolve) => {
    let sent = false;
    const { gmail, other } = recoveryMail(email, code);
    const inGmail = isIOS && /@(gmail|googlemail)\.com$/i.test(email); // en el ordenador no: el código quedaría en el historial del navegador
    const onTap = () => { sent = true; setTimeout(() => { copy.textContent = 'Ya está'; }, 600); };
    const send = h('a', { class: 'btn btn-primary btn-block', ...(inGmail ? gmailLink(gmail, { onTap }) : { href: other, onclick: onTap }) }, icon('mail'), 'Mandármelo al correo');
    const copy = h('button', { class: 'btn btn-block', onclick: async () => {
      if (sent) { sh.close(); return; } // ya pone «Ya está»
      try { await navigator.clipboard.writeText(code); toast('Código copiado', { ico: 'check' }); } catch (e) { toast('No se pudo copiar'); }
    } }, 'Copiar código');
    const sh = openSheet({ title: 'Código de recuperación', onClose: () => { if (!sent) toast('Puedes volver a crearlo en «Padres»'); resolve(sent); }, body: [
      h('div', { class: 'rec-code num', 'aria-label': code.split('').join(' ') }, code),
      h('p', { class: 'pin-sub', style: { margin: '0 4px 4px' } }, `Mándatelo a ${email} y guarda el correo. Si olvidas el código de padres, con esto pones uno nuevo. No se lo enseñes al niño.`)],
    foot: inGmail ? [send, h('a', { class: 'btn btn-block', style: { color: 'inherit' }, href: other, onclick: onTap }, 'Otra app de correo'), copy] : [send, copy] });
  });
}

/** Si se olvida: con el código de recuperación del correo se elige otro. */
function resetPin(action) {
  const rec = K.recovery();
  if (!rec.has) { resetPinOld(action); return; }
  const input = h('input', { class: 'input input-xl rec-input num', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, placeholder: 'XXXX-XXXX', maxlength: 12,
    oninput: (e) => { const c = cleanRecovery(e.target.value).slice(0, 8); e.target.value = c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c; go.disabled = c.length !== 8; },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } } });
  const go = h('button', { class: 'btn btn-primary btn-block', disabled: true }, 'Continuar');
  const sh = openSheet({ title: 'Cambiar el código', initialFocus: 'input', body: [
    h('p', { class: 'pin-sub', style: { textAlign: 'left', margin: '0 4px 16px' } }, `Escribe el código de recuperación que te mandaste a ${maskEmail(rec.email)}. Búscalo en tu correo: «Ritmo · Código de recuperación».`),
    input], foot: [go] });
  let tries = 0;
  go.onclick = async () => {
    if (!K.checkRecovery(await hashRecovery(input.value))) {
      tries += 1; haptic(30); toast(tries >= 3 ? 'No es correcto. Copia el código tal cual del correo' : 'Ese código no es correcto');
      input.select(); return;
    }
    sh.close();
    await new Promise((r) => setTimeout(r, 380));
    const pin = await createPin({ title: 'Código nuevo' });
    if (!pin) return;
    K.setPin(await hashPin(pin)); toast('Código de padres cambiado', { ico: 'check' });
    action();
  };
}

/** Perfiles de antes sin correo de recuperación: una cuenta para adultos. */
function resetPinOld(action) {
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4), c = 11 + Math.floor(Math.random() * 30);
  const input = h('input', { class: 'input input-xl', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', placeholder: 'Resultado', maxlength: 4,
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } } });
  const go = h('button', { class: 'btn btn-primary btn-block' }, 'Continuar');
  const sh = openSheet({ title: 'Cambiar el código', initialFocus: 'input', body: [
    h('p', { class: 'pin-sub', style: { textAlign: 'left', marginBottom: '14px' } }, 'Para comprobar que eres un adulto, resuelve esta cuenta:'),
    h('div', { class: 'pin-sum num' }, `${a} × ${b} + ${c}`), input], foot: [go] });
  go.onclick = async () => {
    if (Number(input.value) !== a * b + c) { haptic(30); input.value = ''; toast('No es correcto'); input.focus(); return; }
    sh.close();
    await new Promise((r) => setTimeout(r, 380));
    const pin = await createPin({ title: 'Código nuevo' });
    if (!pin) return;
    K.setPin(await hashPin(pin)); toast('Código de padres cambiado', { ico: 'check' });
    action();
  };
}

function topRow(kid) {
  const btn = (label, ico, onclick) => h('button', { class: 'hold-btn', onclick }, icon(ico), h('span', null, label));
  return h('div', { class: 'kids-top' },
    btn('Salir', 'left', () => guard(() => { K.setLocked(false); leaving && leaving(); }, 'Escribe el código para salir del modo niños')),
    kid ? btn('Padres', 'lock', () => guard(() => openParents(kid.id), 'Escribe el código para entrar en «Padres»')) : null);
}

/* ---------- Bienvenida ---------- */
function welcome() {
  return [
    h('div', { class: 'kids-welcome' },
      h('div', { class: 'kids-hero-emoji', 'aria-hidden': 'true' }, h('span', null, '🧸'), h('span', null, '⭐'), h('span', null, '🧹')),
      h('h1', { class: 'kids-title' }, 'Modo niños'),
      h('p', { class: 'kids-lead' }, 'Misiones para ordenar su cuarto y ayudar en casa. Cada misión da estrellas, y con las estrellas se gana un premio que pones tú.'),
      h('div', { class: 'kids-how' },
        how('📸', 'Haz una foto de su cuarto'),
        how('✅', 'Hace misiones cortas y gana ⭐'),
        how('🎁', 'Llega a la meta y consigue su premio')),
      h('button', { class: 'btn btn-primary btn-block kids-cta', onclick: () => openKidForm() }, 'Crear su perfil')),
  ];
}
const how = (e, t) => h('div', { class: 'kids-how-row' }, h('span', { class: 'kids-how-emoji' }, e), h('span', null, t));

/* ---------- Inicio del niño ---------- */
function kidHome(kid, ctx) {
  const lvl = K.levelOf(kid.earned);
  const list = K.kids();
  return [
    list.length > 1 ? h('div', { class: 'kid-switch', role: 'tablist' }, ...list.map((k) => h('button', {
      class: 'kid-chip', 'aria-pressed': String(k.id === kid.id), onclick: () => { haptic(); K.setActive(k.id); },
    }, h('span', { class: 'kid-chip-av' }, k.avatar), h('span', null, k.name)))) : null,
    h('div', { class: 'kid-hero' },
      h('button', { class: 'kid-avatar kid-avatar-btn', 'aria-label': 'Cambiar avatar', onclick: () => openAvatars(kid.id) }, kid.avatar,
        K.unlockedCount(kid.earned) > (kid.avatarsSeen || 0) ? h('span', { class: 'kid-avatar-new' }, 'Nuevo') : h('span', { class: 'kid-avatar-edit' }, icon('edit'))),
      h('div', { class: 'kid-hero-main' },
        h('div', { class: 'kid-hello' }, `¡Hola, ${kid.name}!`),
        h('div', { class: 'kid-level' }, h('span', null, lvl.emoji), h('span', null, lvl.name))),
      h('div', { class: 'kid-stars', 'aria-label': `${kid.stars} estrellas` }, h('span', { class: 'kid-stars-n num' }, kid.stars), h('span', { class: 'kid-stars-ico' }, '⭐'))),
    chispaCard(kid),
    streakCard(kid),
    prizeCard(kid),
    lvl.next ? h('div', { class: 'kid-next' },
      h('div', { class: 'kid-next-bar' }, h('div', { style: { width: `${Math.round(lvl.progress * 100)}%` } })),
      h('div', { class: 'kid-next-text' }, `Te ${lvl.toNext === 1 ? 'falta' : 'faltan'} ${lvl.toNext} ⭐ para ser ${lvl.next.emoji} ${lvl.next.name}`)) : h('div', { class: 'kid-next-text' }, '¡Eres el máximo nivel! 🏆'),
    segmented([{ value: 'room', label: '🛏️ Mi cuarto' }, { value: 'home', label: '🏠 Ayudar en casa' }], tab, (v) => { tab = v; ctx.rerender(); }),
    h('div', { class: ctx.first ? 'stagger' : 'fade-in' }, ...(tab === 'room' ? roomTab(kid) : homeTab(kid))),
  ];
}

function prizeCard(kid) {
  const p = kid.prize || {};
  if (!p.title) return h('div', { class: 'prize-card is-empty' }, h('span', { class: 'prize-emoji' }, '🎁'), h('div', null, h('div', { class: 'prize-title' }, 'Premio sorpresa'), h('div', { class: 'prize-sub' }, 'Pide a tus padres que elijan tu premio')));
  const got = kid.stars >= p.goal;
  const pct = Math.min(1, kid.stars / (p.goal || 1));
  return h('div', { class: `prize-card ${got ? 'is-got' : ''}` },
    h('span', { class: 'prize-emoji' }, got ? '🎉' : '🎁'),
    h('div', { class: 'prize-main' },
      h('div', { class: 'prize-title' }, p.title),
      h('div', { class: 'prize-bar' }, h('div', { style: { width: `${Math.round(pct * 100)}%` } })),
      h('div', { class: 'prize-sub' }, got ? '¡Lo has conseguido! Enséñaselo a tus padres' : `${kid.stars} de ${p.goal} ⭐ · te ${p.goal - kid.stars === 1 ? 'falta' : 'faltan'} ${p.goal - kid.stars}`)));
}

/* ---------- Mi cuarto ---------- */
function roomTab(kid) {
  const list = K.roomMissions(kid.id);
  // Solo las fotos de esta semana: las de semanas anteriores van al álbum
  const photos = thisWeek(kid.id);
  const before = latest(photos, 'before'), after = latest(photos, 'after');
  const weeks = K.album(kid.id).map((w) => ({ ...w, meta: w.days ? `🛏️ Ordenado ${w.days.length} de 7 días` : w.total ? `⭐ ${w.done} de ${w.total} misiones` : null }));
  const album = albumSection(weeks, { title: '📒 Mi álbum', subtitle: 'Tus antes y después de cada semana', firstLabel: 'Mira cuánto has cambiado' });
  if (!list.length) return [emptyKid('🛏️', 'Aún no hay misiones', 'Pide a tus padres que te pongan misiones para tu cuarto.'), ...album];
  const done = list.filter((m) => K.isDone(m)).length;
  const all = done === list.length;
  return [
    h('div', { class: 'kid-week' }, h('span', { class: 'kid-week-t' }, 'Esta semana'), h('span', { class: 'kid-week-d' }, weekRange(weekKey()))),
    before || after ? photoCard(kid, before, after) : h('button', { class: 'kid-snap', onclick: () => pickPhoto(kid.id, 'before') },
      h('span', { class: 'kid-snap-emoji' }, '📸'),
      h('span', { class: 'kid-snap-main' }, h('span', { class: 'kid-snap-t' }, '¿Cómo está tu cuarto hoy?'), h('span', { class: 'kid-snap-s' }, 'Haz la foto del antes')),
      icon('camera')),
    h('div', { class: 'mission-progress' },
      h('div', { class: 'mission-progress-bar' }, h('div', { style: { width: `${(done / list.length) * 100}%` } })),
      h('div', { class: 'mission-progress-text num' }, `Hoy: ${done} de ${list.length}`)),
    all ? h('div', { class: 'kid-win' },
      h('div', { class: 'kid-win-emoji' }, '🎉'),
      h('div', { class: 'kid-win-title' }, '¡Cuarto ordenado!'),
      h('p', null, after ? 'Mira qué cambio. ¡Eres un crack! Mañana, otra vez.' : 'Haz una foto para ver el antes y el después.'),
      !after ? h('button', { class: 'btn btn-primary', onclick: () => pickPhoto(kid.id, 'after') }, icon('camera'), 'Foto del después') : null) : null,
    ...K.ZONES.map((z) => {
      const ms = list.filter((m) => m.zone === z.id);
      if (!ms.length) return null;
      return h('div', { class: 'zone' },
        h('div', { class: 'zone-head' }, h('span', null, z.emoji), h('span', null, z.label)),
        h('div', { class: 'missions' }, ...ms.map((m) => missionTile(m))));
    }),
    ...album,
  ];
}
const thisWeek = (kidId) => get().kids.photos.filter((p) => p.kidId === kidId && K.photoWeek(p) === weekKey());
const latest = (photos, stage) => photos.filter((p) => p.stage === stage).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;

function photoCard(kid, before, after) {
  const img = (p, label) => {
    const el = h('img', { alt: label, decoding: 'async' });
    DB.blobUrl(p.id).then((u) => { if (u) { el.src = u; el.onload = () => el.classList.add('loaded'); } });
    return h('figure', { class: 'kid-photo' }, el, h('figcaption', null, label));
  };
  return h('div', { class: `kid-photos ${before && after ? 'two' : ''}` },
    before ? img(before, after ? 'Antes' : 'Así está ahora') : null,
    after ? img(after, 'Después') : null);
}

/* ---------- Ayudar en casa ---------- */
function homeTab(kid) {
  const all = K.homeMissions(kid.id);
  if (!all.length) return [emptyKid('🏠', 'Aún no hay tareas de casa', 'Pide a tus padres que te pongan tareas para ayudar.')];
  const today = K.homeToday(kid.id);
  if (!today.length) return [emptyKid('🎈', 'Hoy, día libre', 'Hoy no te toca ninguna tarea de casa.')];
  const done = today.filter((m) => K.doneToday(m)).length;
  return [
    h('div', { class: 'mission-progress' },
      h('div', { class: 'mission-progress-bar' }, h('div', { style: { width: `${(done / today.length) * 100}%` } })),
      h('div', { class: 'mission-progress-text num' }, `Hoy: ${done} de ${today.length}`)),
    done === today.length ? h('div', { class: 'kid-win small' }, h('div', { class: 'kid-win-emoji' }, '🌟'), h('div', { class: 'kid-win-title' }, '¡Gracias por ayudar!'), h('p', null, 'Mañana habrá más misiones.')) : null,
    h('div', { class: 'missions' }, ...today.map((m) => missionTile(m))),
  ];
}

function emptyKid(e, title, text) {
  return h('div', { class: 'kid-empty' }, h('div', { class: 'kid-empty-emoji' }, e), h('div', { class: 'kid-win-title' }, title), h('p', null, text));
}

/* ---------- Misión ---------- */
function missionTile(m) {
  const done = K.isDone(m);
  const tile = h('button', { class: `mission ${done ? 'is-done' : ''}`, 'aria-pressed': String(done), onclick: () => {
    const delta = K.toggle(m);
    const ev = K.takeStreakEvent();
    if (delta > 0) { haptic(18); burst(tile, `+${delta} ⭐`); if (ev && ev.type === 'lit') streakPop(ev); else afterWin(m); }
    else haptic(8);
    if (ev && ev.type === 'off') setTimeout(() => toast('🔥 La llama de hoy se ha apagado. ¡Vuelve a hacerla y se enciende!'), 200);
  } },
    h('span', { class: 'mission-emoji', 'aria-hidden': 'true' }, m.emoji),
    h('span', { class: 'mission-title' }, m.title),
    h('span', { class: 'mission-end' }, done ? h('span', { class: 'mission-check' }, icon('check')) : h('span', { class: 'mission-stars' }, `+${m.stars} ⭐`)));
  return tile;
}

/* ---------- Racha 🔥 ---------- */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** La tarjeta de la racha: la llama, cómo va hoy, la semana y el próximo premio. */
function streakCard(kid) {
  const r = K.streakOf(kid.id);
  if (!r.total) return null;
  const today = todayKey();
  const mon = fromKey(weekKey());
  const week = DOW_SHORT.map((d, i) => {
    const k = key(addDays(mon, i));
    const lit = r.days.includes(k);
    return h('span', { class: `sk-day ${lit ? 'lit' : ''} ${k === today ? 'today' : ''} ${k > today ? 'future' : ''}` },
      h('span', { class: 'sk-day-dot', 'aria-hidden': 'true' }, lit ? '🔥' : ''), h('span', { class: 'sk-day-l' }, d));
  });
  const head = r.litToday
    ? ['¡Hoy ya está encendida!', 'Mañana vuelve para que siga creciendo']
    : r.count
      ? [`Te ${r.left === 1 ? 'falta 1 misión' : `faltan ${r.left} misiones`} para encenderla hoy`, r.shieldsNeeded ? `Ayer se te olvidó: un escudo 🛡️ salvará tu racha` : '¡No dejes que se apague!']
      : [`Haz ${r.need} de tus ${r.total} misiones de hoy`, '…y enciendes tu primera llama'];
  const toNext = r.next.at - r.count;
  return h('button', { class: `card streak-card ${r.litToday ? 'is-lit' : ''} ${r.count ? '' : 'is-zero'}`, 'aria-label': `Racha de ${plural(r.count, 'día', 'días')}`, onclick: () => { haptic(); openStreak(kid.id); } },
    h('div', { class: 'sk-top' },
      h('div', { class: 'sk-flame', 'aria-hidden': 'true' }, h('span', { class: 'sk-flame-emoji' }, '🔥'), h('span', { class: 'sk-flame-n num' }, r.count)),
      h('div', { class: 'sk-main' },
        h('div', { class: 'sk-title' }, r.count ? `Racha de ${plural(r.count, 'día', 'días')}` : 'Tu racha'),
        h('div', { class: 'sk-sub' }, head[0]),
        r.litToday ? h('div', { class: 'sk-sub2' }, head[1]) : h('div', { class: 'sk-bar' }, h('div', { style: { width: `${Math.min(100, Math.round((r.done / r.need) * 100))}%` } }))),
      r.shields ? h('div', { class: 'sk-shields', 'aria-label': `${plural(r.shields, 'escudo', 'escudos')}` }, h('span', null, '🛡️'), h('span', { class: 'num' }, r.shields)) : null),
    h('div', { class: 'sk-week' }, ...week),
    h('div', { class: 'sk-next' }, h('span', { class: 'sk-next-gift' }, r.next.avatar || '🎁'),
      h('span', null, `A los ${r.next.at} días: `, h('b', null, K.rewardText(r.next))),
      h('span', { class: 'sk-next-left num' }, toNext === 1 ? '¡mañana!' : `faltan ${toNext}`)));
}

/** Hoja con la explicación y el camino de premios. */
function openStreak(kidId) {
  const kid = K.kidById(kidId); if (!kid) return;
  const r = K.streakOf(kidId);
  const road = [...K.STREAK_REWARDS, { at: 40, stars: 10, shields: 1 }].map((x) => {
    const got = r.count >= x.at;
    return h('div', { class: `sk-road-row ${got ? 'got' : ''} ${x.at === r.next.at ? 'next' : ''}` },
      h('span', { class: 'sk-road-at num' }, x.at),
      h('span', { class: 'sk-road-main' }, h('span', { class: 'sk-road-t' }, x.at === 40 ? 'Y cada 10 días más' : `${x.at} días seguidos`), h('span', { class: 'sk-road-s' }, K.rewardText(x))),
      h('span', { class: 'sk-road-end' }, got ? '✅' : x.avatar || (x.shields && !x.stars ? '🛡️' : '⭐')));
  });
  openSheet({ title: 'Tu racha', body: h('div', { class: 'sk-sheet' },
    h('div', { class: `sk-big ${r.litToday ? 'is-lit' : ''}` }, h('span', { class: 'sk-big-emoji' }, '🔥'), h('span', { class: 'sk-big-n num' }, r.count)),
    h('div', { class: 'sk-big-t' }, r.count ? `¡${plural(r.count, 'día', 'días')} seguidos!` : 'Enciende tu primera llama'),
    h('div', { class: 'sk-stats' },
      h('div', null, h('b', { class: 'num' }, r.best), h('span', null, 'Tu récord')),
      h('div', null, h('b', { class: 'num' }, r.shields), h('span', null, 'Escudos 🛡️')),
      h('div', null, h('b', { class: 'num' }, `${r.done}/${r.need}`), h('span', null, 'Hoy'))),
    h('div', { class: 'sk-how' },
      h('div', null, h('span', null, '🔥'), h('span', null, `Cada día, haz al menos ${r.need} de tus ${r.total} misiones y tu llama crece.`)),
      h('div', null, h('span', null, '🛡️'), h('span', null, 'Si un día se te olvida, un escudo salva tu racha. Sin escudos, empieza de nuevo.')),
      h('div', null, h('span', null, '🎁'), h('span', null, 'Cuantos más días seguidos, mejores premios: estrellas, escudos y avatares que solo se ganan así.'))),
    h('div', { class: 'section-title' }, 'Premios de racha'),
    h('div', { class: 'sk-road' }, ...road)) });
}

/** Celebración al encender la llama del día. */
function streakPop(ev) {
  const kid = K.kidById(ev.kidId);
  const rw = ev.reward;
  const n = h('span', { class: 'sk-pop-n num' }, String(Math.max(0, ev.count - 1)));
  const pop = h('div', { class: 'sk-pop', role: 'status' },
    h('div', { class: 'sk-pop-card' },
      h('div', { class: 'sk-pop-flame' }, h('span', { class: 'sk-pop-emoji', 'aria-hidden': 'true' }, '🔥'), n),
      h('div', { class: 'sk-pop-t' }, ev.count === 1 ? (ev.restarted ? '¡Nueva racha!' : '¡Primera llama!') : `¡${ev.count} días seguidos!`),
      h('div', { class: 'sk-pop-s' }, ev.used ? `Un escudo 🛡️ ha salvado tu racha` : ev.count === 1 ? 'Vuelve mañana y haz que crezca' : '¡Tu llama sigue creciendo!'),
      rw ? h('div', { class: 'sk-pop-reward' }, h('span', null, '🎁 Premio'), h('b', null, K.rewardText(rw))) : null,
      h('div', { class: 'sk-pop-tap' }, 'Toca para seguir')));
  const close = () => { pop.classList.add('out'); setTimeout(() => pop.remove(), 300); };
  pop.addEventListener('click', close);
  document.body.append(pop);
  haptic(30);
  setTimeout(() => { n.textContent = String(ev.count); n.classList.add('bump'); haptic(12); }, 650);
  setTimeout(() => confetti(['🔥', '⭐', '✨', '🎉']), 700);
  setTimeout(() => { if (pop.isConnected) close(); }, rw ? 5200 : 3400);
  if (pet) pet.cheer(rw && rw.avatar ? `¡Avatar nuevo ${rw.avatar}! Toca tu avatar para ponértelo` : ev.count === 1 ? '¡Llama encendida! 🔥' : `¡${ev.count} días! ¡Eres imparable! 🔥`);
  if (rw && rw.avatar && kid) setTimeout(() => toast(`🎁 ¡Avatar de racha ${rw.avatar}! Toca tu avatar`, { action: 'Ver', onAction: () => openAvatars(kid.id) }), 1200);
}

/* ---------- Chispa, la mascota ---------- */
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Lo que Chispa le dice al niño según la hora y cómo van sus misiones. */
function chispaLines(kid) {
  const hr = new Date().getHours();
  const room = K.roomMissions(kid.id), home = K.homeToday(kid.id);
  const roomLeft = room.filter((m) => !K.isDone(m)).length, homeLeft = home.filter((m) => !K.isDone(m)).length;
  const left = roomLeft + homeLeft;
  const p = kid.prize || {};
  const toPrize = p.title ? Math.max(0, (p.goal || 0) - kid.stars) : null;
  const next = K.nextUnlock(kid.earned);
  const hello = hr < 6 ? 'Shhh… es muy tarde' : hr < 13 ? `¡Buenos días, ${kid.name}!` : hr < 21 ? `¡Hola, ${kid.name}!` : `¡Buenas noches, ${kid.name}!`;
  const lines = [];
  if (!left && (room.length || home.length)) lines.push(`${hello} ¡Hoy lo has hecho todo! Eres un crack 🌟`, '¡Misión cumplida! Mañana más aventuras', '¡Qué cuarto tan bonito! Estoy orgulloso de ti');
  else {
    if (roomLeft) lines.push(`${hello} Te ${roomLeft === 1 ? 'queda 1 misión' : `quedan ${roomLeft} misiones`} en tu cuarto`);
    if (homeLeft) lines.push(`¿Me ayudas? Hoy ${homeLeft === 1 ? 'hay 1 tarea' : `hay ${homeLeft} tareas`} para ayudar en casa 🏠`);
    lines.push('Haz las misiones para conseguir estrellas ⭐', '¡Vamos! Yo te animo desde aquí 💪');
  }
  if (toPrize != null && toPrize > 0) lines.push(`¡Solo te ${toPrize === 1 ? 'falta 1 estrella' : `faltan ${toPrize} estrellas`} para ${p.title}!`);
  if (toPrize === 0 && p.title) lines.push(`¡Ya tienes tu premio: ${p.title}! Díselo a tus padres 🎁`);
  const sk = K.streakOf(kid.id);
  if (sk.total && !sk.litToday && sk.count) lines.splice(1, 0, `¡Tu racha de ${sk.count} ${sk.count === 1 ? 'día' : 'días'} 🔥 te espera! ${sk.left === 1 ? 'Solo 1 misión más' : `Haz ${sk.left} misiones más`}`);
  if (sk.litToday && sk.count > 1) lines.push(`¡Llevas ${sk.count} días seguidos! 🔥`);
  if (next) lines.push(`Con ${next.at} ⭐ desbloqueas ${next.list.join(' ')}. ¡Te faltan ${next.at - kid.earned}!`);
  lines.push('¿Sabías que un cuarto ordenado ayuda a encontrar tus juguetes?', 'Si me tocas, salto 🤸');
  return lines;
}

function chispaCard(kid) {
  if (!pet) pet = createChispa({ onTap: () => { const k = K.activeKid(); if (!k) return; const l = chispaLines(k); petTap = (petTap + 1) % l.length; pet.say(l[petTap]); } });
  const hr = new Date().getHours();
  const night = hr >= 22 || hr < 7;
  if (pet.mood !== 'happy') pet.setMood(night ? 'sleep' : 'idle');
  if (petKid !== kid.id) { petKid = kid.id; petTap = 0; pet.say(night ? `Zzz… ${kid.name}, es hora de dormir. Mañana seguimos` : chispaLines(kid)[0]); }
  return pet.el;
}

/** Celebración grande cuando se acaba todo el cuarto, todas las de hoy o se llega al premio. */
function afterWin(m) {
  const kid = K.kidById(m.kidId);
  const list = m.kind === 'room' ? K.roomMissions(m.kidId) : K.homeToday(m.kidId);
  const finished = list.every((x) => K.isDone(x));
  const prize = kid.prize && kid.prize.title && kid.stars >= kid.prize.goal && kid.stars - m.stars < kid.prize.goal;
  const unlock = K.crossed(kid.earned - m.stars, kid.earned);
  if (finished || prize || unlock) setTimeout(() => confetti(), 250);
  if (pet) pet.cheer(prize ? `¡Toma ya! ¡Has conseguido ${kid.prize.title}! 🎉` : unlock ? `¡Avatares nuevos! ${unlock.list.join(' ')} Toca tu avatar` : finished ? (m.kind === 'room' ? '¡Cuarto ordenado! ¡Eres un crack! 🎉' : '¡Gracias por ayudar en casa! 🏠💛') : pick(['¡Bien hecho! ⭐', '¡Una estrella más! 🌟', '¡Así se hace!', '¡Genial! Sigue así 💪', '¡Toma ya!']));
  if (prize) setTimeout(() => toast(`🎉 ¡Has conseguido tu premio: ${kid.prize.title}!`), 400);
  else if (unlock) setTimeout(() => toast(`🎁 ¡Avatares nuevos! ${unlock.list.join(' ')} · Toca tu avatar`, { action: 'Ver', onAction: () => openAvatars(kid.id) }), 400);
}

function burst(from, text) {
  const r = from.getBoundingClientRect();
  const el = h('div', { class: 'star-burst', style: { left: `${r.right - 70}px`, top: `${r.top + r.height / 2 - 14}px` } }, text);
  document.body.append(el);
  setTimeout(() => el.remove(), 1000);
}

function confetti(bits = ['⭐', '🎉', '✨', '🌟', '🎈']) {
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 34; i++) {
    const s = h('span', { style: { left: `${Math.random() * 100}%`, animationDelay: `${Math.random() * 0.35}s`, animationDuration: `${1.4 + Math.random() * 0.9}s`, fontSize: `${16 + Math.random() * 16}px`, '--drift': `${(Math.random() - 0.5) * 120}px`, '--spin': `${(Math.random() - 0.5) * 720}deg` } }, bits[i % bits.length]);
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2600);
}

/* ---------- Fotos ---------- */
function pickPhoto(kidId, stage) { pendingPhoto = { kidId, stage }; picker && picker.click(); }

async function savePhoto(file, { kidId, stage }) {
  try {
    const { blob } = await DB.compressImage(file);
    const id = `kid-${Date.now().toString(36)}`;
    await DB.putBlob(id, blob);
    const { update } = await import('../core/store.js');
    update((s) => { s.kids.photos.push({ id, kidId, stage, week: weekKey(), createdAt: new Date().toISOString() }); });
    toast(stage === 'after' ? '¡Foto del después guardada!' : 'Foto guardada', { ico: 'check' });
    if (stage === 'after') confetti();
  } catch (e) { toast('No se pudo guardar la foto'); }
}

/* ---------- Perfil ---------- */
/** Rejilla de avatares: los bloqueados muestran cuántas estrellas faltan. */
function avatarGrid(earned, current, onPick, got = []) {
  const grid = h('div', { class: 'avatar-grid' });
  const draw = () => fill(grid, ...K.avatarsFor(earned, got).map(({ a, at, open, streak }) => streak && !open && a !== current
    ? h('button', { class: 'avatar-opt is-locked is-streak', 'aria-label': `Bloqueado: racha de ${at} días`, onclick: () => { haptic(6); toast(`Se gana con una racha de ${at} días 🔥`); } },
      h('span', { class: 'avatar-lock-emoji', 'aria-hidden': 'true' }, a), h('span', { class: 'avatar-lock-at num' }, `🔥${at}`))
    : open || a === current
    ? h('button', { class: 'avatar-opt', 'aria-pressed': String(a === current), 'aria-label': a, onclick: () => { current = a; haptic(); onPick(a); draw(); } }, a)
    : h('button', { class: 'avatar-opt is-locked', 'aria-label': `Bloqueado: ${at} estrellas`, onclick: () => { haptic(6); toast(`Se desbloquea con ${at} ⭐ ganadas`); } },
      h('span', { class: 'avatar-lock-emoji', 'aria-hidden': 'true' }, a), h('span', { class: 'avatar-lock-at num' }, `${at}⭐`))));
  draw();
  return grid;
}

/** El niño elige su avatar. Los nuevos se desbloquean con estrellas. */
function openAvatars(kidId) {
  const kid = K.kidById(kidId);
  if (!kid) return;
  K.saveKid(kid.id, { avatarsSeen: K.unlockedCount(kid.earned) }, { silent: true });
  const next = K.nextUnlock(kid.earned);
  const head = h('div', { class: 'avatar-next' },
    next ? [h('div', { class: 'avatar-next-icons' }, ...next.list.map((a) => h('span', null, a))),
      h('div', { class: 'avatar-next-main' },
        h('div', { class: 'avatar-next-t' }, `${next.list.length} avatares nuevos a las ${next.at} ⭐`),
        h('div', { class: 'kid-next-bar' }, h('div', { style: { width: `${Math.min(100, Math.round((kid.earned / next.at) * 100))}%` } })),
        h('div', { class: 'avatar-next-s' }, `Te ${next.at - kid.earned === 1 ? 'falta' : 'faltan'} ${next.at - kid.earned} ⭐`))]
      : [h('div', { class: 'avatar-next-icons' }, h('span', null, '🏆')), h('div', { class: 'avatar-next-main' }, h('div', { class: 'avatar-next-t' }, '¡Los tienes todos!'), h('div', { class: 'avatar-next-s' }, 'Eres una leyenda del orden.'))]);
  const grid = avatarGrid(kid.earned, kid.avatar, (a) => { K.saveKid(kid.id, { avatar: a }); setTimeout(() => sh.close(), 220); }, kid.streakAvatars || []);
  const sh = openSheet({ title: 'Elige tu avatar', body: [head, grid] });
}

function openKidForm(kid) {
  const st = { name: kid ? kid.name : '', avatar: kid ? kid.avatar : K.AVATARS[Math.floor(Math.random() * K.AVATARS.length)], pin: '', email: K.recovery().email };
  // La primera vez, los padres eligen aquí su código
  const askPin = !kid && !K.hasPin();
  const valid = () => !!st.name.trim() && (!askPin || (/^[0-9]{4}$/.test(st.pin) && validEmail(st.email)));
  const save = h('button', { class: 'btn btn-primary btn-block', disabled: true }, kid ? 'Guardar' : 'Crear perfil');
  const pinInput = askPin ? h('input', { class: 'input input-pin num', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, autocomplete: 'off', placeholder: '••••', 'aria-label': 'Código de padres, 4 números',
    oninput: (e) => { e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4); st.pin = e.target.value; save.disabled = !valid(); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } } }) : null;
  const emailInput = askPin ? h('input', { class: 'input', type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: false, placeholder: 'tucorreo@gmail.com', value: st.email,
    oninput: (e) => { st.email = e.target.value; save.disabled = !valid(); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } } }) : null;
  const name = h('input', { class: 'input input-xl', placeholder: 'Su nombre', value: st.name, maxlength: 20, enterkeyhint: 'done', autocapitalize: 'words',
    oninput: (e) => { st.name = e.target.value; save.disabled = !valid(); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } } });
  const grid = avatarGrid(kid ? kid.earned : 0, st.avatar, (a) => { st.avatar = a; }, (kid && kid.streakAvatars) || []);
  save.disabled = !valid();
  save.onclick = async () => {
    if (!valid()) return;
    let code = null;
    if (askPin) { K.setPin(await hashPin(st.pin)); code = newRecovery(); K.setRecovery(st.email.trim(), await hashRecovery(code)); }
    if (kid) K.saveKid(kid.id, { name: st.name.trim(), avatar: st.avatar });
    else { const id = K.addKid(st); K.saveKid(id, { avatarsSeen: 0 }, { silent: true }); tab = 'room'; }
    sh.close();
    if (code) { await new Promise((r) => setTimeout(r, 400)); await showRecovery(st.email.trim(), code); }
    if (!kid) { setTimeout(() => confetti(), 300); toast('Perfil creado. Sus misiones se cambian en «Padres»'); }
  };
  const sh = openSheet({ title: kid ? 'Editar perfil' : 'Nuevo perfil', body: [h('div', { style: { marginBottom: '18px' } }, name), h('div', { class: 'field-label' }, 'Elige su animal'), grid,
    askPin ? h('div', { class: 'pin-field' },
      h('div', { class: 'field-label' }, '🔒 Código de padres'),
      pinInput,
      h('p', { class: 'small faint', style: { margin: '8px 4px 0' } }, '4 números que el niño no sepa. Se pedirán para salir del modo niños y para entrar en «Padres».'),
      h('div', { class: 'field-label', style: { marginTop: '18px' } }, '✉️ Correo de los padres'),
      emailInput,
      h('p', { class: 'small faint', style: { margin: '8px 4px 0' } }, 'Te mandaremos un código de recuperación por si olvidas el código de padres. Se queda solo en este teléfono.')) : null], foot: [save] });
  if (!kid) setTimeout(() => name.focus(), 420);
}

/* ---------- Zona de padres ---------- */
function openParents(kidId) {
  let off = null;
  const sh = openSheet({ title: 'Zona de padres', body: h('div'), foot: [], onClose: () => off && off() });
  const draw = () => {
    const kid = K.kidById(kidId);
    if (!kid) { sh.close(); return; }
    // Se repinta sin perder la posición ni el campo que se está escribiendo
    const y = sh.body.scrollTop;
    const a = document.activeElement;
    const k = a && sh.body.contains(a) && a.dataset ? a.dataset.k : null;
    const sel = k && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null;
    fill(sh.body, parentsBody(kid, draw, sh));
    sh.body.scrollTop = y;
    if (k) { const n = sh.body.querySelector(`[data-k="${k}"]`); if (n) { n.focus({ preventScroll: true }); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
  };
  draw();
  scheduleTour('parents', { delay: 650, inSheet: true, isCurrent: () => sh.body.isConnected });
  // Cualquier cambio (foto guardada, misión añadida…) se ve al momento
  let raf = 0;
  off = subscribe(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); });
}

function parentsBody(kid, redraw, sh) {
  const room = K.roomMissions(kid.id), home = K.homeMissions(kid.id);
  const photos = thisWeek(kid.id);
  const p = kid.prize || { title: '', goal: 30 };
  const prizeTitle = h('input', { class: 'input', placeholder: 'Ej.: Elegir la peli del viernes', value: p.title, maxlength: 60, dataset: { k: 'prize' }, enterkeyhint: 'done',
    oninput: (e) => K.saveKid(kid.id, { prize: { ...K.kidById(kid.id).prize, title: e.target.value.trimStart() } }, { silent: true }),
    onchange: (e) => K.saveKid(kid.id, { prize: { ...K.kidById(kid.id).prize, title: e.target.value.trim() } }),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } } });
  const goal = stepper(p.goal || 30, 5, 300, 5, (v) => K.saveKid(kid.id, { prize: { ...K.kidById(kid.id).prize, goal: v } }), (v) => `${v} ⭐`);
  const after = () => { redraw(); };
  return h('div', { class: 'parents' },
    h('button', { class: 'parent-kid', onclick: () => { sh.close(); setTimeout(() => openKidForm(kid), 300); } },
      h('span', { class: 'kid-avatar sm' }, kid.avatar),
      h('span', { class: 'parent-kid-main' }, h('span', { class: 'row-title' }, kid.name), h('span', { class: 'row-sub' }, h('span', null, `${kid.stars} ⭐ ahora · ${kid.earned} ganadas en total`))),
      icon('edit')),

    h('div', { class: 'section-title' }, '🎁 Premio'),
    h('div', { class: 'card parent-card' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, '¿Qué gana?'), prizeTitle),
      h('div', { class: 'parent-row' }, h('span', null, 'Estrellas que necesita'), goal),
      kid.prize && kid.prize.title && kid.stars >= kid.prize.goal ? h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '12px' }, onclick: () => { K.redeem(kid.id); haptic(20); toast(`Premio canjeado: se restan ${kid.prize.goal} ⭐`, { ico: 'check' }); after(); } }, 'Ya tiene su premio: canjear') : null),

    h('div', { class: 'section-title' }, '📸 Fotos de esta semana'),
    h('div', { class: 'parent-photos' },
      photoSlot(kid, 'before', photos, after), photoSlot(kid, 'after', photos, after)),
    h('p', { class: 'small faint', style: { margin: '8px 4px 0' } }, 'Las misiones del cuarto empiezan de nuevo cada día. Cada lunes las fotos pasan a su álbum.'),

    h('div', { class: 'section-title' }, `🛏️ Misiones del cuarto · ${room.length}`),
    h('div', { class: 'list' }, ...room.map((m) => parentRow(m, after)), h('button', { class: 'row tappable add-row', onclick: () => openMissionForm({ kidId: kid.id, kind: 'room' }, after) }, h('div', { class: 'row-ico' }, icon('plus')), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Añadir misión del cuarto')))),
    room.some((m) => K.isDone(m)) ? h('button', { class: 'link-btn', style: { margin: '6px 4px 0' }, onclick: async () => {
      if (!(await confirmSheet({ title: '¿Empezar el cuarto de nuevo?', message: 'Las misiones vuelven a estar por hacer. Las estrellas ganadas se quedan.', confirmLabel: 'Empezar de nuevo', danger: false }))) return;
      K.restartRoom(kid.id); toast('Misiones del cuarto reiniciadas', { ico: 'check' }); after();
    } }, icon('repeat'), 'Empezar el cuarto de nuevo') : null,

    h('div', { class: 'section-title' }, `🏠 Ayudar en casa · ${home.length}`),
    h('div', { class: 'list' }, ...home.map((m) => parentRow(m, after)), h('button', { class: 'row tappable add-row', onclick: () => openMissionForm({ kidId: kid.id, kind: 'home' }, after) }, h('div', { class: 'row-ico' }, icon('plus')), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Añadir tarea de casa')))),

    h('div', { class: 'section-title' }, 'Más'),
    h('div', { class: 'list' },
      h('button', { class: 'row tappable', onclick: () => { sh.close(); setTimeout(() => openKidForm(), 300); } }, h('div', { class: 'row-ico' }, icon('user')), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Añadir otro niño'))),
      h('button', { class: 'row tappable', onclick: async () => {
        const pin = await createPin({ title: 'Código nuevo', sub: 'Elige 4 números nuevos que el niño no sepa.' });
        if (!pin) return;
        K.setPin(await hashPin(pin)); toast('Código de padres cambiado', { ico: 'check' });
      } }, h('div', { class: 'row-ico' }, icon('lock')), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Cambiar código de padres'))),
      h('button', { class: 'row tappable', onclick: () => openRecoverySetup() }, h('div', { class: 'row-ico' }, icon('mail')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Correo de recuperación'), h('div', { class: 'row-sub' }, K.recovery().has ? K.recovery().email : 'Sin poner: ponlo por si olvidas el código'))),
      h('button', { class: 'row tappable', onclick: async () => {
        if (!(await confirmSheet({ title: `¿Borrar el perfil de ${kid.name}?`, message: 'Se borrarán sus misiones, estrellas y fotos.' }))) return;
        const ph = get().kids.photos.filter((x) => x.kidId === kid.id).map((x) => x.id);
        const undo = K.removeKid(kid.id); sh.close();
        let undone = false;
        toast('Perfil borrado', { action: 'Deshacer', onAction: () => { undone = true; undo(); } });
        setTimeout(() => { if (!undone) ph.forEach((id) => DB.deleteBlob(id)); }, 6000);
      } }, h('div', { class: 'row-ico' }, icon('trash')), h('div', { class: 'row-main' }, h('div', { class: 'row-title', style: { color: 'var(--danger)' } }, 'Borrar este perfil')))),
    h('p', { class: 'small faint', style: { margin: '14px 4px 4px' } }, 'El niño solo puede marcar misiones. Para entrar aquí y para salir del modo niños hace falta el código de padres.'));
}

function photoSlot(kid, stage, photos, after) {
  const p = latest(photos, stage);
  const label = stage === 'before' ? 'Antes' : 'Después';
  const img = h('img', { alt: label });
  if (p) DB.blobUrl(p.id).then((u) => u && (img.src = u));
  return h('div', { class: 'photo-slot' },
    h('button', { class: `photo-slot-btn ${p ? 'has' : ''}`, onclick: () => pickPhoto(kid.id, stage) }, p ? img : h('span', { class: 'photo-slot-plus' }, icon('camera')), h('span', { class: 'photo-slot-label' }, p ? `${label} · cambiar` : `Foto de ${label.toLowerCase()}`)),
    p ? h('button', { class: 'link-btn photo-slot-del', onclick: async () => {
      const { update } = await import('../core/store.js');
      update((s) => { s.kids.photos = s.kids.photos.filter((x) => x.id !== p.id); });
      DB.deleteBlob(p.id); DB.forgetUrl(p.id); after();
    } }, 'Quitar') : null);
}

function parentRow(m, after) {
  const sub = m.kind === 'room' ? `${K.zoneOf(m.zone).label} · ${m.stars} ⭐${K.isDone(m) ? ' · hecha' : ''}` : `${daysLabel(m.days)} · ${m.stars} ⭐`;
  return h('button', { class: 'row tappable', onclick: () => openMissionForm(m, after) },
    h('div', { class: 'row-ico emoji-ico' }, m.emoji),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, m.title), h('div', { class: 'row-sub' }, h('span', null, sub))),
    h('span', { class: 'row-end' }, icon('right')));
}
function daysLabel(days) {
  const d = days && days.length ? [...days].sort() : [1, 2, 3, 4, 5, 6, 7];
  if (d.length === 7) return 'Cada día';
  if (d.join() === '1,2,3,4,5') return 'Entre semana';
  if (d.join() === '6,7') return 'Fines de semana';
  return d.map((x) => DOW_SHORT[x - 1]).join(' · ');
}

function stepper(value, min, max, step, onChange, fmt = (v) => v) {
  let v = value;
  const out = h('span', { class: 'stepper-v num' }, fmt(v));
  const set = (n) => { v = Math.max(min, Math.min(max, n)); out.textContent = fmt(v); minus.disabled = v <= min; plus.disabled = v >= max; haptic(); onChange(v); };
  const minus = h('button', { class: 'stepper-b', 'aria-label': 'Menos', disabled: v <= min, onclick: () => set(v - step) }, '−');
  const plus = h('button', { class: 'stepper-b', 'aria-label': 'Más', disabled: v >= max, onclick: () => set(v + step) }, '+');
  return h('div', { class: 'stepper' }, minus, out, plus);
}

/* ---------- Formulario de misión ---------- */
function openMissionForm(m, after) {
  const editing = !!m.id;
  const st = { title: m.title || '', emoji: m.emoji || (m.kind === 'room' ? '🛏️' : '⭐'), zone: m.zone || 'bed', stars: m.stars || (m.kind === 'room' ? 1 : 2), days: m.days && m.days.length ? [...m.days] : [1, 2, 3, 4, 5, 6, 7] };
  const save = h('button', { class: 'btn btn-primary btn-block', disabled: !st.title.trim() }, editing ? 'Guardar' : 'Añadir misión');
  const emojiEl = h('span', { class: 'mission-form-emoji' }, st.emoji);
  const title = h('input', { class: 'input input-xl', placeholder: m.kind === 'room' ? 'Ej.: Despejar el escritorio' : 'Ej.: Poner la mesa', value: st.title, maxlength: 40,
    oninput: (e) => { st.title = e.target.value; save.disabled = !st.title.trim(); } });
  const ideas = h('div', { class: 'wrap-chips' });
  const zoneBox = h('div');
  const drawIdeas = () => {
    const taken = new Set((m.kind === 'room' ? K.roomMissions(m.kidId) : K.homeMissions(m.kidId)).filter((x) => x.id !== m.id).map((x) => x.title));
    const list = (m.kind === 'room' ? K.ROOM_IDEAS[st.zone] : K.HOME_IDEAS).filter(([, t]) => !taken.has(t));
    if (!list.length) { fill(ideas, h('span', { class: 'small muted' }, 'Ya tiene todas las ideas de esta zona. Escribe una tuya arriba.')); return; }
    fill(ideas, ...list.map(([e, t]) => h('button', { class: 'chip', 'aria-pressed': String(st.title === t), onclick: () => { st.title = t; st.emoji = e; title.value = t; emojiEl.textContent = e; save.disabled = false; haptic(); drawIdeas(); } }, `${e} ${t}`)));
  };
  const drawZones = () => fill(zoneBox, h('div', { class: 'field-label' }, 'Zona'),
    h('div', { class: 'wrap-chips', style: { marginBottom: '14px' } }, ...K.ZONES.map((z) => h('button', { class: 'chip', 'aria-pressed': String(st.zone === z.id), onclick: () => {
      const wasZoneEmoji = K.ZONES.some((x) => x.emoji === st.emoji);
      st.zone = z.id; if (wasZoneEmoji || !st.title) { st.emoji = z.emoji; emojiEl.textContent = z.emoji; }
      haptic(); drawZones(); drawIdeas();
    } }, `${z.emoji} ${z.label}`))));
  const daysBox = m.kind === 'home' ? h('div', { class: 'daypicker', style: { marginBottom: '14px' } }, ...DOW_SHORT.map((d, i) => h('button', { 'aria-pressed': String(st.days.includes(i + 1)), 'aria-label': d, onclick: (e) => {
    const n = i + 1; st.days = st.days.includes(n) ? st.days.filter((x) => x !== n) : [...st.days, n].sort();
    e.currentTarget.setAttribute('aria-pressed', String(st.days.includes(n))); haptic();
  } }, d))) : null;
  if (m.kind === 'room') drawZones();
  drawIdeas();
  save.onclick = () => {
    if (!st.title.trim()) return;
    if (m.kind === 'home' && !st.days.length) { toast('Elige al menos un día'); return; }
    const data = { kidId: m.kidId, kind: m.kind, title: st.title.trim(), emoji: st.emoji, stars: st.stars };
    if (m.kind === 'room') data.zone = st.zone; else data.days = st.days;
    if (editing) data.id = m.id;
    K.saveMission(data); haptic(12); sh.close(); after();
    toast(editing ? 'Misión guardada' : 'Misión añadida', { ico: 'check' });
  };
  const foot = [save];
  if (editing) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: () => {
    const undo = K.removeMission(m.id); sh.close(); after();
    toast('Misión borrada', { action: 'Deshacer', onAction: () => { undo(); after(); } });
  } }, 'Borrar misión'));
  const sh = openSheet({
    title: editing ? 'Editar misión' : m.kind === 'room' ? 'Misión del cuarto' : 'Tarea de casa',
    body: [
      h('div', { class: 'mission-form-head' }, emojiEl, title),
      zoneBox,
      h('div', { class: 'field-label' }, 'Ideas'), ideas,
      m.kind === 'home' ? h('div', { class: 'field-label', style: { marginTop: '14px' } }, 'Qué días') : null, daysBox,
      h('div', { class: 'parent-row', style: { marginTop: '14px' } }, h('span', null, 'Estrellas que da'), stepper(st.stars, 1, 5, 1, (v) => (st.stars = v), (v) => `${v} ⭐`)),
    ],
    foot,
  });
}

export function kidsSummary() {
  const list = K.kids();
  if (!list.length) return null;
  return list;
}
