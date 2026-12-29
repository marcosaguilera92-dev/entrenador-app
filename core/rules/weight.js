// Medias de peso. Compartido: el servidor decide con ellas y la pantalla las dibuja.
const DAY = 86400000;
const t = (iso) => Date.parse(iso + 'T12:00:00Z');
const r2 = (n) => Math.round(n * 100) / 100;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
export const MIN_WEIGHINS = 3; // con menos pesadas, la media no se considera fiable

// Media de los 7 días que acaban en cada pesada. Con menos de 3 pesadas, null. weights: por fecha.
export function rolling7(weights) {
  const days = weights.map((w) => t(w.date)); let from = 0;
  return weights.map(({ date, weight }, i) => {
    while (days[i] - days[from] >= 7 * DAY) from += 1;
    const win = weights.slice(from, i + 1).map((w) => w.weight);
    return { date, weight, avg: win.length >= MIN_WEIGHINS ? r2(mean(win)) : null };
  });
}

// Media de cada semana del plan (de lunes a domingo). week 1 = la de inicio.
export function weeklyAverages(weights, startDate, weeks) {
  const start = t(startDate), by = Array.from({ length: Math.max(0, weeks) }, () => []);
  for (const w of weights) by[Math.floor((t(w.date) - start) / (7 * DAY))]?.push(w.weight);
  return by.map((win, i) => ({ week: i + 1, monday: new Date(start + i * 7 * DAY).toISOString().slice(0, 10), count: win.length, avg: win.length ? r2(mean(win)) : null, ok: win.length >= MIN_WEIGHINS }));
}
