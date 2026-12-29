// El menú del día. Reparte lo que queda entre las comidas que faltan, elige un plato para cada
// una según tus gustos y ajusta los gramos. La IA propone platos; las cantidades salen de aquí.
import { portion, total } from './nutrition.js';
import { fitRecipe } from './cook.js';
import { clockMins } from './dates.js';

// Qué parte del día se lleva cada comida mientras no sé cómo comes. Es costumbre, no una norma.
export const SHARES = { desayuno: 0.2, comida: 0.33, merienda: 0.17, cena: 0.3 };
export const TIMES = { desayuno: '09:00', comida: '14:30', merienda: '18:00', cena: '21:30' };
// Ninguna comida baja de aquí (no se compensa ayunando) ni pasa de aquí (no se recupera todo de golpe)
const MIN = { desayuno: 200, comida: 400, merienda: 150, cena: 350 }, MAX = { desayuno: 850, comida: 1100, merienda: 750, cena: 1100 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sum = (l) => l.reduce((a, b) => a + b, 0);

// days: kcal de cada comida en días bien apuntados. Con una semana de datos, mitad norma y mitad tú.
export function learnShares(days) {
  if (days.length < 7) return SHARES;
  const mean = (k) => sum(days.map((d) => (d[k] ?? 0) / sum(Object.values(d)))) / days.length;
  return Object.fromEntries(Object.entries(SHARES).map(([k, v]) => [k, (v + mean(k)) / 2]));
}

// Hasta cuándo se da por pendiente una comida; después está "sin apuntar" y hay que preguntar
export function slotEnds(times) {
  const keys = Object.keys(times).sort((a, b) => clockMins(times[a]) - clockMins(times[b]));
  return Object.fromEntries(keys.map((k, i) => { const own = clockMins(times[k]), next = keys[i + 1] && clockMins(times[keys[i + 1]]); return [k, next ? Math.max(own + 60, Math.min(next - 60, own + 180)) : 28 * 60]; }));
}

// Lo que le toca a una comida de lo que queda del día
export function budget(left, shares, key, open) {
  return { kcal: Math.round(clamp((left.kcal * shares[key]) / sum(open.map((k) => shares[k])), MIN[key], MAX[key])), protein: Math.round(clamp(left.protein / open.length, 15, 60)) };
}

// Ajusta un plato a su hueco. Lo fijo (un pincho de bar) no se puede estirar.
export function fitDish(dish, b) {
  if (!dish.fixed) return fitRecipe(dish.items, b);
  const t = total(dish.items.map((i) => portion(i.food, i.grams)));
  return { grams: dish.items.map((i) => i.grams), total: t, fits: Math.abs(t.kcal - b.kcal) <= b.kcal * 0.35 };
}

// Una cantidad como se diría: "3 huevos", "80 g de pan integral (2 unidades)", "120 g de arroz"
export function amount(i) {
  const name = i.name[0].toLowerCase() + i.name.slice(1), n = i.unit_g ? Math.round(i.grams / i.unit_g) : 0, g = String(Math.round(i.grams * 10) / 10).replace('.', ',');
  return n > 1 && /^\S+s\b/.test(name) ? `${n} ${name}` : `${g} ${i.unit} de ${name}${n ? ` (${n === 1 ? '1 unidad' : `${n} unidades`})` : ''}`;
}

const mainOf = (d) => d.items.reduce((a, i) => ((i.food.protein * i.grams) > (a ? a.food.protein * a.grams : 0) ? i : a), null)?.food.id;
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973; };

// Cuanto más bajo, mejor. Mira que cuadre, que no se repita, lo que te gusta y lo que has rechazado.
export function scoreDish(dish, fit, b, { meal, date, used }) {
  const big = meal === 'comida' || meal === 'cena', s = dish.stats ?? {}, ago = s.eaten ?? 99, no = s.skipped ?? 99;
  const tired = (no <= 3 ? 1 : no <= 7 ? 0.5 : 0) + (s.skips >= 3 && !s.times ? 1.5 : 0);
  if (dish.habit) return 1.5 * (1 - dish.habit) - 0.3 + tired;                 // lo que haces casi siempre manda, aunque no cuadre: el resto del día se adapta
  let x = 3 * Math.abs(fit.total.kcal - b.kcal) / b.kcal + 2 * Math.max(0, b.protein - fit.total.protein) / b.protein + tired - (dish.liked > 0 ? 0.4 : 0);
  x += big ? [1.4, 1.2, 0.6, 0.3][ago] ?? 0 : [0.4, 0.15][ago] ?? 0;      // repetir la cena cansa; el desayuno, no tanto
  x += s.eaten == null ? -0.3 : Math.min(0.6, 0.1 * (s.recent ?? 0));          // lo que no has probado, antes; lo muy visto, después
  x += used.has(dish.id) ? 2 : used.has(mainOf(dish)) ? (big ? 0.5 : 0.2) : 0; // ni el mismo plato ni lo mismo a todas horas
  x += 0.25 * Math.max(0, fit.total.protein - b.protein - 15) / b.protein;    // con la proteína hecha, no hace falta más
  return x + 0.25 * hash(`${dish.id}|${date}`);                              // un poco de variedad entre días
}

export function rankDishes(dishes, meal, b, ctx) {
  return dishes.filter((d) => d.meals.includes(meal) && d.liked >= 0 && !ctx.banned?.has(d.id)).map((dish) => { const fit = fitDish(dish, b); return { dish, fit, score: scoreDish(dish, fit, b, { ...ctx, meal }) }; }).sort((x, y) => x.score - y.score);
}

// slots: [{ key, state, pick, banned }] en orden. Devuelve el plato y los gramos de cada comida
// que falta, y cómo acabaría el día. Lo que pasó sin apuntar conserva su parte: no se la come la cena.
export function planDay({ slots, eaten, targets, shares = SHARES, dishes, date }) {
  const open = slots.filter((s) => s.state === 'pendiente' || s.state === 'sin_apuntar'), used = new Set(), plan = {}, left = { kcal: targets.kcal - eaten.kcal, protein: targets.proteinMin + 5 - eaten.protein }, rest = open.map((s) => s.key);
  for (const s of open) {
    const b = budget(left, shares, s.key, rest), own = dishes.find((d) => d.id === s.pick);
    const best = own ? { dish: own, fit: fitDish(own, b) } : rankDishes(dishes, s.key, b, { date, used, banned: new Set(s.banned) })[0];
    plan[s.key] = { budget: b, dish: best?.dish ?? null, fit: best?.fit ?? null };
    const t = best?.fit.total ?? b; left.kcal -= t.kcal; left.protein -= t.protein; rest.shift(); if (best) used.add(mainOf(best.dish)).add(best.dish.id);
  }
  const all = [eaten, ...Object.values(plan).map((p) => p.fit?.total ?? p.budget)];
  return { plan, forecast: { kcal: Math.round(sum(all.map((t) => t.kcal))), protein: Math.round(sum(all.map((t) => t.protein))) } };
}
