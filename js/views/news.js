// «Novedades»: al actualizar, Inicio enseña una tarjeta con lo nuevo. En Ajustes está el historial.
import { h, haptic } from '../core/dom.js';
import { get, update } from '../core/store.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { CHANGELOG } from '../data/changelog.js';

const latest = CHANGELOG[0];
const markSeen = (silent = true) => update((s) => { s.settings.seenVersion = latest.version; }, { silent });

/** Quien instala Ritmo por primera vez no necesita «novedades»: se da por vista. */
export function initNews(isNewUser) { if (isNewUser && !get().settings.seenVersion) markSeen(); }

export function newsCard(ctx) {
  if ([latest.version, ...(latest.before || [])].includes(get().settings.seenVersion)) return null; // before: la misma, sin los últimos arreglos
  return h('div', { class: 'card news-card' },
    h('button', { class: 'news-main tappable', onclick: () => { haptic(); openNews(); } },
      h('div', { class: 'news-badge' }, 'Nuevo'),
      h('div', { class: 'row-main' },
        h('div', { class: 'news-title' }, `Ritmo ${latest.version.replace(/\.0$/, '')}: ${latest.title}`),
        h('div', { class: 'news-emojis', 'aria-hidden': 'true' }, latest.items.map((x) => x.emoji).join(' ')))),
    h('button', { class: 'news-x', 'aria-label': 'Quitar novedades', onclick: () => { haptic(); markSeen(false); } }, icon('close')));
}

/** Lo nuevo de una versión (por defecto, la última). Con all: true, el historial entero. */
export function openNews({ all = false } = {}) {
  const list = all ? CHANGELOG : [latest];
  const block = (v, i) => h('section', { class: 'news-block' },
    all ? h('div', { class: 'news-ver' }, h('span', { class: 'num' }, `Versión ${v.version}`), i === 0 ? h('span', { class: 'badge ink' }, 'Actual') : null) : null,
    all ? h('div', { class: 'h3', style: { margin: '2px 4px 10px' } }, v.title) : null,
    h('div', { class: 'news-items' }, ...v.items.map((x) => h('div', { class: 'news-item' },
      h('div', { class: 'news-emoji', 'aria-hidden': 'true' }, x.emoji),
      h('div', null, h('div', { class: 'news-item-t' }, x.title), h('div', { class: 'news-item-s' }, x.text))))));
  const sh = openSheet({
    title: all ? 'Novedades' : '',
    body: [all ? null : h('div', { class: 'news-hero' }, h('div', { class: 'eyebrow' }, `Novedades · versión ${latest.version}`), h('div', { class: 'h2' }, latest.title)), ...list.map(block)],
    foot: all ? null : [h('button', { class: 'btn btn-primary btn-block', onclick: () => sh.close() }, '¡Genial!')],
    onClose: () => { if (!all) setTimeout(() => markSeen(false), 300); },
  });
}
