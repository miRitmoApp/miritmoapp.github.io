// Gastos y suscripciones: en qué se va tu dinero y qué te van a cobrar.
import { h, haptic } from '../core/dom.js';
import { locale, t } from '../core/i18n.js';
import { get, update } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { segmented, empty, art, fab, pageHead, sectionTitle, switchEl } from '../ui/widgets.js';
import { swipeable } from '../ui/swipe.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { todayKey, fromKey, relDay, monthYear, monthName, midText, dayShortMonth, inDays, diffDays, addMonths, key } from '../core/dates.js';
import { money, parseAmount } from '../core/format.js';
import * as M from '../domain/money.js';
import * as Events from '../domain/events.js';
import * as G from '../services/google.js';
import { payCard, announcePayments } from './pay.js';
import { syncPayments, learnMerchant, merchantKey } from '../domain/pay.js';

let tab = 'expenses';
let cursor = new Date(); // mes que se está viendo

export default {
  id: 'money', label: 'Gastos', icon: 'wallet', title: 'Gastos',
  render(ctx) {
    if (ctx.params.tab) { tab = ctx.params.tab; ctx.params.tab = null; }
    // Al entrar, mira si hay pagos nuevos de Apple Pay
    if (ctx.first) syncPayments().then((got) => announcePayments(got, ctx.go));
    ctx.setFab(tab === 'expenses' ? fab('Gasto', () => openExpenseForm()) : fab('Suscripción', () => openSubForm()));
    return h('div', null,
      pageHead({ title: tab === 'expenses' ? 'Gastos' : 'Suscripciones' }),
      segmented([{ value: 'expenses', label: 'Gastos' }, { value: 'subs', label: 'Suscripciones' }], tab, (v) => { tab = v; ctx.rerender(); }),
      h('div', { class: ctx.first ? 'stagger' : 'fade-in' }, tab === 'expenses' ? expenses(ctx) : subs()));
  },
};

/* ---------------- Gastos ---------------- */
function expenses(ctx) {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const list = M.expensesIn(y, m);
  const total = M.sum(list);
  const isThisMonth = y === new Date().getFullYear() && m === new Date().getMonth();
  const prev = M.sum(M.expensesIn(addMonths(cursor, -1).getFullYear(), addMonths(cursor, -1).getMonth()));
  const budget = get().budget || 0;

  const head = h('div', { class: 'month-switch' },
    h('button', { class: 'icon-btn', 'aria-label': 'Mes anterior', onclick: () => { cursor = addMonths(cursor, -1); haptic(); ctx.rerender(); } }, icon('left')),
    h('div', { class: 'month-label' }, monthYear(cursor)),
    h('button', { class: 'icon-btn', 'aria-label': 'Mes siguiente', disabled: isThisMonth, style: { opacity: isThisMonth ? .25 : 1 }, onclick: () => { if (isThisMonth) return; cursor = addMonths(cursor, 1); haptic(); ctx.rerender(); } }, icon('right')));

  const summary = h('div', { class: 'card money-hero' },
    h('div', { class: 'small muted' }, isThisMonth ? 'Gastado este mes' : `Gastado en ${midText(monthName(cursor))}`),
    h('div', { class: 'big-amount num' }, money(total)),
    prev > 0 ? h('div', { class: 'small muted' }, compareLine(total, prev, isThisMonth)) : null,
    budget > 0 ? budgetBar(total, budget, isThisMonth) : h('button', { class: 'link-btn', style: { marginTop: '6px', marginLeft: '-4px' }, onclick: () => openBudget() }, icon('plus'), 'Poner presupuesto mensual'),
    list.length ? breakdown(list, total) : null);

  const pay = isThisMonth ? payCard() : null;
  if (!list.length) return [head, summary, pay, empty({ art: art('money'), title: isThisMonth ? 'Sin gastos este mes' : 'Sin gastos ese mes', text: 'Apunta cada gasto en dos toques y verás a dónde va tu dinero.', action: isThisMonth ? 'Apuntar gasto' : null, onAction: () => openExpenseForm() })];

  const byDay = new Map();
  list.forEach((e) => { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); });
  return [head, summary, pay, ...[...byDay.entries()].map(([d, es]) => h('div', { class: 'section' },
    sectionTitle(relDay(fromKey(d), { withDate: true }), h('span', { class: 'num' }, money(M.sum(es)))),
    h('div', { class: 'list' }, ...es.map((e) => {
      const c = M.category(e.categoryId);
      const row = h('div', { class: 'row tappable', onclick: () => !row.dataset.swiped && openExpenseForm(e) },
        h('div', { class: 'row-ico' }, icon(c.icon)),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, e.note || c.name), e.note || e.source ? h('div', { class: 'row-sub' }, h('span', null, c.name), e.source === 'applepay' ? h('span', { class: 'pay-tag' }, 'Apple Pay') : null) : null),
        h('div', { class: 'row-amt num' }, money(e.amount)));
      return swipeable(row, () => { const undo = M.removeExpense(e.id); toast('Gasto borrado', { action: 'Deshacer', onAction: undo }); });
    }))))];
}

