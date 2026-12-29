// Gimnasio: la sesión de hoy y el modo entreno, con un ejercicio cada vez y el descanso
// en el mismo sitio donde miras el peso.
import { app, h, icon, show, toast, attempt, act, busy, fmt, fmtInt, parseNum, longDate, plural, kg, bigKg, range, clock, stepper, choices, field, numInput, photoHead, backHead, photoButton, machineSrc } from './ui.js';
import { exercisePhoto } from './fotos.js';
import { platesPerSide } from '../core/rules/plates.js';
import { EXERCISES } from '../core/rules/exercises.js';
import { startRest, stopRest, addRest, pauseRest, restState, onRest, keepAwake, wakeAudio } from './timer.js';
import { shrink } from './ui.js';

const c = () => app.core;
const DAY = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo' };
const setText = (s, load) => [kg(s.weight, load), `${s.reps} rep`].filter(Boolean).join(' x ');
let timers = [];
export const clearTimers = () => { timers.forEach((t) => t()); timers = []; };
const every = (ms, f) => { const t = setInterval(f, ms); timers.push(() => clearInterval(t)); f(); };

export function viewGimnasio() {
  const st = app.state, w0 = c().gym(st.date).workout, g = c().gym(w0?.date ?? st.date, st.day ?? w0?.day_key);
  if (st.machine) return viewMachine();
  if (st.edit) return viewExerciseSettings(st.edit);
  if (st.finish) return viewFinish();
  if (st.swap && g.workout) return viewSwap(st.swap, g);
  if (g.workout && !st.list) return viewWorkout(g);
  viewSession(g);
}

// ---------- La sesión, antes de empezar ----------
function viewSession(g) {
  const st = app.state, first = g.exercises[0], sets = g.exercises.reduce((a, e) => a + e.sets, 0), done = g.exercises.reduce((a, e) => a + e.todaySets.length, 0);
  const others = h('details', { class: 'plegable' }, h('summary', {}, 'Hacer otra rutina'), h('div', { class: 'lista-dias' }, g.days.map((d) => h('button', { 'aria-pressed': String(d.key === g.dayKey), onclick: () => { st.day = d.key; app.render(); scrollTo(0, 0); } }, h('strong', {}, DAY[d.key]), h('span', {}, d.title)))));
  if (!first) return show(photoHead('h-descanso', [h('h1', {}, 'Hoy no hay gimnasio'), h('p', {}, `${g.dayName}. ${g.phaseName}.`)]), h('p', { class: 'texto' }, 'El descanso también cuenta. Si quieres entrenar igualmente, elige una rutina.'), others);
  const minutes = Math.round(g.exercises.reduce((a, e) => a + e.sets * (40 + e.rest), 0) / 60);
  const start = h('button', { class: 'principal ancho grande', onclick: () => attempt(() => { wakeAudio(); c().startWorkout({ date: c().today(), day: g.dayKey }); st.date = c().today(); st.list = false; st.ex = Math.max(0, g.exercises.findIndex((e) => e.todaySets.length < e.sets)); app.render(); scrollTo(0, 0); }) }, g.workout ? 'Seguir entrenando' : done ? 'Continuar la sesión' : 'Empezar a entrenar');
  if (g.workout) start.onclick = null;
  show(photoHead(exercisePhoto(first, first.target.weight), [h('h1', {}, g.title), h('p', {}, `${plural(g.exercises.length, 'ejercicio', 'ejercicios')}, ${plural(sets, 'serie', 'series')}, unos ${minutes} min`)], { small: true }),
    g.unwell ? h('p', { class: 'aviso' }, 'Has marcado dolor o agotamiento. Hoy no entrenes: consulta a un médico o fisioterapeuta.') : null,
    g.light ? h('p', { class: 'nota' }, 'Modo suave: una serie menos y una repetición más en reserva. ', h('button', { class: 'enlace', onclick: () => act(() => c().saveLog(st.date, { light: false })) }, 'Volver al normal')) : null,
    g.deload ? h('p', { class: 'nota' }, 'Semana de descarga: la mitad de series.') : null,
    st.date !== c().today() ? h('p', { class: 'nota' }, `Estás viendo el ${longDate(st.date)}. Si empiezas ahora, se apunta en hoy.`) : null,
    start,
    h('ol', { class: 'sesion' }, g.exercises.map((e, i) => h('li', {}, h('button', { onclick: () => { st.ex = i; st.list = false; if (g.workout) app.render(); else { st.edit = e.id; app.render(); } scrollTo(0, 0); } },
      h('img', { src: `fotos/${exercisePhoto(e, e.target.weight)}.avif`, alt: '', loading: 'lazy', width: 96, height: 74 }),
      h('span', { class: 'ses-nombre' }, e.name), h('span', { class: 'ses-peso' }, e.target.weight == null && e.load !== 'sin_carga' ? 'Sin peso aún' : kg(e.target.weight, e.load) || `${e.target.reps[0]} rep`),
      h('span', { class: 'ses-series' }, `${e.sets} x ${range(e.repsMin, e.repsMax)}, RIR ${range(e.rirMin, e.rirMax)}`), e.todaySets.length ? h('span', { class: 'ses-hecho' }, `${e.todaySets.length} de ${e.sets}`) : null)))),
    others);
}

