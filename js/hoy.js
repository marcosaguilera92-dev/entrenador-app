// Hoy: tu día de un vistazo. Arriba, lo que toca con su foto (cambia al recorrer el día con el dedo);
// debajo, los accesos, cómo estás y el horario. El resto, plegado.
import { app, h, icon, show, toast, act, attempt, fmt, fmtInt, parseNum, longDate, dateText, plural, clock, stepper, field, numInput, backHead, fold, table, goTo } from './ui.js';
import { effortPicker } from './gimnasio.js';
import { kcalCard } from './progreso.js';
import { wakeAudio, beep, bell, keepAwake } from './timer.js';
import { waterTile, stepsTile } from './agua.js';
import { balanceTile, phonePlace } from './balance.js';
import { keepStocked } from './comida.js';
import { timed, skyline, weekStrip, timeline, span } from './dia.js';
import { clockMins as mins, clockText, minsOf } from '../core/rules/dates.js';

const c = () => app.core;
const LOG_KIND = { boxeo: 'boxeo', futbol: 'futbol', partido: 'partido', cinta: 'cinta', movilidad: 'movilidad' }, MEAL = ['desayuno', 'comida', 'merienda', 'cena'];

export function viewHoy() {
  const st = app.state; if (st.log) return viewActivity(st.log); if (st.rounds) return viewRounds(st.rounds);
  const d = c().day(st.date), p = d.plan, isToday = st.date === d.today, past = st.date < d.today, now = isToday ? minsOf(c().now()) : null, day = timed(p.items), done = new Set(d.activities.map((a) => a.kind)), slot = (type) => d.menu.slots.find((s) => s.key === type);
  const later = (i) => now == null || i.e > now, first = !isToday ? day.all.find((i) => i.look.group === 'deporte') ?? day.all[0] : day.all.find((i) => ['deporte', 'paseo'].includes(i.look.group) && !done.has(i.type) && later(i)) ?? (isToday && day.all.some((i) => i.look.group === 'deporte') ? null : day.all.find(later)) ?? null;
  const title = (i) => (i.type === 'gimnasio' && p.gym ? p.gym.title : i.label), dishOf = (i) => (MEAL.includes(i.type) ? slot(i.type) : null);
  const detail = (i) => { const s = dishOf(i); if (s) return s.state === 'hecho' ? 'Ya lo has apuntado' : s.state === 'saltada' ? 'Hoy te la saltas' : s.dish ? `${s.dish.name}, ${fmtInt(s.dish.total.kcal)} kcal` : ''; return done.has(i.type) ? 'Hecho' : i.type === 'dormir' ? 'A dormir' : i.type === 'llegada' ? 'Llega con tiempo' : `${span(i.len)}, hasta las ${clockText(i.e)}`; };
  const go = (date) => { Object.assign(st, { date, pick: null, block: null }); app.render(); };

  // Lo que se puede hacer con cada cosa del horario
  const buttons = (i) => {
    const s = dishOf(i), logged = d.activities.filter((a) => a.kind === i.type), log = (t, cls = 'principal') => h('button', { class: cls, onclick: () => openLog(i) }, t);
    if (s) return [s.state !== 'hecho' && s.dish && st.date <= d.today ? h('button', { class: 'principal', onclick: () => act(() => { c().eatPlanned(st.date, s.key); }, 'Apuntado', () => c().clearMeal(st.date, s.key)) }, 'Me lo he comido') : null, h('button', { onclick: () => goTo('#comida', s.dish && s.state !== 'hecho' ? { food: { view: 'plato', meal: s.key } } : { food: { view: 'dia' } }) }, s.state === 'hecho' ? 'Ver lo que comiste' : s.dish ? 'Ver el plato' : 'Ver el menú')];
    if (logged.length) return logged.map((a) => h('p', { class: 'ya' }, h('span', {}, `${a.minutes} min${a.rpe ? `, esfuerzo ${a.rpe} de 10` : ''}`), h('button', { class: 'enlace', onclick: () => act(() => c().removeActivity(a.id), 'Borrado') }, 'Borrar')));
    if (st.date > d.today) return null;
    if (i.type === 'gimnasio') return h('button', { class: 'principal', onclick: () => goTo('#gimnasio', { day: null }) }, d.workout ? 'Volver al entreno' : 'Ir al gimnasio');
    if (i.type === 'boxeo') return [h('button', { class: 'principal', onclick: () => openRounds(i.label) }, 'Cronómetro'), log('Apuntar', '')];
    return LOG_KIND[i.type] ? log(i.type === 'partido' ? 'Apuntar el partido' : 'Apuntar') : null;
  };

  // Portada
  const photo = h('div', { class: 'portada-foto' }), text = h('div', { class: 'portada-texto' }), actions = h('div', { class: 'acciones-hoy' }); let shown = null;
  const paint = (i) => {
    const src = i?.look.photo ?? 'h-descanso', nodes = i ? [buttons(i)].flat().filter(Boolean) : [];
    if (src !== shown) { const old = [...photo.children]; photo.append(h('img', { class: shown ? 'entra' : null, src: `fotos/${src}.avif`, alt: '', width: 1170, height: 1230, decoding: 'async' })); if (old.length) setTimeout(() => old.forEach((x) => x.remove()), 400); shown = src; }
    text.replaceChildren(h('p', { class: 'dia' }, `${p.dayName}, ${longDate(st.date)}${p.week === 0 ? '. Vista previa' : ''}`, isToday ? null : [' ', h('button', { class: 'enlace', onclick: () => go(d.today) }, 'Volver a hoy')]), ...(i ? [h('h1', { class: 'hora' }, i.start), h('p', { class: 'que' }, title(i)), h('p', { class: 'fase' }, detail(i))] : [h('h1', {}, past ? 'Ese día' : 'Día hecho'), h('p', { class: 'que' }, past ? 'Sin nada en el horario' : 'Cena, descansa y duerme')]));
    actions.replaceChildren(...(d.log.unwell ? [] : d.workout && i?.type !== 'gimnasio' ? [h('button', { class: 'principal', onclick: () => goTo('#gimnasio') }, 'Volver al entreno')] : nodes)); actions.hidden = !actions.children.length;
  };
  const start = day.all.find((i) => i.key === st.pick) ?? first; paint(start);
  const head = h('header', { class: 'portada viva' }, photo, h('div', { class: 'esquina' }, h('button', { 'aria-label': 'Ajustes', onclick: () => goTo('#ajustes') }, icon('ajustes'))), text);

  const due = isToday && d.weigh.today && d.weigh.weight == null && d.weigh.morning, soft = d.feeling.level === 'suave' && !d.log.unwell, off = p.items.filter((i) => i.removed), any = p.items.filter((i) => !i.start && !i.removed);
  const info = (i) => { const s = dishOf(i), ok = s ? s.state === 'hecho' : done.has(i.type), b = [buttons(i)].flat().filter(Boolean); return { title: i.look.group === 'deporte' && i.type === 'gimnasio' && p.gym ? p.gym.title : s?.dish && s.state !== 'hecho' ? s.dish.name : i.label, sub: s ? (s.dish && s.state !== 'hecho' ? i.label : detail(i)) : i.look.group === 'deporte' ? `${i.type === 'gimnasio' ? 'Gimnasio, ' : ''}${detail(i).replace(/^Hecho$/, 'hecho')}` : i.end ? `Hasta las ${i.end}` : null, value: s?.state === 'pendiente' && s.dish ? `${fmtInt(s.dish.total.kcal)} kcal` : null, done: ok, more: b.length ? () => h('div', { class: 'acciones' }, b) : null }; };

  show(head, day.all.length ? skyline(day.all, { now, start, onPick: (i) => { st.pick = i.key; paint(i); } }) : null, actions,
    p.week === 0 && isToday ? h('p', { class: 'apagado peq' }, p.notes[0]) : null,
    unwellBox(d), due ? h('section', { class: 'toca-peso' }, h('h2', {}, 'Toca pesarte'), quick('weight', 'Antes de beber o desayunar', null, 'kg', d.weigh.extra ? 'Esta semana te faltan pesadas. Con 3 ya sale tu media.' : 'Después del baño y con poca ropa, siempre igual.')) : null, isToday && d.kcalProposal ? kcalCard(d.kcalProposal) : null,
    soft ? h('div', { class: 'nota' }, `${d.feeling.reasons.join('. ')}. Hoy tiene sentido ir más suave. `, h('a', { href: '#evidencia/sensaciones' }, 'En qué se basa'), p.gym && !d.log.light ? h('button', { class: 'ancho', onclick: () => act(() => c().saveLog(st.date, { light: true }), 'Hoy, una serie menos') }, 'Entrenar suave hoy') : null, d.log.light ? h('p', {}, 'Modo suave puesto: una serie menos.') : null) : null,
    st.date <= d.today ? h('div', { class: 'piezas' }, foodTile(d, isToday), waterTile(d.water, isToday), balanceTile(d.balance), stepsTile(d.steps, isToday)) : null,
    isToday && d.menu.home < 3 ? h('button', { class: 'ancho con-flecha', onclick: () => goTo('#comida', { food: { view: 'lista' } }) }, 'Enséñame qué tienes en casa y te hago el menú', icon('delante')) : null,
    d.reviewReady ? h('button', { class: 'ancho con-flecha', onclick: () => goTo('#progreso', { prog: 'semana' }) }, 'Revisar mi semana pasada', icon('delante')) : null,
    h('section', { class: 'tu-dia' }, h('h2', {}, isToday ? 'Tu día' : p.dayName), weekStrip(c().week(st.date), st.date, go), (p.week ? p.notes : []).map((n) => h('p', { class: 'nota' }, n)), any.length ? h('p', { class: 'apagado cuando-sea' }, `A cualquier hora: ${any.map((i) => i.label.toLowerCase()).join(', ')}.`) : null, timeline(day.top, { now, info }),
      off.length ? h('p', { class: 'apagado peq' }, `Hoy no toca ${off.map((i) => i.label.toLowerCase()).join(' ni ')}. ${off[0].reason}.`) : null, h('a', { class: 'peq', href: '#ajustes/horario' }, 'Cambiar mi horario')),
    h('div', { class: 'dobleces' }, st.date <= d.today ? [feelingFold(d, isToday), doneFold(d), due ? null : weightFold(d, isToday)] : null, fatigueFold(d), seasonFold(d)), backupNote(d));
  if (isToday) keepStocked(d.menu);
}

