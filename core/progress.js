// Progreso: peso, mediciones, ajuste de calorías y revisión semanal.
import { AppError, isoDate, num, round } from './util.js';
import { getSetting, setSetting } from './db.js';
import { getPlan, getTargets, getStage, setKcal, setStage, planFor, infoOn } from './context.js';
import { weeklyAverages, MIN_WEIGHINS } from './rules/weight.js';
import { total } from './rules/nutrition.js';
import { calorieDecision } from './rules/calories.js';
import { healthAlerts, localReview, reviewProblems, MAX_GOALS } from './rules/review.js';
import { computeTarget } from './rules/progression.js';
import { routineFor, weekInfo } from './rules/plan.js';
import { addDays, daysBetween, mondayOf } from './rules/dates.js';
import { catalog, exerciseSettings, lastSession, strength } from './gym.js';
import { bodyWeightOn, fatigueLevel } from './context.js';
import { loadSummary } from './wellness.js';
import { waterAverage, goalOn } from './water.js';
import { principlesFor } from './rules/evidence.js';

const MEASURE_EVERY = 28; // días entre mediciones

function weightWeeks(db, week) {
  const weights = db.prepare('SELECT date, weight FROM daily_log WHERE weight IS NOT NULL ORDER BY date').all();
  return { weights, weeks: weeklyAverages(weights, getPlan(db).start, week - 1) }; // solo semanas terminadas
}
export function decide(db, today) {
  const { week } = infoOn(db, today), t = getTargets(db), lastKcal = db.prepare('SELECT MAX(date) d FROM kcal_changes').get().d;
  const d = calorieDecision({ today, week, weeks: weightWeeks(db, week).weeks, kcal: t.kcal, goal: t.weightGoal, stage: getStage(db), stageSince: getSetting(db, 'stage_since'), lastChange: lastKcal });
  return { ...d, hidden: d.kcal != null && getSetting(db, 'kcal_later') === `${mondayOf(today)} ${d.kind}` }; // "Ahora no" vale hasta el lunes
}
export function kcalProposal(db, today) { const d = decide(db, today); return d.kcal != null && !d.hidden ? { kind: d.kind, kcal: d.kcal, text: d.text } : null; }
export function answerKcal(db, today, b) {
  const d = decide(db, today); // se recalcula: solo se aplica si sigue siendo la misma propuesta
  if (d.kcal == null || d.kind !== b.kind) throw new AppError('Esa propuesta ya no vale. Vuelve a entrar en Progreso.', 409);
  if (b.accept === true) { setKcal(db, today, d.kcal, d.text); if (d.stage) setStage(db, today, d.stage); } else setSetting(db, 'kcal_later', `${mondayOf(today)} ${d.kind}`);
}

export function reviewReady(db, today) { return infoOn(db, today).week >= 2 && !db.prepare('SELECT 1 x FROM reviews WHERE week_monday = ?').get(addDays(mondayOf(today), -7)); }

// Qué ejercicios suben o bajan de peso la próxima vez, según lo hecho en una semana
function exerciseTrend(db, monday, sunday) {
  const out = { ejercicios_que_suben: [], ejercicios_que_bajan: [] }, plan = getPlan(db), info = weekInfo(plan, addDays(monday, 7)), bw = bodyWeightOn(db, sunday);
  for (const { id, day, name } of catalog(db)) {
    const last = lastSession(db, id, addDays(sunday, 1));
    if (!last || last.date < monday) continue;
    const rx = routineFor(plan, day, info).exercises.find((e) => e.id === id), st = exerciseSettings(db, id), { kind } = computeTarget(rx, last.sets, { ...st, bodyWeight: bw });
    if (kind === 'subir') out.ejercicios_que_suben.push(name);
    if (kind === 'bajar') out.ejercicios_que_bajan.push(name);
  }
  return out;
}

