// Progreso: el balance entre lo que gasto y lo que como, mis pesos en cada ejercicio (antes, ahora y la
// meta), mi peso con las mediciones y la revisión semanal.
import { app, h, icon, show, toast, act, busy, fmt, fmtInt, plural, kg, dateText, addDays, longDate, photoHead, backHead, field, numInput, fold, table } from './ui.js';
import { rolling7 } from '../core/rules/weight.js';
import { e1rm } from '../core/rules/progression.js';
import { EXERCISES } from '../core/rules/exercises.js';
import { weightChart, strengthChart } from './grafica.js';
import { exercisePhoto } from './fotos.js';
import { goalBar, machineBlock, viewMachine, DAY, setText } from './gimnasio.js';
import { balanceBlock } from './balance.js';

const c = () => app.core, width = () => Math.min(500, document.documentElement.clientWidth - 40);
const signed = (n, unit = '') => (n === 0 ? 'igual' : `${n > 0 ? '+' : '−'}${fmt(Math.abs(Math.round(n * 100) / 100))}${unit}`);
const one = (n) => fmt(Math.round(n * 10) / 10);
// "3 series de 50 kg x 8 rep" en vez de repetir lo mismo tres veces
const group = (sets, load) => { const out = []; for (const s of sets) { const t = `${setText(s, load)}${s.rir == null ? '' : `, RIR ${s.rir}`}`; if (out.at(-1)?.t === t) out.at(-1).n += 1; else out.push({ t, n: 1 }); } return out.map((x) => (x.n > 1 ? `${x.n} series de ${x.t}` : x.t)).join('; '); };

const TABS = [['balance', 'Balance'], ['fuerza', 'Fuerza'], ['peso', 'Mi peso'], ['semana', 'Semana']];
export function viewProgreso() {
  const st = app.state; if (st.machine) return viewMachine(); if (st.exercise) return viewExercise(st.exercise);
  const nav = h('nav', { class: 'secciones' }, TABS.map(([v, t]) => h('button', { 'aria-current': v === st.prog ? 'true' : null, onclick: () => { st.prog = v; app.render(); } }, t)));
  if (st.prog === 'balance') { const b = balanceBlock(); return show(photoHead('h-progreso', b.head, { small: true }), nav, b.body); }
  const p = c().progress();
  if (st.prog === 'fuerza') return show(photoHead('h-pin', strengthTitle(p), { small: true }), nav, strengthBlock(p));
  if (st.prog === 'semana') return show(photoHead('h-boxeo', [h('h1', {}, 'Tu semana'), h('p', {}, 'La revisión, con tus datos')], { small: true }), nav, reviewBlock(p.review));
  const points = rolling7(p.weights), last = points.at(-1), recent = last && last.date > addDays(p.today, -7) ? last : null, inWeek = p.weights.filter((w) => w.date > addDays(p.today, -7)).length, left = recent?.avg != null && p.goal != null ? Math.round((recent.avg - p.goal) * 100) / 100 : null;
  show(photoHead('h-progreso', recent?.avg != null ? [h('h1', { class: 'hora' }, one(recent.avg), h('small', {}, ' kg')), h('p', { class: 'que' }, left == null ? 'Tu media de 7 días' : left > 0 ? `Te quedan ${one(left)} kg para ${fmt(p.goal)}` : `Has llegado a tus ${fmt(p.goal)} kg`), h('p', { class: 'fase' }, 'Media de 7 días')] : [h('h1', {}, 'Mi peso'), h('p', { class: 'que' }, `Llevas ${plural(inWeek, 'pesada', 'pesadas')} en 7 días. Con ${p.minWeighins} sale tu media.`)], { small: true }), nav, chartBlock(p, points), kcalBlock(p.calories), measureBlock(p));
}