// ---------- Modo entreno ----------
function viewWorkout(g) {
  const st = app.state, w = g.workout, list = g.exercises; keepAwake(true);
  st.ex = Math.min(st.ex, list.length - 1); const ex = list[st.ex], n = ex.todaySets.length, last = ex.todaySets.at(-1), noLoad = ex.load === 'sin_carga', signed = ex.load === 'corporal';
  const d = st.drafts[`${w.id}-${ex.id}`] ??= { weight: last?.weight ?? ex.target.weight, reps: last ? null : ex.target.reps[0] };
  if (d.reps == null) d.reps = ex.target.reps[Math.min(n, ex.target.reps.length - 1)];
  const jump = (i) => { st.ex = i; app.render(); scrollTo(0, 0); };

  const time = h('span', { class: 'reloj' }); every(1000, () => { time.textContent = clock(((w.paused_at ?? Date.now()) - w.started_at - w.paused_ms) / 1000); });
  const bar = h('div', { class: 'barra-sesion' }, h('button', { 'aria-label': 'Ver la sesión', onclick: () => { st.list = true; app.render(); scrollTo(0, 0); } }, icon('lista')), time,
    h('button', { 'aria-label': w.paused_at ? 'Seguir' : 'Pausar la sesión', onclick: () => act(() => c().pauseWorkout(!w.paused_at)) }, icon(w.paused_at ? 'seguir' : 'pausa')),
    h('button', { class: 'terminar', onclick: () => { st.finish = { rpe: null, note: '' }; app.render(); scrollTo(0, 0); } }, 'Terminar'));
  const nav = h('nav', { class: 'orden', 'aria-label': 'Ejercicios' }, list.map((e, i) => h('button', { 'aria-current': i === st.ex ? 'true' : null, 'aria-label': `${e.name}, ${e.todaySets.length} de ${e.sets} series`, onclick: () => jump(i) }, Array.from({ length: Math.max(e.sets, e.todaySets.length) }, (_, k) => h('i', { class: k < e.todaySets.length ? 'si' : '' })))));

  // Foto con el marcador. En el descanso, la cuenta atrás ocupa el sitio del peso
  const img = h('img', { alt: '', width: 1040, height: 800 }), score = h('div', { class: 'marcador' }), stage = h('div', { class: 'escena' }, img, score);
  const plates = h('p', { class: 'discos' });
  let own = false;
  const paint = () => {
    const pic = exercisePhoto(ex, d.weight); img.src = own ? machineSrc(ex.machine.id) : `fotos/${pic}.avif`; img.className = own ? 'propia' : /^(cuerda|neutro|mango|asiento)-/.test(pic) ? 'torre' : '';
    if ((ex.machine?.model ?? ex.visual) === 'barra' && d.weight != null && !Number.isNaN(d.weight)) { const p = platesPerSide(d.weight, ex.settings.barWeight); plates.textContent = p.belowBar ? `Menos que la barra (${fmt(ex.settings.barWeight)} kg)` : p.side.length ? `Cada lado: ${p.side.map(fmt).join(' + ')}${p.missing ? `. Faltan ${fmt(p.missing)} kg que no se pueden montar` : ''}` : 'Solo la barra'; } else plates.textContent = '';
    score.className = `marcador${restState() ? ' descansando' : ''}`;
    if (restState()) return paintRest();
    // El número grande es lo que vas a mover ahora (igual que la foto); si lo cambias, abajo queda el objetivo
    const w1 = d.weight == null || Number.isNaN(d.weight) ? ex.target.weight : d.weight, [num, unit] = noLoad ? [String(ex.target.reps[Math.min(n, ex.target.reps.length - 1)]), 'repeticiones'] : bigKg(w1, ex.load);
    score.replaceChildren(h('b', { class: num.length > 4 ? 'largo' : '' }, num), h('span', {}, unit), h('p', {}, n >= ex.sets ? 'Todas las series hechas' : `Serie ${n + 1} de ${ex.sets}`, h('br'), noLoad ? '' : `${ex.target.reps[Math.min(n, ex.target.reps.length - 1)]} rep, `, `RIR ${range(ex.rirMin, ex.rirMax)}`, !noLoad && ex.target.weight != null && w1 !== ex.target.weight ? [h('br'), h('span', { class: 'objetivo-hoy' }, `Objetivo: ${kg(ex.target.weight, ex.load)}`)] : null));
  };
  const paintRest = () => {
    const r = restState(); if (!r) return; const over = r.left <= 0;
    if (r.left < -6) return stopRest(); // ya ha sonado: vuelve el peso de la siguiente serie
    if (!score.firstChild?.classList?.contains('cuenta')) score.replaceChildren(h('b', { class: 'cuenta', role: 'timer' }), h('span', {}), h('progress', { max: 1 }), h('p', {}, r.next ?? ''));
    score.classList.toggle('pasado', over); score.children[0].textContent = clock(over ? -r.left : Math.ceil(r.left)); score.children[1].textContent = over ? 'desde que acabó el descanso' : r.paused != null ? 'descanso en pausa' : 'de descanso'; score.children[2].value = Math.max(0, Math.min(1, r.left / r.total));
  };
  const restBar = h('div', { class: 'mandos-descanso' });
  const paintBar = () => { const r = restState(); restBar.hidden = !r; if (r) restBar.replaceChildren(h('button', { onclick: () => addRest(-15) }, '−15 s'), h('button', { 'aria-label': r.paused != null ? 'Seguir el descanso' : 'Pausar el descanso', onclick: pauseRest }, icon(r.paused != null ? 'seguir' : 'pausa')), h('button', { onclick: () => addRest(15) }, '+15 s'), h('button', { class: 'listo', onclick: stopRest }, 'Siguiente serie')); };
  timers.push(onRest(() => { paint(); paintBar(); })); every(200, () => { if (restState()) paintRest(); }); paint(); paintBar();

  // Si no sabemos con qué peso empezar, se pregunta aquí mismo
  const ask = ex.target.kind === 'falta_dato' && !n && d.weight == null;
  let rir = null;
  const save = h('button', { class: 'principal ancho grande', onclick: () => attempt(() => {
    if (!noLoad && (d.weight == null || Number.isNaN(d.weight))) return toast('Pon los kilos', true);
    if (!d.reps || Number.isNaN(d.reps)) return toast('Pon las repeticiones', true);
    if (rir == null) return toast('Marca cuántas repeticiones te quedaban (RIR)', true);
    const r = c().addSet({ date: w.date, exercise_id: ex.id, weight: d.weight, reps: d.reps, rir }), left = ex.sets - n - 1, next = list.find((e, i) => i !== st.ex && e.todaySets.length < e.sets);
    d.reps = null; const following = left > 0 ? `Después: ${setText({ weight: d.weight, reps: ex.target.reps[Math.min(n + 1, ex.target.reps.length - 1)] }, ex.load)}` : next ? `Después: ${next.name}` : 'Era la última serie';
    if (left > 0 || next) startRest(ex.rest, following); else { stopRest(); wakeAudio(); }
    if (left <= 0 && next) { st.ex = list.indexOf(next); }
    app.render(); scrollTo(0, 0);
    toast(r.goalDone ? `Objetivo conseguido en ${ex.name.toLowerCase()}` : r.record ? 'Récord: tu mejor serie hasta hoy' : 'Serie guardada');
  }) }, n >= ex.sets ? 'Guardar serie extra' : 'Guardar serie');

  show(bar, h('div', { class: 'cab-ejercicio' }, h('h1', {}, ex.name), nav), stage,
    ex.machine?.has_photo ? h('button', { class: 'ver-propia', onclick: (e) => { own = !own; e.currentTarget.textContent = own ? 'Ver la recreación' : 'Ver mi máquina'; paint(); } }, 'Ver mi máquina') : null,
    restBar, ex.machine?.notes ? h('p', { class: 'mis-ajustes' }, ex.machine.notes) : ex.note ? h('p', { class: 'mis-ajustes' }, ex.note) : null, plates,
    ask ? askWeights(ex) : [
      h('div', { class: noLoad ? '' : 'par' }, noLoad ? null : stepper(ex.load === 'mancuernas' ? 'Kilos de cada una' : signed ? 'Lastre (− es ayuda)' : 'Kilos', d.weight, ex.settings.increment, signed ? -100 : 0, (v) => { d.weight = v; paint(); }, { signed }), stepper('Repeticiones', d.reps, 1, 0, (v) => { d.reps = v; })),
      h('p', { class: 'rotulo' }, 'Repeticiones que te quedaban (RIR)'), choices([0, 1, 2, 3, 4, 5].map((v) => [v, v === 5 ? '5+' : String(v)]), null, (v) => { rir = v; }, { label: 'RIR', cls: `rir min${ex.rirMin} max${ex.rirMax}` }), save],
    ex.todaySets.length ? h('section', {}, h('h2', {}, 'Hoy'), h('ol', { class: 'series' }, ex.todaySets.map((s, i) => h('li', {}, h('span', { class: 'n' }, i + 1), h('span', {}, setText(s, ex.load)), h('span', { class: 'apagado' }, `RIR ${s.rir}`), h('button', { class: 'quitar', 'aria-label': `Borrar serie ${i + 1}`, onclick: () => { if (confirm('¿Borrar esta serie?')) act(() => c().removeSet(s.id)); } }, icon('quitar')))))) : null,
    ex.last ? h('section', {}, h('h2', {}, 'La última vez'), h('p', { class: 'apagado' }, longDate(ex.last.date)), h('ol', { class: 'series' }, ex.last.sets.map((s, i) => h('li', {}, h('span', { class: 'n' }, i + 1), h('span', {}, setText(s, ex.load)), h('span', { class: 'apagado' }, `RIR ${s.rir ?? '?'}`))))) : null,
    ex.goal ? h('section', {}, h('h2', {}, 'Tu objetivo'), goalBar(ex.goal, ex.load)) : null,
    h('section', {}, h('h2', {}, 'Por qué este peso'), h('p', {}, ex.target.reason), h('p', {}, h('a', { href: '#evidencia/progresion' }, 'En qué se basa'))),
    machineBlock(ex), h('button', { class: 'ancho', onclick: () => { st.swap = ex.id; app.render(); scrollTo(0, 0); } }, 'Cambiarlo por otro, solo hoy'), h('button', { class: 'ancho', onclick: () => { st.edit = ex.id; app.render(); scrollTo(0, 0); } }, 'Ajustes de este ejercicio'));
}
export const goalBar = (g, load) => h('div', { class: 'objetivo' }, h('p', {}, h('strong', {}, `${kg(g.weight, load)} x ${g.reps}`), g.achieved ? `, conseguido el ${longDate(g.achieved)}` : g.due ? `, para el ${longDate(g.due)}` : ''), h('progress', { max: 100, value: g.percent, 'aria-label': `${g.percent} %` }), h('p', { class: 'apagado peq' }, g.achieved ? 'Pon uno nuevo cuando quieras.' : `Vas por el ${g.percent} %, según tu fuerza estimada.`));

