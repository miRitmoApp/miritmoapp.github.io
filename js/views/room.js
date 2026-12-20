// Mi habitación: un plan por pasos para mejorarla, la lista de compras con presupuesto
// y las fotos del antes y el después para ver el cambio.
import { h, haptic, uid, fill } from '../core/dom.js';
import { get, update, emit } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { segmented, empty, art, fab, pageHead, sectionTitle, ring, switchEl } from '../ui/widgets.js';
import { swipeable } from '../ui/swipe.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { money, parseAmount } from '../core/format.js';
import { dayShortMonth, todayKey, weekKey } from '../core/dates.js';
import { compare, albumSection, weekRange } from '../ui/album.js';
import * as DB from '../core/db.js';
import * as M from '../domain/money.js';
import { PLAN, PLAN_ID, PLAN_FOR_PHOTOS_BEFORE } from '../data/room-plan.js';

let tab = 'plan';
const expanded = new Map(); // id de paso → abierto/cerrado (si el usuario lo ha tocado)
let picker = null;
let pendingMeta = { stage: 'before', zone: 'general' };

export const IDEA_TYPES = [
  { id: 'order', label: 'Orden', icon: 'broom' },
  { id: 'deco', label: 'Decoración', icon: 'palette' },
  { id: 'buy', label: 'Compra', icon: 'cart' },
];
const typeOf = (id) => IDEA_TYPES.find((t) => t.id === id) || IDEA_TYPES[1];

export const ZONES = [
  { id: 'general', label: 'General' },
  { id: 'bed', label: 'Cama' },
  { id: 'desk', label: 'Escritorio' },
  { id: 'wardrobe', label: 'Armario' },
  { id: 'shelves', label: 'Baldas' },
  { id: 'clothes', label: 'Ropa' },
];
const zoneOf = (id) => ZONES.find((z) => z.id === id) || ZONES[0];

/* ---------------- Datos derivados ---------------- */
const items = () => get().room.ideas;
const stepItems = (stepId) => items().filter((x) => x.stepId === stepId);
const looseItems = () => { const ids = new Set(get().room.steps.map((s) => s.id)); return items().filter((x) => !x.stepId || !ids.has(x.stepId)); };
const counted = (list) => list.filter((x) => !(x.type === 'buy' && x.optional));
const costOf = (list) => Math.round(list.filter((x) => x.type === 'buy' && !x.optional).reduce((a, x) => a + (x.price || 0), 0) * 100) / 100;

/** Resumen para Inicio: progreso del plan y lo siguiente que toca. */
export function roomSummary() {
  const r = get().room;
  if (!r.steps.length) return null;
  const all = counted(r.steps.flatMap((s) => stepItems(s.id)));
  if (!all.length) return null;
  const done = all.filter((x) => x.done).length;
  const next = all.find((x) => !x.done);
  return { done, total: all.length, next };
}

export default {
  id: 'room', label: 'Habitación', icon: 'room', title: 'Mi habitación',
  render(ctx) {
    if (ctx.params.tab) { tab = ctx.params.tab; ctx.params.tab = null; }
    picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { addPhotos([...e.target.files], pendingMeta); e.target.value = ''; } });
    const r = get().room;
    const hasPlan = r.steps.length || r.ideas.length;
    if (tab === 'photos') ctx.setFab(picker, fab('Foto', () => openPhotoSheet(), 'camera'));
    else if (tab === 'buy') ctx.setFab(picker, fab('Compra', () => openItemForm(null, { type: 'buy' })));
    else ctx.setFab(picker, hasPlan ? fab('Añadir', () => openItemForm()) : null);
    return h('div', null,
      pageHead({ title: 'Mi habitación', actions: h('button', { class: 'kids-pill', onclick: () => { haptic(); ctx.go('kids'); } }, h('span', { 'aria-hidden': 'true' }, '🧸'), 'Niños') }),
      segmented([{ value: 'plan', label: 'Plan' }, { value: 'buy', label: 'Compras' }, { value: 'photos', label: 'Fotos' }], tab, (v) => { tab = v; ctx.rerender(); }),
      h('div', { class: ctx.first ? 'stagger' : 'fade-in' }, ...(tab === 'plan' ? plan() : tab === 'buy' ? shopping() : photos())));
  },
};

/* =========================================================
   PLAN
   ========================================================= */
function plan() {
  const r = get().room;
  const canOffer = !r.planId && r.photos.some((p) => p.createdAt < PLAN_FOR_PHOTOS_BEFORE);
  const offer = canOffer && !r.planDismissed;
  const recover = canOffer && r.planDismissed ? h('button', { class: 'link-btn add-step', onclick: () => update((s) => { s.room.planDismissed = false; }) }, icon('sparkle'), 'Ver el plan que te preparé') : null;
  if (!r.steps.length && !r.ideas.length) {
    return [
      offer ? planOffer(true) : null,
      empty({ art: art('ideas'), title: offer ? 'O empieza tu propio plan' : 'Tu plan, paso a paso', text: 'Divide el cambio en pasos pequeños: ordenar, comprar, colocar. Irás viendo el progreso.', action: 'Crear el primer paso', onAction: () => openStepForm() }),
      offer ? null : codeLink(true),
      recover,
    ];
  }
  const steps = r.steps;
  const current = steps.find((s) => { const l = counted(stepItems(s.id)); return l.length && l.some((x) => !x.done); });
  const loose = looseItems();
  return [
    offer ? planOffer(false) : null,
    steps.length ? planHero() : null,
    h('div', { class: 'steps' }, ...steps.map((s, i) => stepCard(s, i, current && current.id === s.id))),
    loose.length ? looseCard(loose) : null,
    h('div', { class: 'plan-links' },
      h('button', { class: 'link-btn', onclick: () => openStepForm() }, icon('plus'), 'Nuevo paso'),
      codeLink(false)),
    recover,
  ];
}

