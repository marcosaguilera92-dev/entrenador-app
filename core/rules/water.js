// Agua: cuánta, cuándo y cuándo ya no hace falta. En qué se basa: evidence.js ("agua" y siguientes).
import { clockText } from './dates.js';

export const BASE = 2000;       // ml de bebida en un día sin deporte
export const MAX_GOAL = 4000;   // tope del objetivo, por mucho que se entrene
export const MAX_HOUR = 1000;   // ml en una hora: más rápido el cuerpo no los elimina
// Lo que se suele sudar por hora. Cambia mucho de una persona a otra: se corrige midiéndolo.
export const SWEAT = { gimnasio: 400, boxeo: 800, futbol: 900, partido: 900, cinta: 300, movilidad: 0, otro: 400 };

const es = (n, d = 2) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
export const litres = (ml) => (ml >= 1000 ? `${es(ml / 1000)} L` : `${Math.round(ml)} ml`);
const to50 = (ml) => Math.round(ml / 50) * 50;

// sessions: [{ kind, minutes }], lo entrenado hoy y lo que queda. sweat: lo que he medido yo, por deporte
export function waterGoal(sessions, { base = BASE, sweat = {} } = {}) {
  const extra = sessions.reduce((a, s) => a + ((sweat[s.kind] ?? SWEAT[s.kind] ?? 0) * s.minutes) / 60, 0);
  return { goal: Math.min(MAX_GOAL, Math.round((base + extra) / 250) * 250), base, extra: Math.round(extra) };
}

// Lo que ya debería llevar a una hora: poco a poco desde que me levanto hasta hora y media antes de dormir
export const expectedBy = (now, { goal, wake, bed }) => goal * Math.max(0, Math.min(1, (now - wake) / Math.max(60, bed - 90 - wake)));

// Qué hacer ahora. drinks: [{ mins, ml }]; sessions: [{ label, start, end }]; todo en minutos del día.
export function waterAdvice({ now, wake, bed, goal, drinks, sessions = [] }) {
  const sum = (from) => drinks.filter((d) => d.mins > from && d.mins <= now).reduce((a, d) => a + d.ml, 0), drunk = drinks.reduce((a, d) => a + d.ml, 0), left = goal - drunk;
  const say = (kind, text, ml = null) => ({ kind, text, ml }), next = sessions.find((s) => s.start > now), current = sessions.find((s) => s.start <= now && now < s.end), done = sessions.filter((s) => s.end <= now).at(-1);
  const hour = sum(now - 60), night = now >= bed - 120;
  if (hour >= MAX_HOUR) return say('tope', `Has bebido ${litres(hour)} en una hora. Espera un rato: más deprisa el cuerpo no puede eliminarla.`);
  if (left <= -1000) return say('tope', `Llevas ${litres(drunk)}, más que de sobra. Por hoy, bebe solo si tienes sed.`);
  if (left <= 0) return say('cumplido', night ? 'Objetivo cumplido. Esta noche, solo si tienes sed: así no te levantas a media noche.' : current || next ? `Objetivo cumplido. En ${(current ?? next).label.toLowerCase()}, bebe según la sed.` : 'Objetivo cumplido. A partir de aquí, según la sed.');
  if (night) return left <= 300 ? say('noche', `Te quedan ${litres(left)}. Bébelos ya y listo.`, to50(left)) : say('noche', `Hoy te quedas corto, pero no lo recuperes de golpe: ${litres(Math.min(500, to50(left)))} antes de las ${clockText(bed - 45)} y mañana empieza antes.`, Math.min(500, to50(left)));
  if (current) return say('entreno', `Durante ${current.label.toLowerCase()}, a sorbos y según la sed.`, 250);
  if (done && now - done.end <= 120 && sum(done.start) < 500) return say('despues', `Acabas de sudar. Bebe unos 500 ml en las próximas dos horas, mejor con comida.`, 500);
  if (next && next.start - now <= 150 && sum(now - 120) < 400) { const ml = next.start - now < 45 ? 250 : 500; return say('antes', `Bebe unos ${ml} ml antes de ${next.label.toLowerCase()} (${clockText(next.start)}), a sorbos.`, ml); }
  if (!drunk && now < wake + 90) return say('empieza', 'Empieza con un vaso grande.', 300);
  const behind = expectedBy(now, { goal, wake, bed }) - drunk;
  if (behind > 400) { const ml = Math.min(600, Math.round(behind / 100) * 100); return say('atras', `Vas ${litres(to50(behind))} por detrás. Bebe ${ml} ml en la próxima hora.`, ml); }
  return say('bien', `Vas bien. Te quedan ${litres(left)} hasta las ${clockText(bed - 90)}.`, 250);
}

// Cuánto sudo: el peso de antes y el de después de entrenar, con lo que he bebido entre medias
export function sweatTest({ before, after, drunk, minutes }) {
  const lost = before - after, rate = Math.round(((lost * 1000 + drunk) / minutes) * 6) * 10, percent = Math.round((lost / before) * 1000) / 10;
  const text = lost < -0.05 ? 'Has acabado pesando más que al empezar: has bebido más de lo que has sudado. La próxima vez, menos.'
    : lost < 0.2 ? 'Has repuesto casi todo mientras entrenabas. Bien.' : `Has perdido ${es(lost, 1)} kg, un ${es(percent, 1)} % de tu peso. Bebe ${litres(to50(lost * 1500))} en las próximas 2-4 horas${percent > 2 ? '. Es mucho: la próxima vez, bebe más durante el entreno' : ''}.`;
  return { rate, lost: Math.round(lost * 100) / 100, percent, text, ok: rate >= 0 && rate <= 3500 };
}
