// Tareas: las de hoy, las próximas y tus rutinas que se repiten.
import { h, haptic, fill } from '../core/dom.js';
import { get, emit } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { segmented, ring, empty, art, fab, pageHead, sectionTitle } from '../ui/widgets.js';
import { swipeable } from '../ui/swipe.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { todayKey, key, fromKey, addDays, relDay, midText, dayShortMonth, longDate, DOW_SHORT } from '../core/dates.js';
import * as Tasks from '../domain/tasks.js';
import { speechSupported, listen } from '../services/speech.js';
import { parseTask, unfinished } from '../services/nlp.js';
import { t as tr } from '../core/i18n.js';

let tab = 'today';
let showDone = true;

export default {
  id: 'tasks', label: 'Tareas', icon: 'tasks', title: 'Tareas',
  render(ctx) {
    if (ctx.params.tab) { tab = ctx.params.tab; ctx.params.tab = null; }
    ctx.setFab(fab('Nueva tarea', () => openTaskForm({ preset: tab === 'routines' ? 'routine' : null })), fab(null, () => openTaskForm({ dictate: true }), 'mic', 'fab-2 round dictate-fab'));
    return h('div', null,
      pageHead({ eyebrow: longDate(new Date()), title: 'Tareas' }),
      segmented([{ value: 'today', label: 'Hoy' }, { value: 'upcoming', label: 'Próximas' }, { value: 'routines', label: 'Rutinas' }], tab, (v) => { tab = v; ctx.rerender(); }),
      h('div', { class: ctx.first ? 'stagger' : 'fade-in', key: tab }, tab === 'today' ? today() : tab === 'upcoming' ? upcoming() : routines()));
  },
};

function today() {
  const list = Tasks.forDay();
  if (!list.length) return [empty({ art: art('tasks'), title: 'Un día en blanco', text: 'Añade lo que quieras hacer hoy o crea rutinas que se repitan solas.', action: 'Añadir tarea', onAction: () => openTaskForm() })];
  const pending = list.filter((x) => !x.done), done = list.filter((x) => x.done);
  const p = done.length / list.length;
  return [
    h('div', { class: 'progress-row' },
      ring(p, { size: 44, stroke: 5 }),
      h('div', null, h('div', { class: 'h3 num' }, `${done.length} de ${list.length} hechas`), h('div', { class: 'small muted' }, pending.length ? 'Toca el círculo para completar' : 'Todo listo por hoy'))),
    pending.length
      ? h('div', { class: 'list' }, ...pending.map((x) => swipeable(taskRow(x), () => deleteWithUndo(x.t))))
      : empty({ art: art('done'), title: 'Todo hecho', text: 'Has completado todas tus tareas de hoy.', compact: true }),
    done.length ? h('div', { class: 'section' },
      sectionTitle(`Hechas · ${done.length}`, h('button', { class: 'link-btn', style: { padding: 0 }, onclick: () => { showDone = !showDone; emit(); } }, showDone ? 'Ocultar' : 'Mostrar')),
      showDone ? h('div', { class: 'list' }, ...done.map((x) => swipeable(taskRow(x), () => deleteWithUndo(x.t)))) : null) : null,
  ];
}

function upcoming() {
  const list = Tasks.upcoming();
  if (!list.length) return [empty({ art: art('calendar'), title: 'Nada programado', text: 'Las tareas con fecha futura aparecerán aquí, ordenadas por día.', action: 'Programar tarea', onAction: () => openTaskForm({ date: key(addDays(new Date(), 1)) }) })];
  const groups = new Map();
  list.forEach((t) => { if (!groups.has(t.date)) groups.set(t.date, []); groups.get(t.date).push(t); });
  return [...groups.entries()].map(([d, ts], i) => h('div', { class: i ? 'section' : '' },
    sectionTitle(relDay(fromKey(d), { withDate: true })),
    h('div', { class: 'list' }, ...ts.map((t) => swipeable(taskRow({ t, done: false }, { showCheck: false }), () => deleteWithUndo(t))))));
}

