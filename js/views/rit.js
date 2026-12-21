// Rit en Inicio: te saluda, resume tu día y apunta lo que le dictes.
// Si lleva hora, va al calendario; si se repite o no tiene hora, va a tareas. Se puede cambiar antes de apuntar.
import { h, haptic, fill } from '../core/dom.js';
import { get } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { createRit } from '../ui/rit.js';
import { key, todayKey, addDays, relDay, hhmm } from '../core/dates.js';
import { parseEvent, parseTask } from '../services/nlp.js';
import { quote } from '../core/i18n.js';
import { speechSupported, listen } from '../services/speech.js';
import * as Tasks from '../domain/tasks.js';
import * as Events from '../domain/events.js';

const pick = (l) => l[Math.floor(Math.random() * l.length)];

/** Lo que dice Rit en Inicio, según la hora y tu día. */
function ritLine() {
  const now = new Date(), hr = now.getHours();
  const day = Tasks.forDay(); const left = day.filter((x) => !x.done).length;
  const evs = Events.on(now).filter((e) => e.allDay || e.end > now);
  const next = evs.find((e) => !e.allDay);
  if (hr >= 23 || hr < 6) return left ? `Es tarde. Mañana seguimos con ${left === 1 ? 'la tarea que queda' : `las ${left} tareas`}` : 'Todo hecho por hoy. A descansar';
  if (next) return `Lo siguiente: ${next.title} a las ${hhmm(next.start)}${left ? ` · ${left} ${left === 1 ? 'tarea' : 'tareas'} pendientes` : ''}`;
  if (left) return left === 1 ? 'Te queda 1 tarea hoy. ¿Te apunto algo más?' : `Te quedan ${left} tareas hoy. ¿Te apunto algo más?`;
  if (day.length) return '¡Día completado! ¿Planeamos mañana?';
  return hr < 13 ? '¿Qué hacemos hoy? Dímelo y te lo apunto' : 'Dime qué quieres apuntar y me encargo';
}

export function ritCard() {
  const rit = createRit({ size: 52 });
  return h('button', { class: 'card rit-card tappable', onclick: () => { haptic(); openRit(); } },
    rit.el,
    h('div', { class: 'rit-card-main' },
      h('div', { class: 'rit-card-name' }, 'Rit'),
      h('div', { class: 'rit-card-text' }, ritLine())),
    h('span', { class: 'rit-card-mic' }, icon('mic')));
}

