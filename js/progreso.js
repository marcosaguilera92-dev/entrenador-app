// Progreso: fuerza y objetivos de cada ejercicio, peso y mediciones, y revisión semanal.
import { app, h, icon, show, toast, act, attempt, busy, fmt, fmtInt, parseNum, plural, kg, dateText, addDays, longDate, photoHead, backHead, field, numInput } from './ui.js';
import { rolling7 } from '../core/rules/weight.js';
import { e1rm } from '../core/rules/progression.js';
import { weightChart, strengthChart, spark } from './grafica.js';
import { goalBar } from './gimnasio.js';

const c = () => app.core, width = () => Math.min(500, document.documentElement.clientWidth - 40);
const signed = (n, unit = '') => (n === 0 ? 'igual' : `${n > 0 ? '+' : '−'}${fmt(Math.abs(Math.round(n * 100) / 100))}${unit}`);
const one = (n) => fmt(Math.round(n * 10) / 10);
// "3 series de 50 kg x 8 rep, RIR 2" en vez de repetir lo mismo tres veces
const group = (sets, text) => { const out = []; for (const s of sets) { const t = `${text(s)}, RIR ${s.rir ?? '?'}`; if (out.at(-1)?.t === t) out.at(-1).n += 1; else out.push({ t, n: 1 }); } return out.map((x) => (x.n > 1 ? `${x.n} series de ${x.t}` : x.t)).join('; '); };
const DAY = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo' };

export function viewProgreso() {
  const st = app.state; if (st.exercise) return viewExercise(st.exercise);
  const p = c().progress(), points = rolling7(p.weights), last = points.at(-1), recent = last && last.date > addDays(p.today, -7) ? last : null, inWeek = p.weights.filter((w) => w.date > addDays(p.today, -7)).length;
  const left = recent?.avg != null && p.goal != null ? Math.round((recent.avg - p.goal) * 100) / 100 : null;
  const head = photoHead('h-progreso', recent?.avg != null ? [h('h1', { class: 'hora' }, one(recent.avg), h('small', {}, ' kg')), h('p', { class: 'que' }, left == null ? 'Tu media de 7 días' : left > 0 ? `Te quedan ${one(left)} kg para ${fmt(p.goal)}` : `Has llegado a tus ${fmt(p.goal)} kg`), h('p', { class: 'fase' }, 'Media de 7 días')] : [h('h1', {}, 'Progreso'), h('p', { class: 'que' }, `Llevas ${plural(inWeek, 'pesada', 'pesadas')} en 7 días. Con ${p.minWeighins} sale tu media.`)], { small: true });
  const nav = h('nav', { class: 'secciones' }, [['fuerza', 'Fuerza'], ['peso', 'Peso'], ['semana', 'Semana']].map(([v, t]) => h('button', { 'aria-current': v === st.prog ? 'true' : null, onclick: () => { st.prog = v; app.render(); } }, t)));
  show(head, nav, st.prog === 'fuerza' ? strengthBlock(p) : st.prog === 'peso' ? [chartBlock(p, points), kcalBlock(p.calories), measureBlock(p)] : reviewBlock(p.review));
}

