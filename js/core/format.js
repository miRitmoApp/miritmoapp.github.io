import { lang, locale } from './i18n.js';

const ES = lang() === 'es';
const eur = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eurRound = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/** 1234.5 → "1234,50 €" (Intl en español no agrupa miles de 4 cifras; forzamos el punto para que se lea mejor) */
export function money(n, { round = false } = {}) {
  const s = (round && Math.abs(n) >= 100 ? eurRound : eur).format(n || 0);
  if (!ES) return s;
  return s.replace(/^(-?)(\d{4,})/, (_, sign, int) => sign + int.replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
}

const pct = new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 });
/** 0.82 → «82 %» */
export const percent = (x) => pct.format(x || 0);

/** Lee importes escritos a mano: "12,5", "12.50", "1.200,00" */
export function parseAmount(str) {
  if (typeof str === 'number') return str;
  let s = String(str || '').trim().replace(/[€\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Math.round(parseFloat(s) * 100) / 100;
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
