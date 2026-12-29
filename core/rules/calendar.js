// Recordatorios para el Calendario del iPhone. Una app web cerrada no puede avisar por su cuenta;
// el calendario sí. Son eventos que se repiten cada semana, a la hora del móvil.
import { addDays, weekday, clockMins, clockText } from './dates.js';

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], esc = (s) => s.replace(/([,;\\])/g, '\\$1');
// events: [{ id, days: [0-6], time: 'HH:MM', title, minutes }]
export function toIcs(events, from) {
  const stamp = `${from.replaceAll('-', '')}T000000Z`, one = (e) => {
    const first = Array.from({ length: 7 }, (_, i) => addDays(from, i)).find((d) => e.days.includes(weekday(d)));
    return ['BEGIN:VEVENT', `UID:${e.id}@entrenador`, `DTSTAMP:${stamp}`, `DTSTART:${first.replaceAll('-', '')}T${e.time.replace(':', '')}00`, `DURATION:PT${e.minutes ?? 5}M`, `RRULE:FREQ=WEEKLY;BYDAY=${e.days.map((d) => DAYS[d]).join(',')}`, `SUMMARY:${esc(e.title)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Entrenador//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events.flatMap(one), 'END:VCALENDAR', ''].join('\r\n');
}
// Pesadas al levantarse y agua en tres momentos del día, según el horario de cada día
export function reminders({ schedule, dayKeys, weighDays, weigh, water }) {
  const wakeOf = (d) => { const first = (schedule[dayKeys[d]] ?? []).find((i) => i.start && i.type !== 'dormir'); return clockText(Math.min(540, first ? clockMins(first.start) - (first.type === 'desayuno' ? 15 : 60) : 540)); }, out = [];
  if (weigh) { const by = {}; for (const d of weighDays) (by[wakeOf(d)] ??= []).push(d); for (const [time, days] of Object.entries(by)) out.push({ id: `peso-${time.replace(':', '')}`, days, time, title: 'Pésate antes de beber y desayunar' }); }
  if (water) for (const [time, title] of [['12:00', 'Agua: deberías llevar un tercio'], ['16:30', 'Agua: bebe un vaso grande antes de entrenar'], ['20:15', 'Agua: mira en la app cuánto te queda']]) out.push({ id: `agua-${time.replace(':', '')}`, days: [0, 1, 2, 3, 4, 5, 6], time, title });
  return out;
}
