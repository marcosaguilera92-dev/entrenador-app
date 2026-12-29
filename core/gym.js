// Gimnasio: la sesión, las series, los descansos, los objetivos, los récords y las máquinas.
import { AppError, isoDate, num, text, image, fromBase64, round } from './util.js';
import { EXERCISES, defaultIncrement, defaultRest } from './rules/exercises.js';
import { routineFor, weekInfo } from './rules/plan.js';
import { computeTarget, e1rm } from './rules/progression.js';
import { platesPerSide } from './rules/plates.js';
import { DAY_KEYS } from './rules/dates.js';
import { getPlan, planFor, bodyWeightOn } from './context.js';

// Ejercicios del plan, con su día
export const catalog = (db) => Object.entries(getPlan(db).routine).flatMap(([day, r]) => r.exercises.map((x) => ({ id: x.id, name: EXERCISES[x.id].name, day, repsMax: x.repsMax, repsMin: x.repsMin })));
const known = (id) => { if (!Object.hasOwn(EXERCISES, id ?? '')) throw new AppError('Ejercicio desconocido'); return EXERCISES[id]; };

export function exerciseSettings(db, id) {
  const r = db.prepare('SELECT * FROM exercise_settings WHERE exercise_id = ?').get(id);
  const m = machineOf(db, id);
  return { previousMax: r?.previous_max ?? null, previousReps: r?.previous_reps ?? null, currentMax: r?.current_max ?? null,
    increment: r?.increment ?? m?.stack_step ?? defaultIncrement(EXERCISES[id].load), barWeight: r?.bar_weight ?? 20, rest: r?.rest_s ?? null };
}
export function saveExerciseSettings(db, id, b) {
  const ex = known(id), body = ex.load === 'corporal';
  const keys = {
    previous_max: () => num(b.previous_max, { min: body ? -100 : 0, max: 500, name: 'Lo que movías antes' }), previous_reps: () => num(b.previous_reps, { min: 1, max: 50, int: true, name: 'Repeticiones de antes' }),
    current_max: () => num(b.current_max, { min: body ? -100 : 0, max: 500, name: 'Lo que mueves ahora' }), increment: () => num(b.increment, { min: 0.25, max: 25, name: 'Salto de peso' }),
    bar_weight: () => num(b.bar_weight, { min: 0, max: 50, name: 'Peso de la barra' }), rest_s: () => num(b.rest_s, { min: 15, max: 600, int: true, name: 'Descanso' }),
  };
  db.prepare('INSERT OR IGNORE INTO exercise_settings (exercise_id) VALUES (?)').run(id);
  for (const [k, read] of Object.entries(keys)) if (k in b) db.prepare(`UPDATE exercise_settings SET ${k} = ? WHERE exercise_id = ?`).run(read(), id);
}

const setsOn = (db, id, date) => db.prepare('SELECT id, weight, reps, rir FROM sets WHERE exercise_id = ? AND date = ? ORDER BY id').all(id, date);
export function lastSession(db, id, before) {
  const d = db.prepare('SELECT MAX(date) d FROM sets WHERE exercise_id = ? AND date < ?').get(id, before).d;
  return d ? { date: d, sets: setsOn(db, id, d) } : null;
}
// Mejor fuerza estimada antes de una fecha (o de siempre)
export function best(db, id, before = '9999') {
  const load = EXERCISES[id].load; let out = null;
  for (const s of db.prepare('SELECT date, weight, reps, rir FROM sets WHERE exercise_id = ? AND date < ?').all(id, before)) {
    const v = e1rm(load, s, load === 'corporal' ? bodyWeightOn(db, s.date) : null); if (v != null && (!out || v > out.e1rm)) out = { e1rm: v, weight: s.weight, reps: s.reps, date: s.date };
  }
  return out;
}

