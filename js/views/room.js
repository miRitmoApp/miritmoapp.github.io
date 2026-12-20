// Mi habitación: fotos del espacio e ideas para mejorarlo (decoración, orden y compras).
import { h, haptic, uid, fill } from '../core/dom.js';
import { get, update, emit } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { segmented, empty, art, fab, pageHead, sectionTitle } from '../ui/widgets.js';
import { swipeable } from '../ui/swipe.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { money, parseAmount } from '../core/format.js';
import { dayShortMonth } from '../core/dates.js';
import * as DB from '../core/db.js';

let tab = 'photos';
let filter = 'all';
export const IDEA_TYPES = [
  { id: 'deco', label: 'Decoración', icon: 'palette' },
  { id: 'order', label: 'Orden', icon: 'broom' },
  { id: 'buy', label: 'Compras', icon: 'cart' },
];
const typeOf = (id) => IDEA_TYPES.find((t) => t.id === id) || IDEA_TYPES[0];

export default {
  id: 'room', label: 'Habitación', icon: 'room', title: 'Mi habitación',
  render(ctx) {
    const picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => addPhotos([...e.target.files]) });
    ctx.setFab(tab === 'photos' ? [picker, fab('Foto', () => picker.click(), 'camera')] : fab('Idea', () => openIdeaForm()));
    return h('div', null,
      pageHead({ title: 'Mi habitación' }),
      segmented([{ value: 'photos', label: 'Fotos' }, { value: 'ideas', label: 'Ideas' }], tab, (v) => { tab = v; ctx.rerender(); }),
      h('div', { class: ctx.first ? 'stagger' : 'fade-in' }, tab === 'photos' ? photos(picker) : ideas()));
  },
};

/* ---------------- Fotos ---------------- */
function photos(picker) {
  const list = [...get().room.photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!list.length) return [empty({ art: art('room'), title: 'Tu habitación, en fotos', text: 'Haz fotos desde varios ángulos. Te servirán para comparar el antes y el después y para pedirme ideas.', action: 'Añadir fotos', onAction: () => picker.click() })];
  return [
    h('div', { class: 'photo-grid' }, ...list.map((p, i) => {
      const img = h('img', { alt: p.caption || 'Foto de la habitación', loading: 'lazy', decoding: 'async' });
      DB.blobUrl(p.id).then((u) => { if (u) { img.src = u; img.onload = () => img.classList.add('loaded'); } });
      return h('button', { class: `photo ${i === 0 ? 'wide' : ''}`, onclick: () => openViewer(list, i) },
        img, p.caption ? h('span', { class: 'photo-cap' }, p.caption) : null);
    })),
    h('p', { class: 'small faint', style: { margin: '14px 4px' } }, `${list.length} ${list.length === 1 ? 'foto' : 'fotos'} · Se guardan solo en este iPhone`),
  ];
}

