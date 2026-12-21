// Noche: tu horario de sueño, cómo has dormido cada noche, el estudio de tu semana y qué hacer para dormir mejor.
import { h, haptic, fill } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { ring, fab, segmented, switchEl, sectionTitle } from '../ui/widgets.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { key, todayKey, fromKey, addDays, DOW_SHORT, relDay } from '../core/dates.js';
import * as S from '../domain/sleep.js';
import * as Events from '../domain/events.js';
import { quickLog } from './night-card.js';

export default {
  id: 'sleep', label: 'Noche', icon: 'moon2', title: 'Noche', hidden: true,
  render(ctx) {
    ctx.setFab(S.isSetup() ? fab('Apuntar noche', () => openLog(), 'moon2') : null);
    const back = h('button', { class: 'back-link', onclick: () => { haptic(); ctx.go('home'); } }, icon('left'), 'Inicio');
    if (!S.isSetup()) return h('div', { class: 'sleep' }, back, welcome());
    const st = S.study();
    return h('div', { class: `sleep ${ctx.first ? 'stagger' : ''}` },
      back,
      h('div', { class: 'page-head' }, h('div', null, h('div', { class: 'eyebrow' }, 'Tu sueño'), h('h1', { class: 'h1' }, 'Noche'))),
      hero(st),
      todayCard(),
      weekChart(st),
      studyGrid(st),
      tipsBlock(st),
      routineBlock(),
      scheduleBlock(ctx),
      h('p', { class: 'small faint sleep-disclaimer' }, 'Ritmo te orienta con las recomendaciones de la National Sleep Foundation. No es consejo médico: si duermes mal muchas semanas, coméntalo con tu médico.'));
  },
};

/* ---------- Primera vez ---------- */
function welcome() {
  return h('div', { class: 'sleep-welcome' },
    h('div', { class: 'sleep-moon', 'aria-hidden': 'true' }, h('span', { class: 'sleep-moon-body' }), h('i'), h('i'), h('i')),
    h('h1', { class: 'h1' }, 'Tu noche'),
    h('p', { class: 'sleep-lead' }, 'Pon tu horario, apunta cada mañana cómo has dormido (es un toque) y Ritmo estudia tu semana: cuánto duermes, si eres regular y qué puedes mejorar.'),
    h('div', { class: 'sleep-how' },
      how('🛏️', 'Tu horario ideal y un aviso para irte a dormir'),
      how('📊', 'Tus horas de sueño de la semana, de un vistazo'),
      how('🧠', 'Un estudio de lo sano que es y consejos para ti')),
    h('button', { class: 'btn btn-primary btn-block', onclick: () => openSetup() }, 'Configurar mi noche'));
}
const how = (e, t) => h('div', { class: 'sleep-how-row' }, h('span', { class: 'sleep-how-e' }, e), h('span', null, t));

/** Edad y horario: con eso se sabe cuánto deberías dormir. */
export function openSetup(after) {
  const cur = S.state();
  const st = { age: cur.age || 'teen', bed: cur.bed, wake: cur.wake };
  const total = h('div', { class: 'sleep-setup-total num' });
  const drawTotal = () => {
    const r = S.AGES.find((a) => a.id === st.age);
    const d = S.duration(st.bed, st.wake);
    const ok = d >= r.min * 60 && d <= r.max * 60;
    fill(total, h('b', null, S.hm(d)), h('span', { class: ok ? 'ok' : 'warn' }, ok ? ` · perfecto para ${r.label}` : ` · a tu edad: ${r.min}–${r.max} h`));
  };
  const timeInput = (k) => h('input', { class: 'input sleep-time num', type: 'time', value: st[k], onchange: (e) => { st[k] = e.target.value || st[k]; drawTotal(); } });
  const save = h('button', { class: 'btn btn-primary btn-block', onclick: () => {
    S.saveSetup(st); haptic(14); sh.close(); toast('Noche configurada 🌙', { ico: 'check' }); after && after();
  } }, 'Guardar');
  const sh = openSheet({ title: 'Tu noche', body: h('div', { class: 'sleep-setup' },
    h('div', { class: 'field-label' }, '¿Qué edad tienes?'),
    h('div', { class: 'chips wrap-chips' }, ...S.AGES.map((a) => h('button', { class: 'chip', 'aria-pressed': String(st.age === a.id), onclick: (e) => {
      st.age = a.id; haptic(); [...e.currentTarget.parentNode.children].forEach((c) => c.setAttribute('aria-pressed', String(c === e.currentTarget))); drawTotal();
    } }, a.label))),
    h('p', { class: 'small faint', style: { margin: '8px 4px 18px' } }, 'Solo sirve para saber cuántas horas te tocan. No sale de tu teléfono.'),
    h('div', { class: 'sleep-setup-times' },
      h('label', null, h('span', { class: 'field-label' }, '🛏️ Me acuesto'), timeInput('bed')),
      h('label', null, h('span', { class: 'field-label' }, '⏰ Me levanto'), timeInput('wake'))),
    total), foot: [save] });
  drawTotal();
}