const foodTile = (d, isToday) => { const f = d.food, over = f.left.kcal < 0; return h('div', { class: 'pieza p-comida' }, h('img', { src: 'fotos/h-comida.avif', alt: '', width: 1170, height: 1230 }), h('a', { class: 'cubre', href: '#comida' }, h('b', {}, fmtInt(isToday ? Math.abs(f.left.kcal) : f.total.kcal)), h('span', {}, isToday ? (over ? 'kcal por encima' : 'kcal te quedan') : 'kcal comidas'), h('i', { class: 'raya-pieza' }, h('i', { style: `width:${Math.min(100, (f.total.kcal / f.targets.kcal) * 100)}%` })))); };
const dayOf = (iso) => dateText(iso, { weekday: 'long' });
function weighHelp(d, isToday) {
  const w = d.weigh; if (w.note) return [w.note, ' ', h('a', { href: '#evidencia/agua_noche' }, 'Por qué cambia')];
  return isToday && w.today && !w.morning ? `Hoy tocaba, pero el peso de la tarde no se compara con el de la mañana. Mejor el ${dayOf(w.next)}.` : `Siguiente pesada: ${w.tomorrow && isToday ? 'mañana' : `el ${dayOf(w.next)}`}, al levantarte y antes de desayunar.`;
}
function quick(key, label, value, unit, help) {
  const input = numInput(`d-${key}`, value, () => {});
  return h('form', { class: 'rapido', onsubmit: (e) => { e.preventDefault(); const v = parseNum(input.value); if (Number.isNaN(v)) return toast('Escribe un número', true); input.blur(); act(() => c().saveLog(app.state.date, { [key]: v }), 'Guardado'); } }, field(`d-${key}`, label, input, unit), h('button', { type: 'submit' }, 'Guardar'), h('p', { class: 'apagado peq' }, help));
}
const weightFold = (d, isToday) => fold('peso', 'Tu peso', d.log.weight != null ? `${fmt(d.log.weight)} kg` : 'Sin apuntar', () => quick('weight', 'En ayunas', d.log.weight, 'kg', weighHelp(d, isToday)));
// Lo que ya he hecho, con lo que he gastado en cada cosa
const doneFold = (d) => { if (!d.activities.length) return null; const k = d.activities.map((a) => c().activityKcal(app.state.date, a)), sum = k.reduce((a, b) => a + b, 0); return fold('hecho', 'Lo que has hecho', `${plural(d.activities.length, 'cosa', 'cosas')}, ${fmtInt(sum)} kcal`, () => table(['Actividad', 'Min', 'Esfuerzo', 'kcal', ''], d.activities.map((a, i) => [a.name, a.minutes, a.rpe ?? '–', fmtInt(k[i]), h('button', { class: 'quitar', 'aria-label': `Borrar ${a.name}`, onclick: () => act(() => c().removeActivity(a.id), 'Borrado') }, icon('quitar'))]))); };

