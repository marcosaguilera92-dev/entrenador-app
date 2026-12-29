// Sensaciones del día, actividades (fútbol, boxeo, cinta…), carga de la semana y memoria.
import { AppError, isoDate, num, text, oneOf, round } from './util.js';
import { addDays, daysBetween, mondayOf } from './rules/dates.js';
import { KINDS, sessionLoad, readiness } from './rules/load.js';

const FIELDS = {
  weight: { min: 30, max: 250, name: 'Peso' }, steps: { min: 0, max: 100000, int: true, name: 'Pasos' }, sleep_h: { min: 0, max: 16, name: 'Horas de sueño' },
  energy: { min: 1, max: 5, int: true, name: 'Energía' }, soreness: { min: 1, max: 5, int: true, name: 'Agujetas' },
};
export function saveLog(db, rawDate, b) {
  const date = isoDate(rawDate); db.prepare('INSERT OR IGNORE INTO daily_log (date) VALUES (?)').run(date);
  const set = (k, v) => db.prepare(`UPDATE daily_log SET ${k} = ? WHERE date = ?`).run(v, date);
  for (const [k, o] of Object.entries(FIELDS)) if (k in b) set(k, num(b[k], o));
  for (const k of ['unwell', 'light']) if (k in b) set(k, b[k] ? 1 : 0);
  if ('note' in b) set('note', text(b.note, 'Nota', { optional: true, max: 500 }));
}
export const getLog = (db, date) => db.prepare('SELECT * FROM daily_log WHERE date = ?').get(date) ?? { date, unwell: 0, light: 0 };

export const activitiesOn = (db, date) => db.prepare('SELECT * FROM activities WHERE date = ? ORDER BY id').all(date).map((a) => ({ ...a, name: KINDS[a.kind] ?? a.kind }));
export function addActivity(db, b) {
  const a = { date: isoDate(b.date), kind: oneOf(b.kind, Object.keys(KINDS), 'Actividad'), minutes: num(b.minutes, { min: 1, max: 400, int: true, name: 'Minutos', need: true }), rpe: num(b.rpe, { min: 1, max: 10, int: true, name: 'Esfuerzo' }), note: text(b.note, 'Nota', { optional: true, max: 300 }) };
  return { id: db.prepare('INSERT INTO activities (date, kind, minutes, rpe, note) VALUES (:date, :kind, :minutes, :rpe, :note)').run(a).lastInsertRowid };
}
export const removeActivity = (db, id) => { db.prepare('DELETE FROM activities WHERE id = ?').run(Number(id)); };

const loadBetween = (db, a, b) => db.prepare('SELECT minutes, rpe FROM activities WHERE date BETWEEN ? AND ?').all(a, b).reduce((s, x) => s + sessionLoad(x), 0);
// Carga de los últimos 7 días y la habitual: media de las 4 semanas anteriores (si hay al menos 2 con datos)
export function loadSummary(db, date) {
  const week = loadBetween(db, addDays(date, -6), date), before = [1, 2, 3, 4].map((i) => loadBetween(db, addDays(date, -6 - 7 * i), addDays(date, -7 * i))).filter((x) => x > 0);
  return { week, usual: before.length >= 2 ? Math.round(before.reduce((a, b) => a + b, 0) / before.length) : null };
}
export function feeling(db, date) {
  const load = loadSummary(db, date);
  return { load, ...readiness(getLog(db, date), load.week, load.usual) };
}

export function weekSteps(db, date, goal) {
  const monday = mondayOf(date), rows = db.prepare('SELECT steps FROM daily_log WHERE date BETWEEN ? AND ? AND steps IS NOT NULL').all(monday, addDays(monday, 6));
  return { average: rows.length ? round(rows.reduce((a, r) => a + r.steps, 0) / rows.length) : null, days: rows.length, goal };
}

// Mi media: la de los últimos 7 días terminados. El de hoy va aparte, porque aún no ha acabado
export function stepsView(db, date, today, goal) {
  const end = date === today ? addDays(date, -1) : date, rows = new Map(db.prepare('SELECT date, steps FROM daily_log WHERE steps IS NOT NULL AND date BETWEEN ? AND ?').all(addDays(end, -27), date).map((r) => [r.date, r.steps]));
  const last = (n, to = end) => Array.from({ length: n }, (_, i) => addDays(to, i - n + 1)), mean = (days) => { const v = days.map((d) => rows.get(d)).filter((x) => x != null); return { average: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null, days: v.length }; };
  const monday = mondayOf(date), sofar = Array.from({ length: daysBetween(monday, date) }, (_, i) => rows.get(addDays(monday, i))), left = 7 - sofar.length, need = sofar.some((x) => x == null) ? null : Math.ceil((goal * 7 - sofar.reduce((a, b) => a + b, 0)) / left / 100) * 100;
  const best = [...rows].reduce((a, r) => (!a || r[1] > a[1] ? r : a), null);
  return { goal, day: rows.get(date) ?? null, week: mean(last(7)), before: mean(last(7, addDays(end, -7))), month: mean(last(28)), best: best ? { date: best[0], steps: best[1] } : null, need: sofar.length && need > 0 && need < goal * 2.2 ? need : null, daysLeft: left, days: last(14, date).map((d) => ({ date: d, steps: rows.get(d) ?? null })) };
}
export function saveSteps(db, list) { if (!Array.isArray(list) || !list.length) throw new AppError('No hay pasos que guardar'); for (const d of list) saveLog(db, d.date, { steps: num(d.steps, { ...FIELDS.steps, need: true }) }); }
// Solo sé la media de la semana (la que enseña Salud): la reparte entre los días que no tengo
export function saveStepsAverage(db, today, average) {
  const avg = num(average, { ...FIELDS.steps, name: 'Media de pasos', need: true }), days = Array.from({ length: 7 }, (_, i) => addDays(today, -7 + i)), have = days.map((d) => getLog(db, d).steps ?? null), empty = days.filter((_, i) => have[i] == null); if (!empty.length) throw new AppError('Ya tienes los 7 días apuntados');
  const each = Math.max(0, Math.round((avg * 7 - have.reduce((a, b) => a + (b ?? 0), 0)) / empty.length)); for (const d of empty) saveLog(db, d, { steps: each });
}

// ---------- Memoria del entrenador: lo que le cuento y conviene recordar ----------
export const NOTE_KINDS = { contexto: 'Sobre ti', molestia: 'Molestias', gusto: 'Gustos y comida', horario: 'Horario', otro: 'Otros' };
export const listNotes = (db) => db.prepare('SELECT * FROM notes ORDER BY id DESC').all();
export function addNote(db, date, b) {
  const kind = Object.hasOwn(NOTE_KINDS, b.kind ?? '') ? b.kind : 'otro', body = text(b.body, 'Nota', { max: 400 });
  const old = db.prepare('SELECT id FROM notes WHERE body = ?').get(body); if (old) return { id: old.id, old: true };
  if (db.prepare('SELECT COUNT(*) n FROM notes').get().n >= 200) throw new AppError('La memoria está llena. Borra alguna nota.');
  return { id: db.prepare('INSERT INTO notes (date, kind, body) VALUES (?, ?, ?)').run(date, kind, body).lastInsertRowid };
}
export const removeNote = (db, id) => { db.prepare('DELETE FROM notes WHERE id = ?').run(Number(id)); };
