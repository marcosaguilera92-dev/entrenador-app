// Platos y menú de cada día. Elige con lo que hay en casa, se rehace con lo que voy comiendo y
// aprende: lo que como, lo que rechazo, mis costumbres y cuánto pesa cada comida en mi día.
import { AppError, isoDate, num, text } from './util.js';
import { MEALS, THE_MEAL, portion, total } from './rules/nutrition.js';
import { SHARES, TIMES, learnShares, slotEnds, budget, fitDish, rankDishes, planDay } from './rules/menu.js';
import { addDays, daysBetween, clockMins, minsOf, weekday, today as todayOf, DAY_KEYS } from './rules/dates.js';
import { getPlan, getTargets, planFor } from './context.js';
import { listFoods, getFood, addEntries, foodSummary } from './food.js';
import { listNotes } from './wellness.js';

const KEYS = Object.keys(MEALS), LIST = new Intl.ListFormat('es', { type: 'conjunction' });
const mealKey = (m) => { if (!Object.hasOwn(MEALS, m ?? '')) throw new AppError('Elige para qué comida'); return m; };
const median = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const worksOn = (db, date) => (getPlan(db).schedule[DAY_KEYS[weekday(date)]] ?? []).some((i) => i.type === 'trabajo');

// Hora de cada comida: la del horario; si no está, una normal
export function mealTimes(db, date) {
  const items = planFor(db, date).items; return Object.fromEntries(KEYS.map((k) => [k, items.find((i) => i.type === k && i.start)?.start ?? TIMES[k]]));
}
// La comida que toca a esta hora
export function mealNow(db, date, now) { const t = minsOf(now), ends = slotEnds(mealTimes(db, date)); return KEYS.find((k) => t < ends[k]) ?? 'cena'; }

// ---------- Platos ----------
function readDish(db, b, date) {
  if (!Array.isArray(b.items) || !b.items.length) throw new AppError('El plato no tiene ingredientes');
  const items = b.items.map((i) => ({ food_id: getFood(db, i.food_id).id, grams: num(i.grams, { min: 1, max: 5000, name: 'Gramos', need: true }), unit_g: num(i.unit_g, { min: 1, max: 1000, name: 'Pieza' }) })), list = (l, n, m) => JSON.stringify((l ?? []).map((x) => String(x).slice(0, m)).slice(0, n));
  return { name: text(b.name, 'Nombre'), minutes: num(b.minutes, { min: 1, max: 600, int: true, name: 'Minutos' }), items: JSON.stringify(items), steps: list(b.steps, 12, 400), extras: list(b.extras, 10, 40), meals: JSON.stringify((b.meals ?? []).filter((m) => MEALS[m])), created: date };
}
// Si ya hay uno con ese nombre, se actualiza en vez de repetirlo
export function saveDish(db, b, date) {
  const d = readDish(db, b, date), old = db.prepare('SELECT id, meals FROM recipes WHERE name = ? COLLATE NOCASE').get(d.name);
  if (old) { d.meals = JSON.stringify([...new Set([...JSON.parse(old.meals), ...JSON.parse(d.meals)])]); db.prepare('UPDATE recipes SET minutes = :minutes, items = :items, steps = :steps, extras = :extras, meals = :meals WHERE id = :id').run({ ...d, id: old.id }); return { id: old.id }; }
  return { id: Number(db.prepare('INSERT INTO recipes (name, minutes, items, steps, extras, meals, created) VALUES (:name, :minutes, :items, :steps, :extras, :meals, :created)').run(d).lastInsertRowid), made: true };
}
export function removeDish(db, id) { db.prepare('DELETE FROM recipes WHERE id = ?').run(Number(id)); db.prepare('DELETE FROM dish_log WHERE dish = ?').run(`r${id}`); db.prepare('UPDATE menu SET pick = NULL WHERE pick = ?').run(`r${id}`); }
export const likeDish = (db, id, liked) => { db.prepare('UPDATE recipes SET liked = ? WHERE id = ?').run(Math.sign(Number(liked) || 0), Number(id)); };

