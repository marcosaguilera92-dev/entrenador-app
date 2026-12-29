// Entiende los pasos copiados de Salud (con la app Atajos) o escritos a mano: una línea por día, con
// fecha o sin ella. Sin fecha, la primera es hoy y cada una siguiente es el día anterior.
import { addDays, daysBetween, parseDate } from './dates.js';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], p2 = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => { const s = `${y}-${p2(m)}-${p2(d)}`; try { parseDate(s); return s; } catch { return null; } };
// Saca la fecha de una línea y devuelve lo que queda
function takeDate(line, today) {
  let m = line.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?/); if (m) return [iso(+m[1], +m[2], +m[3]), line.replace(m[0], ' ')];
  m = line.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:,?\s+(?:a las\s+)?\d{1,2}:\d{2}(?::\d{2})?)?/); if (m) return [iso(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]), line.replace(m[0], ' ')];
  m = line.match(/(\d{1,2})\s+(?:de\s+)?([a-záéíóú]{3,10})\.?(?:\s+(?:de\s+)?(20\d{2})(?=.*\d))?(?:,?\s+(?:a las\s+)?\d{1,2}:\d{2}(?::\d{2})?)?/i); const month = m ? MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1 : 0;
  if (month) { let d = iso(m[3] ? +m[3] : +today.slice(0, 4), month, +m[1]); if (d && !m[3] && d > today) d = iso(+today.slice(0, 4) - 1, month, +m[1]); return [d, line.replace(m[0], ' ')]; }
  return [null, line];
}
// "8.432", "8,432", "8 432", "8432,5 recuento" → 8432
function count(text) {
  const m = text.replace(/[\u00a0\u202f]/g, ' ').match(/\d[\d., ]*/); if (!m) return null; const t = m[0].trim().replace(/[., ]+$/, '');
  const n = /^\d{1,3}(?:[., ]\d{3})+$/.test(t) ? Number(t.replace(/\D/g, '')) : Number(t.replace(/[.,](?=\d{3}[.,])/g, '').replace(',', '.').replace(/ .*/, '')); return Number.isFinite(n) ? Math.round(n) : null;
}

export function parseSteps(text, today) {
  const rows = String(text ?? '').split(/\r?\n|;/).map((l) => l.trim()).filter((l) => /\d/.test(l)).map((l) => { const [date, rest] = takeDate(l, today); return { date, steps: count(rest) }; }).filter((r) => r.steps != null);
  if (!rows.length) return { days: [], dated: false, problem: 'vacio' };
  const dated = rows.every((r) => r.date), by = new Map();
  if (!dated && rows.some((r) => r.date)) return { days: [], dated: false, problem: 'mezcla' };
  if (!dated && rows.length > 62) return { days: [], dated: false, problem: 'sin_agrupar' }; // una línea por cada rato del día
  rows.forEach((r, i) => { const d = dated ? r.date : addDays(today, -i); by.set(d, (by.get(d) ?? 0) + r.steps); });
  const days = [...by].map(([date, steps]) => ({ date, steps })).filter((d) => d.date <= today && daysBetween(d.date, today) < 400 && d.steps <= 100000).sort((a, b) => (a.date < b.date ? 1 : -1));
  return { days, dated, problem: days.length ? null : 'vacio' };
}