function compareLine(total, prev, isThisMonth) {
  const diff = total - prev;
  if (Math.abs(diff) < 0.01) return 'Igual que el mes anterior';
  const pct = Math.round((Math.abs(diff) / prev) * 100);
  return `${money(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} que el mes anterior${isThisMonth ? ' (por ahora)' : ''} · ${diff > 0 ? '+' : '−'}${pct}%`;
}

function budgetBar(total, budget, isThisMonth) {
  const p = Math.min(1, total / budget);
  const left = budget - total;
  return h('button', { class: 'budget', onclick: () => openBudget() },
    h('div', { class: 'budget-track' }, h('div', { class: `budget-fill ${total > budget ? 'over' : ''}`, style: { width: `${p * 100}%` } })),
    h('div', { class: 'budget-meta small' },
      h('span', { class: 'muted' }, `Presupuesto ${money(budget, { round: true })}`),
      h('span', { class: left < 0 ? 'over-text' : 'muted' }, left >= 0 ? `Quedan ${money(left)}` : `Te pasas ${money(-left)}`)));
}

function breakdown(list, total) {
  const cats = M.byCategory(list);
  const shades = ['var(--ink)', 'color-mix(in srgb, var(--ink) 62%, transparent)', 'color-mix(in srgb, var(--ink) 38%, transparent)', 'color-mix(in srgb, var(--ink) 22%, transparent)', 'color-mix(in srgb, var(--ink) 12%, transparent)'];
  const top = cats.slice(0, 4); const rest = cats.slice(4).reduce((a, x) => a + x.total, 0);
  const items = rest > 0 ? [...top, { cat: { name: 'Resto', icon: 'dots' }, total: rest }] : top;
  return h('div', { class: 'breakdown' },
    h('div', { class: 'stack' }, ...items.map((x, i) => h('div', { style: { flex: `${x.total} 0 0`, background: shades[i] } }))),
    h('div', { class: 'legend' }, ...items.map((x, i) => h('div', { class: 'legend-item' },
      h('i', { style: { background: shades[i] } }),
      h('span', { class: 'legend-name' }, x.cat.name),
      h('span', { class: 'legend-val num' }, `${Math.round((x.total / total) * 100)}%`)))));
}

function openBudget() {
  const input = h('input', { class: 'input input-amount', inputmode: 'decimal', placeholder: '0', value: get().budget ? String(get().budget).replace('.', ',') : '' });
  const s = openSheet({
    title: 'Presupuesto mensual',
    body: [h('p', { class: 'muted caption', style: { marginBottom: '8px' } }, 'Te avisaré con la barra cuando te acerques al límite. Déjalo vacío para quitarlo.'), h('div', { class: 'amount-wrap' }, input, h('span', { class: 'amount-cur' }, '€'))],
    foot: [h('button', { class: 'btn btn-primary btn-block', onclick: () => { const v = parseAmount(input.value); update((st) => (st.budget = isNaN(v) ? 0 : v)); s.close(); toast(isNaN(v) || !v ? 'Presupuesto quitado' : 'Presupuesto guardado', { ico: 'check' }); } }, 'Guardar')],
  });
  setTimeout(() => input.focus(), 420);
}