export function listDishes(db, foods = listFoods(db)) {
  const by = new Map(foods.map((f) => [f.id, f]));
  return db.prepare('SELECT * FROM recipes ORDER BY id DESC').all().map((r) => {
    const all = JSON.parse(r.items), items = all.filter((i) => by.has(i.food_id)).map((i) => { const f = by.get(i.food_id); return { ...i, food: f, name: f.name, unit: f.unit, home: f.pantry }; });
    return { id: r.id, key: `r${r.id}`, name: r.name, minutes: r.minutes, steps: JSON.parse(r.steps), extras: JSON.parse(r.extras), meals: JSON.parse(r.meals), liked: r.liked, items, complete: items.length === all.length, total: total(items.map((i) => portion(i.food, i.grams))) };
  });
}

// Costumbres: lo que he comido igual 3 veces o más en 4 semanas, en días parecidos (de trabajo o no)
export function habits(db, date, foods = listFoods(db)) {
  const by = new Map(foods.map((f) => [f.id, f])), work = worksOn(db, date), groups = new Map(), out = {};
  for (const e of db.prepare('SELECT date, meal, food_id, grams FROM meal_entries WHERE date >= ? AND date < ? ORDER BY id').all(addDays(date, -28), date)) { const k = `${e.date}|${e.meal}`; groups.set(k, [...(groups.get(k) ?? []), e]); }
  for (const [k, list] of groups) {
    const [d, meal] = k.split('|'); if (worksOn(db, d) !== work) continue;
    const m = out[meal] ??= { days: 0, seen: new Map() }; m.days += 1; if (list.some((e) => !by.has(e.food_id) || !e.grams)) continue;
    const sig = [...new Set(list.map((e) => e.food_id))].sort((a, b) => a - b).join('+'), h = m.seen.get(sig) ?? { n: 0, grams: {} }; h.n += 1; for (const e of list) (h.grams[e.food_id] ??= []).push(e.grams); m.seen.set(sig, h);
  }
  return Object.entries(out).flatMap(([meal, m]) => [...m.seen].filter(([, h]) => h.n >= 3 && h.n / m.days >= 0.4).map(([sig, h]) => {
    const items = sig.split('+').map((id) => { const food = by.get(Number(id)); return { food_id: food.id, food, name: food.name, unit: food.unit, home: food.pantry || food.outside, grams: median(h.grams[id]), unit_g: null }; });
    return { id: null, key: `h${meal}:${sig}`, name: LIST.format(items.map((i, n) => (n ? i.name.toLowerCase() : i.name))), minutes: null, steps: [], extras: [], meals: [meal], liked: 0, habit: h.n / m.days, times: h.n, work, fixed: true, items, complete: true };
  }));
}

// Todo lo que se puede poner en el menú de un día, con lo que sé de cada plato
function candidates(db, date, foods) {
  const log = db.prepare('SELECT dish, date, meal, what FROM dish_log WHERE date <= ?').all(date), planned = db.prepare('SELECT date, pick FROM menu WHERE pick IS NOT NULL AND skipped = 0 AND date >= ? AND date < ?').all(addDays(date, -3), date);
  const sig = (d) => d.items.map((i) => i.food_id).sort((a, b) => a - b).join('+'), dishes = listDishes(db, foods).filter((d) => d.complete), known = new Set(dishes.map(sig));
  return [...dishes, ...habits(db, date, foods).filter((h) => !known.has(sig(h)))].filter((d) => d.items.every((i) => (i.food.pantry || (d.habit && i.food.outside)) && i.food.liked >= 0)).map((d) => {
    const own = log.filter((l) => l.dish === d.key), last = (l) => (l.length ? Math.max(0, daysBetween(l.map((x) => x.date).sort().at(-1), date)) : null), eaten = own.filter((l) => l.what === 'comido'), no = own.filter((l) => l.what === 'no');
    const ate = [last(eaten), last(planned.filter((p) => p.pick === d.key))].filter((x) => x !== null);
    return { ...d, id: d.key, stats: { eaten: ate.length ? Math.min(...ate) : null, times: eaten.length, recent: eaten.filter((l) => daysBetween(l.date, date) <= 14).length, skipped: last(no), skips: no.length } };
  });
}

function sharesOf(db, date) {
  const days = {}; for (const e of db.prepare('SELECT date, meal, SUM(kcal) k FROM meal_entries WHERE date >= ? AND date < ? GROUP BY date, meal').all(addDays(date, -28), date)) (days[e.date] ??= {})[e.meal] = e.k;
  return learnShares(Object.values(days).filter((d) => Object.keys(d).length >= 3));
}