function askWeights(ex) {
  const v = {}, body = ex.load === 'corporal';
  return h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); if ([v.previous_max, v.current_max].every((x) => x == null)) return toast('Pon al menos uno de los dos', true); act(() => c().saveExercise(ex.id, v)); } },
    h('h2', {}, body ? '¿Con cuánto lastre lo hacías?' : '¿Cuánto movías aquí?'), h('p', { class: 'apagado' }, 'Con lo de antes, empiezas al 60 %. Si ya sabes lo que mueves ahora, ponlo y empezamos desde ahí.', body ? ' 0 es sin lastre; en negativo, ayuda.' : ''),
    h('div', { class: 'par' }, field('antes', 'Antes del parón', numInput('antes', null, (x) => { v.previous_max = x; }, body ? { inputmode: 'text' } : {}), 'kg'), field('ahora', 'Ahora', numInput('ahora', null, (x) => { v.current_max = x; }, body ? { inputmode: 'text' } : {}), 'kg')), h('button', { class: 'principal ancho', type: 'submit' }, 'Calcular mi peso'));
}

// ---------- Cambiar un ejercicio solo hoy ----------
function viewSwap(id, g) {
  const st = app.state, now = EXERCISES[id], used = new Set(g.exercises.map((e) => e.id)), close = () => { st.swap = null; app.render(); scrollTo(0, 0); };
  const list = Object.entries(EXERCISES).filter(([k]) => !used.has(k)), same = list.filter(([, e]) => e.group === now.group), other = list.filter(([, e]) => e.group !== now.group);
  const item = ([k, e]) => h('li', {}, h('button', { onclick: () => attempt(() => { c().swapExercise(id, k); toast('Cambiado, solo por hoy'); close(); }) }, h('img', { src: `fotos/${exercisePhoto({ ...e, settings: {} }, null)}.avif`, alt: '', loading: 'lazy', width: 96, height: 74 }), h('span', { class: 'ses-nombre' }, e.name), h('span', {}), h('span', { class: 'ses-series' }, [e.group, ...e.helps].join(', '))));
  show(backHead('Cambiar por hoy', close), h('p', { class: 'apagado' }, `En lugar de ${now.name.toLowerCase()}, con las mismas series y repeticiones. Tu rutina no cambia: eso se hace en Ajustes.`),
    h('h2', {}, 'Trabajan lo mismo'), same.length ? h('ol', { class: 'sesion junta' }, same.map(item)) : h('p', { class: 'apagado' }, 'No hay otro del mismo grupo.'), h('details', { class: 'plegable' }, h('summary', {}, 'Todos los demás'), h('ol', { class: 'sesion junta' }, other.map(item))));
}