// ---------- Fuerza ----------
function strengthBlock(p) {
  const st = app.state, list = p.strength, done = list.filter((x) => x.last), up = done.filter((x) => x.last.e1rm != null && x.sessions > 1 && x.last.e1rm > x.first.e1rm);
  const row = (x) => {
    const change = x.sessions > 1 && x.first.e1rm ? Math.round((x.last.e1rm / x.first.e1rm - 1) * 100) : null;
    return h('li', {}, h('button', { onclick: () => { st.exercise = x.id; app.render(); scrollTo(0, 0); } }, h('span', { class: 'f-nombre' }, x.name), spark(x.line) ?? h('span', {}),
      h('span', { class: 'f-dato' }, x.last ? [h('b', {}, x.last.top != null ? kg(x.last.top, x.load) : `${x.last.reps} rep`), change ? h('span', { class: 'apagado' }, ` ${change > 0 ? '+' : '−'}${Math.abs(change)} %`) : null] : x.previousMax != null ? h('span', { class: 'apagado' }, `Antes: ${kg(x.previousMax, x.load)}`) : h('span', { class: 'apagado' }, 'Sin datos')),
      x.goal && x.last ? h('progress', { max: 100, value: x.goal.percent, 'aria-label': `Objetivo al ${x.goal.percent} %` }) : null));
  };
  const days = [...new Set(list.map((x) => x.day))];
  return [h('p', { class: 'texto' }, done.length ? (up.length ? `Mueves más que al empezar en ${plural(up.length, 'ejercicio', 'ejercicios')} de ${done.length}.` : 'Ya tienes punto de partida. Desde la segunda sesión verás si subes.') : 'Aquí verás cómo sube cada ejercicio. Empieza por decirme lo que movías antes.'),
    list.some((x) => x.previousMax == null && !x.last && x.load !== 'sin_carga') ? h('button', { class: 'ancho con-flecha', onclick: () => { location.hash = '#ajustes/pesos'; } }, 'Poner mis pesos de antes', icon('delante')) : null,
    days.map((d) => h('section', {}, h('h2', {}, DAY[d]), h('ul', { class: 'fuerza' }, list.filter((x) => x.day === d).map(row)))), h('p', { class: 'apagado peq' }, 'El porcentaje compara tu fuerza estimada de la última sesión con la de la primera. La barra es lo que llevas de tu objetivo.')];
}
function viewExercise(id) {
  const st = app.state, x = c().history(id), bw = c().progress().weights.at(-1)?.weight ?? null, goal = x.goal ? e1rm(x.load, { weight: x.goal.weight, reps: x.goal.reps, rir: 0 }, bw) : null, text = (s) => [kg(s.weight, x.load), `${s.reps} rep`].filter(Boolean).join(' x ');
  show(backHead(x.name, () => { st.exercise = null; app.render(); }), x.sessions.length ? strengthChart(x, goal, width(), text) : h('p', { class: 'apagado' }, 'Cuando lo entrenes, aquí saldrá su gráfica.'),
    x.best ? h('p', { class: 'texto' }, 'Tu mejor serie: ', h('strong', {}, text(x.best)), `, el ${longDate(x.best.date)}.`, x.settings.previousMax != null ? ` Antes del parón: ${kg(x.settings.previousMax, x.load)}${x.settings.previousReps ? ` x ${x.settings.previousReps}` : ''}.` : '') : null,
    x.load === 'sin_carga' ? null : h('section', {}, h('h2', {}, 'Objetivo'), x.goal ? goalBar(x.goal, x.load) : h('p', { class: 'apagado' }, 'Aún no has puesto ninguno.'), h('button', { class: 'ancho', onclick: () => { st.edit = id; st.exercise = null; st.list = true; location.hash = '#gimnasio'; } }, x.goal ? 'Cambiar objetivo y pesos' : 'Poner un objetivo')),
    x.sessions.length ? h('section', {}, h('h2', {}, 'Todas las sesiones'), h('ul', { class: 'historial' }, [...x.sessions].reverse().slice(0, 40).map((s) => h('li', {}, h('strong', {}, longDate(s.date)), h('span', { class: 'apagado' }, group(s.sets, text)))))) : null,
    h('p', { class: 'apagado peq' }, 'La fuerza estimada es una cuenta para comparar series distintas. No es un peso para probar.'));
}