export function goalOf(db, id, date, top = undefined) {
  const g = db.prepare('SELECT * FROM goals WHERE exercise_id = ?').get(id);
  if (!g) return null;
  const load = EXERCISES[id].load, bw = bodyWeightOn(db, date), to = e1rm(load, { weight: g.weight, reps: g.reps, rir: 0 }, bw), now = (top === undefined ? best(db, id) : top)?.e1rm ?? null;
  // La meta puede ser de antes de la primera sesión (los pesos de antes del parón): entonces se mide desde ella
  const s0 = g.start_e1rm == null && db.prepare('SELECT date, weight, reps, rir FROM sets WHERE exercise_id = ? ORDER BY date, id LIMIT 1').get(id), from = g.start_e1rm ?? (s0 && e1rm(load, s0, load === 'corporal' ? bodyWeightOn(db, s0.date) : null)) ?? now ?? 0, pct = now == null || to == null ? 0 : to <= from ? 100 : Math.max(0, Math.min(100, Math.round(((now - from) / (to - from)) * 100)));
  return { weight: g.weight, reps: g.reps, due: g.due, achieved: g.achieved, percent: g.achieved ? 100 : Math.min(99, pct) };
}
export function saveGoal(db, id, b, today) {
  known(id);
  if (EXERCISES[id].load === 'sin_carga') throw new AppError('Este ejercicio se mide en repeticiones, no en kilos');
  const g = { id, weight: num(b.weight, { min: -100, max: 500, name: 'Kilos', need: true }), reps: num(b.reps, { min: 1, max: 50, int: true, name: 'Repeticiones', need: true }), due: b.due ? isoDate(b.due) : null, created: today, start: best(db, id)?.e1rm ?? null };
  db.prepare('INSERT OR REPLACE INTO goals (exercise_id, weight, reps, due, created, start_e1rm) VALUES (:id, :weight, :reps, :due, :created, :start)').run(g);
}

function exerciseView(db, rx, date) {
  const st = exerciseSettings(db, rx.id), last = lastSession(db, rx.id, date), todaySets = setsOn(db, rx.id, date), bw = bodyWeightOn(db, date);
  const target = computeTarget(rx, last?.sets ?? [], { previousMax: st.previousMax, currentMax: st.currentMax, increment: st.increment, bodyWeight: bw });
  return { ...rx, rest: st.rest ?? rx.rest, settings: st, last, todaySets, target, plates: rx.visual === 'barra' ? platesPerSide(target.weight, st.barWeight) : null,
    machine: machineOf(db, rx.id), goal: goalOf(db, rx.id, date), best: best(db, rx.id, date) };
}
export function gymView(db, date, override) {
  const p = planFor(db, date), plan = getPlan(db), w = currentWorkout(db); let gym = override ? routineFor(plan, override, weekInfo(plan, date), p.light) : p.gym;
  if (gym && w && w.date === date && w.day_key === gym.dayKey && w.swaps !== '{}') { // cambios de hoy: mismas series y repeticiones, otro ejercicio
    const s = JSON.parse(w.swaps), r = plan.routine[gym.dayKey];
    gym = routineFor({ ...plan, routine: { [gym.dayKey]: { ...r, exercises: r.exercises.map((x) => (s[x.id] ? { ...x, id: s[x.id], note: `En lugar de ${EXERCISES[x.id].name.toLowerCase()}` } : x)) } } }, gym.dayKey, weekInfo(plan, date), p.light);
  }
  return { date, dayName: p.dayName, week: p.week, phaseName: p.phaseName, deload: p.deload, light: p.light, scheduled: Boolean(p.gym), title: gym?.title ?? null, dayKey: gym?.dayKey ?? null,
    exercises: (gym?.exercises ?? []).map((rx) => exerciseView(db, rx, date)), days: Object.entries(plan.routine).map(([key, r]) => ({ key, title: r.title })), workout: w,
    unwell: Boolean(db.prepare('SELECT unwell FROM daily_log WHERE date = ?').get(date)?.unwell) };
}

export function addSet(db, b, at) {
  const date = isoDate(b.date), ex = known(b.exercise_id);
  const reps = num(b.reps, { min: 0, max: 100, int: true, name: 'Repeticiones', need: true }), rir = num(b.rir, { min: 0, max: 10, int: true, name: 'RIR' });
  const weight = ex.load === 'sin_carga' ? null : num(b.weight, { min: ex.load === 'corporal' ? -100 : 0, max: 500, name: 'Peso', need: true });
  const before = best(db, b.exercise_id), bw = bodyWeightOn(db, date), now = e1rm(ex.load, { weight, reps, rir }, bw);
  const { lastInsertRowid: id } = db.prepare('INSERT INTO sets (date, exercise_id, weight, reps, rir, at) VALUES (?, ?, ?, ?, ?, ?)').run(date, b.exercise_id, weight, reps, rir, at);
  const g = db.prepare('SELECT * FROM goals WHERE exercise_id = ? AND achieved IS NULL').get(b.exercise_id);
  const goalDone = Boolean(g && weight >= g.weight && reps >= g.reps);
  if (goalDone) db.prepare('UPDATE goals SET achieved = ? WHERE exercise_id = ?').run(date, b.exercise_id);
  return { id, record: Boolean(before && now && now > before.e1rm * 1.005), goalDone };
}

