// Cuánto gasto al día: el cuerpo en reposo, el día normal, los pasos, el deporte y la digestión.
// De dónde sale cada número: evidence.js ("gasto" y siguientes). Es una estimación; con las semanas
// se corrige con mi peso real (realFactor).
export const KG = 7700;                        // kcal que guarda un kilo de grasa corporal
export const RHYTHM = { slow: 0.25, fast: 0.6 }; // kilos por semana: los mismos límites que calories.js
const SAVED = 0.28;                            // lo que el cuerpo ahorra en lo demás cuando te mueves más
const DIGESTION = 0.1, DESK = 1.3, SLEEP = 8;  // digestión: 10 % del total; sentado trabajando: 1,3 veces el reposo
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sum = (l) => l.reduce((a, b) => a + b, 0), mean = (l) => sum(l) / l.length;

// Reposo en 24 horas (ten Haaf y Weijs, 2014: deportistas de 18 a 35 años). sex: 'h', 'm' o null (punto medio)
export const resting = ({ weight, height, age, sex = null }) => (49.94 * weight + 2459.053 * height - 34.014 * age + 799.257 * (sex === 'h' ? 1 : sex === 'm' ? 0 : 0.5) + 122.502) / 4.184;

// Veces el reposo de cada actividad: [suave, fuerte]. Lo que va en medio depende del esfuerzo que sentí
const MET = { gimnasio: [3.5, 5], futbol: [7, 9.5], partido: [9.5, 9.5], boxeo: [5.8, 7.8], cinta: [2.8, 3.5], movilidad: [2.3, 2.3], otro: [3, 7] };
export function metOf(kind, rpe) { const [a, b] = MET[kind] ?? MET.otro; return a + (b - a) * clamp(((rpe ?? 6) - 4) / 5, 0, 1); }

// Las dos cuentan solo lo que se gasta de más, por encima del reposo
export const sportKcal = ({ kind, minutes, rpe }, body) => Math.max(0, ((metOf(kind, rpe) * body.weight - resting(body) / 24) * minutes) / 60);
export const stepsKcal = (steps, body) => (steps * body.weight) / 3000; // 100 pasos por minuto son 3 veces el reposo: 2 de más

// sports: [{ kind, name, minutes, rpe }]. La cinta ya va en los pasos si los hay: no se cuenta dos veces.
// beltApart: en la cinta el iPhone se queda en la mesa, así que sus pasos no están y se cuenta aparte.
export function dayEnergy({ body, steps = 0, sports = [], sleep = null, factor = 1, beltApart = false }) {
  const rest = resting(body), list = sports.map((s) => ({ ...s, inSteps: s.kind === 'cinta' && steps > 0 && !beltApart })).map((s) => ({ ...s, kcal: s.inSteps ? 0 : sportKcal(s, body) }));
  const walk = stepsKcal(steps ?? 0, body), awake = 24 - (sleep ?? SLEEP) - sum(list.map((s) => s.minutes)) / 60 - (steps ?? 0) / 6000, light = (rest / 24) * (DESK - 1) * Math.max(0, awake);
  const move = walk + sum(list.map((s) => s.kcal)), saved = move * SAVED, raw = (rest + light + move - saved) / (1 - DIGESTION);
  return { rest, light, walk, sports: list, saved, digestion: raw * DIGESTION, fix: raw * (factor - 1), total: raw * factor };
}

// Qué dice mi peso sobre mi gasto real. days: [{ x, intake|null, spend }]; weights: [{ x, weight }], con x en días.
// Lo que como menos lo que cambia mi peso es lo que gasto. Se mezcla con el cálculo según lo fiable que sea.
export function realFactor(days, weights) {
  const eaten = days.filter((d) => d.intake != null), span = weights.length ? weights.at(-1).x - weights[0].x : 0;
  if (weights.length < 6 || span < 20 || eaten.length < 12 || eaten.length < days.length * 0.6) return { factor: 1, ready: false, weighins: weights.length, span, days: eaten.length };
  const mx = mean(weights.map((w) => w.x)), my = mean(weights.map((w) => w.weight)), sxx = sum(weights.map((w) => (w.x - mx) ** 2)), slope = sum(weights.map((w) => (w.x - mx) * (w.weight - my))) / sxx;
  const noise = Math.max(0.35, Math.sqrt(sum(weights.map((w) => (w.weight - my - slope * (w.x - mx)) ** 2)) / Math.max(1, weights.length - 2)));
  const calc = mean(days.map((d) => d.spend)), real = mean(eaten.map((d) => d.intake)) - slope * KG, ratio = real / calc;
  if (ratio < 0.7 || ratio > 1.3) return { factor: 1, ready: false, odd: true, real, calc, slope }; // no cuadra: casi siempre falta comida por apuntar
  const doubt = Math.hypot((noise / Math.sqrt(sxx)) * KG, 120), prior = calc * 0.1, trust = prior ** 2 / (prior ** 2 + doubt ** 2);
  return { factor: 1 + trust * (ratio - 1), ready: true, real, calc, slope, trust };
}

// Lo que significa una diferencia diaria entre lo que como y lo que gasto (negativa: gasto más)
export const kilosOf = (kcal) => kcal / KG;
export function rhythm(diff, stage = 'bajar') {
  const week = kilosOf(diff * 7);
  if (stage !== 'bajar') return diff < -250 ? 'corto' : diff > 500 ? 'mucho' : 'bien';
  return week > 0.03 ? 'sube' : week > -RHYTHM.slow ? 'lento' : week >= -RHYTHM.fast ? 'bien' : 'rapido';
}
