// Consultas que comparten varias pantallas: el plan, los objetivos y el estado de un día.
import { getSetting, setSetting } from './db.js';
import { readPlan, dayPlan, weekInfo } from './rules/plan.js';
import { addDays, mondayOf } from './rules/dates.js';
import { AppError } from './util.js';

let cache = { raw: null, plan: null };
export function getPlan(db) {
  const raw = getSetting(db, 'plan');
  if (!raw) throw new AppError('Aún no has cargado tu plan', 409);
  if (cache.raw !== raw) cache = { raw, plan: readPlan(JSON.parse(raw)) };
  const start = getSetting(db, 'start_date');
  return start ? { ...cache.plan, start } : cache.plan;
}

export function getTargets(db) {
  const t = getPlan(db).targets, n = (k, d) => { const v = getSetting(db, k); return v === null ? d : Number(v); };
  return { kcal: n('kcal_target', t.kcal), proteinMin: n('protein_min', t.proteinMin), proteinMax: n('protein_max', t.proteinMax), weightGoal: n('weight_goal', t.weightGoal), steps: t.steps };
}
export const getStage = (db) => getSetting(db, 'stage', 'bajar');

export function setKcal(db, date, kcal, reason) {
  const previous = getTargets(db).kcal;
  if (kcal === previous) return;
  setSetting(db, 'kcal_target', kcal);
  db.prepare('INSERT INTO kcal_changes (date, previous, kcal, reason) VALUES (?, ?, ?, ?)').run(date, previous, kcal, reason);
}
export function setStage(db, date, stage) {
  if (getStage(db) === stage) return;
  setSetting(db, 'stage', stage); setSetting(db, 'stage_since', date);
}

export function bodyWeightOn(db, date) {
  return db.prepare('SELECT weight FROM daily_log WHERE date <= ? AND weight IS NOT NULL ORDER BY date DESC LIMIT 1').get(date)?.weight ?? getPlan(db).profile.peso_inicial_kg ?? null;
}

export function fatigueLevel(db, date) {
  return db.prepare('SELECT level FROM fatigue WHERE week_monday = ?').get(mondayOf(date))?.level ?? 0;
}

export const isLight = (db, date) => Boolean(db.prepare('SELECT light FROM daily_log WHERE date = ?').get(date)?.light);

// El plan de un día, con lo que lo cambia: el partido del domingo y si voy cargado
export function planFor(db, date) {
  const plan = getPlan(db), s = plan.swap;
  let swapMinutes = null;
  if (s) {
    const monday = mondayOf(date), offset = { lunes: -7, martes: -6, miercoles: -5, jueves: -4, viernes: -3, sabado: -2, domingo: -1 }[s.dia];
    swapMinutes = db.prepare("SELECT SUM(minutes) m FROM activities WHERE date = ? AND kind IN ('partido', 'futbol')").get(addDays(monday, offset)).m;
  }
  return dayPlan(plan, date, { swapMinutes, fatigueLevel: fatigueLevel(db, date), light: isLight(db, date) });
}
export const infoOn = (db, date) => weekInfo(getPlan(db), date);
