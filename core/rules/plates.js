// Compartido: lo usan el servidor y la pantalla (al cambiar los kilos con + y −).
// Qué discos van a cada lado de la barra para llegar a un peso total.
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export function platesPerSide(total, bar = 20) {
  if (total == null) return null;
  let rest = (total - bar) / 2;
  const side = [];
  if (rest < 0) return { bar, side, belowBar: true, missing: 0 };
  for (const p of PLATES) while (rest >= p - 1e-9) { side.push(p); rest -= p; }
  // missing: kilos (en total) que no se pueden montar con estos discos
  return { bar, side, belowBar: false, missing: Math.round(rest * 2 * 100) / 100 };
}
