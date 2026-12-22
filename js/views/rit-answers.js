// Las preguntas que Rit sabe contestar con tus datos («¿qué tengo mañana?», «¿cuándo es la peluquería?», «¿cuánto he
// gastado este mes?», «¿cómo voy esta semana?»), sin inventar nada. Qué se ha preguntado lo decide services/intent.js.
import { h } from '../core/dom.js';
import { get } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { key, todayKey, addDays, relDay, midText, hhmm, fromKey, weekKey } from '../core/dates.js';
import { money } from '../core/format.js';
import * as Money from '../domain/money.js';
import * as Streak from '../domain/streak.js';
import * as Tasks from '../domain/tasks.js';
import * as Events from '../domain/events.js';
import * as G from '../services/google.js';
import { fold } from '../services/intent.js';

/**
 * Contesta una pregunta. ui es la conversación:
 *   say(texto) · mood('happy') · show(...elementos) · again(texto): los botones de seguir hablando · close()
 */
export function answer(q, ui) {
  if (q.kind === 'agenda') return answerAgenda(q, ui);
  if (q.kind === 'when') return answerWhen(q, ui);
  if (q.kind === 'spent') return answerSpent(q, ui);
  return answerHow(q, ui);
}

async function answerAgenda({ from, days, label }, ui) {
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
  if (!total) { ui.mood('happy'); ui.say(`${name} lo tienes libre`); ui.show(ui.again('Preguntar otra cosa')); return; }
  ui.say(total === 1 ? `${name}: 1 cosa por hacer` : `${name}: ${total} cosas por hacer`);
  const MAX = days === 1 ? 8 : 4;
  ui.show(h('div', { class: 'rit-answer' }, ...byDay.filter((x) => x.n).map((x) => {
    const rows = [
      ...x.evs.map((e) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time num' }, e.allDay ? 'Todo el día' : hhmm(e.start)), h('span', { class: 'rit-ans-title' }, e.title))),
      ...x.tasks.map(({ t, overdue }) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time' }, icon(Tasks.isRoutine(t) ? 'repeat' : 'tasks')), h('span', { class: 'rit-ans-title' }, t.title), overdue ? h('span', { class: 'badge' }, 'Atrasada') : null)),
    ];
    return h('div', { class: 'rit-ans-day' },
      days > 1 ? h('div', { class: 'rit-ans-head' }, relDay(x.d, { withDate: true })) : null,
      ...rows.slice(0, MAX),
      rows.length > MAX ? h('div', { class: 'rit-ans-more small muted' }, `y ${rows.length - MAX} más`) : null);
  })), ui.again('Preguntar otra cosa'));
}

/** «¿Cuándo es la peluquería?»: lo próximo que tenga esas palabras, en el calendario o en las tareas. */
async function answerWhen({ words, text }, ui) {
  const now = new Date(), events = new Map(Events.allKnown().map((e) => [e.id, e]));
  if (Events.googleOn() && navigator.onLine && G.hasToken()) {
    try { for (const e of await G.listEvents(now, addDays(now, 365), { q: text })) events.set(e.id, e); } catch (e) { /* se queda con lo guardado */ }
  }
  const all = [
    ...[...events.values()].filter((e) => e.end > now).map((e) => ({ at: e.start, title: e.title, where: `${e.title} ${e.location || ''}`, time: e.allDay ? null : hhmm(e.start) })),
    ...get().tasks.map((x) => ({ day: Tasks.nextDay(x), title: x.title, where: x.title, task: true })).filter((x) => x.day).map((x) => ({ ...x, at: fromKey(x.day) })),
  ].sort((a, b) => a.at - b.at);
  // Sin la última letra, para que «dentistas» encuentre «dentista»
  const having = (l) => all.filter((x) => { const f = fold(x.where); return l.every((w) => f.includes(w.length > 4 ? w.slice(0, -1) : w)); });
  let found = having(words);
  if (!found.length && words.length > 1) found = having([[...words].sort((a, b) => b.length - a.length)[0]]);
  if (!found.length) { ui.say('No lo encuentro en tu calendario ni en tus tareas'); ui.show(ui.again('Preguntar otra cosa')); return; }
  const [first] = found, day = midText(relDay(first.at < now ? now : first.at, { withDate: true })); // si ya ha empezado, es hoy
  ui.say(first.time ? `Es ${day} a las ${first.time}` : `Es ${day}`);
  ui.show(h('div', { class: 'rit-answer' }, h('div', { class: 'rit-ans-day' }, ...found.slice(0, 4).map((x) => h('div', { class: 'rit-ans-row' },
    h('span', { class: 'rit-ans-time' }, icon(x.task ? 'tasks' : 'calendar')),
    h('span', { class: 'rit-ans-title' }, x.title),
    found.length > 1 ? h('span', { class: 'rit-ans-when small muted' }, `${relDay(x.at)}${x.time ? ` · ${x.time}` : ''}`) : null)))), ui.again('Preguntar otra cosa'));
}

function answerSpent({ period, categoryId }, ui) {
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
  if (!total) { ui.mood('happy'); ui.say(cat ? `${name} no has gastado nada en ${cat}` : `${name} no has gastado nada`); ui.show(ui.again('Preguntar otra cosa')); return; }
  ui.say(cat ? `${name}: ${money(total)} en ${cat}` : `${name}: ${money(total)} gastados`);
  const budget = get().budget;
  const rows = categoryId
    ? list.slice(0, 6).map((e) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time' }, relDay(fromKey(e.date))), h('span', { class: 'rit-ans-title' }, e.note || cat), h('span', { class: 'rit-ans-amt num' }, money(e.amount))))
    : Money.byCategory(list).slice(0, 5).map((x) => h('div', { class: 'rit-ans-row' },
        h('span', { class: 'rit-ans-time' }, icon(x.cat.icon)), h('span', { class: 'rit-ans-title' }, x.cat.name),
        h('span', { class: 'rit-ans-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(6, Math.round((x.total / total) * 100))}%` } })),
        h('span', { class: 'rit-ans-amt num' }, money(x.total))));
  const left = budget > 0 && period === 'month' && !categoryId ? budget - total : null;
  ui.show(h('div', { class: 'rit-answer' }, h('div', { class: 'rit-ans-day' }, ...rows),
    left == null ? null : h('div', { class: 'rit-ans-foot small muted' }, left >= 0 ? `Te quedan ${money(left)} de tu presupuesto` : `Te has pasado ${money(-left)} del presupuesto`)),
    ui.again('Preguntar otra cosa'));
}

async function answerHow({ period }, ui) {
  if (period === 'month') {
    ui.say('Aquí tienes tu mes');
    ui.show(h('div', { class: 'rit-actions' },
      h('button', { class: 'btn btn-primary btn-block', onclick: () => { ui.close(); import('./month.js').then((m) => m.openMonth()); } }, icon('sparkle'), 'Ver tu mes'),
      h('button', { class: 'btn btn-ghost btn-block', onclick: () => ui.close() }, 'Listo')));
    return;
  }
  const { weekDays } = await import('./week.js');
  const days = weekDays().filter((x) => !x.future);
  const done = days.reduce((a, x) => a + x.done, 0), total = days.reduce((a, x) => a + x.total, 0);
  const full = days.filter((x) => x.full).length;
  const spent = Money.sum(get().expenses.filter((e) => e.date >= weekKey() && e.date <= todayKey()));
  const st = Streak.streakInfo();
  ui.mood(total && done / total >= 0.6 ? 'happy' : 'idle');
  ui.say(total ? `Esta semana: ${done} de ${total} tareas hechas` : 'Esta semana aún no tienes tareas');
  const row = (ico, label, value) => h('div', { class: 'rit-ans-row' }, h('span', { class: 'rit-ans-time' }, icon(ico)), h('span', { class: 'rit-ans-title' }, label), h('span', { class: 'rit-ans-amt num' }, value));
  ui.show(h('div', { class: 'rit-answer' }, h('div', { class: 'rit-ans-day' },
    row('check', 'Días completos', `${full} de ${days.length}`),
    row('flame', 'Racha', st.count === 1 ? '1 día' : `${st.count} días`),
    row('wallet', 'Gastado esta semana', money(spent)))),
  ui.again('Preguntar otra cosa'));
}
