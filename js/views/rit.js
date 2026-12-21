// Rit en Inicio: te saluda, resume tu día y apunta lo que le dictes.
// Si lleva hora, va al calendario; si se repite o no tiene hora, va a tareas. Se puede cambiar antes de apuntar.
// También apunta gastos («15 euros en transporte») y contesta preguntas sobre tus datos («¿qué tengo mañana?»,
// «¿cuánto he gastado este mes?», «¿cómo voy esta semana?»). Todo con reglas (services/intent.js), sin IA de pago.
import { h, haptic, fill } from '../core/dom.js';
import { get } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { createRit } from '../ui/rit.js';
import { key, todayKey, addDays, relDay, hhmm, fromKey, weekKey } from '../core/dates.js';
import { money } from '../core/format.js';
import { parseEvent, parseTask } from '../services/nlp.js';
import { quote, lang } from '../core/i18n.js';
import { readIntent } from '../services/intent.js';
import { guessCategory as merchantCategory } from '../domain/pay.js';
import * as Money from '../domain/money.js';
import * as Streak from '../domain/streak.js';
import { speechSupported, listen } from '../services/speech.js';
import * as Tasks from '../domain/tasks.js';
import * as Events from '../domain/events.js';
import * as Reminders from '../domain/reminders.js';
import { openReminders } from '../ui/reminders.js';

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
    h('div', { class: 'rit-examples small faint' }, 'Prueba: «el jueves dentista a las 5» · «12 € en la cena» · «¿qué tengo mañana?»'),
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
    setTimeout(async () => {
      const ev = parseEvent(text), task = parseTask(text);
      const intent = readIntent(text, { lang: lang(), categories: get().categories });
      if (intent && intent.kind !== 'expense') { plan = null; rit.set('idle'); try { await answer(intent); } catch (e) { say('No he podido mirarlo. Prueba otra vez'); } return; }
      if (intent) {
        // Un comercio que Ritmo ya conoce (de Apple Pay) manda sobre las palabras sueltas
        if (intent.categoryId === 'otros' && intent.note) intent.categoryId = merchantCategory(intent.note);
        plan = { kind: 'expense', ev, task, exp: intent };
      } else plan = { kind: !ev.allDay && task.repeat === 'none' ? 'event' : 'task', ev, task };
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
    const { kind, ev, task, exp } = plan;
    if (kind === 'expense') {
      const cat = Money.category(exp.categoryId);
      say('Lo apunto en tus gastos:');
      const cats = h('div', { class: 'rit-cats', role: 'group', 'aria-label': 'Categoría' }, ...get().categories.map((c) => h('button', {
        class: 'rit-cat', 'aria-pressed': String(c.id === exp.categoryId),
        onclick: () => { haptic(); exp.categoryId = c.id; show(); },
      }, icon(c.icon), h('span', null, c.name))));
      fill(result, h('div', { class: 'rit-plan' },
        h('div', { class: 'rit-plan-ico' }, icon(cat.icon)),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap num' }, money(exp.amount)), h('div', { class: 'row-sub' }, h('span', null, `${cat.name} · ${relDay(exp.date)}`)), noteLine(exp.note))),
        cats,
        actions('Mejor como tarea'));
      const on = cats.querySelector('[aria-pressed="true"]'); if (on) cats.scrollLeft = Math.max(0, on.offsetLeft - 16);
      return;
    }
    if (kind === 'event') {
      if (!ev.title) { say('No he pillado qué es. ¿Me lo repites?'); return; }
      say(`Te lo apunto en el calendario${Events.googleOn() ? ' de Google' : ''}:`);
      const when = ev.allDay ? `${relDay(ev.start, { withDate: true })} · Todo el día` : `${relDay(ev.start, { withDate: true })} · ${hhmm(ev.start)} – ${hhmm(ev.end)}`;
      fill(result, h('div', { class: 'rit-plan' },
        h('div', { class: 'rit-plan-ico' }, icon('calendar')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, ev.title), h('div', { class: 'row-sub' }, h('span', null, when)), ev.rrule ? h('div', { class: 'row-sub' }, icon('repeat'), h('span', null, 'Se repite')) : null, noteLine(ev.detail))),
        reminderLine(ev),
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

  /** Con qué avisos se va a apuntar. Se toca para cambiarlos. */
  function reminderLine(ev) {
    if (!Events.googleOn()) return null;
    if (!plan.reminders) plan.reminders = Reminders.forNew(ev.allDay);
    return h('button', { class: 'rit-rem', onclick: () => { haptic(); openReminders({ list: plan.reminders, allDay: ev.allDay, start: () => ev.start, repeats: () => !!ev.rrule, onDone: (l) => { if (plan) { plan.reminders = l; show(); } } }); } },
      icon('bell'), h('span', { class: 'rit-rem-t' }, ev.allDay ? Reminders.summaryDay(plan.reminders) : Reminders.summary(plan.reminders)), h('span', { class: 'rit-rem-go' }, 'Cambiar'));
  }

  // Lo que se dijo de más no se pierde: va a la nota
  const noteLine = (t) => (t ? h('div', { class: 'row-sub plan-note' }, icon('edit'), h('span', null, `Nota: ${t}`)) : null);

  function actions(otherLabel) {
    return h('div', { class: 'rit-actions' },
      h('button', { class: 'btn btn-primary btn-block', onclick: (e) => save(e.currentTarget) }, icon('check'), 'Apúntalo'),
      h('button', { class: 'btn btn-ghost btn-block', onclick: () => { plan.kind = plan.kind === 'event' ? 'task' : plan.kind === 'expense' ? 'task' : 'event'; haptic(); show(); } }, otherLabel));
  }

  async function save(btn) {
    if (!plan) return;
    btn.disabled = true;
    try {
      if (plan.kind === 'expense') {
        const x = plan.exp;
        Money.saveExpense({ amount: x.amount, categoryId: x.categoryId, note: x.note || '', date: key(x.date), source: 'rit' });
        done(`¡Apuntado! ${money(x.amount)} en ${Money.category(x.categoryId).name}`);
      } else if (plan.kind === 'event') {
        const ev = plan.ev;
        await Events.create({ title: ev.title, start: ev.start, end: ev.end, allDay: ev.allDay, rrule: ev.rrule || null, location: '', note: ev.detail || '', reminders: plan.reminders });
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
    fill(result, again('Apuntar otra cosa'));
  }

  const again = (label) => h('div', { class: 'rit-actions' },
    h('button', { class: 'btn btn-secondary btn-block', onclick: () => { rit.set('idle'); fill(result); heard.textContent = ''; heard.dataset.empty = 'true'; toggleMic(); } }, icon('mic'), label),
    h('button', { class: 'btn btn-ghost btn-block', onclick: () => sh.close() }, 'Listo'));

  /* ---------- Preguntas: Rit contesta con tus datos, sin inventar nada ---------- */

  async function answer(q) {
    input.value = '';
    if (q.kind === 'agenda') return answerAgenda(q);
    if (q.kind === 'spent') return answerSpent(q);
    return answerHow(q);
  }

  async function answerAgenda({ from, days, label }) {
    const list = Array.from({ length: days }, (_, i) => addDays(from, i));
    // Si el mes aún no está descargado de Google, se pide (y si no hay conexión, se usa lo guardado)
    if (Events.googleOn()) {
      const months = [...new Set(list.map((d) => `${d.getFullYear()}-${d.getMonth()}`))];
      await Promise.all(months.map((m) => { const [y, mo] = m.split('-').map(Number); return Events.hasMonth(y, mo) ? null : Events.refreshMonth(y, mo).catch(() => {}); }));
    }
    const now = new Date();
    const byDay = list.map((d) => {
      const k = key(d);
      const evs = Events.on(d).filter((e) => k !== todayKey() || e.allDay || e.end > now);
      const tasks = Tasks.forDay(k).filter((x) => !x.done);
      return { d, evs, tasks, n: evs.length + tasks.length };
    });
    const total = byDay.reduce((a, x) => a + x.n, 0);
    const name = days === 1 ? relDay(from) : { week: 'Esta semana', nextWeek: 'La semana que viene', weekend: 'Este finde' }[label] || 'Esta semana';
    if (!total) { rit.set('happy'); say(`${name} lo tienes libre`); fill(result, again('Preguntar otra cosa')); return; }
    say(total === 1 ? `${name}: 1 cosa por hacer` : `${name}: ${total} cosas por hacer`);
    const MAX = days === 1 ? 8 : 4;
    fill(result, h('div', { class: 'rit-answer' }, ...byDay.filter((x) => x.n).map((x) => {
      const rows = [
        ...x.evs.map((e) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time num' }, e.allDay ? 'Todo el día' : hhmm(e.start)), h('span', { class: 'rit-ans-title' }, e.title))),
        ...x.tasks.map(({ t, overdue }) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time' }, icon(Tasks.isRoutine(t) ? 'repeat' : 'tasks')), h('span', { class: 'rit-ans-title' }, t.title), overdue ? h('span', { class: 'badge' }, 'Atrasada') : null)),
      ];
      return h('div', { class: 'rit-ans-day' },
        days > 1 ? h('div', { class: 'rit-ans-head' }, relDay(x.d, { withDate: true })) : null,
        ...rows.slice(0, MAX),
        rows.length > MAX ? h('div', { class: 'rit-ans-more small muted' }, `y ${rows.length - MAX} más`) : null);
    })), again('Preguntar otra cosa'));
  }

  function answerSpent({ period, categoryId }) {
    const now = new Date();
    const tk = todayKey(), yk = key(addDays(now, -1)), wk = weekKey(now);
    const ex = get().expenses;
    let list = period === 'today' ? ex.filter((e) => e.date === tk)
      : period === 'yesterday' ? ex.filter((e) => e.date === yk)
      : period === 'week' ? ex.filter((e) => e.date >= wk && e.date <= tk)
      : Money.expensesIn(now.getFullYear(), now.getMonth());
    if (categoryId) list = list.filter((e) => e.categoryId === categoryId);
    const total = Money.sum(list);
    const name = { today: 'Hoy', yesterday: 'Ayer', week: 'Esta semana', month: 'Este mes' }[period];
    const cat = categoryId ? Money.category(categoryId).name : '';
    if (!total) { rit.set('happy'); say(cat ? `${name} no has gastado nada en ${cat}` : `${name} no has gastado nada`); fill(result, again('Preguntar otra cosa')); return; }
    say(cat ? `${name}: ${money(total)} en ${cat}` : `${name}: ${money(total)} gastados`);
    const budget = get().budget;
    const rows = categoryId
      ? list.slice(0, 6).map((e) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time' }, relDay(fromKey(e.date))), h('span', { class: 'rit-ans-title' }, e.note || cat), h('span', { class: 'rit-ans-amt num' }, money(e.amount))))
      : Money.byCategory(list).slice(0, 5).map((x) => h('div', { class: 'rit-ans-row' },
          h('span', { class: 'rit-ans-time' }, icon(x.cat.icon)), h('span', { class: 'rit-ans-title' }, x.cat.name),
          h('span', { class: 'rit-ans-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(6, Math.round((x.total / total) * 100))}%` } })),
          h('span', { class: 'rit-ans-amt num' }, money(x.total))));
    const left = budget > 0 && period === 'month' && !categoryId ? budget - total : null;
    fill(result, h('div', { class: 'rit-answer' }, h('div', { class: 'rit-ans-day' }, ...rows),
      left == null ? null : h('div', { class: 'rit-ans-foot small muted' }, left >= 0 ? `Te quedan ${money(left)} de tu presupuesto` : `Te has pasado ${money(-left)} del presupuesto`)),
      again('Preguntar otra cosa'));
  }

  async function answerHow({ period }) {
    if (period === 'month') {
      say('Aquí tienes tu mes');
      fill(result, h('div', { class: 'rit-actions' },
        h('button', { class: 'btn btn-primary btn-block', onclick: () => { sh.close(); import('./month.js').then((m) => m.openMonth()); } }, icon('sparkle'), 'Ver tu mes'),
        h('button', { class: 'btn btn-ghost btn-block', onclick: () => sh.close() }, 'Listo')));
      return;
    }
    const { weekDays } = await import('./week.js');
    const days = weekDays().filter((x) => !x.future);
    const done = days.reduce((a, x) => a + x.done, 0), total = days.reduce((a, x) => a + x.total, 0);
    const full = days.filter((x) => x.full).length;
    const spent = Money.sum(get().expenses.filter((e) => e.date >= weekKey() && e.date <= todayKey()));
    const st = Streak.streakInfo();
    rit.set(total && done / total >= 0.6 ? 'happy' : 'idle');
    say(total ? `Esta semana: ${done} de ${total} tareas hechas` : 'Esta semana aún no tienes tareas');
    const row = (ico, label, value) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time' }, icon(ico)), h('span', { class: 'rit-ans-title' }, label), h('span', { class: 'rit-ans-amt num' }, value));
    fill(result, h('div', { class: 'rit-answer' }, h('div', { class: 'rit-ans-day' },
      row('check', 'Días completos', `${full} de ${days.length}`),
      row('flame', 'Racha', st.count === 1 ? '1 día' : `${st.count} días`),
      row('wallet', 'Gastado esta semana', money(spent)))),
    again('Preguntar otra cosa'));
  }

  say(pick(['¿Qué te apunto?', 'Dime, ¿qué quieres apuntar?', 'Cuéntame, te lo organizo']));
  if (speechSupported()) setTimeout(() => toggleMic(), 380);
}