// ---------- Peso ----------
const RANGES = [[28, '4 semanas'], [84, '12 semanas'], [null, 'Todo']];
function chartBlock(p, points) {
  if (!points.length) return h('p', { class: 'texto' }, 'Cuando apuntes tu primera pesada en Hoy, aquí saldrá la gráfica.');
  const box = h('div', {}), st = app.state, buttons = RANGES.map(([days, label]) => h('button', { onclick: () => draw(days) }, label));
  const draw = (days) => { st.range = days; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(RANGES[i][0] === days))); const visible = days ? points.filter((x) => x.date > addDays(p.today, -days)) : points; box.replaceChildren(...(visible.length ? weightChart(visible, p.goal, width()).flat() : [h('p', { class: 'apagado' }, 'No hay pesadas en estas fechas.')])); };
  const z = c().weigh(p.today); draw(st.range); const weeks = p.weeks.filter((w) => w.count).reverse(), before = (w) => p.weeks.find((x) => x.week === w.week - 1);
  return h('section', { class: 'primera' }, h('div', { class: 'opciones tres', role: 'group', 'aria-label': 'Fechas' }, buttons), box, h('p', { class: 'apagado peq' }, z.note ? `${z.note} ` : '', `Siguiente pesada: ${z.today && z.weight == null ? 'hoy, si aún no has desayunado' : `el ${dateText(z.next, { weekday: 'long' })}`}. `, h('a', { href: '#evidencia/pesarse' }, 'En qué se basa')), weeks.length ? h('details', { class: 'plegable' }, h('summary', {}, 'Semana a semana'), h('table', {}, h('thead', {}, h('tr', {}, ['Semana', 'Media', 'Cambio', 'Pesadas'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, weeks.map((w) => h('tr', {}, h('th', { scope: 'row' }, w.week), h('td', {}, `${fmt(w.avg)} kg`), h('td', {}, w.ok && before(w)?.ok ? signed(w.avg - before(w).avg) : '–'), h('td', {}, w.count)))))) : null);
}
// Propuesta de cambio de calorías. También sale en Hoy.
export function kcalCard(d) {
  const send = (accept) => act(() => c().answerKcal({ kind: d.kind, accept }), accept ? `Objetivo nuevo: ${fmtInt(d.kcal)} kcal` : 'Te lo recuerdo la semana que viene');
  return h('div', { class: 'aviso' }, h('p', {}, d.text), h('div', { class: 'par' }, h('button', { onclick: () => send(true) }, `Pasar a ${fmtInt(d.kcal)}`), h('button', { class: 'suave', onclick: () => send(false) }, 'Ahora no')));
}
const STAGE_TEXT = { bajar: 'Bajando de peso', mantener: 'En mantenimiento', construir: 'Construyendo músculo' };
const kcalBlock = (k) => h('section', {}, h('h2', {}, 'Calorías'), h('p', { class: 'dato' }, h('b', {}, fmtInt(k.target)), ` kcal al día. ${STAGE_TEXT[k.stage]}.`), k.decision.kcal != null && !k.decision.hidden ? kcalCard(k.decision) : h('p', { class: k.decision.kind === 'suelo' ? 'nota' : 'apagado' }, k.decision.text, k.decision.hidden ? ' Has dicho que ahora no.' : ''), h('p', { class: 'peq' }, h('a', { href: '#evidencia/ritmo' }, 'En qué se basa')),
  k.history.length ? h('details', { class: 'plegable' }, h('summary', {}, 'Cambios anteriores'), h('ul', { class: 'historial' }, k.history.map((x) => h('li', {}, h('strong', {}, `${fmtInt(x.previous)} a ${fmtInt(x.kcal)}`), `, ${longDate(x.date)}`, h('span', { class: 'apagado' }, x.reason))))) : null);

const FIELDS = [['weight', 'Peso', 'kg'], ['fat_pct', 'Grasa', '%'], ['fat_kg', 'Grasa', 'kg'], ['muscle_kg', 'Músculo esquelético', 'kg']];
function measureBlock(p) {
  const v = { date: p.today }, list = p.measurements;
  const form = h('details', { class: 'plegable', open: p.measurementDue && p.week >= 1 }, h('summary', {}, 'Añadir medición'), h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); if (FIELDS.some(([k]) => Number.isNaN(v[k]))) return toast('Revisa los números', true); act(() => c().addMeasurement(v), 'Medición guardada'); } },
    field('med-date', 'Fecha', h('input', { type: 'date', id: 'med-date', value: p.today, max: p.today, oninput: (e) => { v.date = e.target.value; } })), h('div', { class: 'par' }, FIELDS.map(([k, label, unit]) => field(`med-${k}`, k === 'weight' ? label : `${label} (opcional)`, numInput(`med-${k}`, null, (x) => { v[k] = x; }), unit))),
    h('p', { class: 'apagado peq' }, 'Usa siempre la misma báscula, en ayunas y a la misma hora. Aun así, la grasa y el músculo son aproximados: fíjate en la tendencia de varios meses. ', h('a', { href: '#evidencia/bascula' }, 'En qué se basa')), h('button', { class: 'principal ancho', type: 'submit' }, 'Guardar medición')));
  return h('section', {}, h('h2', {}, 'Mediciones corporales'), h('p', { class: 'apagado' }, p.week < 1 ? 'Haz una al empezar el plan y después cada 4 semanas.' : p.measurementDue ? 'Te toca medirte: han pasado 4 semanas o más.' : `La siguiente, el ${longDate(p.nextMeasurement)}.`),
    h('ul', { class: 'mediciones' }, list.map((m, i) => { const prev = list[i + 1]; return h('li', {}, h('div', { class: 'med-cab' }, h('h3', {}, longDate(m.date)), h('button', { class: 'enlace', 'aria-label': `Borrar la medición del ${longDate(m.date)}`, onclick: () => { if (confirm(`¿Borrar la medición del ${longDate(m.date)}?`)) act(() => c().removeMeasurement(m.date), 'Borrada'); } }, 'Borrar')), h('dl', {}, FIELDS.filter(([k]) => m[k] != null).map(([k, label, unit]) => h('div', {}, h('dt', {}, label), h('dd', {}, `${fmt(m[k])} ${unit}`, prev?.[k] != null ? h('small', {}, signed(m[k] - prev[k])) : null))))); })), form);
}

