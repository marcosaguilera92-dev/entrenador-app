// Hoy: qué toca ahora, cómo estás, el horario y lo que hay que apuntar cada día.
import { app, h, icon, show, toast, act, attempt, fmt, fmtInt, parseNum, longDate, dateText, addDays, plural, clock, stepper, choices, field, numInput, photoHead, backHead, bigKg } from './ui.js';
import { effortPicker } from './gimnasio.js';
import { kcalCard } from './progreso.js';
import { wakeAudio, beep, bell, keepAwake } from './timer.js';
import { waterBlock } from './agua.js';
import { keepStocked } from './comida.js';
import { clockMins as mins, minsOf } from '../core/rules/dates.js';

const c = () => app.core;
const nowMins = () => minsOf(c().now());
const ACTIVE = ['gimnasio', 'boxeo', 'futbol', 'partido', 'cinta', 'movilidad'], PHOTO = { gimnasio: 'h-pin', boxeo: 'h-boxeo', futbol: 'h-futbol', partido: 'h-futbol' };
const LOG_KIND = { boxeo: 'boxeo', futbol: 'futbol', partido: 'partido', cinta: 'cinta', movilidad: 'movilidad' };

export function viewHoy() {
  const st = app.state, d = c().day(st.date), p = d.plan, isToday = st.date === d.today, items = p.items.filter((i) => !i.removed && i.start), now = nowMins();
  if (st.log) return viewActivity(st.log);
  if (st.rounds) return viewRounds(st.rounds);
  const nowItem = isToday ? items.find((i) => i.end && mins(i.start) <= now && now < mins(i.end)) : null, pending = (i) => !isToday || (i.end ? mins(i.end) > now : mins(i.start) + 60 > now);
  const doneKinds = new Set(d.activities.map((a) => a.kind));
  const next = items.find((i) => ACTIVE.includes(i.type) && pending(i) && !doneKinds.has(i.type)), go = (n) => { st.date = addDays(st.date, n); app.render(); };
  const title = next?.type === 'gimnasio' && p.gym ? p.gym.title : next?.label;

  const corner = [h('button', { 'aria-label': 'Día anterior', onclick: () => go(-1) }, icon('atras')), h('button', { 'aria-label': 'Día siguiente', onclick: () => go(1) }, icon('delante')), h('button', { 'aria-label': 'Ajustes', onclick: () => { location.hash = '#ajustes'; } }, icon('ajustes'))];
  const head = photoHead(next ? PHOTO[next.type] ?? 'h-descanso' : 'h-descanso', [
    h('p', { class: 'dia' }, isToday ? `${p.dayName}, ${longDate(st.date)}` : [`${p.dayName}, ${longDate(st.date)} `, h('button', { class: 'enlace', onclick: () => { st.date = d.today; app.render(); } }, 'Volver a hoy')]),
    next ? [h('h1', { class: 'hora' }, next.start), h('p', { class: 'que' }, title)] : [h('h1', {}, 'Día hecho'), h('p', { class: 'que' }, 'Cena, descansa y duerme')],
    h('p', { class: 'fase' }, p.week ? `Semana ${p.week}. ${p.phaseName}${p.deload ? ', descarga' : ''}` : 'Vista previa del plan')], { corner });

  const action = d.workout ? h('button', { class: 'principal ancho grande', onclick: () => { location.hash = '#gimnasio'; } }, 'Volver al entreno')
    : !next ? null : next.type === 'gimnasio' ? h('button', { class: 'principal ancho grande', onclick: () => { st.day = null; location.hash = '#gimnasio'; } }, 'Ir al gimnasio')
      : next.type === 'boxeo' ? h('div', { class: 'par' }, h('button', { class: 'principal', onclick: () => openRounds(next.label) }, 'Cronómetro'), h('button', { onclick: () => openLog(next) }, 'Apuntar'))
        : h('button', { class: 'principal ancho grande', onclick: () => openLog(next) }, next.type === 'partido' ? 'Apuntar el partido' : 'Apuntar cuando acabes');

  const due = isToday && d.weigh.today && d.weigh.weight == null && d.weigh.morning, dish = (type) => d.menu.slots.find((s) => s.key === type);
  show(head, due ? h('section', { class: 'toca-peso' }, h('h2', {}, 'Toca pesarte'), quick('weight', 'Antes de beber o desayunar', null, 'kg', d.weigh.extra ? 'Esta semana te faltan pesadas. Con 3 ya sale tu media.' : 'Después del baño y con poca ropa, siempre igual.')) : null, d.log.unwell ? null : action, unwellBox(d), isToday && d.kcalProposal ? kcalCard(d.kcalProposal) : null, feelingBlock(d),
    p.notes.map((n) => h('p', { class: 'nota' }, n)),
    h('button', { class: 'resto', onclick: () => { location.hash = '#comida'; } }, h('span', {}, h('b', {}, fmtInt(Math.abs(d.food.left.kcal))), d.food.left.kcal < 0 ? 'kcal por encima' : 'kcal te quedan'), h('span', {}, h('b', {}, `${d.food.left.protein} g`), d.food.left.protein ? 'de proteína por comer' : 'proteína cumplida'), icon('delante')),
    isToday && d.menu.home < 3 ? h('button', { class: 'ancho con-flecha', onclick: () => { st.food = { view: 'lista' }; location.hash = '#comida'; } }, 'Enséñame qué tienes en casa y te hago el menú', icon('delante')) : null,
    isToday ? waterBlock(d.water, d.weigh) : null,
    d.reviewReady ? h('button', { class: 'ancho con-flecha', onclick: () => { st.prog = 'semana'; location.hash = '#progreso'; } }, 'Revisar mi semana pasada', icon('delante')) : null,
    h('section', {}, h('h2', {}, 'Horario'), h('ol', { class: 'horario' }, p.items.map((i) => {
      const can = LOG_KIND[i.type] && !i.removed, done = can && doneKinds.has(i.type);
      return h('li', { class: [i.removed ? 'quitado' : '', i === nowItem ? 'ahora' : '', ACTIVE.includes(i.type) ? 'fuerte' : ''].join(' ') }, h('span', { class: 'h' }, i.start ?? ''), h('div', {}, h('span', { class: 'que' }, i.label), dish(i.type) && !i.removed ? mealLine(dish(i.type)) : null, i.end ? h('span', { class: 'apagado' }, ` hasta las ${i.end}`) : null, i.reason ? h('span', { class: 'apagado bloque' }, i.reason) : null, i === nowItem ? h('span', { class: 'etiqueta' }, 'Ahora') : null),
        can ? h('button', { class: 'apuntar', 'aria-label': `Apuntar ${i.label}`, onclick: () => openLog(i) }, done ? icon('hecho') : 'Apuntar') : null);
    }))),
    d.activities.length ? h('section', {}, h('h2', {}, 'Hecho'), h('ul', { class: 'series' }, d.activities.map((a) => h('li', {}, h('span', {}, h('strong', {}, a.name), `, ${a.minutes} min`), h('span', { class: 'apagado' }, a.rpe ? `esfuerzo ${a.rpe}` : ''), h('button', { class: 'quitar', 'aria-label': `Borrar ${a.name}`, onclick: () => { if (confirm(`¿Borrar ${a.name.toLowerCase()} de hoy?`)) act(() => c().removeActivity(a.id)); } }, icon('quitar')))))) : null,
    h('section', {}, h('h2', {}, 'Para apuntar'), due ? null : quick('weight', 'Peso en ayunas', d.log.weight, 'kg', weighHelp(d, isToday)), quick('steps', 'Pasos', d.log.steps, 'pasos', d.steps.average == null ? `La meta es una media de ${fmtInt(d.steps.goal)} a la semana, no cada día.` : `Esta semana llevas ${fmtInt(d.steps.average)} de media. La meta es ${fmtInt(d.steps.goal)}.`)),
    seasonBlock(d), fatigueBlock(d), backupNote(d));
  if (isToday) keepStocked(d.menu);
}