/** Tarjeta para cargar el plan que he preparado con las fotos. */
function planNumbers(p) {
  const items = p.steps.flatMap((s) => s.items);
  const total = items.filter((x) => !x.optional).length;
  const cost = Math.round(items.filter((x) => x.type === 'buy' && !x.optional).reduce((a, x) => a + (Number(x.price) || 0), 0) * 100) / 100;
  return { total, cost };
}

function planOffer(big) {
  const { total, cost } = planNumbers(PLAN);
  return h('div', { class: `card offer ${big ? 'big' : ''}` },
    h('div', { class: 'offer-eyebrow' }, icon('sparkle'), 'Plan para tu habitación'),
    h('div', { class: 'h2' }, 'Tu plan, listo para empezar'),
    h('p', { class: 'offer-text' }, PLAN.intro),
    h('div', { class: 'offer-stats' },
      h('div', null, h('b', { class: 'num' }, PLAN.steps.length), h('span', null, 'pasos')),
      h('div', null, h('b', { class: 'num' }, total), h('span', null, 'tareas')),
      h('div', null, h('b', { class: 'num' }, money(cost)), h('span', null, 'en total'))),
    h('div', { class: 'offer-actions' },
      h('button', { class: 'btn offer-cta', onclick: () => loadPlan() }, 'Añadir el plan'),
      h('button', { class: 'btn offer-later', onclick: () => { update((s) => { s.room.planDismissed = true; }); toast('Vale. Lo puedes recuperar abajo del todo'); } }, 'Ahora no')));
}

export function loadPlan(p = PLAN, planId = PLAN_ID) {
  const base = Date.now();
  update((s) => {
    p.steps.forEach((st, i) => {
      const id = uid();
      s.room.steps.push({ id, title: st.title, hint: st.hint || '' });
      st.items.forEach((it, j) => s.room.ideas.push({
        id: uid(), stepId: id, title: it.title, note: it.note || '', type: it.type, price: it.price || 0, link: it.link || '', store: it.store || '',
        optional: !!it.optional, done: false, createdAt: new Date(base + i * 100 + j).toISOString(),
      }));
    });
    s.room.planId = planId; s.room.planDismissed = false;
  });
  expanded.clear();
  haptic(14); toast('Plan añadido. Empieza por el paso 1', { ico: 'check' });
}

/* ---------- Planes con código (preparados a mano para amigos) ---------- */
const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);

function codeLink(centered) {
  return h('button', { class: `link-btn code-link ${centered ? 'centered' : ''}`, onclick: openCodeSheet }, icon('sparkle'), 'Tengo un código');
}

/** Comprueba que el archivo del plan tiene la forma correcta antes de usarlo. */
function validPlan(p) {
  return p && Array.isArray(p.steps) && p.steps.length > 0 && p.steps.every((s) => s && typeof s.title === 'string' && Array.isArray(s.items)
    && s.items.every((x) => x && typeof x.title === 'string' && ['order', 'deco', 'buy'].includes(x.type)));
}

async function fetchPlan(code) {
  let res;
  try { res = await fetch(`./plans/${code}.json`, { cache: 'no-store' }); }
  catch { throw new Error('offline'); }
  if (res.status === 404) throw new Error('missing');
  if (!res.ok) throw new Error('server');
  let p;
  try { p = await res.json(); } catch { throw new Error('broken'); }
  if (!validPlan(p)) throw new Error('broken');
  return p;
}

const CODE_ERRORS = {
  missing: 'Ese código no existe. Revisa que esté bien escrito.',
  offline: 'Sin conexión. Conéctate a internet y vuelve a probar.',
  server: 'No se ha podido comprobar ahora. Prueba en un momento.',
  broken: 'Este plan tiene un problema. Avisa a quien te pasó el código.',
};

function openCodeSheet() {
  let code = '', busy = false;
  const msg = h('div', { class: 'code-msg', role: 'status', 'aria-live': 'polite' });
  const input = h('input', {
    class: 'input input-xl code-input', placeholder: 'Ej.: PABLO7', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
    enterkeyhint: 'go', maxlength: 16, 'aria-label': 'Código del plan',
    oninput: (e) => { code = cleanCode(e.target.value); if (e.target.value !== code) e.target.value = code; btn.disabled = code.length < 3; msg.textContent = ''; msg.classList.remove('show'); },
  });
  const btn = h('button', { class: 'btn btn-primary btn-block', disabled: true }, 'Ver mi plan');
  const showError = (text) => { msg.textContent = text; msg.classList.add('show'); haptic([10, 40, 10]); };
  async function go() {
    if (busy || code.length < 3) return;
    if (get().room.planId === `code:${code}`) return showError('Este plan ya lo tienes añadido.');
    busy = true; btn.disabled = true; btn.textContent = 'Buscando…'; input.blur();
    try {
      const p = await fetchPlan(code);
      sh.close();
      setTimeout(() => openCodePreview(code, p), 300);
    } catch (e) {
      showError(CODE_ERRORS[e.message] || CODE_ERRORS.server);
      btn.textContent = 'Ver mi plan'; btn.disabled = false;
    } finally { busy = false; }
  }
  btn.onclick = go;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  const sh = openSheet({
    title: 'Tengo un código',
    body: [h('p', { class: 'muted code-help' }, 'Si alguien te ha preparado un plan para tu habitación, escribe aquí el código que te ha pasado.'), input, msg],
    foot: [btn],
  });
  setTimeout(() => input.focus(), 420);
}