// Todo lo que se sabe de una semana, con nombres claros: es lo que recibe la IA
export function weekFacts(db, monday, today) {
  const sunday = addDays(monday, 6), days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)), { week, phaseName, deload } = infoOn(db, monday), t = getTargets(db);
  const weeks = weightWeeks(db, week + 1).weeks, cur = weeks.at(-1), prev = weeks.at(-2), logs = db.prepare('SELECT * FROM daily_log WHERE date BETWEEN ? AND ?').all(monday, sunday);
  const eaten = days.map((d) => db.prepare('SELECT meal, kcal, protein, carbs, fat FROM meal_entries WHERE date = ?').all(d)), full = eaten.filter((e) => new Set(e.map((x) => x.meal)).size >= 3).map(total);
  const avg = (list, d = 0) => (list.length ? round(list.reduce((a, b) => a + b, 0) / list.length, d) : null), pick = (k) => logs.filter((l) => l[k] != null).map((l) => l[k]);
  const sport = db.prepare('SELECT kind, SUM(minutes) m, COUNT(*) n FROM activities WHERE date BETWEEN ? AND ? GROUP BY kind').all(monday, sunday), min = (k) => sport.find((x) => x.kind === k)?.m ?? 0;
  const m = db.prepare('SELECT * FROM measurements ORDER BY date DESC LIMIT 1').get(), load = loadSummary(db, sunday), wa = waterAverage(db, monday, sunday);
  return {
    semana: week, fase: phaseName, semana_de_descarga: deload,
    peso: { media_kg: cur?.avg ?? null, pesadas: cur?.count ?? 0, cambio_kg: cur?.ok && prev?.ok ? round(cur.avg - prev.avg, 2) : null, objetivo_kg: t.weightGoal },
    comida: { dias_completos: full.length, kcal_media_dias_completos: avg(full.map((f) => f.kcal)), kcal_objetivo: t.kcal, proteina_media_g: avg(full.map((f) => f.protein)), proteina_minima_g: t.proteinMin, proteina_maxima_g: t.proteinMax, decision_sobre_calorias: decide(db, today).text },
    gimnasio: { sesiones_hechas: db.prepare('SELECT COUNT(DISTINCT date) n FROM sets WHERE date BETWEEN ? AND ?').get(monday, sunday).n, sesiones_previstas: days.filter((d) => planFor(db, d).gym).length, ...exerciseTrend(db, monday, sunday) },
    deporte: { minutos_futbol: min('futbol') + min('partido'), minutos_boxeo: min('boxeo'), minutos_cinta: min('cinta') },
    agua: { media_litros: round((wa.ml ?? NaN) / 1000, 1) || null, dias_apuntados: wa.days, objetivo_medio_litros: round(days.reduce((a, d) => a + goalOn(db, d), 0) / 7000, 1) },
    pasos: { media: avg(pick('steps')), dias_apuntados: pick('steps').length, objetivo: t.steps },
    sensaciones: { sueno_medio_h: avg(pick('sleep_h'), 1), energia_media_de_5: avg(pick('energy'), 1), agujetas_medias_de_5: avg(pick('soreness'), 1), carga_semana: load.week || null, carga_habitual: load.usual, notas: logs.map((l) => l.note).filter(Boolean) },
    salud: { dias_con_dolor_o_agotamiento: logs.filter((l) => l.unwell).length, nivel_de_carga_marcado_de_0_a_3: fatigueLevel(db, monday) },
    ultima_medicion: m ? { fecha: m.date, peso_kg: m.weight, grasa_kg: m.fat_kg, grasa_porcentaje: m.fat_pct, musculo_kg: m.muscle_kg } : null,
  };
}

