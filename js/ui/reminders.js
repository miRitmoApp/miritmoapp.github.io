// Selector de avisos: «Sin aviso · 1 aviso · 2 avisos» y, para cada uno, cuánto antes y a qué hora llegará.
// Se usa al crear o editar un evento, en Rit y en Ajustes.
import { h, haptic, fill } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { icon } from './icons.js';
import { segmented } from './widgets.js';
import { openSheet } from './sheet.js';
import { toast } from './toast.js';
import { relDay, hhmm } from '../core/dates.js';
import * as R from '../domain/reminders.js';

/**
 * list: avisos de ahora, en minutos antes (o null si no se saben: no sale nada elegido hasta que toques).
 * fresh: función que da los avisos con los que nace un evento; mientras no toques nada, siguen a la fecha que elijas.
 * start: función que da cuándo empieza el evento (sin ella no se enseña a qué hora llega cada aviso).
 * repeats: función que dice si el evento se repite.
 * always: enseña «Usar siempre estos avisos» al cambiarlos. heading: enseña el rótulo «Avisos» encima.
 */
export function reminderPicker({ list, fresh = null, allDay = false, start = null, repeats = () => false, note = '', always = true, heading = true, onChange = () => {} }) {
  if (fresh) list = fresh(allDay);
  let count = list ? Math.min(list.length, 2) : null, touched = false, moved = false;
  // Con hora y de todo el día se eligen de forma distinta: cada modo recuerda lo suyo
  const mine = R.clean(list).slice(0, 2);
  const slots = { false: { v: allDay ? null : mine, added: null }, true: { v: allDay ? mine : null, added: null } };
  const begins = () => (start && !repeats() ? start() : null);
  const slot = () => { const s = slots[allDay]; if (!s.v) s.v = count ? R.starter(count, allDay, begins()) : []; return s; };

  const rows = h('div', { class: 'rem-list' });
  const foot = h('div', { class: 'rem-foot' });
  const howMany = () => segmented([{ value: 0, label: 'Sin aviso' }, { value: 1, label: '1 aviso' }, { value: 2, label: '2 avisos' }], count, setCount);
  let seg = howMany();
  const el = h('div', { class: 'rem', role: 'group', 'aria-label': 'Avisos' }, heading ? h('div', { class: 'field-label' }, 'Avisos') : null, seg, rows, foot);

  /** Un evento nuevo cuyos avisos no se han tocado: los que mejor le van a su fecha. */
  function renew() {
    if (!fresh || touched) return;
    const v = R.clean(fresh(allDay)).slice(0, 2);
    slots[allDay] = { v, added: null };
    if (v.length !== count) { count = v.length; const s = howMany(); seg.replaceWith(s); seg = s; }
  }

  function changed(animate) { touched = true; drawRows(animate); drawFoot(); onChange(value()); }

  function setCount(n) {
    const s = slot();
    if (n === 2 && s.v.length === 1) {
      // Se añade el que mejor acompaña al que ya había; el primero es siempre el más lejano
      const extra = R.partner(s.v[0], allDay, begins());
      s.v = R.clean([s.v[0], extra]); s.added = extra;
    } else if (n === 1 && s.v.length === 2) {
      const drop = s.added != null && s.v.includes(s.added) ? s.v.indexOf(s.added) : 1;
      s.v = s.v.filter((_, i) => i !== drop); s.added = null;
    } else if (n > s.v.length) s.v = R.starter(n, allDay, begins());
    // Al quitar los avisos se recuerdan, por si vuelves a ponerlos
    count = n;
    changed(true);
  }

  function set(i, min) { const s = slot(); s.v[i] = min; s.added = null; haptic(); changed(); }

  function drawRows(animate) {
    const v = value() || [];
    rows.hidden = !v.length;
    fill(rows, v.map((min, i) => row(min, i, v, animate)));
  }

  function row(min, i, v, animate) {
    const name = v.length === 2 ? (i ? 'Segundo aviso' : 'Primer aviso') : 'Aviso';
    const parts = allDay ? R.dayParts(min) : null;
    const shown = allDay ? parts.days * R.DAY : min;
    const pick = h('select', { class: 'rem-select', 'aria-label': t(name), onchange: (e) => set(i, allDay ? R.fromDayParts(+e.target.value / R.DAY, parts.time) : +e.target.value) }, options(shown));
    const value = h('span', { class: 'rem-value', 'aria-hidden': 'true' }, h('span', null, name1(shown)), icon('down'));
    // De todo el día: debajo, la fecha en la que llega y la hora, que se toca aparte
    const time = allDay ? h('input', { class: 'rem-time num', type: 'time', 'aria-label': 'Hora del aviso', value: parts.time, onchange: (e) => set(i, R.fromDayParts(parts.days, e.target.value || '09:00')) }) : null;
    return h('div', { class: `rem-row ${time ? 'has-time' : ''} ${animate ? 'fade-in' : ''}` },
      pick,
      h('div', { class: 'row-main' }, h('div', { class: 'row-title', 'aria-hidden': 'true' }, name), when(min, i, v, !!time)),
      time ? h('div', { class: 'rem-side' }, value, time) : value);
  }

  const name1 = (m) => (allDay ? R.dayLabel(m / R.DAY) : R.label(m));
  function options(current) {
    const groups = (allDay ? R.DAY_CHOICES : R.CHOICES);
    const opt = (m) => h('option', { value: m, selected: m === current }, name1(m));
    const known = groups.some((g) => g.list.includes(current));
    // Un aviso puesto en Google con otro tiempo (13 horas antes…) también se puede elegir
    return [known ? null : opt(current), ...groups.map((g) => (g.label ? h('optgroup', { label: t(g.label) }, g.list.map(opt)) : g.list.map(opt)))];
  }

  /** Debajo del nombre: el momento exacto en que llega, o por qué no va a llegar. */
  function when(min, i, v, onlyDay) {
    if (!start) return null;
    const s = start(), d = R.at(s, min), now = Date.now();
    const over = s.getTime() + (allDay ? R.DAY * 60000 : 0) <= now; // el evento ya pasó: no hay nada que advertir
    const late = !over && d.getTime() < now, twin = i === 1 && v[0] === min;
    const text = twin ? 'Igual que el primero' : late ? (repeats() ? 'Esta vez ya no llega; las siguientes, sí' : 'Esa hora ya ha pasado')
      : t(relDay(d, { withDate: true })) + (onlyDay ? '' : `, ${hhmm(d)}`);
    // En rojo solo si es por algo que acabas de elegir; al abrir la hoja se dice sin alarmar
    return h('div', { class: `row-sub ${twin || (late && (touched || moved) && !repeats()) ? 'rem-warn' : ''}` }, h('span', null, text));
  }

  function drawFoot() {
    const v = value();
    const offer = always && touched && v && !R.same(v, R.defaults(allDay));
    fill(foot,
      v == null && note ? h('p', { class: 'small faint rem-note' }, note) : null,
      v && v.some((m) => m < 0) ? h('p', { class: 'small faint rem-note' }, 'Para avisarte ese mismo día, Ritmo pone en Google Calendar un recordatorio corto a esa hora.') : null,
      offer ? h('button', { class: 'link-btn', type: 'button', onclick: () => { R.setDefaults(v, allDay); haptic(12); toast(allDay ? 'Tus próximos eventos de todo el día llevarán estos avisos' : 'Tus próximos eventos llevarán estos avisos', { ico: 'check' }); drawFoot(); } }, icon('bell'), v.length ? 'Usar siempre estos avisos' : 'No avisar en ningún evento nuevo') : null);
  }

  function value() { return count == null ? null : slot().v.slice(0, count); }

  drawRows(); drawFoot();
  return {
    el,
    /** Avisos elegidos, del más lejano al más cercano (null = sin elegir). */
    value: () => { const v = value(); return v && R.clean(v); },
    touched: () => touched,
    setAllDay(v) { if (v === allDay) return; allDay = v; renew(); const s = slot(); if (count != null && s.v.length < count) s.v = R.starter(count, allDay, begins()); drawRows(true); drawFoot(); },
    /** Ha cambiado la fecha o la hora del evento: recalcula cuándo llega cada aviso. */
    refresh: () => { moved = true; renew(); drawRows(); drawFoot(); },
  };
}

/** El selector en su propia hoja (Rit y Ajustes). onDone recibe los avisos elegidos. */
export function openReminders({ title = 'Avisos', text, onDone, ...opts }) {
  const p = reminderPicker({ ...opts, heading: false });
  const s = openSheet({
    title,
    body: [text ? h('p', { class: 'small muted', style: { margin: '0 4px 16px' } }, text) : null, p.el],
    foot: [h('button', { class: 'btn btn-primary btn-block', onclick: () => { onDone(p.value() || []); s.close(); } }, 'Listo')],
  });
}