/** Apuntar o editar un gasto. draft: valores de partida de uno que aún no existe (lo que ha entendido Rit); onSave(datos): qué hacer con él. */
export function openExpenseForm(exp, { draft, onSave } = {}) {
  const cats = get().categories, from = exp || draft;
  const st = { amount: from ? String(from.amount).replace('.', ',') : '', categoryId: from ? from.categoryId : (cats[0] && cats[0].id), note: from ? from.note : '', date: from ? from.date : todayKey() };
  const amount = h('input', { class: 'input input-amount num', inputmode: 'decimal', placeholder: '0,00', value: st.amount, oninput: (e) => { e.target.value = e.target.value.replace(/[^\d.,]/g, ''); st.amount = e.target.value; saveBtn.disabled = !(parseAmount(st.amount) > 0); } });
  const grid = h('div', { class: 'cat-grid' }, ...cats.map((c) => h('button', { class: 'cat', 'aria-pressed': String(c.id === st.categoryId), onclick: (e) => {
    st.categoryId = c.id; haptic(); grid.querySelectorAll('.cat').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
  } }, h('span', { class: 'cat-ico' }, icon(c.icon)), h('span', { class: 'cat-name' }, c.name))));
  const note = h('input', { class: 'input', placeholder: 'Ej.: Cena', value: st.note, oninput: (e) => (st.note = e.target.value), enterkeyhint: 'done' });
  const date = h('input', { class: 'input', type: 'date', value: st.date, max: todayKey(), onchange: (e) => (st.date = e.target.value || st.date) });
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: !(parseAmount(st.amount) > 0), onclick: () => {
    const v = parseAmount(st.amount); if (!(v > 0)) return;
    if (onSave) { onSave({ amount: v, categoryId: st.categoryId, note: st.note.trim(), date: st.date }); s.close(); return; }
    const recat = exp && exp.source === 'applepay' && exp.categoryId !== st.categoryId;
    M.saveExpense({ ...(exp ? { id: exp.id } : {}), amount: v, categoryId: st.categoryId, note: st.note.trim(), date: st.date, ...(recat ? { catByHand: true } : {}) });
    haptic(12); s.close();
    // Pago de Apple Pay al que le cambias la categoría: Ritmo aprende el comercio para los próximos pagos
    const learn = recat && merchantKey(exp.note) && merchantKey(exp.note) !== 'apple pay';
    if (learn) { learnMerchant(exp.note, st.categoryId); toast(`Aprendido: lo de ${exp.note} irá a ${M.category(st.categoryId).name}`, { ico: 'sparkle', duration: 4200 }); }
    else toast(exp ? 'Gasto actualizado' : `${money(v)} apuntados`, { ico: 'check' });
  } }, exp ? 'Guardar' : 'Apuntar gasto');
  const foot = [saveBtn];
  if (exp) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: () => { s.close(); const undo = M.removeExpense(exp.id); toast('Gasto borrado', { action: 'Deshacer', onAction: undo }); } }, 'Borrar gasto'));
  const s = openSheet({
    title: exp ? 'Editar gasto' : 'Nuevo gasto',
    body: [h('div', { class: 'amount-wrap' }, amount, h('span', { class: 'amount-cur' }, '€')), h('div', { class: 'field-label' }, 'Categoría'), grid,
      h('div', { class: 'field-row', style: { marginTop: '16px' } }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Concepto'), note), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Fecha'), date))],
    foot,
  });
  if (!from) setTimeout(() => amount.focus(), 420);
}