// ---------- Fuerza: antes, ahora y la meta ----------
function strengthTitle(p) {
  const done = p.strength.filter((x) => x.last), up = done.filter((x) => x.last.e1rm != null && x.sessions > 1 && x.last.e1rm > x.first.e1rm);
  return up.length ? [h('h1', { class: 'hora' }, up.length, h('small', {}, ` de ${done.length}`)), h('p', { class: 'que' }, 'ejercicios donde mueves más que al empezar')] : [h('h1', {}, 'Tus pesos'), h('p', {}, done.length ? 'Ya tienes punto de partida. Desde la segunda sesión verás si subes.' : 'Lo que movías antes, lo que mueves ahora y a dónde vas')];
}
// En dominadas y fondos lo que se compara es el cuerpo más el lastre
const total = (w, load, bw) => (w == null ? null : load === 'corporal' ? bw + w : w), short = (w, load) => (w == null ? '–' : load === 'corporal' ? (w === 0 ? '0' : `${w > 0 ? '+' : '−'}${fmt(Math.abs(w))}`) : fmt(w));
// La barra: lo que mueves ahora, con la marca de lo de antes y la de la meta
function track(x, bw) {
  const now = total(x.now, x.load, bw), old = total(x.previousMax, x.load, bw), goal = total(x.goal?.weight, x.load, bw), top = Math.max(now ?? 0, old ?? 0, goal ?? 0) * 1.03; if (!top) return null; const at = (v) => `${Math.min(100, (v / top) * 100)}%`;
  return h('span', { class: 'recorrido', 'aria-hidden': 'true' }, now ? h('i', { style: `width:${at(now)}` }) : null, old ? h('b', { class: 'antes', style: `left:${at(old)}` }) : null, goal ? h('b', { class: 'meta-marca', style: `left:${at(goal)}` }) : null);
}
function strengthBlock(p) {
  const st = app.state, bw = p.weights.at(-1)?.weight ?? 75, list = p.strength.map((x) => ({ ...x, now: x.last?.top ?? x.currentMax })), blank = list.every((x) => x.previousMax == null && !x.last), open = (id) => { st.exercise = id; app.render(); scrollTo(0, 0); };
  const fill = h('button', { class: `ancho con-flecha${blank ? ' principal' : ''}`, onclick: () => { location.hash = '#ajustes/pesos'; } }, blank ? 'Poner lo que movía antes' : 'Cambiar todos mis pesos de una vez', icon('delante'));
  const rows = (day) => list.filter((x) => x.day === day).map((x) => (x.load === 'sin_carga' ? { cells: [[x.name], '–', x.last ? `${x.last.reps} rep` : '–', '–'], onclick: () => open(x.id) } : { cells: [[x.name, track(x, bw)], short(x.previousMax, x.load), h('strong', {}, short(x.now, x.load)), short(x.goal?.weight, x.load)], onclick: () => open(x.id) }));
  const days = [...new Set(list.map((x) => x.day))], sum = (d) => { const own = list.filter((x) => x.day === d && x.load !== 'sin_carga'), have = own.filter((x) => x.now != null).length; return have ? `${have} de ${own.length} con peso` : 'Sin pesos aún'; };
  return [blank ? h('p', { class: 'texto' }, 'Pon aquí lo que movías antes del parón. Con eso calculo por dónde empezar, y en el gimnasio te diré lo que te toca cada día.') : h('div', { class: 'clave-grafica marcas' }, h('span', {}, h('i', { class: 'c-ahora' }), 'Ahora'), h('span', {}, h('i', { class: 'c-antes' }), 'Antes'), h('span', {}, h('i', { class: 'c-meta' }), 'Meta')), blank ? fill : null,
    h('div', { class: 'dobleces' }, days.map((d, i) => fold(`fuerza-${d}`, p.titles[d] ?? DAY[d], sum(d), () => table(['Ejercicio (kg)', 'Antes', 'Ahora', 'Meta'], rows(d)), { open: !blank && i === 0, cls: 'pesos-dia' }))), blank ? null : fill];
}
function viewExercise(id) {
  const st = app.state, x = c().history(id), s = x.settings, ex = EXERCISES[id], bw = c().progress().weights.at(-1)?.weight ?? null, body = ex.load === 'corporal', noLoad = ex.load === 'sin_carga', sign = body ? { inputmode: 'text' } : {}, now = x.sessions.at(-1)?.top ?? s.currentMax, goalLine = x.goal ? e1rm(x.load, { weight: x.goal.weight, reps: x.goal.reps, rir: 0 }, bw) : null;
  const day = c().catalog().find((y) => y.id === id)?.day, g = c().gym(st.date, day).exercises.find((y) => y.id === id), v = {}, goal = { weight: x.goal?.weight ?? s.previousMax, reps: x.goal?.reps ?? s.previousReps ?? 8, due: x.goal?.due ?? null }, back = () => { st.exercise = null; app.render(); };
  const n = (key, label, value, unit, extra) => field(`s-${key}`, label, numInput(`s-${key}`, value, (y) => { v[key] = y; }, extra), unit), send = (e) => { e.preventDefault(); if (Object.values(v).some(Number.isNaN)) return toast('Revisa los números', true); act(() => c().saveExercise(id, v), 'Guardado'); };
  const big = (t, w, cls) => h('div', { class: cls }, h('b', {}, short(w, x.load)), h('span', {}, t));
  show(photoHead(exercisePhoto({ ...ex, settings: s, machine: g?.machine }, now), [h('h1', {}, x.name)], { small: true }), h('button', { class: 'enlace volver', onclick: back }, icon('atras'), 'Todos los ejercicios'),
    noLoad ? null : h('div', { class: 'tres-cifras' }, big('Antes', s.previousMax), big(body ? 'Ahora, lastre' : ex.load === 'mancuernas' ? 'Ahora, cada una' : 'Ahora, kg', now, 'ahora'), big('Meta', x.goal?.weight)),
    x.goal ? goalBar(x.goal, x.load) : null, x.sessions.length ? strengthChart(x, goalLine, width(), (y) => setText(y, x.load)) : h('p', { class: 'apagado' }, 'Cuando lo entrenes, aquí saldrá su gráfica.'),
    x.best ? h('p', { class: 'apagado' }, `Tu mejor serie: ${setText(x.best, x.load)}, el ${longDate(x.best.date)}.`) : null, g && g.target.kind !== 'falta_dato' && !noLoad ? h('p', { class: 'toca' }, h('b', {}, `La próxima vez: ${kg(g.target.weight, x.load)} x ${g.target.reps[0]}`), h('span', {}, g.target.reason, ' ', h('a', { href: '#evidencia/progresion' }, 'En qué se basa'))) : null,
    h('div', { class: 'dobleces' }, noLoad ? null : [
      fold('ex-antes', 'Lo que movía antes', s.previousMax == null ? 'Sin poner' : `${kg(s.previousMax, x.load)}${s.previousReps ? ` x ${s.previousReps}` : ''}`, () => h('form', { class: 'ficha', onsubmit: send }, h('div', { class: 'par' }, n('previous_max', body ? 'Lastre antes del parón' : 'Antes del parón', s.previousMax, 'kg', sign), n('previous_reps', 'Con cuántas', s.previousReps, 'rep')), x.sessions.length ? null : n('current_max', 'Lo que muevo ahora, si ya lo sé', s.currentMax, 'kg', sign), h('p', { class: 'apagado peq' }, x.sessions.length ? 'Ya solo sirve para comparar: tus pesos salen de lo que haces.' : 'Con lo de antes empiezas al 60 %. Si ya sabes lo que mueves ahora, empezamos en ese peso.', body ? ' 0 es sin lastre; en negativo, ayuda.' : ''), h('button', { class: 'ancho', type: 'submit' }, 'Guardar')), { open: s.previousMax == null && !x.sessions.length }),
      fold('ex-meta', 'Mi meta', x.goal ? `${kg(x.goal.weight, x.load)} x ${x.goal.reps}` : 'Sin poner', () => h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); act(() => c().saveGoal(id, goal), 'Meta guardada'); } }, h('div', { class: 'par' }, field('o-kg', body ? 'Lastre' : 'Kilos', numInput('o-kg', goal.weight, (y) => { goal.weight = y; }, sign), 'kg'), field('o-rep', 'Repeticiones', numInput('o-rep', goal.reps, (y) => { goal.reps = y; }), 'rep')), field('o-dia', 'Para cuándo (opcional)', h('input', { type: 'date', id: 'o-dia', value: goal.due ?? '', oninput: (e) => { goal.due = e.target.value || null; } })), h('button', { class: 'ancho', type: 'submit' }, x.goal ? 'Cambiar meta' : 'Poner meta'), x.goal ? h('button', { class: 'borrar ancho', type: 'button', onclick: () => act(() => c().removeGoal(id), 'Meta quitada') }, 'Quitar meta') : null))],
    x.sessions.length ? fold('ex-sesiones', 'Todas las sesiones', String(x.sessions.length), () => table(['Día', 'Series'], [...x.sessions].reverse().slice(0, 60).map((y) => [longDate(y.date), group(y.sets, x.load)])), { cls: 'ancha' }) : null,
    fold('ex-ajustes', 'Descanso y saltos de peso', '', () => h('form', { class: 'ficha', onsubmit: send }, h('div', { class: 'par' }, n('rest_s', 'Descanso', s.rest ?? g?.rest, 'segundos'), noLoad ? null : n('increment', 'Salto mínimo', s.increment, 'kg')), ex.visual === 'barra' ? n('bar_weight', 'Lo que pesa la barra', s.barWeight, 'kg') : null, h('button', { class: 'ancho', type: 'submit' }, 'Guardar'))),
    g ? fold('ex-maquina', 'Mi máquina', g.machine?.name ?? 'Sin foto', () => machineBlock(g)) : null), h('p', { class: 'apagado peq' }, 'La fuerza estimada de la gráfica es una cuenta para comparar series distintas. No es un peso para probar.')); scrollTo(0, 0);
}