// Qué toca comer, dentro del horario
const mealLine = (s) => { const t = s.state === 'hecho' ? 'Hecho' : s.state === 'saltada' ? 'Hoy te la saltas' : s.dish ? `${s.dish.name}, ${fmtInt(s.dish.total.kcal)} kcal` : null; return t ? h('a', { class: 'que-comer', href: '#comida' }, t) : null; };
const dayOf = (iso) => dateText(iso, { weekday: 'long' });
function weighHelp(d, isToday) {
  const w = d.weigh; if (w.note) return [w.note, ' ', h('a', { href: '#evidencia/agua_noche' }, 'Por qué cambia')];
  return isToday && w.today && !w.morning ? `Hoy tocaba, pero el peso de la tarde no se compara con el de la mañana. Mejor el ${dayOf(w.next)}.` : `Siguiente pesada: ${w.tomorrow && isToday ? 'mañana' : `el ${dayOf(w.next)}`}, al levantarte y antes de desayunar.`;
}
function quick(key, label, value, unit, help) {
  const input = numInput(`d-${key}`, value, () => {});
  return h('form', { class: 'rapido', onsubmit: (e) => { e.preventDefault(); const v = parseNum(input.value); if (Number.isNaN(v)) return toast('Escribe un número', true); input.blur(); act(() => c().saveLog(app.state.date, { [key]: v }), 'Guardado'); } }, field(`d-${key}`, label, input, unit), h('button', { type: 'submit' }, 'Guardar'), h('p', { class: 'apagado peq' }, help));
}

