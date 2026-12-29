// Cuándo tocar las calorías según el peso. Solo propone: el cambio lo acepta el usuario.
import { daysBetween } from './dates.js';
import { KCAL_FLOOR } from './nutrition.js';

export const STAGES = { bajar: 'Bajar de peso', mantener: 'Mantenimiento', construir: 'Construir músculo' };
export const STEP = 150, FAST = 0.6, SLOW = 0.25, MAINTENANCE = 450, BUILD = 200;
const es = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const kc = (n) => n.toLocaleString('es-ES', { useGrouping: 'always' });

// weeks: medias semanales YA TERMINADAS (weeklyAverages), de la 1 a la última completa
// lastChange: fecha del último cambio de calorías o de etapa (o null)
export function calorieDecision({ today, week, weeks, kcal, goal, stage = 'bajar', stageSince = null, lastChange = null }) {
  const none = (kind, text) => ({ kind, kcal: null, stage: null, text });
  const last = weeks.at(-1);

  if (stage === 'mantener') {
    const days = stageSince ? daysBetween(stageSince, today) : 0;
    return days >= 14
      ? { kind: 'construir', kcal: kcal + BUILD, stage: 'construir', text: `Llevas 2 semanas de mantenimiento. Toca empezar a construir: +${BUILD} kcal.` }
      : none('en_mantenimiento', `Mantenimiento: ${14 - days === 1 ? 'queda 1 día' : `quedan ${14 - days} días`} para empezar a construir.`);
  }
  if (stage === 'construir') return none('construyendo', 'Estás construyendo músculo. Las calorías se quedan como están.');

  if (goal != null && last?.ok && last.avg <= goal) {
    return { kind: 'objetivo', kcal: kcal + MAINTENANCE, stage: 'mantener', text: `Tu media semanal es ${es(last.avg)} kg: has llegado a tu objetivo de ${es(goal)}. Tocan 2 semanas de mantenimiento, con unas ${MAINTENANCE} kcal más.` };
  }
  if (week < 3) return none('pronto', 'Las dos primeras semanas las calorías no se tocan: hace falta ver cómo responde tu peso.');
  if (lastChange && daysBetween(lastChange, today) < 14) {
    const left = 14 - daysBetween(lastChange, today);
    return none('espera', `Cambiaste las calorías hace poco. Hay que esperar ${left === 1 ? '1 día' : `${left} días`} para ver el efecto.`);
  }
  const [a, b] = [weeks.at(-2), last];
  if (!a?.ok || !b?.ok) {
    const bad = !b?.ok ? b : a;
    return none('faltan_pesadas', `Faltan pesadas para decidir: en la semana ${bad?.week ?? '?'} hay ${bad?.count ?? 0} y hacen falta 3.`);
  }
  const loss = a.avg - b.avg;
  if (loss > FAST + 1e-9) {
    return { kind: 'sube', kcal: kcal + STEP, stage: null, text: `Has bajado ${es(loss)} kg en una semana, más de ${es(FAST)}. Para no perder músculo: +${STEP} kcal.` };
  }
  const before = weeks.at(-3);
  if (loss < SLOW - 1e-9 && before?.ok && before.avg - a.avg < SLOW - 1e-9) {
    if (kcal - STEP < KCAL_FLOOR) {
      return none('suelo', `Llevas 2 semanas bajando menos de ${es(SLOW)} kg, pero no hay que bajar de ${kc(KCAL_FLOOR)} kcal. Consulta a un dietista-nutricionista.`);
    }
    return { kind: 'baja', kcal: kcal - STEP, stage: null, text: `Llevas 2 semanas bajando menos de ${es(SLOW)} kg. Toca ajustar: -${STEP} kcal.` };
  }
  return none('bien', loss < SLOW - 1e-9 ? 'Esta semana has bajado poco. Si la próxima es igual, ajustamos.' : `Has bajado ${es(loss)} kg en la última semana. Las calorías se quedan como están.`);
}