/* ---------- Cabecera: la puntuación ---------- */
function hero(st) {
  if (!st.n) {
    return h('div', { class: 'card sleep-hero' },
      h('div', { class: 'sleep-hero-ring' }, ring(0, { size: 96, stroke: 9, label: h('span', { class: 'sleep-score num' }, '—') })),
      h('div', { class: 'sleep-hero-main' },
        h('div', { class: 'sleep-hero-t' }, 'Aún sin datos'),
        h('div', { class: 'sleep-hero-s' }, 'Mañana al despertarte, apunta cómo has dormido. Con 3 noches empieza el estudio.')));
  }
  return h('div', { class: 'card sleep-hero' },
    h('div', { class: 'sleep-hero-ring' }, ring(st.score / 100, { size: 96, stroke: 9, label: h('span', { class: 'sleep-score num' }, st.score) })),
    h('div', { class: 'sleep-hero-main' },
      h('div', { class: 'sleep-hero-k' }, 'Salud del sueño'),
      h('div', { class: 'sleep-hero-t' }, st.label),
      h('div', { class: 'sleep-hero-s' }, `${S.hm(st.avg)} de media · te tocan ${st.range.min}–${st.range.max} h`),
      st.n < 3 ? h('div', { class: 'sleep-hero-s faint' }, `Con ${3 - st.n} ${3 - st.n === 1 ? 'noche' : 'noches'} más afino el estudio`) : null));
}

/* ---------- Hoy ---------- */
function todayCard() {
  const today = todayKey();
  const n = S.night(today);
  if (n) {
    const q = S.QUALITY.find((x) => x.q === n.q);
    return h('button', { class: 'card sleep-today is-done', onclick: () => openLog(today) },
      h('div', { class: 'sleep-today-e', 'aria-hidden': 'true' }, q ? q.emoji : '🌙'),
      h('div', { class: 'row-main' }, h('div', { class: 'sleep-today-t' }, `Esta noche: ${S.hm(S.duration(n.bed, n.wake))}`), h('div', { class: 'row-sub' }, `${n.bed} → ${n.wake}${q ? ` · ${q.label}` : ''}`)),
      icon('edit', 'sleep-today-edit'));
  }
  return quickLog({ big: true });
}

/* ---------- La semana ---------- */
function weekChart(st) {
  const r = S.range();
  const days = S.week();
  const MAX = 12 * 60;
  const pct = (m) => `${Math.min(100, (m / MAX) * 100)}%`;
  const logged = days.filter((d) => d.min);
  const avg = logged.length ? logged.reduce((a, d) => a + d.min, 0) / logged.length : 0;
  return h('section', { class: 'section' },
    sectionTitle('Últimas 7 noches', logged.length ? h('span', { class: 'num' }, `Media ${S.hmShort(avg)}`) : null),
    h('div', { class: 'card sleep-chart' },
      h('div', { class: 'sleep-bars' },
        h('div', { class: 'sleep-band', style: { bottom: pct(r.min * 60), height: `${((r.max - r.min) * 60 / MAX) * 100}%` } }, h('span', null, `${r.min}–${r.max} h`)),
        ...days.map((d, i) => h('button', {
          class: `sleep-bar ${d.min ? '' : 'empty'} ${d.future ? 'future' : ''} ${d.day === todayKey() ? 'today' : ''} ${d.min && d.min < r.min * 60 ? 'short' : ''}`,
          disabled: d.future, 'aria-label': `${DOW_SHORT[d.dow]}: ${d.min ? S.hm(d.min) : 'sin apuntar'}`,
          onclick: () => { haptic(); openLog(d.day); },
        },
          h('span', { class: 'sleep-bar-v num' }, d.min ? S.hmShort(d.min) : ''),
          h('span', { class: 'sleep-bar-fill', style: { height: d.min ? pct(d.min) : '0%', animationDelay: `${i * 50}ms` } }),
          h('span', { class: 'sleep-bar-d' }, d.day === todayKey() ? 'Hoy' : DOW_SHORT[d.dow])))),
      h('div', { class: 'sleep-legend small' },
        h('span', null, h('i', { class: 'lg-band' }), `Lo recomendado (${r.min}–${r.max} h)`),
        h('span', null, h('i', { class: 'lg-short' }), 'Por debajo'))));
}

