// Buscador: encuentra a la vez eventos, tareas, gastos, suscripciones y cosas de la habitación.
// Busca sin acentos ni mayúsculas. Si Google Calendar está conectado, también pregunta a Google (un año atrás y uno adelante).
import { h, haptic, fill } from '../core/dom.js';
import { get, subscribe } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { fromKey, relDay, hhmm, dayShortMonth, addDays } from '../core/dates.js';
import { money, parseAmount } from '../core/format.js';
import * as Events from '../domain/events.js';
import * as Tasks from '../domain/tasks.js';
import * as M from '../domain/money.js';
import * as G from '../services/google.js';
import { openEventForm } from './event-sheet.js';
import { openTaskForm } from './tasks.js';
import { openExpenseForm, openSubForm } from './money.js';

const RECENT = 'ritmo:recentSearch';
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const recents = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch (e) { return []; } };
const remember = (q) => { const l = [q, ...recents().filter((x) => norm(x) !== norm(q))].slice(0, 6); localStorage.setItem(RECENT, JSON.stringify(l)); };

/** Resalta lo buscado dentro del texto (sin tocar el texto original). */
function mark(text, q) {
  const t = String(text || ''); const n = norm(t); const i = q ? n.indexOf(q) : -1;
  // norm() puede cambiar la longitud en letras raras; si no cuadra, sin resaltar
  if (i < 0 || n.length !== t.length) return t;
  return [t.slice(0, i), h('mark', null, t.slice(i, i + q.length)), t.slice(i + q.length)];
}