// ---------- Cómo estás: se guarda al tocar ----------
function feelingFold(d, isToday) {
  const l = d.log; if (l.unwell) return null; const st = app.state, save = (b) => { st.open.estado = true; act(() => c().saveLog(st.date, b)); }, filled = l.energy != null || l.sleep_h != null || l.soreness != null;
  const bars = (key, label, lo, hi) => h('div', { class: 'escala' }, h('span', { class: 'rotulo' }, label), h('div', { class: `barras-5 ${key}`, role: 'group', 'aria-label': label }, [1, 2, 3, 4, 5].map((n) => h('button', { 'aria-pressed': String(l[key] === n), 'aria-label': `${n} de 5`, onclick: () => save({ [key]: l[key] === n ? null : n }) }, h('i', { class: l[key] >= n ? 'lleno' : null, style: `height:${24 + n * 15.2}%` })))), h('span', { class: 'extremos' }, h('span', {}, lo), h('span', {}, hi)));
  const hours = h('output', {}, l.sleep_h != null ? `${fmt(l.sleep_h)} h` : 'Sin apuntar');
  return fold('estado', 'Cómo estás', filled ? [l.energy != null && `Energía ${l.energy}`, l.sleep_h != null && `${fmt(l.sleep_h)} h de sueño`].filter(Boolean).join(', ') || `Agujetas ${l.soreness}` : 'Toca para decírmelo', () => [bars('energy', 'Energía', 'Nada', 'A tope'), bars('soreness', 'Agujetas', 'Ninguna', 'Muchas'),
    h('div', { class: 'escala' }, h('label', { class: 'rotulo', for: 'sueno' }, 'Has dormido ', hours), h('input', { type: 'range', id: 'sueno', min: 3, max: 12, step: 0.5, value: l.sleep_h ?? 7.5, oninput: (e) => { hours.textContent = `${fmt(Number(e.target.value))} h`; }, onchange: (e) => save({ sleep_h: Number(e.target.value) }) })),
    filled && d.feeling.level !== 'suave' ? h('p', {}, d.feeling.reasons.length ? `${d.feeling.reasons.join('. ')}, pero lo demás está bien: entrena según lo previsto.` : 'Estás para entrenar según lo previsto.') : null, h('button', { class: 'ancho borde', onclick: () => act(() => c().saveLog(st.date, { unwell: true })) }, 'Tengo dolor o estoy agotado')], { open: isToday && !filled });
}
function unwellBox(d) {
  if (!d.log.unwell) return null;
  return h('div', { class: 'aviso', role: 'alert' }, h('strong', {}, 'Para aquí. '), 'Con dolor, agotamiento o comiendo muy poco, hoy no entrenes. Consulta a un médico o fisioterapeuta; si es por la comida, a un dietista-nutricionista.', h('button', { onclick: () => act(() => c().saveLog(app.state.date, { unwell: false })) }, 'Ya no me pasa'));
}
function fatigueFold(d) {
  if (!d.cuts.length) return null; const NAMES = { cinta: 'cinta', boxeo: 'boxeo', gimnasio: 'gimnasio' }, dayName = { miercoles: 'miércoles' };
  const text = ['Normal', ...d.cuts.map((x, i) => (i ? 'Además, sin ' : 'Sin ') + `${NAMES[x.tipo] ?? x.tipo}${x.dia ? ` del ${dayName[x.dia] ?? x.dia}` : ''}`)];
  return fold('carga', '¿Vas cargado esta semana?', d.fatigueLevel ? text[d.fatigueLevel] : 'Normal', () => [h('p', { class: 'apagado' }, 'Recorta en este orden. Se nota en el horario de toda la semana.'), h('div', { class: 'niveles', role: 'group' }, text.map((t, i) => h('button', { 'aria-pressed': String(d.fatigueLevel === i), onclick: () => act(() => c().setFatigue(app.state.date, i)) }, t)))]);
}
function seasonFold(d) {
  const kinds = [...new Map(d.season.map((w) => [w.phase, w.phaseName])).entries()].filter(([, n]) => n !== 'Vista previa');
  return fold('temporada', 'Tu temporada', d.plan.week ? `Semana ${d.plan.week}, ${d.plan.phaseName.toLowerCase()}${d.plan.deload ? ' (descarga)' : ''}` : 'Vista previa', () => [h('div', { class: 'tira', role: 'img', 'aria-label': `Semana ${d.plan.week} de ${d.season.length}` }, d.season.map((w) => h('i', { class: `f${kinds.findIndex(([k]) => k === w.phase)}${w.deload ? ' baja' : ''}${w.week === d.plan.week ? ' actual' : ''}${w.week < d.plan.week ? ' pasada' : ''}` }))),
    h('div', { class: 'leyenda' }, kinds.map(([, n], i) => h('span', {}, h('i', { class: `f${i}` }), n)), d.season.some((w) => w.deload) ? h('span', {}, h('i', { class: 'baja' }), 'Descarga') : null)]);
}
function backupNote(d) {
  const days = d.lastBackup ? Math.round((Date.parse(d.today) - Date.parse(d.lastBackup)) / 86400000) : null;
  if (!d.hasData || (days !== null && days < 14)) return null;
  return h('button', { class: 'ancho con-flecha', onclick: () => goTo('#ajustes/copia') }, days === null ? 'Aún no tienes copia de tus datos' : `Tu última copia es de hace ${days} días`, icon('delante'));
}