async function addPhotos(files) {
  if (!files.length) return;
  toast(files.length === 1 ? 'Guardando foto…' : `Guardando ${files.length} fotos…`, { duration: 8000 });
  let ok = 0;
  for (const f of files) {
    try {
      const { blob, w, h: hh } = await DB.compressImage(f);
      const id = uid();
      await DB.putBlob(id, blob);
      update((s) => s.room.photos.push({ id, caption: '', createdAt: new Date().toISOString(), w, h: hh }), { silent: true });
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
    fill(cap, h('div', { class: 'h3' }, p.caption || 'Sin descripción'), h('div', { class: 'small', style: { opacity: .6 } }, dayShortMonth(new Date(p.createdAt))));
    counter.textContent = `${i + 1} / ${list.length}`;
  };
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 300); };
  const el = h('div', { class: 'viewer', role: 'dialog', 'aria-label': 'Foto' },
    h('div', { class: 'viewer-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, icon('close')), counter,
      h('div', { style: { display: 'flex' } },
        h('button', { class: 'icon-btn', 'aria-label': 'Editar descripción', onclick: () => editCaption(list[i], show) }, icon('edit')),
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

function editCaption(p, done) {
  const input = h('input', { class: 'input', value: p.caption || '', placeholder: 'Ej.: Escritorio, lado de la ventana…', enterkeyhint: 'done' });
  const save = () => { const v = input.value.trim(); update((s) => { const x = s.room.photos.find((y) => y.id === p.id); if (x) x.caption = v; }); p.caption = v; s.close(); done(); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  const s = openSheet({ title: 'Descripción', body: input, foot: [h('button', { class: 'btn btn-primary btn-block', onclick: save }, 'Guardar')] });
  setTimeout(() => input.focus(), 420);
}

/* ---------------- Ideas ---------------- */
function ideas() {
  const all = get().room.ideas;
  if (!all.length) return [empty({ art: art('ideas'), title: 'Apunta tus ideas', text: 'Un cuadro, una lámpara, reorganizar el armario… Todo lo que quieras mejorar, en una lista.', action: 'Añadir idea', onAction: () => openIdeaForm() })];
  const list = all.filter((x) => filter === 'all' || x.type === filter).sort((a, b) => (a.done - b.done) || b.createdAt.localeCompare(a.createdAt));
  const pendingBuy = all.filter((x) => x.type === 'buy' && !x.done && x.price);
  const count = (id) => all.filter((x) => (id === 'all' || x.type === id) && !x.done).length;
  return [
    h('div', { class: 'chips' }, ...[{ id: 'all', label: 'Todas', icon: null }, ...IDEA_TYPES].map((t) => h('button', { class: 'chip', 'aria-pressed': String(filter === t.id), onclick: () => { filter = t.id; haptic(); emit(); } },
      t.icon ? icon(t.icon) : null, t.label, count(t.id) ? h('span', { class: 'chip-count num' }, count(t.id)) : null))),
    pendingBuy.length && (filter === 'all' || filter === 'buy') ? h('div', { class: 'card buy-total' },
      h('div', null, h('div', { class: 'small muted' }, 'Compras pendientes'), h('div', { class: 'h2 num' }, money(pendingBuy.reduce((a, x) => a + x.price, 0)))),
      h('div', { class: 'small muted' }, `${pendingBuy.length} ${pendingBuy.length === 1 ? 'cosa' : 'cosas'}`)) : null,
    list.length ? h('div', { class: 'list', style: { marginTop: '12px' } }, ...list.map(ideaRow)) : empty({ title: 'Nada por aquí', text: 'No hay ideas en esta categoría.', compact: true }),
  ];
}

function ideaRow(x) {
  const t = typeOf(x.type);
  const check = h('button', { class: 'check-hit', 'aria-label': x.done ? 'Marcar como pendiente' : 'Marcar como hecha', onclick: (e) => {
    e.stopPropagation(); const nd = !row.classList.contains('is-done'); row.classList.toggle('is-done', nd); haptic(10);
    update((s) => { const y = s.room.ideas.find((z) => z.id === x.id); y.done = nd; }, { silent: true });
    clearTimeout(row._t); row._t = setTimeout(emit, 650);
  } }, h('span', { class: 'check' }, (() => { const s = icon('check'); s.setAttribute('stroke-width', '2.6'); return s; })()));
  const row = h('div', { class: `row tappable ${x.done ? 'is-done' : ''}`, onclick: () => !row.dataset.swiped && openIdeaForm(x) },
    check,
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title task-title' }, h('span', null, x.title), h('span', { class: 'strike' })),
      h('div', { class: 'row-sub' }, icon(t.icon), h('span', null, [t.label, x.note].filter(Boolean).join(' · ')))),
    h('div', { class: 'row-end' },
      x.price ? h('span', { class: 'num' }, money(x.price)) : null,
      x.link ? h('a', { class: 'icon-btn', href: safeUrl(x.link), target: '_blank', rel: 'noopener', 'aria-label': 'Abrir enlace', onclick: (e) => e.stopPropagation(), style: { marginRight: '-10px' } }, icon('external')) : null));
  return swipeable(row, () => {
    const idx = get().room.ideas.findIndex((y) => y.id === x.id);
    update((s) => s.room.ideas.splice(idx, 1));
    toast('Idea borrada', { action: 'Deshacer', onAction: () => update((s) => s.room.ideas.splice(idx, 0, x)) });
  });
}

const safeUrl = (u) => { const s = /^https?:\/\//i.test(u) ? u : `https://${u}`; try { const x = new URL(s); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; } };

function openIdeaForm(idea) {
  const st = { title: idea ? idea.title : '', type: idea ? idea.type : (filter !== 'all' ? filter : 'deco'), note: idea ? idea.note : '', price: idea && idea.price ? String(idea.price).replace('.', ',') : '', link: idea ? idea.link : '' };
  const title = h('input', { class: 'input input-xl', placeholder: '¿Qué idea tienes?', value: st.title, oninput: (e) => { st.title = e.target.value; saveBtn.disabled = !st.title.trim(); } });
  const priceField = h('div', { class: 'field-row', hidden: st.type !== 'buy' },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio aprox.'), h('input', { class: 'input num', inputmode: 'decimal', placeholder: '0,00 €', value: st.price, oninput: (e) => (st.price = e.target.value) })),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Enlace'), h('input', { class: 'input', type: 'url', inputmode: 'url', placeholder: 'tienda.com/…', value: st.link, oninput: (e) => (st.link = e.target.value) })));
  const types = h('div', { class: 'type-pick' }, ...IDEA_TYPES.map((t) => h('button', { class: 'cat', 'aria-pressed': String(st.type === t.id), onclick: (e) => {
    st.type = t.id; haptic(); types.querySelectorAll('.cat').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); priceField.hidden = t.id !== 'buy';
  } }, h('span', { class: 'cat-ico' }, icon(t.icon)), h('span', { class: 'cat-name' }, t.label))));
  const note = h('textarea', { class: 'textarea', rows: 2, placeholder: 'Detalles (opcional): medidas, color, dónde va…', value: st.note, oninput: (e) => (st.note = e.target.value) });
  const saveBtn = h('button', { class: 'btn btn-primary btn-block', disabled: !st.title.trim(), onclick: () => {
    const price = parseAmount(st.price);
    const data = { title: st.title.trim(), type: st.type, note: st.note.trim(), price: st.type === 'buy' && price > 0 ? price : 0, link: st.type === 'buy' ? st.link.trim() : '' };
    update((s) => { if (idea) Object.assign(s.room.ideas.find((x) => x.id === idea.id), data); else s.room.ideas.push({ id: uid(), done: false, createdAt: new Date().toISOString(), ...data }); });
    haptic(12); sh.close(); toast(idea ? 'Idea actualizada' : 'Idea guardada', { ico: 'check' });
  } }, idea ? 'Guardar' : 'Añadir idea');
  const foot = [saveBtn];
  if (idea) foot.push(h('button', { class: 'btn btn-block btn-ghost', style: { color: 'var(--danger)' }, onclick: () => {
    const idx = get().room.ideas.findIndex((y) => y.id === idea.id);
    update((s) => s.room.ideas.splice(idx, 1)); sh.close();
    toast('Idea borrada', { action: 'Deshacer', onAction: () => update((s) => s.room.ideas.splice(idx, 0, idea)) });
  } }, 'Borrar idea'));
  const sh = openSheet({ title: idea ? 'Editar idea' : 'Nueva idea', body: [h('div', { style: { marginBottom: '20px' } }, title), h('div', { class: 'field-label' }, 'Tipo'), types, priceField, h('label', { class: 'field', style: { marginTop: '12px' } }, h('span', { class: 'field-label' }, 'Detalles'), note)], foot });
  if (!idea) setTimeout(() => title.focus(), 420);
}