function openCodePreview(code, p) {
  const { total, cost } = planNumbers(p);
  const has = get().room.steps.length > 0 || get().room.ideas.length > 0;
  const add = h('button', { class: 'btn btn-primary btn-block' }, 'Añadir a mi habitación');
  add.onclick = () => { sh.close(); loadPlan(p, `code:${code}`); };
  const sh = openSheet({
    title: 'Tu plan',
    body: [
      h('div', { class: 'card offer code-preview' },
        h('div', { class: 'offer-eyebrow' }, icon('sparkle'), `Código ${code}`),
        h('div', { class: 'h2' }, p.title || 'Tu plan, listo para empezar'),
        p.intro ? h('p', { class: 'offer-text' }, p.intro) : null,
        h('div', { class: 'offer-stats last' },
          h('div', null, h('b', { class: 'num' }, p.steps.length), h('span', null, p.steps.length === 1 ? 'paso' : 'pasos')),
          h('div', null, h('b', { class: 'num' }, total), h('span', null, total === 1 ? 'tarea' : 'tareas')),
          h('div', null, h('b', { class: 'num' }, money(cost)), h('span', null, 'en total')))),
      h('ol', { class: 'code-steps' }, ...p.steps.map((s) => h('li', null, h('span', { class: 'code-step-t' }, s.title), s.hint ? h('span', { class: 'small muted' }, s.hint) : null))),
      has ? h('p', { class: 'small muted code-help' }, 'Se añade a lo que ya tienes. No se borra nada.') : null,
    ],
    foot: [add],
  });
}

function planHero() {
  const all = counted(get().room.steps.flatMap((s) => stepItems(s.id)));
  const done = all.filter((x) => x.done).length, total = all.length;
  const next = all.find((x) => !x.done);
  const buys = all.filter((x) => x.type === 'buy');
  const spent = costOf(buys.filter((x) => x.done)), budget = costOf(buys);
  const stepsDone = get().room.steps.filter((s) => { const l = counted(stepItems(s.id)); return l.length && l.every((x) => x.done); }).length;
  return h('div', { class: 'card hero room-hero' },
    h('div', { class: 'room-hero-top' },
      ring(total ? done / total : 0, { size: 76, stroke: 7, label: h('span', { class: 'hero-pct num' }, total ? `${Math.round((done / total) * 100)}%` : '—') }),
      h('div', { class: 'hero-text' },
        h('div', { class: 'h2 num' }, total ? `${done} de ${total}` : 'Sin tareas'),
        h('div', { class: 'muted caption clamp-2' }, !total ? 'Añade tareas a tus pasos' : next ? `Siguiente: ${next.title}` : 'Habitación terminada. Haz las fotos del después'))),
    h('div', { class: 'hero-stats' },
      stat(`${stepsDone}/${get().room.steps.length}`, 'Pasos'),
      stat(money(spent), 'Gastado'),
      stat(money(Math.max(0, budget - spent)), 'Falta')));
}
const stat = (v, l) => h('div', { class: 'hero-stat' }, h('div', { class: 'num stat-v' }, v), h('div', { class: 'small muted' }, l));

function stepCard(s, i, isCurrent) {
  const list = stepItems(s.id);
  const c = counted(list);
  const done = c.filter((x) => x.done).length;
  const complete = c.length > 0 && done === c.length;
  const open = expanded.has(s.id) ? expanded.get(s.id) : (isCurrent || (!complete && c.length === 0));
  const cost = costOf(list);
  const meta = [c.length ? `${done} de ${c.length}` : 'Vacío', cost ? money(cost) : s.hint && !c.length ? s.hint : null].filter(Boolean).join(' · ');
  const card = h('div', { class: `card step ${complete ? 'is-complete' : ''} ${isCurrent ? 'is-current' : ''} ${open ? 'is-open' : ''}` },
    h('button', { class: 'step-head', 'aria-expanded': String(open), onclick: () => { expanded.set(s.id, !open); haptic(); emit(); } },
      h('span', { class: 'step-num num' }, complete ? icon('check') : String(i + 1)),
      h('div', { class: 'step-text' },
        h('div', { class: 'step-title' }, s.title, isCurrent ? h('span', { class: 'step-now' }, 'Ahora') : null),
        h('div', { class: 'small muted num' }, meta)),
      icon('down', 'step-chev')),
    c.length && !open ? h('div', { class: 'step-bar' }, h('i', { style: { width: `${(done / c.length) * 100}%` } })) : null,
    open ? h('div', { class: 'step-body' },
      list.length ? h('div', { class: 'step-items' }, ...list.map((x) => itemRow(x))) : null,
      h('div', { class: 'step-foot' },
        h('button', { class: 'link-btn', onclick: () => openItemForm(null, { stepId: s.id }) }, icon('plus'), 'Añadir'),
        h('button', { class: 'link-btn', onclick: () => openStepForm(s) }, icon('edit'), 'Editar paso'))) : null);
  return card;
}

