// Objetivo automático de cada ejercicio a partir de la última sesión.
// Reglas:
//  - Primera vez: 60 % de lo que movía antes.
//  - Tope de repeticiones en todas las series → sube el incremento mínimo. Si apunto el RIR (las
//    repeticiones que me quedaban), además tiene que llegar al marcado.
//  - La mitad de las series o más por debajo del mínimo → baja un 5 %.
//  - En otro caso, mismo peso y una repetición más.
//
// "weight" es kg en la barra/máquina/mancuerna. En ejercicios con peso corporal es el
// lastre (negativo = ayuda) y los porcentajes se calculan sobre peso corporal + lastre.

const es = (n) => String(n).replace('.', ','); // decimales con coma en los textos

export function roundTo(value, step) {
  const r = Math.round(value / step) * step;
  return Math.round(r * 100) / 100; // evita decimales raros tipo 42.50000001
}

// rx: prescripción de hoy (sets, repsMin, repsMax, rirMin, load, maxLastre)
// last: series de la última sesión [{weight, reps, rir}] o [] si nunca lo hizo
// opts: { previousMax, increment, bodyWeight }
export function computeTarget(rx, last, { previousMax = null, currentMax = null, increment = 2.5, bodyWeight = null } = {}) {
  const isBody = rx.load === 'corporal';
  const noLoad = rx.load === 'sin_carga';
  const bw = bodyWeight ?? 75; // solo hasta que haya una pesada
  const clamp = (w) => (rx.maxLastre != null && w > rx.maxLastre ? rx.maxLastre : w);
  const repsList = (fn) => Array.from({ length: rx.sets }, (_, i) => fn(i));

  // --- Primera vez ---
  if (!last || last.length === 0) {
    if (noLoad) {
      return { kind: 'primera', weight: null, reps: repsList(() => rx.repsMin),
        reason: `Primera vez: empieza con ${rx.repsMin} repeticiones y RIR ${rx.rirMin} o más.` };
    }
    if (currentMax != null) {
      return { kind: 'actual', weight: clamp(currentMax), reps: repsList(() => rx.repsMin),
        reason: 'Es el peso que mueves ahora. Desde aquí empezamos a contar.' };
    }
    if (previousMax == null) {
      return { kind: 'falta_dato', weight: null, reps: repsList(() => rx.repsMin),
        reason: 'Primera vez: dime cuánto movías antes y te calculo el 60 %.' };
    }
    let weight;
    if (isBody) weight = clamp(roundTo(0.6 * (bw + previousMax) - bw, increment));
    else weight = roundTo(0.6 * previousMax, increment);
    return { kind: 'primera', weight, reps: repsList(() => rx.repsMin),
      reason: `Primera vez: 60 % de lo que movías antes (${es(previousMax)} kg${isBody ? ' de lastre' : ''}).` };
  }

  // --- Hay una sesión anterior ---
  const lastWeight = last[0].weight ?? 0;
  const allTop = last.every((s) => s.reps >= rx.repsMax && (s.rir == null || s.rir >= rx.rirMin)), known = last.every((s) => s.rir != null);
  const belowMin = last.filter((s) => s.reps < rx.repsMin).length;
  const halfOrMoreBelow = belowMin >= last.length / 2;

  if (allTop) {
    if (noLoad) {
      return { kind: 'tope', weight: null, reps: repsList(() => rx.repsMax),
        reason: 'Llegaste al tope en todas las series: aumenta el recorrido o la dificultad.' };
    }
    const weight = clamp(roundTo(lastWeight + increment, 0.01));
    if (weight === lastWeight) {
      return { kind: 'mantener', weight, reps: repsList(() => rx.repsMax),
        reason: 'Llegaste al tope, pero estas semanas no toca lastre: mantén y busca la ayuda mínima.' };
    }
    // Las guías recomiendan saltos del 2 al 10 %; con pesos pequeños el mínimo puede pasarse
    const jump = !isBody && lastWeight > 0 ? Math.round((increment / lastWeight) * 100) : 0;
    return { kind: 'subir', weight, reps: repsList(() => rx.repsMin),
      reason: `Llegaste al tope de repeticiones en todas las series${known ? ` con RIR ${rx.rirMin} o más` : ''}: sube ${es(increment)} kg.${jump > 10 ? ` Es un salto del ${jump} %, más de lo recomendado: si hay un peso intermedio, úsalo.` : ''}` };
  }

  if (halfOrMoreBelow) {
    if (noLoad) {
      return { kind: 'bajar', weight: null, reps: repsList(() => rx.repsMin),
        reason: 'La mitad de las series o más por debajo del mínimo: reduce el recorrido y vuelve al mínimo.' };
    }
    let weight;
    if (isBody) weight = roundTo(0.95 * (bw + lastWeight) - bw, increment);
    else weight = roundTo(0.95 * lastWeight, increment);
    if (weight >= lastWeight) weight = roundTo(lastWeight - increment, 0.01);
    if (!isBody && weight < 0) weight = 0;
    weight = clamp(weight);
    return { kind: 'bajar', weight, reps: repsList(() => rx.repsMin),
      reason: 'La mitad de las series o más por debajo del mínimo: baja un 5 %.' };
  }

  // Mismo peso, una repetición más por serie (sin pasar del tope)
  const reps = repsList((i) => {
    const prev = last[Math.min(i, last.length - 1)].reps;
    return Math.min(rx.repsMax, Math.max(rx.repsMin, prev + 1));
  });
  return { kind: 'repetir', weight: noLoad ? null : clamp(lastWeight), reps,
    reason: 'Mismo peso y una repetición más por serie.' };
}

// Fuerza estimada para una repetición (fórmula de Epley, contando las que quedaban en reserva;
// si no se apuntaron, se suponen 2, que es lo que marca el plan). Es una estimación para comparar series distintas, no un peso que probar.
export function e1rm(load, { weight, reps, rir }, bodyWeight = null) {
  if (load === 'sin_carga' || weight == null || !reps) return null;
  const total = load === 'corporal' ? (bodyWeight ?? 75) + weight : weight;
  return total > 0 ? Math.round(total * (1 + (reps + Math.min(rir ?? 2, 5)) / 30) * 10) / 10 : null;
}