// ---------- Cómo estás ----------
function feelingBlock(d) {
  const st = app.state, l = d.log, filled = l.energy != null || l.sleep_h != null || l.soreness != null, f = d.feeling;
  if (l.unwell) return null;
  if (filled && !st.feel) {
    const text = f.level === 'suave' ? `${f.reasons.join('. ')}. Hoy tiene sentido ir más suave.` : f.reasons.length ? `${f.reasons.join('. ')}, pero lo demás está bien: entrena según lo previsto.` : 'Estás para entrenar según lo previsto.';
    return h('section', { class: 'estado' }, h('h2', {}, 'Cómo estás'), h('p', { class: 'datos-estado' }, [l.sleep_h != null && ['Sueño', `${fmt(l.sleep_h)} h`], l.energy != null && ['Energía', `${l.energy} de 5`], l.soreness != null && ['Agujetas', `${l.soreness} de 5`]].filter(Boolean).map(([k, v]) => h('span', {}, h('b', {}, v), k))),
      h('p', {}, text, ' ', h('a', { href: '#evidencia/sensaciones' }, 'En qué se basa')),
      d.plan.gym && f.level === 'suave' && !l.light ? h('button', { class: 'ancho', onclick: () => act(() => c().saveLog(st.date, { light: true }), 'Hoy, una serie menos') }, 'Entrenar suave hoy') : null, l.light ? h('p', { class: 'nota' }, 'Modo suave puesto: una serie menos y una repetición más en reserva.') : null,
      h('button', { class: 'enlace', onclick: () => { st.feel = { sleep_h: l.sleep_h, energy: l.energy, soreness: l.soreness, note: l.note }; app.render(); } }, 'Cambiar'));
  }
  const v = st.feel ??= { sleep_h: null, energy: null, soreness: null, note: null }, scale = (a, b) => [1, 2, 3, 4, 5].map((n) => [n, n === 1 ? [h('b', {}, 1), h('small', {}, a)] : n === 5 ? [h('b', {}, 5), h('small', {}, b)] : h('b', {}, n)]);
  return h('section', { class: 'estado' }, h('h2', {}, '¿Cómo estás hoy?'),
    h('p', { class: 'rotulo' }, 'Energía'), choices(scale('nada', 'a tope'), v.energy, (x) => { v.energy = x; }, { label: 'Energía', cls: 'cinco' }),
    h('p', { class: 'rotulo' }, 'Agujetas'), choices(scale('ninguna', 'muchas'), v.soreness, (x) => { v.soreness = x; }, { label: 'Agujetas', cls: 'cinco' }),
    stepper('Horas que has dormido', v.sleep_h, 0.5, 0, (x) => { v.sleep_h = x; }, { from: 7.5 }),
    h('button', { class: 'ancho', onclick: () => { if (v.energy == null && v.soreness == null) return toast('Marca al menos la energía o las agujetas', true); act(() => { c().saveLog(st.date, { energy: v.energy, soreness: v.soreness, sleep_h: v.sleep_h }); st.feel = null; }, 'Apuntado'); } }, 'Guardar cómo estoy'));
}
function unwellBox(d) {
  if (!d.log.unwell) return null;
  return h('div', { class: 'aviso', role: 'alert' }, h('strong', {}, 'Para aquí. '), 'Con dolor, agotamiento o comiendo muy poco, hoy no entrenes. Consulta a un médico o fisioterapeuta; si es por la comida, a un dietista-nutricionista.', h('button', { onclick: () => act(() => c().saveLog(app.state.date, { unwell: false })) }, 'Ya no me pasa'));
}

