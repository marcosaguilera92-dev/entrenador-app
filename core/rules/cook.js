// Cuadra una receta: mueve los gramos de cada ingrediente (entre la mitad y algo más de una
// vez y media) hasta acercarse a las calorías y la proteína que faltan. La IA propone el
// plato; los números salen siempre de aquí y de tus alimentos.
import { portion, total } from './nutrition.js';

export function fitRecipe(items, target) {
  // Aceite, mantequilla y similares: nunca más de 2 cucharadas largas, por mucho que falten calorías
  const base = items.map((i) => Math.min(i.grams, (i.food.fat ?? 0) >= 80 ? 30 : Infinity)), g = [...base], top = base.map((x, i) => ((items[i].food.fat ?? 0) >= 80 ? 30 : x * 1.7));
  const sum = () => total(items.map((it, i) => portion(it.food, g[i])));
  const cost = () => {
    const s = sum(), dk = (s.kcal - target.kcal) / target.kcal, dp = Math.max(0, target.protein - s.protein) / Math.max(1, target.protein), over = Math.max(0, s.protein - target.protein * 1.3) / Math.max(20, target.protein);
    // Quedarse corto de proteína pesa mucho; pasarse, un poco: mejor que la energía salga de los hidratos
    return 6 * dk * dk + 4 * dp * dp + 0.8 * over * over + 0.12 * g.reduce((a, x, i) => a + (x / base[i] - 1) ** 2, 0);
  };
  let step = 0.2, now = cost();
  while (step > 0.004) {
    let better = false;
    for (let i = 0; i < g.length; i++) for (const d of [1 + step, 1 - step]) {
      const old = g[i]; g[i] = Math.min(top[i], Math.max(base[i] * 0.5, old * d));
      const c = cost(); if (c < now - 1e-9) { now = c; better = true; } else g[i] = old;
    }
    if (!better) step /= 2;
  }
  // Cantidades que se puedan pesar: por raciones enteras si el alimento va por unidades; si no, de 5 en 5
  const grams = g.map((x, i) => { const u = items[i].unit_g; return u ? Math.max(1, Math.round(x / u)) * u : x < 20 ? Math.max(1, Math.round(x)) : Math.round(x / 5) * 5; });
  const t = total(items.map((it, i) => portion(it.food, grams[i])));
  return { grams, total: t, fits: Math.abs(t.kcal - target.kcal) <= Math.max(60, target.kcal * 0.12) && t.protein >= target.protein * 0.8 };
}
