// Qué foto enseñar para cada ejercicio y peso. Todas están hechas a propósito para la app.
import { platesPerSide } from '../core/rules/plates.js';
import { BARS, DUMBBELLS, PLAIN } from './fotos-lista.js';

const near = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

// Placas levantadas de 13. Si conozco las de tu máquina, salen de ahí; si no, es orientativo
function stackPlates(w, m) {
  if (!w) return 0;
  if (m?.stack_max) return Math.max(1, Math.min(13, Math.round((w / m.stack_max) * 13)));
  if (m?.stack_step) return Math.max(1, Math.min(13, 1 + Math.round((w - (m.stack_min ?? m.stack_step)) / m.stack_step)));
  return Math.max(1, Math.min(13, Math.round(w / 7.5)));
}

export function exercisePhoto(ex, kilos) {
  const w = Number.isFinite(kilos) ? kilos : null;
  const v = ex.machine?.model ?? ex.visual;
  switch (v) {
    case 'barra': { const p = platesPerSide(w ?? 20, ex.settings?.barWeight ?? 20), side = p && !p.belowBar ? p.side.reduce((a, b) => a + b, 0) : 0; return `barra-${near(BARS, side * 100)}`; }
    case 'mancuerna': return !w ? `mancuerna-${near(DUMBBELLS, 10)}` : DUMBBELLS.includes(w) ? `mancuerna-${w}` : `mancuerna-s${near(PLAIN, w)}`;
    case 'dominadas': case 'fondos': return `${v}-${!w || ex.load !== 'corporal' ? 'nada' : w > 0 ? 'lastre' : 'ayuda'}`;
    case 'rueda': return 'rueda';
    default: return `${v}-${stackPlates(w, ex.machine)}`;
  }
}