function looseCard(list) {
  const open = expanded.has('_loose') ? expanded.get('_loose') : true;
  return h('div', { class: `card step loose ${open ? 'is-open' : ''}` },
    h('button', { class: 'step-head', 'aria-expanded': String(open), onclick: () => { expanded.set('_loose', !open); haptic(); emit(); } },
      h('span', { class: 'step-num' }, icon('sparkle')),
      h('div', { class: 'step-text' }, h('div', { class: 'step-title' }, 'Otras ideas'), h('div', { class: 'small muted num' }, (() => { const n = list.filter((x) => !x.done).length; return n === 1 ? '1 pendiente' : `${n} pendientes`; })())),
      icon('down', 'step-chev')),
    open ? h('div', { class: 'step-body' }, h('div', { class: 'step-items' }, ...list.map((x) => itemRow(x)))) : null);
}

/* ---------------- Fila de tarea / compra ---------------- */
function itemRow(x, { showStep = false } = {}) {
  const t = typeOf(x.type);
  const step = showStep ? get().room.steps.find((s) => s.id === x.stepId) : null;
  // Debajo del título: en compras, tienda y paso; en tareas, el detalle (es lo que ayuda a hacerla).
  const subParts = x.type === 'buy' ? [x.store || 'Compra', x.optional ? 'Opcional' : null, step ? step.title : null] : [x.note || t.label, step ? step.title : null];
  const check = h('button', { class: 'check-hit', 'aria-label': x.done ? 'Marcar como pendiente' : (x.type === 'buy' ? 'Marcar como comprado' : 'Marcar como hecha'), onclick: (e) => { e.stopPropagation(); toggleItem(x, row); } },
    h('span', { class: 'check' }, (() => { const s = icon('check'); s.setAttribute('stroke-width', '2.6'); return s; })()));
  const row = h('div', { class: `row tappable item-row ${x.done ? 'is-done' : ''}`, onclick: () => !row.dataset.swiped && openItemSheet(x) },
    check,
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title task-title' }, x.title),
      h('div', { class: 'row-sub' }, x.type === 'buy' || !x.note ? icon(t.icon) : null, h('span', null, subParts.filter(Boolean).join(' · ')))),
    x.price ? h('div', { class: 'row-end' }, h('span', { class: `num ${x.optional ? 'faint' : ''}` }, money(x.price))) : null);
  return swipeable(row, () => removeItem(x));
}

function toggleItem(x, row) {
  const nd = !x.done;
  if (row) row.classList.toggle('is-done', nd);
  haptic(10);
  update((s) => { const y = s.room.ideas.find((z) => z.id === x.id); if (y) { y.done = nd; y.doneAt = nd ? new Date().toISOString() : null; } }, { silent: true });
  x.done = nd;
  clearTimeout(toggleItem._t); toggleItem._t = setTimeout(emit, 650);
  if (nd && x.type === 'buy' && x.price > 0 && !x.expenseId) {
    toast(`Comprado: ${money(x.price)}`, { action: 'Apuntar gasto', onAction: () => logExpense(x), duration: 5000 });
  } else if (nd) {
    const r = roomSummary();
    if (r && r.done === r.total) toast('¡Plan terminado! Haz las fotos del después', { ico: 'check' });
  }
}

function logExpense(x) {
  M.saveExpense({ amount: x.price, categoryId: 'casa', note: x.title, date: todayKey() });
  const e = get().expenses[get().expenses.length - 1];
  update((s) => { const y = s.room.ideas.find((z) => z.id === x.id); if (y) y.expenseId = e.id; });
  toast('Apuntado en Gastos (Casa)', { ico: 'check' });
}

function removeItem(x) {
  const idx = get().room.ideas.findIndex((y) => y.id === x.id);
  if (idx < 0) return;
  update((s) => s.room.ideas.splice(idx, 1));
  toast(x.type === 'buy' ? 'Compra borrada' : 'Tarea borrada', { action: 'Deshacer', onAction: () => update((s) => s.room.ideas.splice(idx, 0, x)) });
}

/** Ficha de una tarea o compra: se lee de un vistazo y desde aquí se edita. */
function openItemSheet(x) {
  const t = typeOf(x.type);
  const step = get().room.steps.find((s) => s.id === x.stepId);
  const body = [
    h('div', { class: 'item-meta small muted' }, icon(t.icon), h('span', null, [t.label, step ? step.title : null, x.optional ? 'Opcional' : null].filter(Boolean).join(' · '))),
    h('div', { class: 'item-title' }, x.title),
    x.note ? h('p', { class: 'item-note' }, x.note) : null,
    x.type === 'buy' && (x.price || x.store) ? h('div', { class: 'item-price' },
      h('div', null, h('div', { class: 'small muted' }, x.store || 'Precio'), h('div', { class: 'h2 num' }, x.price ? money(x.price) : '—')),
      x.link ? h('a', { class: 'btn btn-secondary item-shop', href: safeUrl(x.link), target: '_blank', rel: 'noopener' }, 'Ver en la tienda', icon('external')) : null) : null,
    x.expenseId ? h('div', { class: 'small muted', style: { marginTop: '10px' } }, 'Ya está apuntado en tus gastos.') : null,
  ];
  const doneLabel = x.done ? (x.type === 'buy' ? 'Marcar como no comprado' : 'Marcar como pendiente') : (x.type === 'buy' ? 'Marcar como comprado' : 'Marcar como hecha');
  const sh = openSheet({ title: '', body, foot: [
    h('button', { class: 'btn btn-primary btn-block', onclick: () => { sh.close(); toggleItem(x); } }, icon('check'), doneLabel),
    h('button', { class: 'btn btn-secondary btn-block', onclick: () => { sh.close(); setTimeout(() => openItemForm(x), 280); } }, 'Editar'),
  ] });
}