function routines() {
  const list = Tasks.routines();
  if (!list.length) return [empty({ art: art('subs'), title: 'Sin rutinas todavía', text: 'Crea tareas que se repitan cada día o solo algunos días: beber agua, leer, ordenar…', action: 'Crear rutina', onAction: () => openTaskForm({ preset: 'routine' }) })];
  return [h('div', { class: 'list' }, ...list.map((t) => {
    const st = Tasks.streak(t);
    const row = h('div', { class: 'row tappable', onclick: () => !row.dataset.swiped && openTaskForm({ task: t }) },
      h('div', { class: 'row-ico' }, icon('repeat')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title', 'data-no-i18n': true }, t.title), h('div', { class: 'row-sub' }, Tasks.repeatLabel(t.repeat))),
      h('div', { class: 'row-end' }, st > 1 ? h('span', { class: 'badge' }, `${st} días seguidos`) : null, icon('right')));
    return swipeable(row, () => deleteWithUndo(t));
  })), h('p', { class: 'small faint', style: { margin: '12px 4px' } }, 'Desliza a la izquierda para borrar. Toca para editar.')];
}

/** Fila de tarea con su casilla animada. La usa también la pantalla de Inicio. */
export function taskRow({ t, done, overdue }, { compact = false, showCheck = true } = {}) {
  const k = todayKey();
  const routine = Tasks.isRoutine(t);
  const sub = overdue ? `Atrasada · ${dayShortMonth(fromKey(t.date))}` : routine ? Tasks.repeatLabel(t.repeat) : t.note || '';
  const check = h('button', { class: 'check-hit', 'aria-label': done ? 'Marcar como pendiente' : 'Marcar como hecha', onclick: (e) => {
    e.stopPropagation();
    const nowDone = !row.classList.contains('is-done');
    row.classList.toggle('is-done', nowDone); haptic(nowDone ? 12 : 6);
    Tasks.toggle(t.id, k, { silent: true });
    clearTimeout(row._t); row._t = setTimeout(emit, 650);
  } }, h('span', { class: 'check' }, iconCheck()));
  const row = h('div', { class: `row ${compact ? 'compact' : ''} ${done ? 'is-done' : ''} ${showCheck ? '' : 'no-check'}`, onclick: () => !row.dataset.swiped && openTaskForm({ task: t }) },
    showCheck ? check : h('div', { class: 'row-ico' }, icon('calendar')),
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title task-title' }, h('span', { 'data-no-i18n': true }, t.title), h('span', { class: 'strike' })),
      sub ? h('div', { class: `row-sub ${overdue ? 'overdue' : ''}` }, routine && !overdue ? icon('repeat') : null, h('span', null, sub)) : null));
  return row;
}

function iconCheck() { const s = icon('check'); s.setAttribute('stroke-width', '2.6'); return s; }

function deleteWithUndo(t) {
  const undo = Tasks.remove(t.id);
  toast('Tarea borrada', { action: 'Deshacer', onAction: undo });
}

/**
 * Formulario de tarea: crear o editar.
 * draft: valores de partida de una que aún no existe (lo que ha entendido Rit). Con él se pueden dar también:
 *   label: el texto del botón · onSave(datos): qué hacer al guardar (devuelve false para no cerrar) · other: { label, onTap }, otra salida.
 */