/* ---------- El estudio ---------- */
function studyGrid(st) {
  if (!st.n) return null;
  const tile = (k, v, note, good) => h('div', { class: `sleep-tile ${good == null ? '' : good ? 'good' : 'bad'}` },
    h('div', { class: 'sleep-tile-k' }, k), h('div', { class: 'sleep-tile-v num' }, v), h('div', { class: 'sleep-tile-n' }, note));
  const q = st.quality != null ? S.QUALITY[Math.round(st.quality) - 1] : null;
  return h('section', { class: 'section' },
    sectionTitle('Tu estudio', h('span', null, `${st.n} ${st.n === 1 ? 'noche' : 'noches'}`)),
    h('div', { class: 'sleep-tiles' },
      tile('Duración media', S.hmShort(st.avg), st.inRange ? 'En lo recomendado' : st.short ? `Faltan ${S.hmShort(st.range.min * 60 - st.avg)}` : 'Algo de más', st.inRange),
      tile('Regularidad', `±${Math.round(st.regularity)} min`, st.regularity <= 30 ? 'Muy estable' : st.regularity <= 60 ? 'Bastante estable' : 'Muy cambiante', st.regularity <= 45),
      tile('Deuda de sueño', st.debt ? S.hmShort(st.debt) : '0 h', st.debt ? 'Esta semana' : '¡Sin deuda!', st.debt <= 120),
      tile('Cómo te sientes', q ? q.emoji : '—', q ? q.label : 'Apunta caritas', q ? st.quality >= 3 : null)));
}

function tipsBlock(st) {
  return h('section', { class: 'section' },
    sectionTitle('Para dormir mejor'),
    h('div', { class: 'sleep-tips' }, ...S.tips(st).map((t, i) => h('div', { class: `sleep-tip ${i === 0 && st.n ? 'main' : ''}` },
      h('span', { class: 'sleep-tip-e', 'aria-hidden': 'true' }, t.emoji),
      h('div', null, h('div', { class: 'sleep-tip-t' }, t.title), h('div', { class: 'sleep-tip-s' }, t.text))))));
}

function routineBlock() {
  const done = S.ROUTINE.filter((r) => S.routineDone(r.id)).length;
  return h('section', { class: 'section' },
    sectionTitle('Rutina de esta noche', h('span', { class: 'num' }, `${done} de ${S.ROUTINE.length}`)),
    h('div', { class: 'list' }, ...S.ROUTINE.map((r) => {
      const on = S.routineDone(r.id);
      return h('button', { class: `row tappable sleep-rt ${on ? 'is-done' : ''}`, onclick: () => { haptic(on ? 6 : 14); S.toggleRoutine(r.id); if (!on && done + 1 === S.ROUTINE.length) toast('Rutina completa. ¡Que descanses! 🌙'); } },
        h('div', { class: 'row-ico emoji-ico' }, r.emoji),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, r.title)),
        h('span', { class: 'check' }, icon('check')));
    })));
}

