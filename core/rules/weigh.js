// Cuándo pesarse y qué ha podido mover la báscula. Las calorías se deciden con la media de la
// semana (weight.js y calories.js); esto solo organiza las pesadas y explica cada una.
import { addDays, mondayOf, weekday } from './dates.js';
import { MIN_WEIGHINS } from './weight.js';

export const DEFAULT_DAYS = [1, 3, 5]; // lunes, miércoles y viernes
const es = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

// days: días elegidos (0 = domingo). done: fechas con peso. Si me salto alguna, propone recuperarla.
export function weighPlan(date, days, done) {
  const monday = mondayOf(date), week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)), made = week.filter((d) => done.includes(d)), open = week.filter((d) => d >= date && !made.includes(d));
  const fixed = open.filter((d) => days.includes(weekday(d))), extra = open.filter((d) => !fixed.includes(d)).slice(0, Math.max(0, MIN_WEIGHINS - made.length - fixed.length));
  const due = [...fixed, ...extra].sort(), later = due.find((d) => d > date) ?? Array.from({ length: 7 }, (_, i) => addDays(monday, 7 + i)).find((d) => days.includes(weekday(d)));
  return { today: due.includes(date), extra: extra.includes(date), tomorrow: later === addDays(date, 1), next: later, made: made.length, enough: made.length + due.length >= MIN_WEIGHINS };
}

// avg: media de los 7 días anteriores (o null). up y down: motivos que pueden haberlo subido o bajado
export function weighNote({ weight, avg, up = [], down = [] }) {
  if (avg == null) return 'Es tu primera referencia. Con 3 pesadas en una semana ya sale tu media, que es la que cuenta.';
  const diff = weight - avg, a = Math.abs(diff), why = diff > 0 ? up : down;
  if (a >= 3) return `Son ${es(a)} kg de diferencia con tu media (${es(avg)}). ¿Seguro que está bien apuntado?`;
  if (a < 0.6) return `Dentro de lo normal. Tu media es ${es(avg)} kg, y de un día a otro el peso se mueve cerca de medio kilo.`;
  return `${es(a)} kg por ${diff > 0 ? 'encima' : 'debajo'} de tu media. ${why.length ? `Puede ser porque ${why.slice(0, 2).join(' y ')}. ` : ''}De un día para otro es casi todo agua y comida, no grasa: cuenta la media.`;
}