// Historia de un ejercicio, para su gráfica
export function history(db, id) {
  const ex = known(id), rows = db.prepare('SELECT date, weight, reps, rir FROM sets WHERE exercise_id = ? ORDER BY date, id').all(id), days = new Map();
  for (const r of rows) (days.get(r.date) ?? days.set(r.date, []).get(r.date)).push(r);
  const top = best(db, id);
  return { id, name: ex.name, load: ex.load, settings: exerciseSettings(db, id), goal: goalOf(db, id, '9999-12-31', top), best: top,
    sessions: [...days].map(([date, sets]) => ({ date, sets: sets.map(({ date: _, ...s }) => s), top: ex.load === 'sin_carga' ? null : Math.max(...sets.map((s) => s.weight)), reps: Math.max(...sets.map((s) => s.reps)),
      e1rm: ex.load === 'sin_carga' ? null : Math.max(...sets.map((s) => e1rm(ex.load, s, ex.load === 'corporal' ? bodyWeightOn(db, date) : null) ?? 0)) })) };
}
// Resumen de todos los ejercicios del plan, para Progreso
export function strength(db) {
  return catalog(db).map(({ id, name, day }) => {
    const h = history(db, id), first = h.sessions[0], last = h.sessions.at(-1);
    return { id, name, day, load: h.load, currentMax: h.settings.currentMax, sessions: h.sessions.length, first: first ? { date: first.date, e1rm: first.e1rm, reps: first.reps } : null, last: last ? { date: last.date, top: last.top, e1rm: last.e1rm, reps: last.reps } : null, goal: h.goal, previousMax: h.settings.previousMax,
      line: h.sessions.slice(-12).map((s) => s.e1rm ?? s.reps) };
  });
}

// ---------- Sesión con cronómetro ----------
export const currentWorkout = (db) => db.prepare('SELECT * FROM workouts WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1').get() ?? null;
export function startWorkout(db, b, now) {
  const cur = currentWorkout(db); if (cur) return cur;
  if (!DAY_KEYS.includes(b.day)) throw new AppError('Rutina desconocida');
  db.prepare('INSERT INTO workouts (date, day_key, started_at) VALUES (?, ?, ?)').run(isoDate(b.date), b.day, now);
  return currentWorkout(db);
}
// Cambia un ejercicio solo en la sesión en marcha (máquina ocupada, una molestia…)
export function swapExercise(db, from, to) {
  const w = currentWorkout(db); if (!w) throw new AppError('Empieza la sesión para poder cambiar un ejercicio');
  known(to); const s = JSON.parse(w.swaps), orig = Object.keys(s).find((k) => s[k] === from) ?? from, ids = getPlan(db).routine[w.day_key]?.exercises.map((x) => s[x.id] ?? x.id) ?? [];
  if (to !== orig && ids.includes(to)) throw new AppError('Ese ya está en la sesión de hoy');
  if (to === orig) delete s[orig]; else s[orig] = to;
  db.prepare('UPDATE workouts SET swaps = ? WHERE id = ?').run(JSON.stringify(s), w.id);
}
export function pauseWorkout(db, on, now) {
  const w = currentWorkout(db); if (!w) throw new AppError('No hay ninguna sesión en marcha');
  if (on && !w.paused_at) db.prepare('UPDATE workouts SET paused_at = ? WHERE id = ?').run(now, w.id);
  if (!on && w.paused_at) db.prepare('UPDATE workouts SET paused_ms = paused_ms + ?, paused_at = NULL WHERE id = ?').run(now - w.paused_at, w.id);
  return currentWorkout(db);
}
export function finishWorkout(db, b, now) {
  const w = currentWorkout(db); if (!w) throw new AppError('No hay ninguna sesión en marcha');
  const rpe = num(b.rpe, { min: 1, max: 10, int: true, name: 'Esfuerzo' }), sets = db.prepare('SELECT * FROM sets WHERE date = ?').all(w.date), last = Math.max(...sets.map((s) => s.at), w.started_at);
  let end = w.paused_at ?? now; if (end - last > 3600_000) end = last; // si se quedó en marcha, cuenta hasta la última serie
  const minutes = Math.max(1, Math.round((end - w.started_at - w.paused_ms) / 60000));
  db.prepare('UPDATE workouts SET ended_at = ?, paused_at = NULL WHERE id = ?').run(end, w.id);
  if (!sets.length) { db.prepare('DELETE FROM workouts WHERE id = ?').run(w.id); return { empty: true }; }
  db.prepare("INSERT INTO activities (date, kind, minutes, rpe, note, workout_id) VALUES (?, 'gimnasio', ?, ?, ?, ?)").run(w.date, Math.min(minutes, 300), rpe, text(b.note, 'Nota', { optional: true, max: 300 }), w.id);
  const ids = [...new Set(sets.map((s) => s.exercise_id))];
  const records = ids.filter((id) => { const old = best(db, id, w.date), now2 = Math.max(...sets.filter((s) => s.exercise_id === id).map((s) => e1rm(EXERCISES[id].load, s, bodyWeightOn(db, w.date)) ?? 0)); return old && now2 > old.e1rm * 1.005; });
  return { minutes, sets: sets.length, exercises: ids.length, kilos: round(sets.reduce((a, s) => a + Math.max(0, s.weight ?? 0) * s.reps, 0)), records: records.map((id) => EXERCISES[id].name) };
}