/* ---------------- Suscripciones ---------------- */
function subs() {
  const list = get().subs.map((s) => ({ s, date: M.nextCharge(s) })).sort((a, b) => a.date - b.date);
  if (!list.length) return [empty({ art: art('subs'), title: 'Sin suscripciones', text: 'Añade Netflix, Spotify, el gimnasio… Verás cuánto pagas al mes y te avisaré antes de cada cobro.', action: 'Añadir suscripción', onAction: () => openSubForm() })];
  const monthly = M.subsMonthlyTotal(), yearly = M.subsYearlyTotal();
  const next = list[0];
  const nd = diffDays(new Date(), next.date);
  return [
    h('div', { class: 'card money-hero' },
      h('div', { class: 'small muted' }, 'Pagas al mes'),
      h('div', { class: 'big-amount num' }, money(monthly)),
      h('div', { class: 'hero-stats' },
        h('div', null, h('div', { class: 'small muted' }, 'Al año'), h('div', { class: 'h3 num' }, money(yearly, { round: true }))),
        h('div', null, h('div', { class: 'small muted' }, 'Suscripciones'), h('div', { class: 'h3 num' }, list.length)),
        h('div', null, h('div', { class: 'small muted' }, 'Próximo cobro'), h('div', { class: 'h3' }, nd === 0 ? 'Hoy' : nd === 1 ? 'Mañana' : dayShortMonth(next.date))))),
    h('div', { class: 'section' }, sectionTitle('Por fecha de cobro'),
      h('div', { class: 'list' }, ...list.map(({ s, date }) => {
        const n = diffDays(new Date(), date);
        const soon = n <= M.remindDays();
        const row = h('div', { class: 'row tappable', onclick: () => !row.dataset.swiped && openSubForm(s) },
          h('div', { class: `sub-date ${soon ? 'soon' : ''}` }, h('span', null, date.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')), h('b', { class: 'num' }, date.getDate())),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, s.name), h('div', { class: 'row-sub' }, soon ? icon('bell') : null, h('span', null, `${s.cycle === 'yearly' ? 'Anual' : 'Mensual'} · ${inDays(n)}`))),
          h('div', { class: 'row-amt num' }, money(s.price)));
        return swipeable(row, () => deleteSub(s));
      }))),
    h('p', { class: 'small faint', style: { margin: '12px 4px' } }, `Te aviso ${M.remindDays() === 1 ? 'un día' : `${M.remindDays()} días`} antes de cada cobro. Puedes cambiarlo en Ajustes.`),
  ];
}

async function deleteSub(s) {
  const { snap, undo } = M.removeSub(s.id);
  let restored = false;
  toast('Suscripción borrada', { action: 'Deshacer', onAction: () => { restored = true; undo(); } });
  // Borra también el recordatorio en Google cuando ya no se puede deshacer
  if (snap.gEventId && Events.googleOn()) setTimeout(() => { if (!restored) G.deleteEvent(snap.gEventId).catch(() => {}); }, 5000);
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function openSubForm(sub) {
  const st = { name: sub ? sub.name : '', price: sub ? String(sub.price).replace('.', ',') : '', cycle: sub ? sub.cycle : 'monthly', day: sub ? sub.day : new Date().getDate(), month: sub ? sub.month : new Date().getMonth(), note: sub ? sub.note : '', toCal: get().settings.subsToCalendar };
  const valid = () => st.name.trim() && parseAmount(st.price) > 0 && st.day >= 1 && st.day <= 31;
  const check = () => (saveBtn.disabled = !valid());
  const name = h('input', { class: 'input input-xl', placeholder: 'Nombre (Netflix, Spotify…)', value: st.name, oninput: (e) => { st.name = e.target.value; check(); } });
  const price = h('input', { class: 'input num', inputmode: 'decimal', placeholder: '0,00 €', value: st.price, oninput: (e) => { st.price = e.target.value; check(); } });
  const day = h('input', { class: 'input num', inputmode: 'numeric', type: 'number', min: 1, max: 31, value: st.day, oninput: (e) => { st.day = parseInt(e.target.value, 10) || 0; check(); } });
  const monthSel = h('select', { class: 'select', onchange: (e) => (st.month = +e.target.value) }, ...MONTHS.map((m, i) => h('option', { value: i, selected: i === st.month }, m.charAt(0).toUpperCase() + m.slice(1))));
  const monthField = h('label', { class: 'field', hidden: st.cycle !== 'yearly' }, h('span', { class: 'field-label' }, 'Mes del cobro'), monthSel);
  const cycle = segmented([{ value: 'monthly', label: 'Mensual' }, { value: 'yearly', label: 'Anual' }], st.cycle, (v) => { st.cycle = v; monthField.hidden = v !== 'yearly'; });
  const note = h('input', { class: 'input', placeholder: 'Nota (opcional): cuenta, tarjeta…', value: st.note, oninput: (e) => (st.note = e.target.value) });
  const calRow = Events.googleOn() ? h('div', { class: 'form-group' }, h('div', { class: 'row' },
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Aviso en Google Calendar'), h('div', { class: 'row-sub' }, 'Te llegará una notificación antes del cobro')),
    switchEl(st.toCal, (v) => (st.toCal = v)))) : null;

  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: !valid(), onclick: () => save() }, sub ? 'Guardar' : 'Añadir suscripción');
  const foot = [saveBtn];
  if (sub) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: async () => {
    if (!(await confirmSheet({ title: `¿Borrar ${sub.name}?`, message: sub.gEventId ? 'También quitaré su aviso de Google Calendar.' : '' }))) return;
    s.close(); deleteSub(sub);
  } }, 'Borrar suscripción'));

  const s = openSheet({
    title: sub ? 'Editar suscripción' : 'Nueva suscripción',
    body: [h('div', { style: { marginBottom: '20px' } }, name), cycle,
      h('div', { class: 'field-row' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio'), price), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Día de cobro'), day)),
      monthField, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nota'), note), calRow],
    foot,
  });
  if (!sub) setTimeout(() => name.focus(), 420);

  async function save() {
    if (!valid()) return;
    const data = { ...(sub ? { id: sub.id } : {}), name: st.name.trim(), price: parseAmount(st.price), cycle: st.cycle, day: st.day, month: st.month, note: st.note.trim() };
    const saved = M.saveSub(data);
    haptic(12); s.close();
    toast(sub ? 'Suscripción actualizada' : `${saved.name} añadida`, { ico: 'check' });
    if (Events.googleOn()) syncSubToCalendar(saved, st.toCal);
  }
}