// ---------- Peso ----------
const RANGES = [[28, '4 semanas'], [84, '12 semanas'], [null, 'Todo']];
function chartBlock(p, points) {
  if (!points.length) return h('p', { class: 'texto' }, 'Cuando apuntes tu primera pesada en Hoy, aquí saldrá la gráfica.');
  const box = h('div', {}), st = app.state, buttons = RANGES.map(([days, label]) => h('button', { onclick: () => draw(days) }, label));
  const draw = (days) => { st.range = days; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(RANGES[i][0] === days))); const visible = days ? points.filter((x) => x.date > addDays(p.today, -days)) : points; box.replaceChildren(...(visible.length ? weightChart(visible, p.goal, width()).flat() : [h('p', { class: 'apagado' }, 'No hay pesadas en estas fechas.')])); };
  const z = c().weigh(p.today); draw(st.range); const weeks = p.weeks.filter((w) => w.count).reverse(), before = (w) => p.weeks.find((x) => x.week === w.week - 1);
  return h('section', { class: 'primera' }, h('div', { class: 'opciones tres', role: 'group', 'aria-label': 'Fechas' }, buttons), box, h('p', { class: 'apagado peq' }, z.note ? `${z.note} ` : '', `Siguiente pesada: ${z.today && z.weight == null ? 'hoy, si aún no has desayunado' : `el ${dateText(z.next, { weekday: 'long' })}`}. `, h('a', { href: '#evidencia/pesarse' }, 'En qué se basa')), weeks.length ? fold('peso-semanas', 'Semana a semana', '', () => table(['Semana', 'Media', 'Cambio', 'Pesadas'], weeks.map((w) => [String(w.week), `${fmt(w.avg)} kg`, w.ok && before(w)?.ok ? signed(w.avg - before(w).avg) : '–', w.count]))) : null);
}
// Propuesta de cambio de calorías. También sale en Hoy.
export function kcalCard(d) {
  const send = (accept) => act(() => c().answerKcal({ kind: d.kind, accept }), accept ? `Objetivo nuevo: ${fmtInt(d.kcal)} kcal` : 'Te lo recuerdo la semana que viene');
  return h('div', { class: 'aviso' }, h('p', {}, d.text), h('div', { class: 'par' }, h('button', { onclick: () => send(true) }, `Pasar a ${fmtInt(d.kcal)}`), h('button', { class: 'suave', onclick: () => send(false) }, 'Ahora no')));
}
const STAGE_TEXT = { bajar: 'Bajando de peso', mantener: 'En mantenimiento', construir: 'Construyendo músculo' };
const kcalBlock = (k) => h('section', {}, h('h2', {}, 'Calorías'), h('p', { class: 'dato' }, h('b', {}, fmtInt(k.target)), ` kcal al día. ${STAGE_TEXT[k.stage]}.`), k.decision.kcal != null && !k.decision.hidden ? kcalCard(k.decision) : h('p', { class: k.decision.kind === 'suelo' ? 'nota' : 'apagado' }, k.decision.text, k.decision.hidden ? ' Has dicho que ahora no.' : ''), h('p', { class: 'peq' }, h('a', { href: '#evidencia/ritmo' }, 'En qué se basa')),
  k.history.length ? fold('kcal-cambios', 'Cambios anteriores', String(k.history.length), () => h('ul', { class: 'historial' }, k.history.map((x) => h('li', {}, h('strong', {}, `${fmtInt(x.previous)} a ${fmtInt(x.kcal)}`), `, ${longDate(x.date)}`, h('span', { class: 'apagado' }, x.reason))))) : null);