// ---------- El menú ----------
// Estado de cada comida: hecho, saltada, pendiente o sin_apuntar (ya pasó y no sé qué comí)
function slotsOf(db, date, now) {
  const t = todayOf(now), times = mealTimes(db, date), ends = slotEnds(times), rows = new Map(db.prepare('SELECT * FROM menu WHERE date = ?').all(date).map((r) => [r.meal, r]));
  const done = new Set(db.prepare('SELECT DISTINCT meal FROM meal_entries WHERE date = ?').all(date).map((r) => r.meal));
  return KEYS.map((key) => { const r = rows.get(key); return { key, name: MEALS[key], time: times[key], pick: r?.pick ?? null, banned: r ? JSON.parse(r.banned) : [], state: done.has(key) ? 'hecho' : r?.skipped ? 'saltada' : date > t ? 'pendiente' : date < t ? 'pasado' : minsOf(now) < ends[key] ? 'pendiente' : 'sin_apuntar' }; })
    .sort((a, b) => clockMins(a.time) - clockMins(b.time));
}
const pickFor = (db, date, meal, pick) => db.prepare('INSERT INTO menu (date, meal, pick) VALUES (?, ?, ?) ON CONFLICT(date, meal) DO UPDATE SET pick = excluded.pick').run(date, meal, pick);
const publicDish = (d, fit) => d && { key: d.key, id: d.id?.startsWith('r') ? Number(d.id.slice(1)) : null, name: d.name, minutes: d.minutes, steps: d.steps, extras: d.extras, liked: d.liked, habit: d.habit ? { times: d.times, work: d.work } : null, total: fit.total, fits: fit.fits, items: d.items.map((i, n) => ({ food_id: i.food_id, name: i.name, unit: i.unit, grams: fit.grams[n], unit_g: i.unit_g ?? null, kcal: Math.round((i.food.kcal * fit.grams[n]) / 100), estimated: Boolean(i.food.estimated) })) };

// El menú de un día, ya ajustado a lo que he comido. Guarda los platos elegidos para que no bailen.
export function menuDay(db, date, now) {
  isoDate(date); const foods = listFoods(db), sum = foodSummary(db, date), slots = slotsOf(db, date, now), dishes = candidates(db, date, foods), shares = sharesOf(db, date);
  const { plan, forecast } = planDay({ slots, eaten: sum.total, targets: sum.targets, shares, dishes, date }); let changed = false;
  for (const s of slots) { const p = plan[s.key]; if (p?.dish && p.dish.id !== s.pick) { pickFor(db, date, s.key, p.dish.id); changed = true; } }
  // need: comidas para las que hacen falta platos nuevos, porque no quedan o porque ya los he repetido todos
  const home = foods.filter((f) => f.pantry).length, need = home < 3 ? [] : KEYS.filter((k) => { const own = dishes.filter((d) => d.meals.includes(k) && d.liked >= 0 && !d.habit); return (plan[k] && !plan[k].dish) || own.length < 2 || (own.length < 8 && !own.some((d) => (d.stats.eaten ?? 99) > 2)); });
  return { date, home, need, changed, targets: sum.targets, eaten: sum.total, left: sum.left, forecast, shares,
    slots: slots.map(({ banned, pick, ...s }) => ({ ...s, budget: plan[s.key]?.budget ?? null, dish: publicDish(plan[s.key]?.dish, plan[s.key]?.fit) })) };
}

