// Comida: alimentos guardados, despensa y lo que como cada día. Los platos y el menú están en menu.js.
import { AppError, isoDate, num, text, round, kc } from './util.js';
import { setSetting } from './db.js';
import { portion, total, remaining, toPer100, checkFood, MACROS, MEALS, KCAL_FLOOR } from './rules/nutrition.js';
import { parseMeal, sameFood } from './rules/foodtext.js';
import { getTargets } from './context.js';

// Guarda proteína y peso objetivo, y devuelve las calorías (las guarda setKcal, que apunta el cambio)
export function saveTargets(db, b) {
  const cur = getTargets(db), read = (k, o) => (k in b ? num(b[k], o) ?? cur[k] : cur[k]);
  const kcal = read('kcal', { min: 0, max: 6000, int: true, name: 'Calorías' });
  if (kcal < KCAL_FLOOR) throw new AppError(`No bajes de ${kc(KCAL_FLOOR)} kcal por tu cuenta. Para eso, consulta a un dietista-nutricionista.`);
  const min = read('proteinMin', { min: 40, max: 300, int: true, name: 'Proteína mínima' }), max = read('proteinMax', { min: 40, max: 300, int: true, name: 'Proteína máxima' });
  if (min > max) throw new AppError('La proteína mínima no puede ser mayor que la máxima');
  const goal = read('weightGoal', { min: 40, max: 150, name: 'Peso objetivo' });
  setSetting(db, 'protein_min', min); setSetting(db, 'protein_max', max); setSetting(db, 'weight_goal', goal);
  return kcal;
}

const entriesOf = (db, date) => db.prepare('SELECT id, meal, food_id, name, grams, unit, kcal, protein, carbs, fat, estimated FROM meal_entries WHERE date = ? ORDER BY id').all(date)
  .map((e) => ({ ...e, estimated: Boolean(e.estimated) }));

export function foodSummary(db, date) {
  const targets = getTargets(db), entries = entriesOf(db, date), sum = total(entries);
  return { targets, total: sum, left: remaining(sum, targets), count: entries.length, estimated: entries.some((e) => e.estimated) };
}

// Alimentos sin borrar; primero los que más recientemente he comido. usual_g: lo que me suelo poner
// (la mediana de las últimas 5 veces, si hay al menos 2; mira solo el último mes, para ir rápido)
export function listFoods(db) {
  const eaten = new Map(); for (const e of db.prepare('SELECT food_id, grams FROM meal_entries WHERE food_id IS NOT NULL AND grams > 0 ORDER BY id DESC LIMIT 500').all()) { const l = eaten.get(e.food_id) ?? []; if (l.length < 5) l.push(e.grams); eaten.set(e.food_id, l); }
  const usual = (l) => (l?.length >= 2 ? Math.round([...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]) : null);
  return db.prepare(`SELECT f.*, (SELECT MAX(e.id) FROM meal_entries e WHERE e.food_id = f.id) AS last_used
    FROM foods f WHERE deleted = 0 ORDER BY last_used IS NULL, last_used DESC, name COLLATE NOCASE`).all()
    .map(({ deleted, last_used, ...f }) => ({ ...f, estimated: Boolean(f.estimated), pantry: Boolean(f.pantry), outside: Boolean(f.outside), usual_g: usual(eaten.get(f.id)) }));
}
export const getFood = (db, id) => {
  const f = db.prepare('SELECT * FROM foods WHERE id = ? AND deleted = 0').get(num(id, { min: 1, max: 1e12, int: true, name: 'Alimento' }) ?? 0);
  if (!f) throw new AppError('Ese alimento ya no está guardado', 404);
  return f;
};