const FIELDS = [['weight', 'Peso', 'kg'], ['fat_pct', 'Grasa', '%'], ['fat_kg', 'Grasa', 'kg'], ['muscle_kg', 'Músculo esquelético', 'kg']];
function measureBlock(p) {
  const v = { date: p.today }, list = p.measurements;
  const form = fold('medir', 'Añadir medición', '', () => h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); if (FIELDS.some(([k]) => Number.isNaN(v[k]))) return toast('Revisa los números', true); act(() => c().addMeasurement(v), 'Medición guardada'); } },
    field('med-date', 'Fecha', h('input', { type: 'date', id: 'med-date', value: p.today, max: p.today, oninput: (e) => { v.date = e.target.value; } })), h('div', { class: 'par' }, FIELDS.map(([k, label, unit]) => field(`med-${k}`, k === 'weight' ? label : `${label} (opcional)`, numInput(`med-${k}`, null, (x) => { v[k] = x; }), unit))),
    h('p', { class: 'apagado peq' }, 'Usa siempre la misma báscula, en ayunas y a la misma hora. Aun así, la grasa y el músculo son aproximados: fíjate en la tendencia de varios meses. ', h('a', { href: '#evidencia/bascula' }, 'En qué se basa')), h('button', { class: 'principal ancho', type: 'submit' }, 'Guardar medición')), { open: p.measurementDue && p.week >= 1 });
  return h('section', {}, h('h2', {}, 'Mediciones corporales'), h('p', { class: 'apagado' }, p.week < 1 ? 'Haz una al empezar el plan y después cada 4 semanas.' : p.measurementDue ? 'Te toca medirte: han pasado 4 semanas o más.' : `La siguiente, el ${longDate(p.nextMeasurement)}.`),
    list.length ? table(['Día', 'Peso', 'Grasa', 'Músculo', ''], list.map((m, i) => { const prev = list[i + 1], cell = (k, unit) => (m[k] == null ? '–' : [`${fmt(m[k])}${unit}`, prev?.[k] != null ? h('small', {}, signed(m[k] - prev[k])) : null]); return [dateText(m.date, { day: 'numeric', month: 'short', year: '2-digit' }), cell('weight', ' kg'), cell('fat_pct', ' %'), cell('muscle_kg', ' kg'), h('button', { class: 'quitar', 'aria-label': `Borrar la medición del ${longDate(m.date)}`, onclick: () => { if (confirm(`¿Borrar la medición del ${longDate(m.date)}?`)) act(() => c().removeMeasurement(m.date), 'Borrada'); } }, icon('quitar'))]; })) : null, form);
}

