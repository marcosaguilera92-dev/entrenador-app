// El plan de cada persona llega en un archivo aparte (mi-plan.json) y se guarda solo en su
// móvil. Aquí está el motor que lo entiende: en qué semana y fase estoy, y qué toca hoy.
import { daysBetween, weekday, parseDate, DAY_KEYS, DAY_NAMES } from './dates.js';
import { EXERCISES, defaultRest } from './exercises.js';
import { AppError } from '../util.js';

const ITEM_TYPES = ['trabajo', 'comida', 'siesta', 'merienda', 'gimnasio', 'boxeo', 'cinta', 'cena', 'dormir', 'llegada', 'futbol', 'partido', 'desayuno', 'movilidad', 'otro'];
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;

// Revisa el archivo del plan y lo deja en la forma que usa la app. Falla con un mensaje claro.
export function readPlan(j) {
  const bad = (m) => { throw new AppError(`Hay algo mal en el plan: ${m}`); };
  if (j?.app !== 'entrenador' || j?.tipo !== 'plan') bad('no es un plan de esta app');
  try { if (weekday(j.inicio) !== 1) bad('la fecha de inicio tiene que ser un lunes'); parseDate(j.inicio); } catch (e) { if (e instanceof AppError) throw e; bad('falta la fecha de inicio'); }
  const schedule = {}, routine = {};
  for (const day of DAY_KEYS) {
    schedule[day] = (j.horario?.[day] ?? []).map(([start, end, type, label]) => {
      if ((start && !HOUR.test(start)) || (end && !HOUR.test(end))) bad(`hora mal escrita el ${day}`);
      if (!ITEM_TYPES.includes(type) || typeof label !== 'string' || !label.trim()) bad(`actividad desconocida el ${day}: ${type}`);
      return { start: start || null, end: end || null, type, label };
    });
    const r = j.rutina?.[day];
    if (r && !r.ejercicios?.length) bad(`la rutina del ${day} no tiene ejercicios`);
    if (r) routine[day] = { title: String(r.titulo), exercises: r.ejercicios.map((x) => {
      if (!EXERCISES[x.id]) bad(`ejercicio desconocido: ${x.id}`);
      const pair = (p, lo, hi) => p?.length === 2 && p.every(Number.isInteger) && p[0] >= lo && p[1] <= hi && p[0] <= p[1], n = EXERCISES[x.id].name.toLowerCase();
      if (!(Number.isInteger(x.series) && x.series >= 1 && x.series <= 10)) bad(`${n}: de 1 a 10 series`);
      if (!pair(x.reps, 1, 50)) bad(`${n}: las repeticiones van de menos a más, entre 1 y 50`);
      if (!pair(x.rir, 0, 6)) bad(`${n}: el RIR va de menos a más, entre 0 y 6`);
      return { id: x.id, sets: x.series, repsMin: x.reps[0], repsMax: x.reps[1], rirMin: x.rir[0], rirMax: x.rir[1], note: x.nota || null };
    }) };
  }
  if (!Object.keys(routine).length) bad('no hay ninguna rutina');
  const m = j.metas ?? {};
  return {
    start: j.inicio, profile: j.perfil ?? {}, schedule, routine,
    phases: (j.fases?.length ? j.fases : [{ id: 'completo', nombre: 'Plan completo' }]),
    deloadEvery: j.descarga?.cada ?? 0, swap: j.intercambio ?? null, cuts: j.recortes ?? [],
    targets: { kcal: m.kcal ?? 2400, proteinMin: m.proteina_min ?? 120, proteinMax: m.proteina_max ?? 160, weightGoal: m.peso ?? null, steps: m.pasos ?? 10000 },
    measurements: j.mediciones ?? [],
  };
}

