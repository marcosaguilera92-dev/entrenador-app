// Utilidades de fechas. Trabajamos siempre con textos 'AAAA-MM-DD' y los convertimos a
// fechas UTC a mediodía para que los cambios de hora (verano/invierno) no muevan el día.

export function parseDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`Fecha no válida: ${iso}`);
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) throw new Error(`Fecha no válida: ${iso}`);
  return date;
}

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const d = parseDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return formatDate(d);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((parseDate(toIso) - parseDate(fromIso)) / 86400000);
}

// 0 = domingo, 1 = lunes … 6 = sábado
export function weekday(iso) {
  return parseDate(iso).getUTCDay();
}

// Lunes de la semana de esa fecha
export function mondayOf(iso) {
  const wd = weekday(iso);
  return addDays(iso, wd === 0 ? -6 : 1 - wd);
}

// Fecha de hoy según el reloj del móvil. El día cambia a las 4 de la mañana: una cena o una
// sesión que acaba pasada la medianoche cuenta en el día en que empezó.
export function today(now = new Date()) {
  const d = new Date(now.getTime() - 4 * 3600000), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const DAY_KEYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
export const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// ---------- Horas del día ----------
// Minutos desde medianoche. De 0:00 a 3:59 van al final del día anterior: 00:15 son 1.455
export const clockMins = (t) => { const [a, b] = t.split(':').map(Number); return (a < 4 ? a + 24 : a) * 60 + b; };
export const minsOf = (d) => clockMins(`${d.getHours()}:${d.getMinutes()}`);
export const clockText = (m) => { const t = Math.round(m), p = (n) => String(n).padStart(2, '0'); return `${p(Math.floor(t / 60) % 24)}:${p(t % 60)}`; };