// ---------- Revisión semanal ----------
const reviewBody = (r) => [r.alerts.map((a) => h('div', { class: 'aviso', role: 'alert' }, h('p', {}, a))), h('p', { class: 'resumen' }, r.resumen), h('ol', { class: 'objetivos' }, r.objetivos.map((o) => h('li', {}, h('strong', {}, o.titulo), h('span', {}, o.detalle)))), r.source === 'codigo' ? h('p', { class: 'apagado peq' }, 'Hecha con tus datos, sin IA.') : null];
function reviewBlock(r) {
  const button = (label, cls) => { const b = h('button', { class: cls, onclick: () => busy(b, 'Revisando tu semana…', async () => { const { note } = await c().makeReview(); if (note) toast(note, true); app.render(); }) }, label); return b; };
  return [h('section', { class: 'primera' }, h('h2', {}, 'Revisión semanal'), !r.monday ? h('p', { class: 'apagado' }, `La primera llega el ${longDate(r.firstOn)}, al terminar la semana 1.`)
    : r.current ? [h('p', { class: 'apagado' }, `Semana ${r.current.week}, del ${dateText(r.monday, { day: 'numeric', month: 'long' })} al ${dateText(addDays(r.monday, 6), { day: 'numeric', month: 'long' })}`), reviewBody(r.current), button('Repetir la revisión', 'ancho')] : [h('p', { class: 'apagado' }, 'Tu semana pasada está lista para revisar. Usa solo lo que has apuntado.'), button('Revisar mi semana', 'principal ancho grande')]),
    r.past.length ? h('div', { class: 'dobleces' }, r.past.map((x) => fold(`rev-${x.monday}`, `Semana ${x.week}`, longDate(x.monday), () => reviewBody(x)))) : null, h('p', { class: 'peq' }, h('a', { href: '#evidencia' }, 'En qué se basan estos consejos'))];
}