export function openTaskForm({ task, preset, date, dictate, draft, label, onSave, other } = {}) {
  const t = task || draft || {};
  const st = {
    title: t.title || '', note: t.note || '',
    when: t.date ? (t.date === todayKey() ? 'today' : t.date === key(addDays(new Date(), 1)) ? 'tomorrow' : 'date') : date ? 'date' : 'today',
    date: t.date || date || key(addDays(new Date(), 2)),
    repeat: t.repeat && t.repeat.type !== 'none' ? t.repeat.type : preset === 'routine' ? 'daily' : 'none',
    days: (t.repeat && t.repeat.days && t.repeat.days.length ? [...t.repeat.days] : [1, 2, 3, 4, 5]),
  };
  // smart: el texto viene dictado, así que se entiende "mañana", "todos los lunes"… al terminar
  let smart = false, rec = null;
  const title = h('input', { class: 'input input-xl', placeholder: '¿Qué tienes que hacer?', value: st.title, enterkeyhint: 'done',
    oninput: (e) => { st.title = e.target.value; saveBtn.disabled = !st.title.trim(); },
    onblur: () => { if (smart && !rec) understand(); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); if (smart) understand(); save(); } } });
  const mic = h('button', { class: 'task-mic', type: 'button', 'aria-label': 'Dictar la tarea', onclick: () => toggleMic() }, icon('mic'));
  const heard = h('div', { class: 'task-heard', 'aria-live': 'polite' });
  const titleRow = h('div', { class: 'task-title-row' }, title, task || draft ? null : mic);
  const note = h('textarea', { class: 'textarea', placeholder: 'Nota (opcional)', rows: 2, value: st.note, oninput: (e) => (st.note = e.target.value) });

  const whenBox = h('div');
  const repeatBox = h('div');
  const drawWhen = () => fill(whenBox, 
    h('div', { class: 'field-label' }, 'Cuándo'),
    h('div', { class: 'chips', style: { margin: '0 0 12px', padding: 0, overflow: 'visible', flexWrap: 'wrap' } },
      ...[['today', 'Hoy'], ['tomorrow', 'Mañana'], ['date', 'Otro día']].map(([v, l]) => h('button', { class: 'chip', 'aria-pressed': String(st.when === v), onclick: () => { st.when = v; haptic(); drawWhen(); } }, l))),
    st.when === 'date' ? h('input', { class: 'input', type: 'date', value: st.date, min: todayKey(), onchange: (e) => (st.date = e.target.value || st.date), style: { marginBottom: '12px' } }) : null);
  const drawRepeat = () => {
    fill(repeatBox, 
      h('div', { class: 'field-label' }, 'Repetir'),
      h('div', { class: 'chips', style: { margin: '0 0 12px', padding: 0, overflow: 'visible', flexWrap: 'wrap' } },
        ...[['none', 'Nunca'], ['daily', 'Cada día'], ['weekdays', 'Entre semana'], ['custom', 'Algunos días']].map(([v, l]) => h('button', { class: 'chip', 'aria-pressed': String(st.repeat === v), onclick: () => { st.repeat = v; haptic(); drawRepeat(); drawWhen(); } }, l))),
      st.repeat === 'custom' ? h('div', { class: 'daypicker', style: { marginBottom: '12px' } }, ...DOW_SHORT.map((d, i) => h('button', { 'aria-pressed': String(st.days.includes(i + 1)), 'aria-label': d, onclick: (e) => {
        const n = i + 1; st.days = st.days.includes(n) ? st.days.filter((x) => x !== n) : [...st.days, n].sort();
        e.currentTarget.setAttribute('aria-pressed', String(st.days.includes(n))); haptic();
      } }, d))) : null);
    whenBox.hidden = st.repeat !== 'none';
  };
  drawWhen(); drawRepeat();

  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: !st.title.trim(), onclick: () => save() }, label || (task ? 'Guardar' : 'Añadir tarea'));
  const foot = [saveBtn];
  if (other) foot.push(h('button', { class: 'btn btn-block btn-ghost', onclick: () => { s.close(); other.onTap(read()); } }, other.label));
  if (task) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: async () => {
    if (!(await confirmSheet({ title: '¿Borrar esta tarea?', message: Tasks.isRoutine(task) ? 'Se borrará la rutina y su historial.' : '' }))) return;
    s.close(); deleteWithUndo(task);
  } }, 'Borrar tarea'));

  const s = openSheet({ title: task ? 'Editar tarea' : preset === 'routine' ? 'Nueva rutina' : 'Nueva tarea', body: [h('div', { style: { marginBottom: '20px' } }, titleRow, heard), whenBox, repeatBox, note], foot, onClose: () => rec && rec.abort() });
  if (dictate) setTimeout(() => toggleMic(), 450);
  else if (!task && !draft) setTimeout(() => title.focus(), 420);

  function say(text, kind = '') { heard.className = `task-heard ${kind} ${text ? 'show' : ''}`; heard.textContent = text; }

  function toggleMic() {
    if (rec) { rec.stop(); return; }
    smart = true;
    if (!speechSupported()) { title.focus(); say('Pulsa el micrófono del teclado y dilo. Por ejemplo: «mañana comprar pan»'); return; }
    haptic(10); title.blur();
    mic.classList.add('is-listening'); say('Te escucho…', 'live');
    rec = listen({
      halfway: unfinished,
      onText: (t) => { title.value = t; st.title = t; saveBtn.disabled = !t.trim(); say('Te escucho…', 'live'); },
      onEnd: (t, aborted) => { rec = null; mic.classList.remove('is-listening'); if (aborted) { if (t) understand(); return; } if (t) understand(); else say('No te he oído. Toca el micrófono y prueba otra vez', 'warn'); },
      onError: (msg, code) => { rec = null; mic.classList.remove('is-listening'); say(msg, 'warn'); if (code === 'service-not-allowed' || code === 'start') title.focus(); },
    });
  }

  /** Lee lo dictado y rellena el día y la repetición. */
  function understand() {
    const raw = title.value.trim(); if (!raw) return;
    const p = parseTask(raw);
    smart = false;
    if (!p.title) return;
    title.value = p.title; st.title = p.title; saveBtn.disabled = false;
    const bits = [];
    if (p.repeat !== 'none') { st.repeat = p.repeat; if (p.repeat === 'custom') st.days = p.days; bits.push(Tasks.repeatWords({ type: p.repeat, days: p.days })); }
    else if (p.date) {
      const k = key(p.date);
      if (k === todayKey()) st.when = 'today'; else if (k === key(addDays(new Date(), 1))) st.when = 'tomorrow'; else { st.when = 'date'; st.date = k; }
      bits.push(relDay(p.date, { withDate: st.when === 'date' }));
    }
    // Lo que se dijo de más (el porqué, los detalles) va a la nota, con la hora o el momento delante si los hay
    const when = p.time ? tr(`A las ${p.time}`) : p.moment || '';
    const extra = [when, p.detail].filter(Boolean).join(' · ');
    if (extra && !st.note.trim()) { st.note = extra; note.value = extra; }
    if (when) bits.push(when);
    drawRepeat(); drawWhen();
    haptic(12);
    say(bits.length ? `Entendido: ${bits.join(' · ')}` : 'Entendido. Elige el día abajo si quieres', 'ok');
  }

  /** Lo que hay ahora mismo en el formulario. */
  function read() {
    const d = st.when === 'today' ? todayKey() : st.when === 'tomorrow' ? key(addDays(new Date(), 1)) : st.date;
    return { title: st.title.trim(), note: st.note.trim(), repeat: { type: st.repeat, days: st.repeat === 'custom' ? st.days : [] }, date: st.repeat === 'none' ? d : null };
  }

  async function save() {
    if (rec) { rec.abort(); rec = null; mic.classList.remove('is-listening'); if (smart) understand(); }
    const data = read(); if (!data.title) return;
    if (st.repeat === 'custom' && !st.days.length) { toast('Elige al menos un día'); return; }
    if (onSave) { if ((await onSave(data)) !== false) s.close(); return; }
    if (task) data.id = task.id;
    Tasks.save(data);
    haptic(12); s.close();
    toast(task ? 'Cambios guardados' : st.repeat !== 'none' ? 'Rutina creada' : data.date === todayKey() ? 'Tarea añadida' : `Tarea para ${midText(relDay(fromKey(data.date)))}`, { ico: 'check' });
  }
}