// ---------- Revisión semanal ----------
const reviewBody = (r) => [r.alerts.map((a) => h('div', { class: 'aviso', role: 'alert' }, h('p', {}, a))), h('p', { class: 'resumen' }, r.resumen), h('ol', { class: 'objetivos' }, r.objetivos.map((o) => h('li', {}, h('strong', {}, o.titulo), h('span', {}, o.detalle)))), r.source === 'codigo' ? h('p', { class: 'apagado peq' }, 'Hecha con tus datos, sin IA.') : null];
function reviewBlock(r) {
  const button = (label, cls) => { const b = h('button', { class: cls, onclick: () => busy(b, 'Revisando tu semana…', async () => { const { note } = await c().makeReview(); if (note) toast(note, true); app.render(); }) }, label); return b; };
  return [h('section', { class: 'primera' }, h('h2', {}, 'Revisión semanal'), !r.monday ? h('p', { class: 'apagado' }, `La primera llega el ${longDate(r.firstOn)}, al terminar la semana 1.`)
    : r.current ? [h('p', { class: 'apagado' }, `Semana ${r.current.week}, del ${dateText(r.monday, { day: 'numeric', month: 'long' })} al ${dateText(addDays(r.monday, 6), { day: 'numeric', month: 'long' })}`), reviewBody(r.current), button('Repetir la revisión', 'ancho')] : [h('p', { class: 'apagado' }, 'Tu semana pasada está lista para revisar. Usa solo lo que has apuntado.'), button('Revisar mi semana', 'principal ancho grande')]),
    r.past.length ? h('details', { class: 'plegable' }, h('summary', {}, 'Revisiones anteriores'), r.past.map((x) => h('div', { class: 'pasada-rev' }, h('h3', {}, `Semana ${x.week}`), reviewBody(x)))) : null, h('p', { class: 'peq' }, h('a', { href: '#evidencia' }, 'En qué se basan estos consejos'))];
}