export function openSearch({ go } = {}) {
  let q = '', remote = [], remoteFor = '', remoteBusy = false, timer = null, open = { };
  const results = h('div', { class: 'search-results', 'aria-live': 'polite' });
  const input = h('input', { class: 'input search-input', type: 'search', placeholder: 'Busca eventos, tareas, gastos…', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    oninput: (e) => { q = e.target.value; open = {}; draw(); askGoogle(); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); if (q.trim()) remember(q.trim()); input.blur(); } } });
  const clearBtn = h('button', { class: 'search-clear', 'aria-label': 'Borrar búsqueda', onclick: () => { input.value = ''; q = ''; draw(); input.focus(); } }, icon('close'));
  const box = h('label', { class: 'search-box' }, icon('search'), input, clearBtn);

  const sh = openSheet({ title: 'Buscar', body: [box, results], initialFocus: '.search-input', onClose: () => { off(); clearTimeout(timer); } });
  sh.el.classList.add('search-sheet');
  const off = subscribe(() => draw());

  function askGoogle() {
    clearTimeout(timer);
    const nq = norm(q);
    if (nq.length < 2 || !Events.googleOn() || !navigator.onLine || !G.hasToken()) return;
    timer = setTimeout(async () => {
      remoteBusy = true; draw();
      try {
        const now = new Date();
        const found = await G.listEvents(addDays(now, -365), addDays(now, 365), { q: q.trim() });
        if (norm(q) === nq) { remote = found; remoteFor = nq; }
      } catch (e) { /* sin Google, se queda con lo guardado */ }
      remoteBusy = false; draw();
    }, 450);
  }

  /** Abre el resultado: primero se guarda la búsqueda, luego se cierra el buscador si hay que cambiar de sección. */
  const choose = (fn, leave) => () => { haptic(); if (q.trim()) remember(q.trim()); if (leave) sh.close(); fn(); };

  function find(nq) {
    const now = new Date();
    const groups = [];

    // Eventos: lo guardado en el teléfono + lo que devuelva Google
    const seen = new Set();
    const evs = [];
    for (const e of [...Events.allKnown(), ...(remoteFor === nq ? remote : [])]) {
      if (seen.has(e.id)) continue;
      if ([e.title, e.location, e.note].some((x) => norm(x).includes(nq))) { seen.add(e.id); evs.push(e); }
    }
    // Primero lo que viene (de más cerca a más lejos), luego lo pasado (de más reciente a más antiguo)
    evs.sort((a, b) => { const fa = a.end >= now, fb = b.end >= now; return fa !== fb ? (fa ? -1 : 1) : fa ? a.start - b.start : b.start - a.start; });
    groups.push({ id: 'events', title: 'Eventos', items: evs.map((e) => ({
      ico: e.end < now ? 'clock' : 'calendar', title: e.title, faded: e.end < now,
      sub: `${relDay(e.start, { withDate: true })}${e.allDay ? '' : ` · ${hhmm(e.start)}`}${e.location ? ` · ${e.location}` : ''}`,
      onClick: choose(() => openEventForm({ event: e })),
    })) });

    const ts = get().tasks.filter((t) => [t.title, t.note].some((x) => norm(x).includes(nq)));
    ts.sort((a, b) => (Tasks.isDone(a) - Tasks.isDone(b)) || String(a.date || '').localeCompare(String(b.date || '')));
    groups.push({ id: 'tasks', title: 'Tareas', items: ts.map((t) => ({
      ico: Tasks.isRoutine(t) ? 'repeat' : 'tasks', title: t.title, faded: !Tasks.isRoutine(t) && t.done,
      sub: Tasks.isRoutine(t) ? Tasks.repeatLabel(t.repeat) : t.done ? 'Hecha' : t.date ? relDay(fromKey(t.date), { withDate: true }) : 'Hoy',
      onClick: choose(() => openTaskForm({ task: t })),
    })) });

    // Gastos: por nota, categoría o importe («12», «12,50»)
    const amount = /^\d+([.,]\d{1,2})?$/.test(q.trim()) ? parseAmount(q.trim()) : null;
    const exps = get().expenses.filter((e) => norm(e.note).includes(nq) || norm(M.category(e.categoryId).name).includes(nq) || (amount != null && (e.amount === amount || String(e.amount).startsWith(String(amount)))));
    exps.sort((a, b) => b.date.localeCompare(a.date));
    groups.push({ id: 'expenses', title: 'Gastos', items: exps.map((e) => ({
      ico: M.category(e.categoryId).icon, title: e.note || M.category(e.categoryId).name, end: money(e.amount),
      sub: `${M.category(e.categoryId).name} · ${dayShortMonth(fromKey(e.date))}`,
      onClick: choose(() => openExpenseForm(e)),
    })) });

    const subs = get().subs.filter((s) => [s.name, s.note].some((x) => norm(x).includes(nq)));
    groups.push({ id: 'subs', title: 'Suscripciones', items: subs.map((s) => ({
      ico: 'repeat', title: s.name, end: money(s.price),
      sub: `${s.cycle === 'yearly' ? 'Cada año' : 'Cada mes'} · próximo cobro ${dayShortMonth(M.nextCharge(s))}`,
      onClick: choose(() => openSubForm(s)),
    })) });

    const ideas = get().room.ideas.filter((x) => [x.title, x.note, x.store].some((y) => norm(y).includes(nq)));
    groups.push({ id: 'room', title: 'Habitación', items: ideas.map((x) => ({
      ico: x.type === 'buy' ? 'cart' : x.type === 'order' ? 'broom' : 'palette', title: x.title, faded: x.done,
      sub: x.done ? 'Hecho' : x.type === 'buy' && x.price ? money(x.price) : 'Pendiente',
      onClick: choose(() => go && go('room'), true),
    })) });

    return groups.filter((g) => g.items.length);
  }

  function row(it, nq) {
    return h('button', { class: `row tappable search-row ${it.faded ? 'is-faded' : ''}`, onclick: it.onClick },
      h('div', { class: 'row-ico' }, icon(it.ico)),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title wrap' }, mark(it.title, nq)), it.sub ? h('div', { class: 'row-sub' }, h('span', null, it.sub)) : null),
      it.end ? h('span', { class: 'row-end num' }, it.end) : null);
  }

  function draw() {
    const nq = norm(q);
    clearBtn.hidden = !q;
    if (!nq) {
      const r = recents();
      fill(results, r.length
        ? h('div', null,
            h('div', { class: 'section-title' }, h('span', null, 'Recientes'), h('button', { class: 'link-btn', style: { padding: 0 }, onclick: () => { localStorage.removeItem(RECENT); draw(); } }, 'Borrar')),
            h('div', { class: 'wrap-chips' }, ...r.map((x) => h('button', { class: 'chip', onclick: () => { input.value = x; q = x; draw(); askGoogle(); } }, x))))
        : h('div', { class: 'search-hint' }, h('div', { class: 'search-hint-ico' }, icon('search')),
            h('div', { class: 'h3' }, 'Busca en todo Ritmo'),
            h('p', { class: 'small muted' }, 'Eventos, tareas, gastos, suscripciones y tu habitación, a la vez. Prueba «dentista», «Netflix» o «12,50».')));
      return;
    }
    const groups = find(nq);
    const total = groups.reduce((a, g) => a + g.items.length, 0);
    const LIMIT = 5;
    fill(results,
      ...groups.map((g) => h('section', { class: 'search-group' },
        h('div', { class: 'section-title' }, h('span', null, g.title), h('span', { class: 'num' }, String(g.items.length))),
        h('div', { class: 'list' }, ...(open[g.id] ? g.items : g.items.slice(0, LIMIT)).map((it) => row(it, nq))),
        g.items.length > LIMIT && !open[g.id] ? h('button', { class: 'link-btn search-more', onclick: () => { open[g.id] = true; haptic(); draw(); } }, `Ver ${g.items.length - LIMIT} más`) : null)),
      remoteBusy ? h('div', { class: 'search-busy small muted' }, h('span', { class: 'spinner' }), 'Buscando también en Google Calendar…') : null,
      !total && !remoteBusy ? h('div', { class: 'search-hint' },
        h('div', { class: 'h3' }, 'Nada por aquí'),
        h('p', { class: 'small muted' }, `No hay nada con «${q.trim()}».${Events.googleOn() && !navigator.onLine ? ' Sin conexión solo se buscan los meses guardados.' : ''}`)) : null);
  }

  draw();
}