function scheduleBlock(ctx) {
  const s = S.state();
  const r = S.range();
  const rem = !!s.reminder;
  const google = Events.googleOn();
  return h('section', { class: 'section' },
    sectionTitle('Tu horario'),
    h('div', { class: 'list' },
      h('button', { class: 'row tappable', onclick: () => openSetup(() => ctx.rerender()) },
        h('div', { class: 'row-ico' }, icon('clock')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${s.bed} → ${s.wake}`), h('div', { class: 'row-sub' }, `${S.hm(S.duration(s.bed, s.wake))} · ${r.label}: ${r.min}–${r.max} h`)),
        h('span', { class: 'row-end' }, icon('right'))),
      h('div', { class: 'row' },
        h('div', { class: 'row-ico' }, icon('bell')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Aviso para irme a dormir'), h('div', { class: 'row-sub' }, google ? `30 min antes, a las ${S.fromMin(S.toMin(s.bed) - 30)}` : 'Necesita Google Calendar conectado')),
        switchEl(rem, (v) => toggleReminder(v, ctx)))));
}

/** El aviso es un evento diario en tu Google Calendar que crea Ritmo (y que Ritmo quita si lo apagas). */
async function toggleReminder(on, ctx) {
  const s = S.state();
  try {
    if (!Events.googleOn()) { toast('Conecta Google Calendar en Ajustes para el aviso'); ctx.rerender(); return; }
    if (on) {
      const start = fromKey(todayKey()); const m = S.toMin(s.bed) - 30;
      start.setHours(Math.floor(((m + 1440) % 1440) / 60), ((m + 1440) % 1440) % 60, 0, 0);
      if (start < new Date()) start.setDate(start.getDate() + 1);
      const ev = await Events.create({ title: t('🌙 Prepárate para dormir'), start, end: new Date(start.getTime() + 15 * 60000), allDay: false, rrule: 'RRULE:FREQ=DAILY', note: t(`Creado por Ritmo · a dormir a las ${s.bed}`), reminderMinutes: 0, location: '' });
      S.setReminder({ id: ev.seriesId || ev.id, bed: s.bed });
      toast(`Te avisaré cada día a las ${S.fromMin(m)}`, { ico: 'check' });
    } else if (s.reminder) {
      await Events.remove({ id: s.reminder.id, source: 'google' });
      S.setReminder(null);
      toast('Aviso quitado');
    }
  } catch (e) { toast(e.message || 'No se pudo cambiar el aviso'); }
  ctx.rerender();
}

/* ---------- Apuntar una noche ---------- */
export function openLog(day = todayKey()) {
  const s = S.state();
  const prev = S.night(day);
  const st = { day, bed: prev ? prev.bed : s.bed, wake: prev ? prev.wake : s.wake, q: prev ? prev.q : null };
  const r = S.range();
  const dur = h('div', { class: 'sleep-log-dur' });
  const drawDur = () => {
    const d = S.duration(st.bed, st.wake);
    const ok = d >= r.min * 60 && d <= r.max * 60;
    fill(dur, ring(Math.min(1, d / (r.max * 60)), { size: 120, stroke: 10, label: h('div', { class: 'sleep-log-dur-l' }, h('b', { class: 'num' }, S.hmShort(d)), h('span', null, ok ? 'Perfecto' : d < r.min * 60 ? 'Poco' : 'Mucho')) }));
  };
  const dayChips = h('div', { class: 'chips sleep-days' });
  const drawDays = () => fill(dayChips, ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const k = key(addDays(new Date(), -i));
    return h('button', { class: 'chip', 'aria-pressed': String(st.day === k), onclick: () => {
      st.day = k; const n = S.night(k); if (n) { st.bed = n.bed; st.wake = n.wake; st.q = n.q; bedIn.value = n.bed; wakeIn.value = n.wake; drawFaces(); }
      haptic(); drawDays(); drawDur();
    } }, i === 0 ? 'Anoche' : i === 1 ? 'Antenoche' : relDay(fromKey(k)), S.night(k) ? ' ✓' : '');
  }));
  const bedIn = h('input', { class: 'input sleep-time num', type: 'time', value: st.bed, onchange: (e) => { st.bed = e.target.value || st.bed; drawDur(); } });
  const wakeIn = h('input', { class: 'input sleep-time num', type: 'time', value: st.wake, onchange: (e) => { st.wake = e.target.value || st.wake; drawDur(); } });
  const faces = h('div', { class: 'sleep-faces' });
  const drawFaces = () => fill(faces, ...S.QUALITY.map((x) => h('button', { class: 'sleep-face', 'aria-pressed': String(st.q === x.q), 'aria-label': x.label, onclick: () => { st.q = x.q; haptic(10); drawFaces(); } }, h('span', { class: 'sleep-face-e' }, x.emoji), h('span', { class: 'sleep-face-l' }, x.label))));
  const save = h('button', { class: 'btn btn-primary btn-block', onclick: () => {
    S.logNight(st.day, st); haptic(14); sh.close(); toast(`Apuntado: ${S.hm(S.duration(st.bed, st.wake))}`, { ico: 'check' });
  } }, 'Guardar');
  const del = prev ? h('button', { class: 'btn btn-ghost btn-block', onclick: async () => {
    if (await confirmSheet({ title: '¿Borrar esta noche?', confirmLabel: 'Borrar', danger: true })) { S.removeNight(st.day); sh.close(); toast('Noche borrada'); }
  } }, 'Borrar esta noche') : null;
  const sh = openSheet({ title: 'Cómo has dormido', body: h('div', { class: 'sleep-log' },
    dayChips,
    dur,
    h('div', { class: 'sleep-setup-times' },
      h('label', null, h('span', { class: 'field-label' }, '🛏️ Me dormí'), bedIn),
      h('label', null, h('span', { class: 'field-label' }, '⏰ Me desperté'), wakeIn)),
    h('div', { class: 'field-label', style: { marginTop: '18px' } }, '¿Cómo te has levantado?'),
    faces), foot: [save, del].filter(Boolean) });
  drawDays(); drawDur(); drawFaces();
}