// ---------- Apuntar una actividad ----------
function openLog(i) {
  const len = i.start && i.end ? Math.max(5, mins(i.end) - mins(i.start)) : i.type === 'partido' ? 90 : 30;
  app.state.log = { kind: LOG_KIND[i.type] ?? 'otro', label: i.label, minutes: len, rpe: null, note: '' }; app.render(); scrollTo(0, 0);
}
function viewActivity(v) {
  const st = app.state, close = () => { st.log = null; app.render(); scrollTo(0, 0); }, spent = h('p', { class: 'gasto-vivo', role: 'status' }), belt = v.kind === 'cinta', walked = belt && c().steps(st.date).day != null;
  const count = () => spent.replaceChildren(...(walked && !c().settings().beltApart ? ['Lo que gastas en la cinta ya va contado en tus pasos.'] : v.minutes > 0 ? [h('b', {}, fmtInt(Math.round(c().activityKcal(st.date, v) / 10) * 10)), ' kcal, más o menos. ', h('a', { href: '#evidencia/gasto_deporte' }, 'De dónde sale')] : [])); count();
  show(backHead(v.label, close), h('p', { class: 'apagado' }, st.date === c().today() ? 'Se apunta en hoy.' : `Se apunta en el ${longDate(st.date)}.`), stepper(v.kind === 'partido' ? 'Minutos que has jugado' : 'Minutos', v.minutes, 5, 1, (x) => { v.minutes = x; count(); }), belt ? phonePlace(count) : null, h('h2', {}, '¿Cómo de duro ha sido?'), effortPicker(v.rpe, (x) => { v.rpe = x; count(); }), spent,
    field('nota-act', 'Nota (opcional)', h('input', { type: 'text', id: 'nota-act', maxlength: 300, oninput: (e) => { v.note = e.target.value; } })),
    h('button', { class: 'principal ancho grande', onclick: () => attempt(() => { c().addActivity({ date: st.date, kind: v.kind, minutes: v.minutes, rpe: v.rpe, note: v.note }); toast('Apuntado'); close(); }) }, 'Apuntar'));
}