const row = (db, date, meal) => db.prepare('SELECT * FROM menu WHERE date = ? AND meal = ?').get(isoDate(date), mealKey(meal)) ?? { date, meal, pick: null, skipped: 0, banned: '[]' };
export function putRow(db, r) { db.prepare('INSERT OR REPLACE INTO menu (date, meal, pick, skipped, banned) VALUES (:date, :meal, :pick, :skipped, :banned)').run(r); }
// Otros platos posibles para esa comida, del que mejor encaja al que peor
export function otherDishes(db, date, meal, now) {
  const m = menuDay(db, date, now), s = m.slots.find((x) => x.key === mealKey(meal)), b = s.budget ?? budget({ kcal: m.targets.kcal, protein: m.targets.proteinMin }, m.shares, meal, KEYS), r = row(db, date, meal);
  return rankDishes(candidates(db, date, listFoods(db)), meal, b, { date, used: new Set(m.slots.filter((x) => x.key !== meal && x.dish).map((x) => x.dish.key)), banned: new Set([...JSON.parse(r.banned), r.pick]) }).map(({ dish, fit }) => publicDish(dish, fit));
}
// Cambia el plato de una comida. reason: 'no_apetece' (hoy), 'no_gusta' (nunca más) u 'otro'. pick: uno
// concreto. Si no queda ninguno, la comida se queda sin plato y se pide uno nuevo.
export function swapDish(db, date, meal, { reason = 'otro', pick = null }, now) {
  const r = row(db, date, meal), before = { ...r }, next = pick ?? otherDishes(db, date, meal, now)[0]?.key ?? null; let log = null, liked = null; // log y liked: para poder deshacerlo entero
  if (pick && !candidates(db, date, listFoods(db)).some((d) => d.key === pick)) throw new AppError('Ese plato no se puede hacer con lo que tienes en casa');
  if (r.pick && r.pick !== next) {
    r.banned = JSON.stringify([...new Set([...JSON.parse(r.banned), r.pick])]);
    if (reason !== 'otro') log = Number(db.prepare("INSERT INTO dish_log (dish, date, meal, what) VALUES (?, ?, ?, 'no')").run(r.pick, date, meal).lastInsertRowid);
    if (reason === 'no_gusta' && r.pick.startsWith('r')) { const id = Number(r.pick.slice(1)); liked = { id, prev: db.prepare('SELECT liked FROM recipes WHERE id = ?').get(id)?.liked ?? 0 }; likeDish(db, id, -1); }
  }
  putRow(db, { ...r, pick: next, skipped: 0, banned: JSON.stringify(JSON.parse(r.banned).filter((k) => k !== next)) }); return { before, log, liked };
}
// Deshace un cambio de menú: el plato que había, y como si no se hubiera rechazado
export function undoSwap(db, { row: r, log, liked, dish }) {
  putRow(db, r); if (log) db.prepare('DELETE FROM dish_log WHERE id = ?').run(log); if (liked) likeDish(db, liked.id, liked.prev); if (dish) removeDish(db, dish);
}
export function skipMeal(db, date, meal, on) { const r = row(db, date, meal); putRow(db, { ...r, skipped: on ? 1 : 0 }); return { before: r }; }

// Me lo he comido: lo apunta con los gramos de hoy (o los que diga) y lo recuerda
export function eatPlanned(db, date, meal, items, now) {
  const s = menuDay(db, date, now).slots.find((x) => x.key === mealKey(meal)), d = s?.dish; if (!d) throw new AppError('Ahí no hay ningún plato puesto');
  const { ids } = addEntries(db, { date, meal, items: items ?? d.items.map((i) => ({ food_id: i.food_id, grams: i.grams })) });
  db.prepare("INSERT INTO dish_log (dish, date, meal, what) VALUES (?, ?, ?, 'comido')").run(d.key, date, meal); return { ids, name: d.name };
}

// ---------- Pedir platos nuevos a la IA ----------
export function mealBudget(db, date, meal, now) {
  const m = menuDay(db, isoDate(date), now), s = m.slots.find((x) => x.key === mealKey(meal)), open = m.slots.filter((x) => x.state === 'pendiente' || x.state === 'sin_apuntar').length;
  return { ...(s.budget ?? budget({ kcal: m.left.kcal, protein: m.left.protein }, m.shares, meal, [meal])), left: m.left, meals: Math.max(1, open) };
}
const tastes = (db, foods, dishes) => [...listNotes(db).filter((n) => n.kind === 'gusto').map((n) => n.body), ...foods.filter((f) => f.liked).map((f) => `${f.liked > 0 ? 'Le gusta' : 'No le gusta'}: ${f.name}`), ...dishes.filter((d) => d.liked).slice(0, 20).map((d) => `${d.liked > 0 ? 'Le gustó' : 'No quiere más'}: ${d.name}`)].slice(0, 40);
const homeFoods = (db) => { const f = listFoods(db).filter((x) => x.pantry && x.liked >= 0); if (f.length < 3) throw new AppError('Marca al menos 3 alimentos como "En casa" para poder proponerte platos.'); return f; };

