// Resumen de la habitación para Inicio (ligero: así Inicio no tiene que cargar la sección entera).
import { get } from '../core/store.js';

const counted = (list) => list.filter((x) => !(x.type === 'buy' && x.optional));

/** Progreso del plan y lo siguiente que toca. */
export function roomSummary() {
  const r = get().room;
  if (!r.steps.length) return null;
  const all = counted(r.steps.flatMap((s) => r.ideas.filter((x) => x.stepId === s.id)));
  if (!all.length) return null;
  const done = all.filter((x) => x.done).length;
  const next = all.find((x) => !x.done);
  return { done, total: all.length, next };
}
