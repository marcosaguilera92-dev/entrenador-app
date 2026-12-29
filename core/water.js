// Agua y pesadas: lo que apunto, el objetivo de hoy y qué toca hacer ahora.
import { AppError, isoDate, num } from './util.js';
import { getSetting, setSetting } from './db.js';
import { addDays, clockMins, clockText, minsOf, weekday, today as todayOf } from './rules/dates.js';
import { waterGoal, waterAdvice, expectedBy, sweatTest, litres, SWEAT, BASE } from './rules/water.js';
import { weighPlan, weighNote, DEFAULT_DAYS } from './rules/weigh.js';
import { total } from './rules/nutrition.js';
import { planFor, getTargets } from './context.js';

const HOUR = /^([01]?\d|2[0-3]):[0-5]\d$/;
export function addWater(db, b, now) {
  const date = isoDate(b.date), ml = num(b.ml, { min: 10, max: 5000, int: true, name: 'Mililitros', need: true }), at = b.at && HOUR.test(b.at) ? b.at.padStart(5, '0') : date === todayOf(now) ? clockText(minsOf(now)) : '12:00';
  return { id: Number(db.prepare('INSERT INTO water (date, at, ml) VALUES (?, ?, ?)').run(date, at, ml).lastInsertRowid) };
}
export const removeWater = (db, id) => { db.prepare('DELETE FROM water WHERE id = ?').run(Number(id)); };
const drinksOn = (db, date) => db.prepare('SELECT * FROM water WHERE date = ? ORDER BY id').all(date).map((d) => ({ ...d, mins: clockMins(d.at) })).sort((a, b) => a.mins - b.mins);
const totalOn = (db, date) => db.prepare('SELECT SUM(ml) n FROM water WHERE date = ?').get(date).n ?? 0;

// Cuándo empieza y acaba el día, y los entrenos: lo apuntado manda sobre lo previsto. Antes de empezar
// el plan (semana 0) lo previsto es solo una vista previa: no cuenta
function dayShape(db, date) {
  const plan = planFor(db, date), items = plan.items.filter((i) => !i.removed && i.start), first = items.find((i) => i.type !== 'dormir'), bed = items.find((i) => i.type === 'dormir')?.start ?? '23:45', acts = db.prepare('SELECT kind, minutes FROM activities WHERE date = ?').all(date);
  const len = (i) => (i.end ? clockMins(i.end) - clockMins(i.start) : i.type === 'partido' ? 90 : 45), planned = plan.week ? items.filter((i) => i.type in SWEAT) : [], kinds = new Set(acts.map((a) => a.kind));
  const load = [...acts, ...planned.filter((i) => !kinds.has(i.type)).map((i) => ({ kind: i.type, minutes: len(i) }))].map((a) => ({ kind: a.kind, minutes: a.minutes }));
  return { wake: Math.min(540, first ? clockMins(first.start) - (first.type === 'desayuno' ? 15 : 60) : 540), bed: clockMins(bed), load, sessions: planned.filter((i) => i.type !== 'movilidad').map((i) => ({ kind: i.type, label: i.type === 'partido' ? 'El partido' : i.label.split(':')[0], start: clockMins(i.start), end: clockMins(i.start) + len(i) })) };
}
const sweatOf = (db) => JSON.parse(getSetting(db, 'sweat', '{}'));
export const goalOn = (db, date) => waterGoal(dayShape(db, date).load, { base: Number(getSetting(db, 'water_base', BASE)), sweat: sweatOf(db) }).goal;