// Tres ideas para una comida concreta. No las guarda: las enseña para elegir.
export async function cook(db, ai, b, now) {
  const pantry = homeFoods(db), date = isoDate(b.date), own = mealBudget(db, date, b.meal, now), kcal = num(b.kcal, { min: 150, max: 2000, int: true, name: 'Calorías' }) ?? own.kcal, protein = num(b.protein, { min: 0, max: 150, int: true, name: 'Proteína' }) ?? own.protein, foods = listFoods(db);
  const ideas = await ai.dishes({ pantry, meals: [{ key: b.meal, name: MEALS[b.meal], kcal, protein, time: mealTimes(db, date)[b.meal] }], count: 3, wish: text(b.wish, 'Qué te apetece', { optional: true, max: 200 }), tastes: tastes(db, foods, listDishes(db, foods)) });
  const recipes = ideas.map((r) => {
    const items = r.items.map((i) => ({ ...i, food: pantry.find((f) => f.id === i.food_id) })).filter((i) => i.food && i.grams > 0); if (!items.length) return null;
    const fit = fitDish({ items }, { kcal, protein });
    return { name: r.name, minutes: r.minutes, steps: r.steps, extras: r.extras, meals: [b.meal], items: items.map((i, n) => ({ food_id: i.food_id, name: i.food.name, unit: i.food.unit, grams: fit.grams[n], unit_g: i.unit_g, kcal: Math.round((i.food.kcal * fit.grams[n]) / 100), estimated: Boolean(i.food.estimated) })), total: fit.total, fits: fit.fits };
  }).filter(Boolean).sort((x, y) => y.fits - x.fits);
  if (!recipes.length) throw new AppError('Con lo que tienes en casa no ha salido ningún plato. Añade más alimentos o pide otra cosa.', 422);
  return { target: { kcal, protein }, recipes };
}
// Llena la lista de platos para que el menú tenga de dónde elegir. Devuelve lo que hay que guardar.
export async function inventDishes(db, ai, { date, meals, wish = null }) {
  const pantry = homeFoods(db), foods = listFoods(db), known = listDishes(db, foods), t = getTargets(db), times = mealTimes(db, date), day = { kcal: t.kcal, protein: t.proteinMin + 10 }, list = (meals?.length ? meals : KEYS).map(mealKey);
  const ideas = await ai.dishes({ pantry, meals: list.map((k) => ({ key: k, name: MEALS[k], time: times[k], ...budget(day, SHARES, k, KEYS) })), count: Math.min(12, list.length * 3), wish: text(wish, 'Qué te apetece', { optional: true, max: 200 }), tastes: tastes(db, foods, known), known: known.slice(0, 40).map((d) => d.name) });
  const ok = ideas.map((r) => ({ ...r, items: r.items.filter((i) => pantry.some((f) => f.id === i.food_id)) })).filter((r) => r.items.length && r.meals.length);
  if (!ok.length) throw new AppError('No me ha salido ningún plato con lo que tienes en casa. Prueba otra vez o añade más alimentos.', 422);
  return ok;
}

// Lo que he aprendido de cómo come, en frases. Lo ve el usuario y lo usa el entrenador.
export function learned(db, date) {
  const foods = listFoods(db), dishes = listDishes(db, foods), out = [], pct = (x) => `${Math.round(x * 100)} %`;
  const other = [1, 2, 3, 4, 5, 6, 7].map((i) => addDays(date, i)).find((x) => worksOn(db, x) !== worksOn(db, date));
  const sig = (d) => d.items.map((i) => i.food_id).sort((a, b) => a - b).join('+'), nameOf = (h) => (dishes.find((d) => sig(d) === sig(h)) ?? h).name.toLowerCase(), by = {};
  for (const d of [date, other].filter(Boolean)) for (const h of habits(db, d, foods)) (by[`${h.work ? 'Los días de trabajo' : 'Los días libres'}, en ${THE_MEAL[h.meals[0]]}`] ??= []).push(nameOf(h));
  for (const [when, l] of Object.entries(by)) out.push(`${when}, sueles tomar ${l.join(' o ')}.`);
  const s = sharesOf(db, date); if (s !== SHARES) out.push(`Reparto de tus calorías: ${KEYS.map((k) => `${MEALS[k].split(' ')[0].toLowerCase()} ${pct(s[k])}`).join(', ')}.`);
  const portions = foods.filter((f) => f.usual_g && !f.outside).slice(0, 5); if (portions.length) out.push(`Lo que te sueles poner: ${portions.map((f) => `${f.usual_g} ${f.unit} de ${f.name.toLowerCase()}`).join(', ')}.`);
  for (const [v, t] of [[1, 'Te gusta'], [-1, 'No te gusta']]) { const l = [...dishes, ...foods].filter((x) => x.liked === v).map((x) => x.name.toLowerCase()); if (l.length) out.push(`${t}: ${l.slice(0, 12).join(', ')}.`); }
  return [...new Set(out)];
}
