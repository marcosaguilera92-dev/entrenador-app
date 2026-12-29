// Revisión semanal: el código reúne los datos, vigila la salud y propone objetivos.
// La IA solo los redacta mejor, y su texto se comprueba antes de enseñarlo.
import { KCAL_FLOOR } from './nutrition.js';

const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' });
const n = (v) => nf.format(v);
export const MAX_GOALS = 3;

// Avisos de salud. Van siempre por delante y no dependen de la IA.
export function healthAlerts(f) {
  const out = [];
  if (f.salud.dias_con_dolor_o_agotamiento > 0) out.push('Esta semana has marcado dolor o agotamiento. Para y consulta a un médico o fisioterapeuta antes de volver a apretar.');
  if (f.comida.dias_completos >= 3 && f.comida.kcal_media_dias_completos < KCAL_FLOOR) out.push(`En los días completos has comido ${n(f.comida.kcal_media_dias_completos)} kcal de media, muy poco para lo que entrenas. Sube la comida y consulta a un dietista-nutricionista.`);
  if (f.peso.cambio_kg != null && f.peso.cambio_kg < -1) out.push(`Has perdido ${n(-f.peso.cambio_kg)} kg en una semana. Es demasiado rápido: si no sabes por qué, consulta a un profesional.`);
  return out;
}

// Objetivos por orden de importancia; como máximo 3.
export function localReview(f) {
  const { peso, comida, gimnasio: g, pasos } = f, goals = [], missing = [];
  const add = (titulo, detalle) => goals.push({ titulo, detalle });

  if (f.salud.dias_con_dolor_o_agotamiento > 0) add('Recupérate primero', 'No subas kilos ni metas sesiones extra hasta que un profesional te diga que puedes.');
  if (peso.pesadas < 3) { missing.push(`peso (${peso.pesadas} de 3 pesadas)`); add('Pésate al menos 3 días', 'Sin 3 pesadas en ayunas no se puede saber si las calorías están bien.'); }
  if (comida.dias_completos < 4) { missing.push(`comida (${comida.dias_completos} días completos)`); add('Apunta la comida 4 días o más', 'Un día cuenta como completo si apuntas al menos 3 comidas.'); }
  if (comida.dias_completos >= 3) {
    if (comida.proteina_media_g < comida.proteina_minima_g) add(`Llega a ${n(comida.proteina_minima_g)} g de proteína`, `Tu media ha sido ${n(comida.proteina_media_g)} g. Repártela en 4 comidas.`);
    if (comida.kcal_media_dias_completos > comida.kcal_objetivo + 150) add('Acércate a tus calorías', `Tu media ha sido ${n(comida.kcal_media_dias_completos)} kcal y tu objetivo es ${n(comida.kcal_objetivo)}.`);
  }
  if (g.sesiones_hechas < g.sesiones_previstas) add(g.sesiones_previstas - g.sesiones_hechas === 1 ? 'Recupera la sesión que faltó' : 'Completa tus sesiones', `Has hecho ${g.sesiones_hechas} de ${g.sesiones_previstas} en el gimnasio.`);
  if (g.ejercicios_que_suben.length) add('Sube el peso donde toca', `La próxima vez, más kilos en ${g.ejercicios_que_suben.slice(0, 3).join(', ')}.`);
  if (pasos.media == null) missing.push('pasos');
  else if (pasos.media < pasos.objetivo) add('Camina un poco más', `Tu media es de ${n(pasos.media)} pasos; la meta semanal, ${n(pasos.objetivo)}.`);
  if (!goals.length) add('Sigue igual', 'Repite la semana: los datos están donde tienen que estar.');

  const parts = [];
  if (peso.media_kg != null && peso.pesadas >= 3) parts.push(peso.cambio_kg == null ? `Tu media de peso es ${n(peso.media_kg)} kg.` : `Tu media de peso es ${n(peso.media_kg)} kg, ${peso.cambio_kg === 0 ? 'igual que la semana anterior' : `${n(Math.abs(peso.cambio_kg))} ${peso.cambio_kg < 0 ? 'menos' : 'más'} que la semana anterior`}.`);
  if (g.sesiones_previstas) parts.push(`Has hecho ${g.sesiones_hechas} de ${g.sesiones_previstas} sesiones de gimnasio.`);
  if (missing.length) parts.push(`Me faltan datos de ${missing.join(', ')}.`);
  return { resumen: parts.join(' ') || 'Esta semana no hay datos apuntados.', objetivos: goals.slice(0, MAX_GOALS) };
}

const LEG = /sentadilla|prensa|femoral|cu[aá]driceps|gemelo|zancada|peso muerto|hip thrust|gl[uú]teo|isquio|ejercicios? de piernas?|entrena\w* (la )?piernas?/i;
// Citar estudios queda para la lista comprobada de la app, no para la IA
const CITES = /estudios?\b|investigaci|cient[ií]fic|metaan[aá]lisis|\bciencia\b|(est[aá]|ha) demostrado|seg[uú]n (los )?expertos/i;
const numbersIn = (s) => (s.match(/\d+(?:[.,]\d+)*/g) || []).map((x) => Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replaceAll('.', '').replace(',', '.') : x.replace(',', '.')));

// Motivos para no enseñar el texto de la IA. Vacío = está bien.
export function reviewProblems(r, facts) {
  if (!r || typeof r.resumen !== 'string' || !r.resumen.trim() || !Array.isArray(r.objetivos) || !r.objetivos.length) return ['formato'];
  if (r.objetivos.length > MAX_GOALS) return ['más de 3 objetivos'];
  if (r.objetivos.some((o) => typeof o?.titulo !== 'string' || !o.titulo.trim() || typeof o?.detalle !== 'string')) return ['formato'];
  const text = [r.resumen, ...r.objetivos.flatMap((o) => [o.titulo, o.detalle])].join(' ');
  const out = [];
  if (LEG.test(text)) out.push('propone pierna');
  if (CITES.test(text)) out.push('cita estudios por su cuenta');
  // Cada número tiene que salir de los datos (o ser pequeño, como "3 días")
  const known = numbersIn(JSON.stringify(facts));
  const ok = (v) => (Number.isInteger(v) && v <= 7) || known.some((k) => k === v || Math.round(k) === v || Math.round(k * 10) / 10 === v);
  const made = numbersIn(text).filter((v) => !ok(v));
  if (made.length) out.push(`números que no están en los datos: ${made.join(', ')}`);
  return out;
}