function fatigueBlock(d) {
  const NAMES = { cinta: 'cinta', boxeo: 'boxeo', gimnasio: 'gimnasio' }, dayName = { miercoles: 'miércoles' };
  const text = ['Normal', ...d.cuts.map((x, i) => (i ? 'Además, sin ' : 'Sin ') + `${NAMES[x.tipo] ?? x.tipo}${x.dia ? ` del ${dayName[x.dia] ?? x.dia}` : ''}`)];
  return h('section', {}, d.cuts.length ? [h('h2', {}, '¿Vas cargado esta semana?'), h('p', { class: 'apagado' }, 'Recorta en este orden. Se nota en el horario de toda la semana.'), h('div', { class: 'niveles', role: 'group' }, text.map((t, i) => h('button', { 'aria-pressed': String(d.fatigueLevel === i), onclick: () => act(() => c().setFatigue(app.state.date, i)) }, t)))] : null,
    d.log.unwell ? null : h('button', { class: 'ancho borde', onclick: () => act(() => c().saveLog(app.state.date, { unwell: true })) }, 'Tengo dolor o estoy agotado'));
}
function seasonBlock(d) {
  const kinds = [...new Map(d.season.map((w) => [w.phase, w.phaseName])).entries()].filter(([, n]) => n !== 'Vista previa');
  return h('section', {}, h('h2', {}, 'Tu temporada'), h('div', { class: 'tira', role: 'img', 'aria-label': `Semana ${d.plan.week} de ${d.season.length}` }, d.season.map((w) => h('i', { class: `f${kinds.findIndex(([k]) => k === w.phase)}${w.deload ? ' baja' : ''}${w.week === d.plan.week ? ' actual' : ''}${w.week < d.plan.week ? ' pasada' : ''}` }))),
    h('div', { class: 'leyenda' }, kinds.map(([, n], i) => h('span', {}, h('i', { class: `f${i}` }), n)), d.season.some((w) => w.deload) ? h('span', {}, h('i', { class: 'baja' }), 'Descarga') : null));
}
function backupNote(d) {
  const days = d.lastBackup ? Math.round((Date.parse(d.today) - Date.parse(d.lastBackup)) / 86400000) : null;
  if (!d.hasData || (days !== null && days < 14)) return null;
  return h('button', { class: 'ancho con-flecha', onclick: () => { location.hash = '#ajustes/copia'; } }, days === null ? 'Aún no tienes copia de tus datos' : `Tu última copia es de hace ${days} días`, icon('delante'));
}

// ---------- Apuntar una actividad ----------
function openLog(i) {
  const len = i.start && i.end ? Math.max(5, mins(i.end) - mins(i.start)) : i.type === 'partido' ? 90 : 30;
  app.state.log = { kind: LOG_KIND[i.type] ?? 'otro', label: i.label, minutes: len, rpe: null, note: '' }; app.render(); scrollTo(0, 0);
}
function viewActivity(v) {
  const st = app.state, close = () => { st.log = null; app.render(); scrollTo(0, 0); };
  show(backHead(v.label, close), h('p', { class: 'apagado' }, st.date === c().today() ? 'Se apunta en hoy.' : `Se apunta en el ${longDate(st.date)}.`), stepper(v.kind === 'partido' ? 'Minutos que has jugado' : 'Minutos', v.minutes, 5, 1, (x) => { v.minutes = x; }), h('h2', {}, '¿Cómo de duro ha sido?'), effortPicker(v.rpe, (x) => { v.rpe = x; }),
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