const safeUrl = (u) => { const s = /^https?:\/\//i.test(u) ? u : `https://${u}`; try { const x = new URL(s); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; } };

/* ---------------- Formularios ---------------- */
function openItemForm(item, preset = {}) {
  const steps = get().room.steps;
  const st = {
    title: item ? item.title : '', type: item ? item.type : (preset.type || 'order'), note: item ? item.note : '',
    price: item && item.price ? String(item.price).replace('.', ',') : '', link: item ? item.link || '' : '', store: item ? item.store || '' : '',
    optional: item ? !!item.optional : false,
    stepId: item ? item.stepId || null : (preset.stepId !== undefined ? preset.stepId : (currentStepId() || null)),
  };
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: !st.title.trim() }, item ? 'Guardar' : 'Añadir');
  const title = h('input', { class: 'input input-xl', placeholder: st.type === 'buy' ? '¿Qué quieres comprar?' : '¿Qué hay que hacer?', value: st.title, oninput: (e) => { st.title = e.target.value; saveBtn.disabled = !st.title.trim(); } });
  const buyBox = h('div', { hidden: st.type !== 'buy' },
    h('div', { class: 'field-row' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio'), h('input', { class: 'input num', inputmode: 'decimal', placeholder: '0,00 €', value: st.price, oninput: (e) => (st.price = e.target.value) })),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Tienda'), h('input', { class: 'input', placeholder: 'IKEA, Amazon…', value: st.store, oninput: (e) => (st.store = e.target.value) }))),
    h('label', { class: 'field', style: { marginTop: '12px' } }, h('span', { class: 'field-label' }, 'Enlace'), h('input', { class: 'input', type: 'url', inputmode: 'url', autocapitalize: 'off', placeholder: 'tienda.com/…', value: st.link, oninput: (e) => (st.link = e.target.value) })),
    h('div', { class: 'form-group', style: { marginTop: '12px' } }, h('div', { class: 'row' },
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Opcional'), h('div', { class: 'row-sub' }, 'No cuenta en el presupuesto')),
      switchEl(st.optional, (v) => (st.optional = v)))));
  const types = h('div', { class: 'type-pick' }, ...IDEA_TYPES.map((t) => h('button', { class: 'cat', 'aria-pressed': String(st.type === t.id), onclick: (e) => {
    st.type = t.id; haptic(); types.querySelectorAll('.cat').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
    buyBox.hidden = t.id !== 'buy'; title.placeholder = t.id === 'buy' ? '¿Qué quieres comprar?' : '¿Qué hay que hacer?';
  } }, h('span', { class: 'cat-ico' }, icon(t.icon)), h('span', { class: 'cat-name' }, t.label))));
  const stepChips = steps.length ? h('div', { class: 'chips wrap-chips' }, ...[{ id: null, title: 'Sin paso' }, ...steps].map((s) => h('button', { class: 'chip', 'aria-pressed': String(st.stepId === s.id), onclick: (e) => {
    st.stepId = s.id; haptic(); stepChips.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
  } }, s.title))) : null;
  const note = h('textarea', { class: 'textarea', rows: 2, placeholder: 'Detalles: medidas, color, dónde va…', value: st.note, oninput: (e) => (st.note = e.target.value) });
  saveBtn.onclick = () => {
    const price = parseAmount(st.price);
    const isBuy = st.type === 'buy';
    const data = { title: st.title.trim(), type: st.type, note: st.note.trim(), stepId: st.stepId, price: isBuy && price > 0 ? price : 0, link: isBuy ? st.link.trim() : '', store: isBuy ? st.store.trim() : '', optional: isBuy && st.optional };
    update((s) => { if (item) Object.assign(s.room.ideas.find((x) => x.id === item.id) || {}, data); else s.room.ideas.push({ id: uid(), done: false, createdAt: new Date().toISOString(), ...data }); });
    if (data.stepId) expanded.set(data.stepId, true);
    haptic(12); sh.close(); toast(item ? 'Cambios guardados' : isBuy ? 'Compra añadida' : 'Tarea añadida', { ico: 'check' });
  };
  const foot = [saveBtn];
  if (item) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: () => { sh.close(); removeItem(item); } }, 'Borrar'));
  const sh = openSheet({ title: item ? 'Editar' : 'Nueva tarea o compra', body: [
    h('div', { style: { marginBottom: '20px' } }, title),
    h('div', { class: 'field-label' }, 'Tipo'), types, buyBox,
    stepChips ? h('div', { class: 'field-label', style: { marginTop: '16px' } }, 'Paso') : null, stepChips,
    h('label', { class: 'field', style: { marginTop: '8px' } }, h('span', { class: 'field-label' }, 'Detalles'), note)], foot });
  if (!item) setTimeout(() => title.focus(), 420);
}

function currentStepId() {
  const s = get().room.steps.find((x) => counted(stepItems(x.id)).some((y) => !y.done));
  return s ? s.id : null;
}