const parseReview = (r) => (r ? { monday: r.week_monday, week: r.week, source: r.source, alerts: JSON.parse(r.alerts), ...JSON.parse(r.body) } : null);
export function progressView(db, today) {
  const { week } = infoOn(db, today), { weights, weeks } = weightWeeks(db, week), t = getTargets(db), measurements = db.prepare('SELECT * FROM measurements ORDER BY date DESC').all();
  const next = measurements.length ? addDays(measurements[0].date, MEASURE_EVERY) : today, monday = week >= 2 ? addDays(mondayOf(today), -7) : null;
  return {
    week, weights, weeks, goal: t.weightGoal, minWeighins: MIN_WEIGHINS, measurements, nextMeasurement: next, measurementDue: next <= today, strength: strength(db), titles: Object.fromEntries(Object.entries(getPlan(db).routine).map(([k, r]) => [k, r.title])),
    calories: { target: t.kcal, stage: getStage(db), decision: decide(db, today), history: db.prepare('SELECT date, previous, kcal, reason FROM kcal_changes ORDER BY id DESC LIMIT 10').all() },
    review: { monday, firstOn: addDays(getPlan(db).start, 7), current: monday ? parseReview(db.prepare('SELECT * FROM reviews WHERE week_monday = ?').get(monday)) : null,
      past: db.prepare('SELECT * FROM reviews WHERE week_monday < ? ORDER BY week_monday DESC LIMIT 12').all(monday ?? '0').map(parseReview) },
  };
}

export async function makeReview(db, ai, today) {
  const { week } = infoOn(db, today);
  if (week < 2) throw new AppError('La primera revisión llega cuando termines la semana 1.');
  const monday = addDays(mondayOf(today), -7), facts = weekFacts(db, monday, today), alerts = healthAlerts(facts);
  let body = localReview(facts), source = 'codigo', note = null;
  if (ai.ready) {
    try { // si inventa números o se salta una norma, se le pide otra vez; si repite, vale la del código
      let problems = [];
      for (let i = 0; i < 2 && source === 'codigo'; i++) {
        const r = await ai.writeReview({ facts, alerts, principles: principlesFor(getPlan(db), getTargets(db), bodyWeightOn(db, today)), problems }); problems = reviewProblems(r, facts);
        if (!problems.length) { body = { resumen: r.resumen.trim(), objetivos: r.objetivos.slice(0, MAX_GOALS).map((o) => ({ titulo: o.titulo.trim(), detalle: o.detalle.trim() })) }; source = 'ia'; }
      }
      if (source === 'codigo') note = 'La IA usó datos que no son tuyos y he descartado su texto. Esta revisión sale solo de tus números.';
    } catch (e) { if (!e.status) throw e; note = e.message; }
  }
  db.prepare('INSERT OR REPLACE INTO reviews (week_monday, week, source, alerts, body, facts) VALUES (?, ?, ?, ?, ?, ?)').run(monday, week - 1, source, JSON.stringify(alerts), JSON.stringify(body), JSON.stringify(facts));
  return { source, note };
}

export function addMeasurement(db, today, b) {
  const date = isoDate(b.date);
  if (daysBetween(today, date) > 0) throw new AppError('La fecha no puede ser futura');
  const v = { date, weight: num(b.weight, { min: 30, max: 250, name: 'Peso', need: true }), fat_kg: num(b.fat_kg, { min: 1, max: 100, name: 'Grasa' }), fat_pct: num(b.fat_pct, { min: 2, max: 60, name: 'Porcentaje de grasa' }), muscle_kg: num(b.muscle_kg, { min: 10, max: 100, name: 'Músculo' }) };
  if (v.fat_pct === null && v.fat_kg !== null) v.fat_pct = round((v.fat_kg / v.weight) * 100, 1);
  if (v.fat_kg === null && v.fat_pct !== null) v.fat_kg = round((v.fat_pct / 100) * v.weight, 1);
  db.prepare('INSERT OR REPLACE INTO measurements (date, weight, fat_kg, fat_pct, muscle_kg) VALUES (:date, :weight, :fat_kg, :fat_pct, :muscle_kg)').run(v);
}
export const removeMeasurement = (db, date) => { db.prepare('DELETE FROM measurements WHERE date = ?').run(isoDate(date)); };