function readFood(b) {
  const f = {
    name: text(b.name, 'Nombre'), brand: text(b.brand, 'Marca', { optional: true }), unit: b.unit === 'ml' ? 'ml' : 'g',
    kcal: num(b.kcal, { min: 0, max: 900, name: 'Kcal por 100' }), protein: num(b.protein, { min: 0, max: 100, name: 'Proteína' }),
    carbs: num(b.carbs, { min: 0, max: 100, name: 'Hidratos' }), fat: num(b.fat, { min: 0, max: 100, name: 'Grasa' }),
    serving_g: num(b.serving_g, { min: 0, max: 5000, name: 'Ración' }) || null, package_g: num(b.package_g, { min: 0, max: 50000, name: 'Envase' }) || null,
    estimated: b.estimated ? 1 : 0, pantry: b.pantry && !b.outside ? 1 : 0, outside: b.outside ? 1 : 0, auto: b.auto && !b.pantry ? 1 : 0,
  };
  if (f.kcal === null) throw new AppError('Faltan las kcal por 100');
  if (f.protein === null) throw new AppError('Falta la proteína por 100');
  return f;
}
const insertFood = (db, f) => Number(db.prepare(`INSERT INTO foods (name, brand, unit, kcal, protein, carbs, fat, serving_g, package_g, estimated, pantry, outside, auto)
  VALUES (:name, :brand, :unit, :kcal, :protein, :carbs, :fat, :serving_g, :package_g, :estimated, :pantry, :outside, :auto)`).run(f).lastInsertRowid);

// Convierte lo que manda la pantalla en una línea del registro. Los números de un alimento
// guardado salen siempre de la base de datos, no de lo que diga la pantalla.
function readEntry(db, it) {
  const grams = num(it.grams, { min: 0.1, max: 5000, name: 'Gramos' });
  if (it.food_id) {
    const f = getFood(db, it.food_id);
    if (grams === null) throw new AppError(`Faltan los gramos de ${f.name}`);
    return { food_id: f.id, name: f.name, grams, unit: f.unit, ...portion(f, grams), estimated: f.estimated || it.estimated ? 1 : 0 };
  }
  const name = text(it.name, 'Nombre');
  if (it.per100) { // estimado por la IA
    if (grams === null) throw new AppError(`Faltan los gramos de ${name}`);
    const food = readFood({ ...it.per100, name, estimated: true, auto: true, outside: it.outside, serving_g: it.outside ? grams : null });
    const food_id = it.remember ? insertFood(db, food) : null;
    return { food_id, name, grams, unit: 'g', ...portion(food, grams), estimated: 1 };
  }
  const e = { // apuntado a mano: los totales de lo que he comido
    food_id: null, name, grams, unit: 'g', kcal: num(it.kcal, { min: 0, max: 6000, name: 'Kcal' }), protein: num(it.protein, { min: 0, max: 500, name: 'Proteína' }),
    carbs: num(it.carbs, { min: 0, max: 1000, name: 'Hidratos' }), fat: num(it.fat, { min: 0, max: 500, name: 'Grasa' }), estimated: it.estimated ? 1 : 0,
  };
  if (e.kcal === null) throw new AppError('Faltan las kcal');
  if (e.protein === null) throw new AppError('Falta la proteína. Si no la sabes, pon 0');
  return e;
}

// ---------- Lo que se puede pedir desde la pantalla ----------
export const createFood = (db, b) => ({ id: insertFood(db, readFood(b)) });
export function updateFood(db, id, b) {
  db.prepare(`UPDATE foods SET name = :name, brand = :brand, unit = :unit, kcal = :kcal, protein = :protein, carbs = :carbs, fat = :fat,
    serving_g = :serving_g, package_g = :package_g, estimated = :estimated, pantry = :pantry, outside = :outside WHERE id = :id`).run({ ...readFood(b), id: getFood(db, id).id });
}
// Lo ya comido no cambia. Si nunca lo he comido, no queda nada
export const removeFood = (db, id) => { const f = getFood(db, id); db.prepare('UPDATE foods SET deleted = 1, pantry = 0 WHERE id = ?').run(f.id); forgetFood(db, f.id); };
// Me gusta (1), no me gusta (-1) o nada (0)
export const likeFood = (db, id, liked) => { db.prepare('UPDATE foods SET liked = ? WHERE id = ?').run(Math.sign(Number(liked) || 0), getFood(db, id).id); };
export const setPantry = (db, id, on) => { db.prepare('UPDATE foods SET pantry = :on, auto = CASE WHEN :on THEN 0 ELSE auto END WHERE id = :id').run({ on: on ? 1 : 0, id: getFood(db, id).id }); }; // lo que tengo en casa ya no es de paso