/** La conversación con Rit: le hablas, te dice lo que ha entendido y lo apunta. */
export function openRit() {
  const rit = createRit({ size: 96 });
  const bubble = h('div', { class: 'rit-say' });
  const heard = h('div', { class: 'rit-heard', 'data-empty': 'true' });
  const result = h('div', { class: 'rit-result' });
  const input = h('input', { class: 'input rit-input', placeholder: 'O escríbelo aquí…', enterkeyhint: 'go', autocomplete: 'off',
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); stopMic(); understand(input.value); } } });
  const mic = h('button', { class: 'rit-mic', 'aria-label': 'Hablar con Rit', onclick: () => toggleMic() }, icon('mic'));
  let rec = null, plan = null;

  const say = (t) => { bubble.textContent = t; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
  const sh = openSheet({ title: '', body: [
    h('div', { class: 'rit-stage' }, rit.el, bubble),
    heard, result,
    h('div', { class: 'rit-input-row' }, input, mic),
    h('div', { class: 'rit-examples small faint' }, 'Prueba: «el jueves dentista a las 5» · «todos los lunes sacar la basura» · «mañana comprar pan»'),
  ], onClose: () => { if (rec) rec.abort(); } });
  sh.el.classList.add('rit-sheet');

  function stopMic() { if (rec) { rec.abort(); rec = null; mic.classList.remove('is-listening'); } }

  function toggleMic() {
    if (!speechSupported()) { say('Aquí no puedo oírte. Escríbemelo abajo'); input.focus(); return; }
    if (rec) { rec.stop(); return; }
    haptic(10); plan = null; fill(result);
    rit.set('listen'); mic.classList.add('is-listening');
    say('Te escucho…'); heard.dataset.empty = 'true'; heard.textContent = '';
    rec = listen({
      onText: (t) => { heard.dataset.empty = 'false'; heard.textContent = quote(t); },
      onEnd: (t, aborted) => {
        rec = null; mic.classList.remove('is-listening');
        if (aborted) { rit.set('idle'); return; }
        if (!t) { rit.set('idle'); say('No te he oído. Toca el micro y habla cerca'); return; }
        input.value = t; understand(t);
      },
      onError: (msg) => { rec = null; mic.classList.remove('is-listening'); rit.set('idle'); say(msg); },
    });
  }

  /** Decide si es un evento o una tarea y lo enseña antes de apuntarlo. */
  function understand(text) {
    text = String(text || '').trim();
    if (!text) return;
    heard.dataset.empty = 'false'; heard.textContent = quote(text);
    rit.set('think');
    setTimeout(() => {
      const ev = parseEvent(text), task = parseTask(text);
      const kind = !ev.allDay && task.repeat === 'none' ? 'event' : 'task';
      plan = { kind, ev, task };
      rit.set('idle');
      show();
    }, 450);
  }

  function taskWhen(t) {
    if (t.repeat === 'custom' && t.days.join() !== '6,7') {
      const n = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];
      const w = t.days.map((d) => n[d - 1]);
      return `Los ${w.length > 1 ? `${w.slice(0, -1).join(', ')} y ${w[w.length - 1]}` : w[0]}`;
    }
    if (t.repeat !== 'none') return Tasks.repeatLabel({ type: t.repeat, days: t.days });
    if (t.date) return relDay(t.date, { withDate: true });
    return 'Hoy';
  }

  function show() {
    const { kind, ev, task } = plan;
    if (kind === 'event') {
      if (!ev.title) { say('No he pillado qué es. ¿Me lo repites?'); return; }
      say(`Te lo apunto en el calendario${Events.googleOn() ? ' de Google' : ''}:`);
      const when = ev.allDay ? `${relDay(ev.start, { withDate: true })} · Todo el día` : `${relDay(ev.start, { withDate: true })} · ${hhmm(ev.start)} – ${hhmm(ev.end)}`;
      fill(result, h('div', { class: 'rit-plan' },
        h('div', { class: 'rit-plan-ico' }, icon('calendar')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, ev.title), h('div', { class: 'row-sub' }, h('span', null, when)), ev.rrule ? h('div', { class: 'row-sub' }, icon('repeat'), h('span', null, 'Se repite')) : null, noteLine(ev.detail))),
        actions('Mejor como tarea'));
    } else {
      if (!task.title) { say('No he pillado qué es. ¿Me lo repites?'); return; }
      say(task.repeat !== 'none' ? 'Lo apunto como rutina en tus tareas:' : 'Lo apunto en tus tareas:');
      fill(result, h('div', { class: 'rit-plan' },
        h('div', { class: 'rit-plan-ico' }, icon(task.repeat !== 'none' ? 'repeat' : 'tasks')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, task.title), h('div', { class: 'row-sub' }, h('span', null, `${taskWhen(task)}${task.time ? ` · a las ${task.time}` : ''}`)), noteLine(task.detail))),
        actions('Mejor en el calendario'));
    }
  }

  // Lo que se dijo de más no se pierde: va a la nota
  const noteLine = (t) => (t ? h('div', { class: 'row-sub plan-note' }, icon('edit'), h('span', null, `Nota: ${t}`)) : null);

  function actions(otherLabel) {
    return h('div', { class: 'rit-actions' },
      h('button', { class: 'btn btn-primary btn-block', onclick: (e) => save(e.currentTarget) }, icon('check'), 'Apúntalo'),
      h('button', { class: 'btn btn-ghost btn-block', onclick: () => { plan.kind = plan.kind === 'event' ? 'task' : 'event'; haptic(); show(); } }, otherLabel));
  }

  async function save(btn) {
    if (!plan) return;
    btn.disabled = true;
    try {
      if (plan.kind === 'event') {
        const ev = plan.ev;
        await Events.create({ title: ev.title, start: ev.start, end: ev.end, allDay: ev.allDay, rrule: ev.rrule || null, location: '', note: ev.detail || '' });
        done(`¡Hecho! ${ev.title}, ${relDay(ev.start).toLowerCase()}${ev.allDay ? '' : ` a las ${hhmm(ev.start)}`}`);
      } else {
        const t = plan.task;
        const d = t.date ? key(t.date) : todayKey();
        Tasks.save({ title: t.title, note: [t.time ? `A las ${t.time}` : '', t.detail].filter(Boolean).join(' · '), repeat: { type: t.repeat, days: t.repeat === 'custom' ? t.days : [] }, date: t.repeat === 'none' ? d : null });
        done(`¡Apuntado! ${t.title}${t.repeat !== 'none' ? `, ${taskWhen(t).toLowerCase()}` : d === todayKey() ? ', hoy' : d === key(addDays(new Date(), 1)) ? ', mañana' : ''}`);
      }
    } catch (e) { btn.disabled = false; rit.set('idle'); say(e.message || 'No he podido apuntarlo. Prueba otra vez'); }
  }

  function done(text) {
    haptic(16); rit.set('happy'); say(text);
    plan = null; input.value = '';
    fill(result, h('div', { class: 'rit-actions' },
      h('button', { class: 'btn btn-secondary btn-block', onclick: () => { rit.set('idle'); fill(result); heard.textContent = ''; heard.dataset.empty = 'true'; toggleMic(); } }, icon('mic'), 'Apuntar otra cosa'),
      h('button', { class: 'btn btn-ghost btn-block', onclick: () => sh.close() }, 'Listo')));
  }

  say(pick(['¿Qué te apunto?', 'Dime, ¿qué quieres apuntar?', 'Cuéntame, te lo organizo']));
  if (speechSupported()) setTimeout(() => toggleMic(), 380);
}