// ---------- Cronómetro de asaltos ----------
function openRounds(label) {
  const m = label.match(/(\d+)(?:-(\d+))? asaltos? de (\d+) min/); // sale del plan de cada semana
  app.state.rounds = { rounds: m ? Number(m[2] ?? m[1]) : 6, work: m ? Number(m[3]) * 60 : 120, rest: 60, run: null }; app.render(); scrollTo(0, 0);
}
function viewRounds(r) {
  const st = app.state, close = () => { st.rounds = null; keepAwake(false); app.render(); scrollTo(0, 0); };
  if (!r.run) return show(backHead('Asaltos', close), h('p', { class: 'apagado' }, 'Suena la campana al empezar y al acabar cada asalto, y un aviso a 10 segundos del final.'), stepper('Asaltos', r.rounds, 1, 1, (x) => { r.rounds = x; }), stepper('Segundos de cada asalto', r.work, 30, 10, (x) => { r.work = x; }), stepper('Segundos de descanso', r.rest, 15, 5, (x) => { r.rest = x; }),
    h('button', { class: 'principal ancho grande', onclick: () => { if (![r.rounds, r.work, r.rest].every((x) => x > 0)) return toast('Revisa los números', true); wakeAudio(); keepAwake(true); r.run = { start: Date.now() + 10_000, paused: null, last: null }; app.render(); } }, 'Empezar'));
  const big = h('b', { class: 'cuenta' }), what = h('p', { class: 'que' }), sub = h('p', { class: 'apagado' }), box = h('div', { class: 'asaltos' }, what, big, sub), total = r.rounds * r.work + (r.rounds - 1) * r.rest;
  const tick = () => {
    const t = ((r.run.paused ?? Date.now()) - r.run.start) / 1000; let phase, left, n = 1;
    if (t < 0) { phase = 'listo'; left = -t; } else if (t >= total) { phase = 'fin'; left = 0; } else { n = Math.floor(t / (r.work + r.rest)) + 1; const x = t % (r.work + r.rest); if (x < r.work) { phase = 'dentro'; left = r.work - x; } else { phase = 'fuera'; left = r.work + r.rest - x; } }
    const s = Math.ceil(left), key = `${phase}${n}`;
    if (r.run.paused == null && r.run.last !== null) { if (key !== r.run.last.key) bell(); else if (s !== r.run.last.s) { if (phase === 'dentro' && s === 10) beep(520, 180); if (phase !== 'dentro' && s <= 3 && s > 0) beep(660, 90); } }
    if (phase === 'fin' && !r.run.done) { r.run.done = true; navigator.vibrate?.([300, 100, 300]); app.render(); return; }
    r.run.last = { key, s }; box.className = `asaltos ${phase}`; big.textContent = clock(s); what.textContent = { listo: 'Prepárate', dentro: `Asalto ${n}`, fuera: 'Descansa', fin: 'Terminado' }[phase]; sub.textContent = phase === 'fuera' ? `Viene el asalto ${n + 1} de ${r.rounds}` : `${plural(r.rounds, 'asalto', 'asaltos')} de ${clock(r.work)}`;
  };
  const id = setInterval(() => { if (!box.isConnected) return clearInterval(id); tick(); }, 150); tick();
  show(backHead('Asaltos', () => { if (r.run.done || confirm('¿Parar el cronómetro?')) close(); }), box, r.run.done ? h('button', { class: 'principal ancho grande', onclick: () => { const m = Math.round(total / 60); st.rounds = null; keepAwake(false); st.log = { kind: 'boxeo', label: 'Boxeo', minutes: m, rpe: null, note: '' }; app.render(); } }, 'Apuntar la sesión')
    : h('button', { class: 'ancho grande', onclick: () => { if (r.run.paused != null) { r.run.start += Date.now() - r.run.paused; r.run.paused = null; } else r.run.paused = Date.now(); app.render(); } }, r.run.paused != null ? 'Seguir' : 'Pausar'));
}
