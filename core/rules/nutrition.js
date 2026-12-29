// Cuentas de comida. Compartido: el servidor calcula y la pantalla enseña lo mismo al
// cambiar los gramos. Todos los alimentos guardan sus valores por 100 g (o 100 ml).

export const MACROS = ['kcal', 'protein', 'carbs', 'fat'];
export const MEALS = { desayuno: 'Desayuno o batido', comida: 'Comida', merienda: 'Merienda', cena: 'Cena' };
export const THE_MEAL = { desayuno: 'el desayuno', comida: 'la comida', merienda: 'la merienda', cena: 'la cena' };
export const KCAL_FLOOR = 2000;
const KJ = 4.184; // kilojulios que hay en una kilocaloría

const r1 = (n) => Math.round(n * 10) / 10;

// Valores de una cantidad concreta. Si un dato no se conoce (null), sigue sin conocerse.
export function portion(per100, grams) {
  return Object.fromEntries(MACROS.map((k) => [k, per100[k] == null ? null : r1((per100[k] * grams) / 100)]));
}

export function total(entries) {
  return Object.fromEntries(MACROS.map((k) => [k, r1(entries.reduce((a, e) => a + (e[k] ?? 0), 0))]));
}

export function remaining(sum, targets) {
  return { kcal: Math.round(targets.kcal - sum.kcal), protein: Math.max(0, targets.proteinMin - Math.round(sum.protein)) };
}

// Kcal que salen de los macros: 4 por gramo de proteína e hidratos, 9 por gramo de grasa
export function macroKcal({ protein, carbs, fat }) {
  return protein == null || carbs == null || fat == null ? null : 4 * protein + 4 * carbs + 9 * fat;
}

// Revisa los números de una etiqueta. Devuelve avisos; nunca cambia nada por su cuenta.
// fix: kcal que propone, para que el usuario decida.
export function checkFood(f) {
  const out = [];
  const expected = macroKcal(f);
  if (f.kcal == null && f.kj != null) {
    out.push({ code: 'solo_kj', text: `Solo se leen kilojulios (${Math.round(f.kj)} kJ), que son ${Math.round(f.kj / KJ)} kcal.`, fix: Math.round(f.kj / KJ) });
  }
  if (f.kcal != null) {
    const asKcal = f.kcal / KJ;
    const far = (n) => expected != null && Math.abs(n - expected) > Math.max(12, expected * 0.15);
    const looksKj = (expected != null && far(f.kcal) && !far(asKcal))
      || (f.kj != null && Math.abs(f.kj - f.kcal) < 1 && f.kcal > 0) || f.kcal > 900;
    if (looksKj) {
      out.push({ code: 'kj', text: `${f.kcal} parece el número de los kilojulios (kJ), no el de las kcal. Serían ${Math.round(asKcal)} kcal.`, fix: Math.round(asKcal) });
    } else if (far(f.kcal)) {
      out.push({ code: 'macros', text: `Las kcal no cuadran con los macros: por proteína, hidratos y grasa saldrían unas ${Math.round(expected)}, no ${f.kcal}. Revisa los números. Con mucha fibra, polialcoholes o alcohol puede ser normal.` });
    }
  }
  if (['protein', 'carbs', 'fat'].some((k) => f[k] > 100) || (f.protein ?? 0) + (f.carbs ?? 0) + (f.fat ?? 0) > 101) {
    out.push({ code: 'suma', text: 'Hay más de 100 g de macros en 100 g de producto. Algún número está mal leído.' });
  }
  return out;
}

// Una etiqueta puede dar los valores solo por ración: los pasa a 100 g si se conoce la ración.
export function toPer100(label) {
  if (label.base !== 'racion') return { ...label, converted: false };
  if (!label.serving_g) return { ...label, kcal: null, kj: null, protein: null, carbs: null, fat: null, converted: false, needsServing: true };
  const f = 100 / label.serving_g, x = (v) => (v == null ? null : r1(v * f));
  return { ...label, kcal: x(label.kcal), kj: x(label.kj), protein: x(label.protein), carbs: x(label.carbs), fat: x(label.fat), converted: true };
}