// Semana del plan (1 = la de inicio; 0 = antes de empezar)
export function weekInfo(plan, date) {
  const diff = daysBetween(plan.start, date), week = diff < 0 ? 0 : Math.floor(diff / 7) + 1;
  const phase = plan.phases.find((p) => !p.hasta || Math.max(1, week) <= p.hasta) ?? plan.phases.at(-1);
  const deload = plan.deloadEvery > 0 && week >= plan.deloadEvery && week % plan.deloadEvery === 0;
  return { week, phase: phase.id, phaseName: week === 0 ? 'Vista previa' : phase.nombre, deload, rules: phase };
}

// Series, repeticiones y RIR de un ejercicio según la fase
// light: hoy entreno suave → una serie menos y una repetición más en reserva
export function prescription(info, entry, light = false) {
  const ex = EXERCISES[entry.id], p = info.rules, soft = light ? 1 : 0;
  let sets = p.series ?? (p.series_max ? Math.min(p.series_max, entry.sets) : entry.sets);
  if (info.deload) sets = Math.ceil(sets / 2);
  sets = Math.max(1, sets - soft);
  return {
    id: entry.id, name: ex.name, load: ex.load, visual: ex.visual, group: ex.group, note: entry.note, sets,
    repsMin: entry.repsMin, repsMax: entry.repsMax, rirMin: (p.rir?.[0] ?? entry.rirMin) + soft, rirMax: (p.rir?.[1] ?? entry.rirMax) + soft,
    rest: defaultRest(entry.repsMax), maxLastre: ex.load === 'corporal' && p.sin_lastre ? 0 : null,
  };
}

const labelFor = (info, type, day) => {
  const v = info.rules.etiquetas?.[type]?.[day];
  return Array.isArray(v) ? v.find((x) => !x.hasta || Math.max(1, info.week) <= x.hasta)?.texto : v;
};

// ctx.swapMinutes: minutos jugados el día que manda en el intercambio; ctx.fatigueLevel: 0-3
export function dayPlan(plan, date, { swapMinutes = null, fatigueLevel = 0, light = false } = {}) {
  const day = DAY_KEYS[weekday(date)], info = weekInfo(plan, date), notes = [], { rules, ...pub } = info;
  const items = (plan.schedule[day] ?? []).map((it) => ({ ...it, removed: false, reason: null }));
  const remove = (pred, reason) => { for (const it of items) if (!it.removed && pred(it)) { it.removed = true; it.reason = reason; } };

  const s = plan.swap, swapped = Boolean(s && swapMinutes != null && swapMinutes > s.si_minutos && s.dias.includes(day));
  for (const it of items) {
    const from = swapped && it.type === s.tipo ? s.dias.find((d) => d !== day) : day;
    it.label = labelFor(info, it.type, from) ?? it.label;
  }
  if (swapped && labelFor(info, s.tipo, s.dias[0]) !== labelFor(info, s.tipo, s.dias[1])) notes.push(`El ${s.dia} jugaste ${swapMinutes} min: esta semana se intercambia el ${s.tipo} del ${s.dias.join(' y del ').replace('miercoles', 'miércoles')}.`);

  for (const q of rules.quitar ?? []) if (q.dia === day) remove((it) => q.tipos.includes(it.type), q.motivo);
  plan.cuts.slice(0, fatigueLevel).forEach((c) => { if (!c.dia || c.dia === day) remove((it) => it.type === c.tipo, 'Estás cargado: esta semana descansas de esto'); });
  if (info.week === 0) notes.push(`El plan empieza el lunes ${plan.start.split('-').reverse().join('-')}. Esto es una vista previa.`);

  const active = items.some((it) => it.type === 'gimnasio' && !it.removed);
  return { date, dayKey: day, dayName: DAY_NAMES[weekday(date)], ...pub, items, notes, light, gym: active ? routineFor(plan, day, info, light) : null };
}

export function routineFor(plan, day, info, light = false) {
  const r = plan.routine[day];
  return r ? { dayKey: day, title: r.title, exercises: r.exercises.map((x) => prescription(info, x, light)) } : null;
}