/** Crea o actualiza el evento repetido "Cobro: X" con su aviso en Google Calendar. */
export async function syncSubToCalendar(sub, enabled = true) {
  try {
    if (!enabled) { if (sub.gEventId) { await G.deleteEvent(sub.gEventId); update((s) => (s.subs.find((x) => x.id === sub.id).gEventId = null), { silent: true }); } return; }
    const start = M.nextCharge(sub);
    const rr = sub.cycle === 'yearly' ? 'RRULE:FREQ=YEARLY' : `RRULE:FREQ=MONTHLY;BYMONTHDAY=${sub.day >= 31 ? -1 : sub.day}`;
    const ev = { title: t(`Cobro: ${sub.name} (${money(sub.price)})`), allDay: true, start, end: new Date(start.getTime() + 86400000), rrule: rr, note: t('Creado por Ritmo'), reminderMinutes: Math.max(0, M.remindDays() * 1440 - 540) };
    const res = sub.gEventId ? await G.updateEvent(sub.gEventId, ev, { interactive: true }) : await G.createEvent(ev, { interactive: true });
    update((s) => { const x = s.subs.find((y) => y.id === sub.id); if (x) x.gEventId = res.id; }, { silent: true });
  } catch (e) { toast(`Aviso en Google no creado: ${e.message}`); }
}