export function waterDay(db, date, now) {
  const s = dayShape(db, date), g = waterGoal(s.load, { base: Number(getSetting(db, 'water_base', BASE)), sweat: sweatOf(db) }), drinks = drinksOn(db, date), isToday = date === todayOf(now);
  const expected = isToday ? Math.round(expectedBy(minsOf(now), { goal: g.goal, wake: s.wake, bed: s.bed })) : null;
  return { date, ...g, expected, drunk: drinks.reduce((a, d) => a + d.ml, 0), drinks, sweat: sweatOf(db), advice: isToday ? waterAdvice({ now: minsOf(now), wake: s.wake, bed: s.bed, goal: g.goal, drinks, sessions: s.sessions }) : null, evening: isToday && minsOf(now) >= Math.min(s.bed - 180, 20 * 60), bed: s.bed };
}
// Los últimos 7 días, para verlos juntos
export const waterWeek = (db, date) => Array.from({ length: 7 }, (_, i) => { const d = addDays(date, i - 6); return { date: d, ml: totalOn(db, d), goal: goalOn(db, d) }; });
// Medir cuánto sudo: ajusta el objetivo de los días con ese deporte
export function measureSweat(db, b) {
  const kind = b.kind in SWEAT ? b.kind : 'otro', o = { min: 30, max: 250, need: true }, r = sweatTest({ before: num(b.before, { ...o, name: 'Peso antes' }), after: num(b.after, { ...o, name: 'Peso después' }), drunk: num(b.drunk, { min: 0, max: 6000, name: 'Bebido' }) ?? 0, minutes: num(b.minutes, { min: 15, max: 300, int: true, name: 'Minutos', need: true }) });
  if (!r.ok) throw new AppError('Esos números no cuadran. Revisa los dos pesos: con la misma ropa y secándote el sudor.');
  setSetting(db, 'sweat', JSON.stringify({ ...sweatOf(db), [kind]: r.rate })); return r;
}

// ---------- Pesadas ----------
export const weighDays = (db) => JSON.parse(getSetting(db, 'weigh_days', JSON.stringify(DEFAULT_DAYS)));
export function weighDay(db, date, now) {
  const weights = db.prepare('SELECT date, weight FROM daily_log WHERE weight IS NOT NULL AND date <= ? ORDER BY date').all(date), today = weights.find((w) => w.date === date)?.weight ?? null, before = weights.filter((w) => w.date < date && w.date >= addDays(date, -7)).map((w) => w.weight);
  const avg = before.length ? before.reduce((a, b) => a + b, 0) / before.length : null, p = weighPlan(date, weighDays(db), weights.map((w) => w.date)), isToday = date === todayOf(now);
  return { ...p, weight: today, morning: isToday && minsOf(now) < 13 * 60, note: today == null ? null : weighNote({ weight: today, avg, ...reasons(db, date) }) };
}
// Lo de ayer que puede haber movido la báscula de hoy
function reasons(db, date) {
  const y = addDays(date, -1), up = [], down = [], t = getTargets(db), s = dayShape(db, y), eaten = db.prepare('SELECT e.meal, e.kcal, e.protein, e.carbs, e.fat, f.outside FROM meal_entries e LEFT JOIN foods f ON f.id = e.food_id WHERE e.date = ?').all(y), sum = total(eaten), meals = new Set(eaten.map((e) => e.meal)).size;
  const late = drinksOn(db, y).filter((d) => d.mins >= s.bed - 120).reduce((a, d) => a + d.ml, 0), water = totalOn(db, y), usual = db.prepare('SELECT SUM(carbs) c FROM meal_entries WHERE date >= ? AND date < ? GROUP BY date').all(addDays(y, -14), y).map((r) => r.c), hard = db.prepare("SELECT SUM(minutes) m FROM activities WHERE date = ? AND kind IN ('futbol', 'partido', 'boxeo')").get(y).m ?? 0;
  if (late >= 400) up.push(`anoche bebiste ${litres(late)} cerca de dormir`);
  if (eaten.some((e) => e.meal === 'cena' && e.outside)) up.push('cenaste fuera, que suele llevar más sal');
  if (sum.kcal > t.kcal + 300) up.push('ayer comiste más de lo normal'); else if (usual.length >= 4 && sum.carbs > usual.reduce((a, b) => a + b, 0) / usual.length + 120) up.push('ayer comiste más hidratos, y se guardan con agua');
  if (hard >= 60 && water > 0 && water < goalOn(db, y) * 0.7) down.push('ayer sudaste y bebiste poco');
  if (meals >= 3 && sum.kcal < t.kcal - 500) down.push('ayer comiste menos');
  return { up, down };
}
export function saveWeighDays(db, days) { const l = [...new Set((days ?? []).map(Number))].filter((d) => d >= 0 && d <= 6).sort(); if (l.length < 3) throw new AppError('Elige al menos 3 días: con menos, la media no es fiable'); setSetting(db, 'weigh_days', JSON.stringify(l)); }
export const waterAverage = (db, from, to) => { const r = db.prepare('SELECT date, SUM(ml) n FROM water WHERE date BETWEEN ? AND ? GROUP BY date').all(from, to); return { days: r.length, ml: r.length ? Math.round(r.reduce((a, x) => a + x.n, 0) / r.length) : null }; };