function openStepForm(step) {
  const st = { title: step ? step.title : '', hint: step ? step.hint || '' : '' };
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: !st.title.trim() }, step ? 'Guardar' : 'Crear paso');
  const title = h('input', { class: 'input input-xl', placeholder: 'Ej.: Ordenar el armario', value: st.title, oninput: (e) => { st.title = e.target.value; saveBtn.disabled = !st.title.trim(); } });
  const hint = h('input', { class: 'input', placeholder: 'Ej.: 1 tarde · 20 €', value: st.hint, oninput: (e) => (st.hint = e.target.value) });
  saveBtn.onclick = () => {
    let id = step && step.id;
    update((s) => { if (step) Object.assign(s.room.steps.find((x) => x.id === step.id), { title: st.title.trim(), hint: st.hint.trim() }); else { id = uid(); s.room.steps.push({ id, title: st.title.trim(), hint: st.hint.trim() }); } });
    expanded.set(id, true); haptic(12); sh.close(); toast(step ? 'Paso guardado' : 'Paso creado', { ico: 'check' });
  };
  const foot = [saveBtn];
  if (step) {
    const idx = get().room.steps.findIndex((x) => x.id === step.id);
    foot.push(h('div', { class: 'step-move' },
      h('button', { class: 'btn btn-secondary', disabled: idx <= 0, onclick: () => { moveStep(step.id, -1); sh.close(); } }, icon('left'), 'Antes'),
      h('button', { class: 'btn btn-secondary', disabled: idx >= get().room.steps.length - 1, onclick: () => { moveStep(step.id, 1); sh.close(); } }, 'Después', icon('right'))));
    foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: async () => {
      const n = stepItems(step.id).length;
      sh.close();
      if (!(await confirmSheet({ title: '¿Borrar este paso?', message: n ? `También se borrarán sus ${n} ${n === 1 ? 'tarea' : 'tareas'}.` : 'No tiene tareas.' }))) return;
      const snap = { steps: [...get().room.steps], ideas: [...get().room.ideas] };
      update((s) => { s.room.steps = s.room.steps.filter((x) => x.id !== step.id); s.room.ideas = s.room.ideas.filter((x) => x.stepId !== step.id); });
      toast('Paso borrado', { action: 'Deshacer', onAction: () => update((s) => { s.room.steps = snap.steps; s.room.ideas = snap.ideas; }) });
    } }, 'Borrar paso'));
  }
  const sh = openSheet({ title: step ? 'Editar paso' : 'Nuevo paso', body: [h('div', { style: { marginBottom: '20px' } }, title), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nota corta (opcional)'), hint)], foot });
  if (!step) setTimeout(() => title.focus(), 420);
}

function moveStep(id, dir) {
  update((s) => { const a = s.room.steps; const i = a.findIndex((x) => x.id === id); const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
  haptic();
}

/* =========================================================
   COMPRAS
   ========================================================= */
function shopping() {
  const buys = items().filter((x) => x.type === 'buy');
  if (!buys.length) return [empty({ art: art('money'), title: 'Nada que comprar todavía', text: 'Apunta lo que quieres para tu habitación con su precio y su enlace. Verás cuánto llevas gastado y cuánto te falta.', action: 'Añadir compra', onAction: () => openItemForm(null, { type: 'buy' }) })];
  const main = buys.filter((x) => !x.optional);
  const total = costOf(main), spent = costOf(main.filter((x) => x.done));
  const extra = buys.filter((x) => x.optional && !x.done).reduce((a, x) => a + (x.price || 0), 0);
  const pending = main.filter((x) => !x.done), opt = buys.filter((x) => x.optional && !x.done), bought = buys.filter((x) => x.done);
  const group = (title, list, end) => list.length ? h('div', { class: 'section' }, sectionTitle(title, end), h('div', { class: 'list' }, ...list.map((x) => itemRow(x, { showStep: true })))) : null;
  return [
    h('div', { class: 'card money-hero' },
      h('div', { class: 'small muted' }, 'Presupuesto de la habitación'),
      h('div', { class: 'big-amount num' }, money(total)),
      h('div', { class: 'budget' },
        h('div', { class: 'budget-track' }, h('div', { class: 'budget-fill', style: { width: `${total ? (spent / total) * 100 : 0}%` } })),
        h('div', { class: 'budget-meta small' }, h('span', { class: 'num' }, `Comprado ${money(spent)}`), h('span', { class: 'muted num' }, `Falta ${money(Math.max(0, total - spent))}`))),
      extra ? h('div', { class: 'small muted', style: { marginTop: '10px' } }, `Y ${money(extra)} en caprichos opcionales`) : null),
    group('Por comprar', pending, h('span', { class: 'num' }, money(costOf(pending)))),
    group('Opcional', opt),
    group('Comprado', bought),
    h('p', { class: 'small faint', style: { margin: '14px 4px 0' } }, 'Los precios son orientativos: confírmalos en la tienda antes de comprar.'),
  ];
}

/* =========================================================
   FOTOS: antes y después
   ========================================================= */
const photoWeekOf = (p) => p.week || weekKey(new Date(p.createdAt));

function photos() {
  const everything = [...get().room.photos].map((p) => ({ stage: 'before', zone: 'general', ...p })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!everything.length) return [empty({ art: art('room'), title: 'El antes y el después', text: 'Haz fotos de tu habitación ahora. Cuando acabes el plan, repítelas desde el mismo sitio y compáralas deslizando. Cada semana se guarda en tu álbum.', action: 'Añadir fotos', onAction: () => openPhotoSheet() })];
  // Arriba solo las fotos de esta semana; las anteriores pasan al álbum
  const current = weekKey();
  const all = everything.filter((p) => photoWeekOf(p) === current);
  const album = albumSection(roomWeeks(everything), { title: 'Álbum por semanas', subtitle: 'Tu habitación semana a semana' });
  const head = h('div', { class: 'week-head' }, h('span', { class: 'week-head-t' }, 'Esta semana'), h('span', { class: 'week-head-d' }, weekRange(current)));
  if (!all.length) return [
    head,
    h('div', { class: 'card tip' }, h('div', { class: 'row-ico' }, icon('camera')),
      h('div', null, h('div', { class: 'h3' }, 'Las fotos de esta semana'), h('p', { class: 'small muted' }, 'Haz una foto de cómo está ahora tu habitación. Cuando la ordenes, haz la del después desde el mismo sitio.'),
        h('button', { class: 'btn btn-primary', style: { marginTop: '12px' }, onclick: () => openPhotoSheet() }, 'Hacer las fotos'))),
    ...album,
  ];
  const before = all.filter((p) => p.stage !== 'after'), after = all.filter((p) => p.stage === 'after');
  const pairs = ZONES.map((z) => ({ z, b: before.find((p) => p.zone === z.id), a: after.find((p) => p.zone === z.id) })).filter((x) => x.b && x.a);
  return [
    head,
    ...pairs.map((x) => compareCard(x.z, x.b, x.a)),
    !after.length ? h('div', { class: 'card tip' }, h('div', { class: 'row-ico' }, icon('sparkle')),
      h('div', null, h('div', { class: 'h3' }, 'Luego, la foto del después'), h('p', { class: 'small muted' }, 'Cuando termines un paso, haz otra foto desde el mismo sitio y márcala como «Después». Aquí podrás comparar las dos deslizando.'))) : null,
    !pairs.length && after.length ? h('div', { class: 'card tip' }, h('div', { class: 'row-ico' }, icon('sparkle')),
      h('div', null, h('div', { class: 'h3' }, 'Elige la zona de cada foto'), h('p', { class: 'small muted' }, 'Para comparar, la foto de antes y la de después tienen que ser de la misma zona (Cama, Escritorio…). Toca una foto y luego el lápiz.'))) : null,
    photoSection('Antes', before, all),
    photoSection('Después', after, all),
    ...album,
    h('p', { class: 'small faint', style: { margin: '14px 4px' } }, `${everything.length} ${everything.length === 1 ? 'foto' : 'fotos'} en total · Cada lunes empieza una semana nueva · Se guardan solo en este teléfono`),
  ];
}

/** Agrupa las fotos por semana y elige la foto que mejor la representa (la general, o la primera). */
function roomWeeks(list) {
  const byWeek = new Map();
  list.forEach((p) => { const w = photoWeekOf(p); if (!byWeek.has(w)) byWeek.set(w, []); byWeek.get(w).push(p); });
  const pick = (ps, stage) => { const s = ps.filter((p) => (p.stage || 'before') === stage).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); return s.find((p) => p.zone === 'general') || s[0] || null; };
  return [...byWeek.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([week, ps]) => {
    let before = pick(ps, 'before'), after = pick(ps, 'after');
    // si hay antes y después de la misma zona, se usa esa pareja para que se puedan comparar
    const z = ZONES.find((zz) => ps.some((p) => p.zone === zz.id && p.stage !== 'after') && ps.some((p) => p.zone === zz.id && p.stage === 'after'));
    if (z) { before = ps.find((p) => p.zone === z.id && p.stage !== 'after'); after = ps.find((p) => p.zone === z.id && p.stage === 'after'); }
    return { week, before, after, meta: `${ps.length} ${ps.length === 1 ? 'foto' : 'fotos'}` };
  });
}

function photoSection(title, list) {
  if (!list.length) return null;
  return h('div', { class: 'section' }, sectionTitle(title, h('span', { class: 'num' }, list.length)),
    h('div', { class: 'photo-grid' }, ...list.map((p, i) => {
      const img = h('img', { alt: p.caption || `Foto: ${zoneOf(p.zone).label}`, loading: 'lazy', decoding: 'async' });
      DB.blobUrl(p.id).then((u) => { if (u) { img.src = u; img.onload = () => img.classList.add('loaded'); } });
      const cap = p.caption || (p.zone !== 'general' ? zoneOf(p.zone).label : '');
      return h('button', { class: `photo ${i === 0 && list.length % 2 === 1 ? 'wide' : ''}`, onclick: () => openViewer(list, i) },
        img, cap ? h('span', { class: 'photo-cap' }, cap) : null);
    })));
}

/** Comparador: arrastra la línea para ver el antes y el después de la misma zona. */
function compareCard(zone, b, a) {
  return h('div', { class: 'cmp-card' }, sectionTitle(zone.label, h('span', { class: 'small muted' }, 'Desliza')), compare(b, a));
}

function openPhotoSheet() {
  // Si ya has avanzado en el plan, lo normal es que la foto sea del después.
  const sum = roomSummary();
  const st = { stage: sum && sum.done > 0 && get().room.photos.length ? 'after' : 'before', zone: 'general' };
  const stageSeg = segmented([{ value: 'before', label: 'Antes' }, { value: 'after', label: 'Después' }], st.stage, (v) => (st.stage = v));
  const zones = zonePicker(st.zone, (v) => (st.zone = v));
  const sh = openSheet({ title: 'Añadir fotos', body: [
    h('p', { class: 'small muted', style: { margin: '-2px 2px 14px' } }, 'Dime de qué son para poder compararlas luego.'),
    stageSeg, h('div', { class: 'field-label' }, 'Zona'), zones], foot: [
    h('button', { class: 'btn btn-primary btn-block', onclick: () => { pendingMeta = { ...st }; picker && picker.click(); sh.close(); } }, icon('camera'), 'Hacer o elegir fotos')] });
}

function zonePicker(value, onChange) {
  const wrap = h('div', { class: 'chips wrap-chips' }, ...ZONES.map((z) => h('button', { class: 'chip', 'aria-pressed': String(value === z.id), onclick: (e) => {
    haptic(); onChange(z.id); wrap.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
  } }, z.label)));
  return wrap;
}

async function addPhotos(files, meta) {
  if (!files.length) return;
  toast(files.length === 1 ? 'Guardando foto…' : `Guardando ${files.length} fotos…`, { duration: 8000 });
  let ok = 0;
  for (const f of files) {
    try {
      const { blob, w, h: hh } = await DB.compressImage(f);
      const id = uid();
      await DB.putBlob(id, blob);
      update((s) => s.room.photos.push({ id, caption: '', stage: meta.stage, zone: meta.zone, week: weekKey(), createdAt: new Date().toISOString(), w, h: hh }), { silent: true });
      ok++;
    } catch (e) { console.error(e); }
  }
  emit(); haptic(12);
  toast(ok ? (ok === 1 ? 'Foto guardada' : `${ok} fotos guardadas`) : 'No se pudo guardar la foto', { ico: ok ? 'check' : null });
}

/** Visor a pantalla completa: desliza para pasar fotos, hacia abajo para cerrar. */
function openViewer(list, index) {
  let i = index;
  const img = h('img', { class: 'viewer-img' });
  const cap = h('div', { class: 'viewer-cap' });
  const counter = h('div', { class: 'viewer-count num' });
  const show = async () => {
    const p = list[i];
    img.classList.remove('loaded');
    img.src = (await DB.blobUrl(p.id)) || '';
    img.onload = () => img.classList.add('loaded');
    fill(cap, h('div', { class: 'h3' }, p.caption || zoneOf(p.zone).label),
      h('div', { class: 'small', style: { opacity: .6 } }, `${p.stage === 'after' ? 'Después' : 'Antes'} · ${dayShortMonth(new Date(p.createdAt))}`));
    counter.textContent = `${i + 1} / ${list.length}`;
  };
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 300); };
  const el = h('div', { class: 'viewer', role: 'dialog', 'aria-label': 'Foto' },
    h('div', { class: 'viewer-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, icon('close')), counter,
      h('div', { style: { display: 'flex' } },
        h('button', { class: 'icon-btn', 'aria-label': 'Editar foto', onclick: () => editPhoto(list[i], show) }, icon('edit')),
        h('button', { class: 'icon-btn', 'aria-label': 'Borrar foto', onclick: async () => {
          if (!(await confirmSheet({ title: '¿Borrar esta foto?', message: 'No se podrá recuperar.' }))) return;
          const p = list[i];
          update((s) => { s.room.photos = s.room.photos.filter((x) => x.id !== p.id); });
          DB.deleteBlob(p.id); DB.forgetUrl(p.id);
          list.splice(i, 1);
          toast('Foto borrada');
          if (!list.length) return close();
          i = Math.min(i, list.length - 1); show();
        } }, icon('trash')))),
    h('div', { class: 'viewer-stage' }, img), cap);
  let x0 = 0, y0 = 0;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchmove', (e) => { const dy = e.touches[0].clientY - y0; if (dy > 0 && Math.abs(dy) > Math.abs(e.touches[0].clientX - x0)) img.style.transform = `translateY(${dy}px) scale(${1 - dy / 2000})`; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    img.style.transform = '';
    if (dy > 120 && Math.abs(dy) > Math.abs(dx)) return close();
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { const n = i + (dx < 0 ? 1 : -1); if (n >= 0 && n < list.length) { i = n; haptic(); show(); } }
  });
  document.getElementById('layer').append(el);
  requestAnimationFrame(() => el.classList.add('open'));
  show();
}

function editPhoto(p, done) {
  const st = { caption: p.caption || '', stage: p.stage || 'before', zone: p.zone || 'general' };
  const input = h('input', { class: 'input', value: st.caption, placeholder: 'Ej.: Desde la puerta', enterkeyhint: 'done', oninput: (e) => (st.caption = e.target.value) });
  const save = () => {
    const data = { caption: st.caption.trim(), stage: st.stage, zone: st.zone };
    update((s) => { const x = s.room.photos.find((y) => y.id === p.id); if (x) Object.assign(x, data); });
    Object.assign(p, data); sh.close(); done(); toast('Foto actualizada', { ico: 'check' });
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
  const sh = openSheet({ title: 'Detalles de la foto', body: [
    segmented([{ value: 'before', label: 'Antes' }, { value: 'after', label: 'Después' }], st.stage, (v) => (st.stage = v)),
    h('div', { class: 'field-label' }, 'Zona'), zonePicker(st.zone, (v) => (st.zone = v)),
    h('label', { class: 'field', style: { marginTop: '8px' } }, h('span', { class: 'field-label' }, 'Descripción (opcional)'), input)],
    foot: [h('button', { class: 'btn btn-primary btn-block', onclick: save }, 'Guardar')] });
}