// ---------- Máquinas ----------
export const MODELS = ['cuerda', 'neutro', 'mango', 'asiento', 'barra', 'mancuerna', 'dominadas', 'fondos', 'rueda'];
export function machineOf(db, id) {
  return db.prepare(`SELECT m.id, m.name, m.maker, m.notes, m.look, m.model, m.stack_min, m.stack_step, m.stack_max, m.photo IS NOT NULL AS has_photo
    FROM machines m JOIN exercise_machines em ON em.machine_id = m.id WHERE em.exercise_id = ?`).get(id) ?? null;
}
const dropOrphans = (db) => db.exec('DELETE FROM machines WHERE id NOT IN (SELECT machine_id FROM exercise_machines)');
export function saveMachine(db, b) {
  const kg = (k, name) => num(b[k], { min: 0, max: 500, name });
  const m = { name: text(b.name, 'Nombre'), maker: text(b.maker, 'Marca', { optional: true }), notes: text(b.notes, 'Tus ajustes', { optional: true, max: 200 }), look: text(b.look, 'Aspecto', { optional: true, max: 300 }), model: MODELS.includes(b.model) ? b.model : null,
    stack_min: kg('stack_min', 'Primera placa'), stack_step: kg('stack_step', 'Salto entre placas') || null, stack_max: kg('stack_max', 'Última placa'), photo: null };
  const ids = Array.isArray(b.exercises) ? [...new Set(b.exercises)] : [];
  if (!ids.length) throw new AppError('Elige al menos un ejercicio');
  ids.forEach(known);
  if (b.photo) { m.photo = fromBase64(image(b.photo, 1_500_000).data); if (m.photo[0] !== 0xff || m.photo[1] !== 0xd8) throw new AppError('La foto no es un JPG'); }
  const { lastInsertRowid: id } = db.prepare('INSERT INTO machines (name, maker, notes, look, model, stack_min, stack_step, stack_max, photo) VALUES (:name, :maker, :notes, :look, :model, :stack_min, :stack_step, :stack_max, :photo)').run(m);
  for (const e of ids) db.prepare('INSERT OR REPLACE INTO exercise_machines (exercise_id, machine_id) VALUES (?, ?)').run(e, id);
  dropOrphans(db);
  return { id };
}
export function unlinkMachine(db, id) { db.prepare('DELETE FROM exercise_machines WHERE exercise_id = ?').run(id); dropOrphans(db); }
export const machinePhoto = (db, id) => { const r = db.prepare('SELECT photo FROM machines WHERE id = ?').get(id); if (!r?.photo) throw new AppError('No hay foto', 404); return r.photo; };
export const restOf = (db, id, repsMax) => exerciseSettings(db, id).rest ?? defaultRest(repsMax);