// ---------- Terminar ----------
export const EFFORT = ['', 'Nada', 'Muy suave', 'Suave', 'Algo duro', 'Duro', 'Bastante duro', 'Muy duro', 'Durísimo', 'Casi al límite', 'Al límite'];
export function effortPicker(value, onPick) {
  const t = h('p', { class: 'apagado', role: 'status' }, value ? EFFORT[value] : 'De 1 (nada) a 10 (al límite)');
  return h('div', {}, choices(Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)]), value, (v) => { t.textContent = EFFORT[v]; onPick(v); }, { label: 'Esfuerzo', cls: 'esfuerzo' }), t);
}
function viewFinish() {
  const st = app.state, f = st.finish;
  if (f.result) {
    const r = f.result, stat = (n, t) => h('div', {}, h('b', {}, n), h('span', {}, t));
    return show(photoHead('h-pin', [h('h1', {}, r.empty ? 'Sesión cerrada' : 'Hecho')]), r.empty ? h('p', { class: 'texto' }, 'No apuntaste ninguna serie, así que no se guarda.') : [h('div', { class: 'resumen-sesion' }, stat(r.minutes, r.minutes === 1 ? 'minuto' : 'minutos'), stat(r.sets, r.sets === 1 ? 'serie' : 'series'), stat(fmtInt(r.kilos), 'kilos en total')), r.records.length ? h('section', {}, h('h2', {}, r.records.length === 1 ? 'Un récord' : `${r.records.length} récords`), h('p', {}, r.records.join(', '))) : null],
      h('button', { class: 'principal ancho grande', onclick: () => { st.finish = null; st.list = false; location.hash = '#hoy'; } }, 'Volver a Hoy'));
  }
  const ta = h('textarea', { rows: 3, id: 'nota-sesion', maxlength: 300, placeholder: 'El hombro bien, el último remo costó…', oninput: (e) => { f.note = e.target.value; } });
  show(backHead('Terminar', () => { st.finish = null; app.render(); }), h('h2', {}, '¿Cómo de dura ha sido?'), effortPicker(f.rpe, (v) => { f.rpe = v; }), h('p', { class: 'apagado peq' }, 'Con esto y los minutos se calcula tu carga de la semana.'),
    field('nota-sesion', '¿Algo que quieras recordar?', ta),
    h('button', { class: 'principal ancho grande', onclick: () => attempt(() => { if (!f.rpe) return toast('Marca el esfuerzo del 1 al 10', true); f.result = c().finishWorkout({ rpe: f.rpe, note: f.note }); stopRest(); keepAwake(false); app.render(); scrollTo(0, 0); }) }, 'Guardar la sesión'));
}

