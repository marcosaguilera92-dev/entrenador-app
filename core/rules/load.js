// Carga y sensaciones. La carga de una sesión son sus minutos por el esfuerzo que sentiste
// (1-10): sirve igual para gimnasio, fútbol o boxeo (ver evidence.js, "esfuerzo").
export const KINDS = { gimnasio: 'Gimnasio', futbol: 'Fútbol', partido: 'Partido', boxeo: 'Boxeo', cinta: 'Cinta', movilidad: 'Movilidad', otro: 'Otro' };
export const sessionLoad = (a) => (a.rpe ? a.minutes * a.rpe : 0);

// Qué hacer hoy según cómo me siento. Los límites son de sentido común, no de un estudio.
export function readiness(log, weekLoad, usualLoad) {
  if (log?.unwell) return { level: 'para', reasons: ['Has marcado dolor o agotamiento'] };
  const reasons = [];
  if (log?.sleep_h != null && log.sleep_h < 6) reasons.push(`Has dormido ${String(log.sleep_h).replace('.', ',')} horas`);
  if (log?.energy != null && log.energy <= 2) reasons.push('Tienes poca energía');
  if (log?.soreness != null && log.soreness >= 4) reasons.push('Tienes muchas agujetas');
  const jump = usualLoad > 0 && weekLoad > usualLoad * 1.5;
  if (jump) reasons.push('Esta semana llevas bastante más carga de la habitual');
  if (reasons.length >= 2 || log?.energy === 1 || log?.soreness === 5) return { level: 'suave', reasons };
  if (log?.energy == null && log?.sleep_h == null && log?.soreness == null) return { level: 'sin_datos', reasons };
  return { level: 'normal', reasons };
}