export function foodDay(db, date) {
  const entries = entriesOf(db, date);
  return { date, ...foodSummary(db, date), meals: Object.entries(MEALS).map(([key, name]) => { const own = entries.filter((e) => e.meal === key); return { key, name, entries: own, total: total(own) }; }) };
}
export function addEntries(db, b) {
  const date = isoDate(b.date);
  if (!Object.hasOwn(MEALS, b.meal ?? '')) throw new AppError('Elige en qué comida va');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 40) throw new AppError('No hay nada que apuntar');
  return { ids: b.items.map((it) => Number(db.prepare(`INSERT INTO meal_entries (date, meal, food_id, name, grams, unit, kcal, protein, carbs, fat, estimated)
      VALUES (:date, :meal, :food_id, :name, :grams, :unit, :kcal, :protein, :carbs, :fat, :estimated)`).run({ date, meal: b.meal, ...readEntry(db, it || {}) }).lastInsertRowid)) };
}
const entry = (db, id) => { const e = db.prepare('SELECT * FROM meal_entries WHERE id = ?').get(Number(id)); if (!e) throw new AppError('Eso ya no está apuntado', 404); return e; };
export function resizeEntry(db, id, b) {
  const e = entry(db, id), grams = num(b.grams, { min: 0.1, max: 5000, name: 'Gramos', need: true });
  if (!e.grams) throw new AppError('Eso se apuntó sin gramos');
  const [kcal, protein, carbs, fat] = MACROS.map((n) => (e[n] == null ? null : round((e[n] * grams) / e.grams, 1)));
  db.prepare('UPDATE meal_entries SET grams = ?, kcal = ?, protein = ?, carbs = ?, fat = ? WHERE id = ?').run(grams, kcal, protein, carbs, fat, e.id);
}
// Borra del todo un alimento, si no lo usa nada: ni lo comido ni un plato
const inDish = (db, id) => db.prepare('SELECT items FROM recipes').all().some((r) => JSON.parse(r.items).some((i) => i.food_id === id));
export const forgetFood = (db, id) => { if (!db.prepare('SELECT 1 x FROM meal_entries WHERE food_id = ?').get(id) && !inDish(db, id)) db.prepare('DELETE FROM foods WHERE id = ?').run(id); };
// Estimados que ni he comido ni tengo en casa: restos de algo que se borró
export const leftovers = (db) => db.prepare('SELECT id, name FROM foods WHERE deleted = 0 AND estimated = 1 AND pantry = 0 AND liked = 0 AND id NOT IN (SELECT food_id FROM meal_entries WHERE food_id IS NOT NULL)').all().filter((f) => !inDish(db, f.id));
// Quitar algo comido lo borra entero: también lo que se guardó con ello en mis alimentos, y deja de contar como plato comido
export function removeEntry(db, id) {
  const e = entry(db, id); db.prepare('DELETE FROM meal_entries WHERE id = ?').run(e.id);
  const f = e.food_id && db.prepare('SELECT * FROM foods WHERE id = ?').get(e.food_id); if (f && !f.liked && (f.auto || f.outside || f.deleted)) forgetFood(db, f.id);
  if (!db.prepare('SELECT 1 x FROM meal_entries WHERE date = ? AND meal = ?').get(e.date, e.meal)) db.prepare("DELETE FROM dish_log WHERE date = ? AND meal = ? AND what = 'comido'").run(e.date, e.meal);
}

export async function readLabel(ai, photo) {
  const read = await ai.readLabel(photo), food = toPer100(read);
  return { food: { ...food, unit: read.base === '100ml' ? 'ml' : 'g' }, warnings: checkFood(food) };
}
export async function parseText(db, ai, raw) {
  const { items, unknown } = parseMeal(text(raw, 'Qué has comido', { max: 500 }), listFoods(db));
  let estimates = [], aiError = null;
  if (unknown.length) { // solo se pregunta a la IA por lo que no tengo guardado
    try { estimates = await ai.estimateMeal(unknown.join('\n')); } catch (e) { if (!e.status) throw e; aiError = e.message; }
  }
  return { items, estimates, unknown: estimates.length ? [] : unknown, aiError };
}
export async function readDish(db, ai, photo) {
  const foods = listFoods(db), seen = await ai.estimateDish(photo, foods.slice(0, 150).map((f) => f.name));
  if (!seen.length) throw new AppError('No veo comida en la foto. Prueba con otra o escríbelo.', 422);
  return { items: seen.map((it) => { const f = sameFood(it.name, foods); return f ? { food_id: f.id, grams: it.grams, estimated: true } : it; }) };
}