// ---------- Ajustes de un ejercicio ----------
function viewExerciseSettings(id) {
  const st = app.state, ex = EXERCISES[id], s = c().exerciseSettings(id), hist = c().history(id), v = {}, goal = { weight: hist.goal?.weight ?? s.previousMax, reps: hist.goal?.reps ?? s.previousReps ?? 8, due: hist.goal?.due ?? null }, body = ex.load === 'corporal', noLoad = ex.load === 'sin_carga', sign = body ? { inputmode: 'text' } : {};
  const n = (key, label, value, unit, extra) => field(`s-${key}`, label, numInput(`s-${key}`, value, (x) => { v[key] = x; }, extra), unit);
  const g = c().gym(st.date, c().catalog().find((x) => x.id === id)?.day).exercises.find((x) => x.id === id);
  show(backHead(ex.name, () => { st.edit = null; app.render(); }),
    h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); if (Object.values(v).some(Number.isNaN)) return toast('Revisa los números', true); act(() => c().saveExercise(id, v), 'Guardado'); } },
      noLoad ? null : [h('h2', {}, 'Tus pesos'), h('div', { class: 'par' }, n('previous_max', 'Antes del parón', s.previousMax, 'kg', sign), n('previous_reps', 'Con cuántas rep', s.previousReps, 'rep')), h('div', { class: 'par' }, n('current_max', 'Ahora', s.currentMax, 'kg', sign), n('increment', 'Salto mínimo', s.increment, 'kg')), h('p', { class: 'apagado peq' }, 'Solo cuentan hasta tu primera sesión: desde ahí manda lo que hagas.')],
      ex.visual === 'barra' ? n('bar_weight', 'Lo que pesa la barra', s.barWeight, 'kg') : null, n('rest_s', 'Descanso entre series', s.rest ?? g?.rest, 'segundos'), h('button', { class: 'ancho', type: 'submit' }, 'Guardar')),
    noLoad ? null : h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); act(() => c().saveGoal(id, goal), 'Objetivo guardado'); } }, h('h2', {}, 'Objetivo'), hist.goal ? goalBar(hist.goal, ex.load) : null,
      h('div', { class: 'par' }, field('o-kg', body ? 'Lastre' : 'Kilos', numInput('o-kg', goal.weight, (x) => { goal.weight = x; }, sign), 'kg'), field('o-rep', 'Repeticiones', numInput('o-rep', goal.reps, (x) => { goal.reps = x; }), 'rep')), field('o-dia', 'Para cuándo (opcional)', h('input', { type: 'date', id: 'o-dia', value: goal.due ?? '', oninput: (e) => { goal.due = e.target.value || null; } })),
      h('button', { class: 'ancho', type: 'submit' }, hist.goal ? 'Cambiar objetivo' : 'Poner objetivo'), hist.goal ? h('button', { class: 'borrar ancho', type: 'button', onclick: () => act(() => c().removeGoal(id), 'Objetivo quitado') }, 'Quitar objetivo') : null),
    g ? machineBlock(g) : null);
}

// ---------- Tu máquina ----------
function machineBlock(ex) {
  const st = app.state, m = ex.machine;
  const cam = (text, cls) => photoButton([icon('camara'), text], { class: cls }, 'Mirando la foto…', async (file) => {
    const thumb = await shrink(file, 900, 0.82); let r = { name: null, maker: null, leg: false, exercises: [], look: null, model: null, stack_min: null, stack_step: null, stack_max: null }, error = null;
    try { r = await c().identifyMachine(await shrink(file, 1600)); } catch (e) { error = e.message; }
    st.machine = { ex, thumb, r, error, form: { name: r.name ?? '', maker: r.maker ?? '', notes: '', look: r.look, model: r.model, stack_min: r.stack_min, stack_step: r.stack_step, stack_max: r.stack_max, exercises: new Set(error ? [ex.id] : !r.exercises.length ? [] : r.exercises.includes(ex.id) ? [ex.id] : [r.exercises[0]]) } };
    app.render(); scrollTo(0, 0);
  });
  if (!m) return h('section', {}, h('h2', {}, 'Tu máquina'), h('p', { class: 'apagado' }, 'Hazle una foto a la de tu gimnasio: la reconozco, la uno a este ejercicio y guardo tus ajustes.'), cam('Hacer foto', 'ancho con-icono'));
  const notes = h('input', { type: 'text', maxlength: 200, value: m.notes ?? '', placeholder: 'Asiento, agarre, altura…', 'aria-label': 'Tus ajustes' });
  return h('section', { class: 'maquina' }, h('h2', {}, 'Tu máquina'), m.has_photo ? h('img', { class: 'foto', src: machineSrc(m.id), alt: m.name, loading: 'lazy' }) : null, h('p', {}, h('strong', {}, m.name), m.maker ? `, ${m.maker}` : '', m.look ? h('span', { class: 'apagado bloque' }, m.look) : null, m.stack_step ? h('span', { class: 'apagado bloque' }, `Placas de ${fmt(m.stack_step)} kg${m.stack_max ? `, hasta ${fmt(m.stack_max)}` : ''}`) : null),
    h('form', { class: 'fila-guardar', onsubmit: (e) => { e.preventDefault(); notes.blur(); act(() => c().machineNotes(m.id, notes.value), 'Guardado'); } }, notes, h('button', { type: 'submit' }, 'Guardar')),
    h('div', { class: 'par' }, cam('Cambiarla', 'con-icono'), h('button', { onclick: () => { if (confirm(`¿Separar esta máquina de ${ex.name}? Tus series no se borran.`)) act(() => c().unlinkMachine(ex.id), 'Separada'); } }, 'Separarla')));
}
const MODEL_NAMES = [['asiento', 'Máquina con asiento'], ['cuerda', 'Polea con cuerda'], ['mango', 'Polea con un agarre'], ['neutro', 'Polea con barra'], ['barra', 'Barra'], ['mancuerna', 'Mancuernas'], ['dominadas', 'Barra de dominadas'], ['fondos', 'Paralelas'], ['rueda', 'Rueda']];
function viewMachine() {
  const st = app.state, m = st.machine, { r, form: f, ex } = m, cat = c().catalog(), name = (id) => EXERCISES[id].name, close = () => { st.machine = null; app.render(); scrollTo(0, 0); };
  const head = [backHead(r.leg ? 'Máquina de pierna' : 'Tu máquina', close), h('img', { class: 'foto', src: `data:image/jpeg;base64,${m.thumb.data}`, alt: 'La foto que has hecho' })];
  if (r.leg) return show(head, h('p', { class: 'texto' }, r.name ? `Parece ${r.name.toLowerCase()}. ` : '', 'Tu plan no lleva pierna, así que no la uno a ningún ejercicio.'), h('button', { class: 'ancho', onclick: close }, 'Volver al ejercicio'));
  const said = m.error ? `${m.error} También puedes ponerle nombre tú.` : !r.exercises.length ? (r.name ? `Parece ${r.name.toLowerCase()}, pero no veo a qué ejercicio de tu plan corresponde. Elígelo tú.` : 'No distingo qué máquina es. Ponle nombre y elige el ejercicio.') : r.exercises.includes(ex.id) ? `Encaja con ${ex.name.toLowerCase()}. ¿Es esta?` : `No parece la de ${ex.name.toLowerCase()}, sino la de ${name(r.exercises[0]).toLowerCase()}.`;
  const first = [...new Set([...r.exercises, ex.id])], rest = cat.map((e) => e.id).filter((id) => !first.includes(id));
  const check = (id) => h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: f.exercises.has(id), onchange: (e) => { if (e.target.checked) f.exercises.add(id); else f.exercises.delete(id); } }), name(id));
  const txt = (k, label, ph, max) => field(`q-${k}`, label, h('input', { type: 'text', id: `q-${k}`, maxlength: max, value: f[k] ?? '', placeholder: ph, oninput: (e) => { f[k] = e.target.value; } }));
  const save = h('button', { class: 'principal ancho grande', type: 'submit' }, 'Sí, guardar');
  show(head, h('p', { class: 'texto' }, said, r.look ? h('span', { class: 'apagado bloque' }, r.look) : null), h('form', { class: 'ficha', onsubmit: (e) => {
    e.preventDefault(); if (!f.name.trim()) return toast('Ponle un nombre', true); if (!f.exercises.size) return toast('Elige al menos un ejercicio', true);
    if ([f.stack_min, f.stack_step, f.stack_max].some(Number.isNaN)) return toast('Revisa los kilos de las placas', true);
    busy(save, 'Guardando…', async () => { c().saveMachine({ ...f, exercises: [...f.exercises], photo: m.thumb }); toast('Máquina guardada'); close(); });
  } }, txt('name', 'Nombre', '', 80), txt('maker', 'Marca', 'Opcional', 80), txt('notes', 'Tus ajustes: asiento, agarre, altura…', 'Opcional', 200),
    field('q-model', 'Cómo la dibujo', h('select', { id: 'q-model', onchange: (e) => { f.model = e.target.value; } }, MODEL_NAMES.map(([k, t]) => h('option', { value: k, selected: k === (f.model ?? ex.visual) }, t)))),
    h('div', { class: 'par' }, field('q-step', 'Salto entre placas', numInput('q-step', f.stack_step, (x) => { f.stack_step = x; }), 'kg'), field('q-max', 'Última placa', numInput('q-max', f.stack_max, (x) => { f.stack_max = x; }), 'kg')),
    h('fieldset', {}, h('legend', {}, '¿Para qué ejercicio?'), first.map(check), h('details', { class: 'plegable', open: !r.exercises.length }, h('summary', {}, 'Los demás ejercicios'), rest.map(check))), save));
}
