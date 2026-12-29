// Cambiar el horario y la rutina desde el móvil. Todo pasa por la misma revisión que el
// archivo del plan, así que no se puede guardar algo que la app no entienda.
import { app, h, icon, show, toast, act, attempt, choices, field, backHead } from './ui.js';
import { EXERCISES } from '../core/rules/exercises.js';

const c = () => app.core, DAYS = [['lunes', 'L'], ['martes', 'M'], ['miercoles', 'X'], ['jueves', 'J'], ['viernes', 'V'], ['sabado', 'S'], ['domingo', 'D']], NAMES = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo' };
const TYPES = [['trabajo', 'Trabajo'], ['gimnasio', 'Gimnasio'], ['futbol', 'Fútbol'], ['partido', 'Partido'], ['boxeo', 'Boxeo'], ['cinta', 'Cinta'], ['movilidad', 'Movilidad'], ['llegada', 'Llegada al campo'], ['desayuno', 'Desayuno'], ['comida', 'Comida'], ['merienda', 'Merienda'], ['cena', 'Cena'], ['siesta', 'Siesta'], ['dormir', 'Dormir'], ['otro', 'Otra cosa']];
const todayKey = () => c().day(c().today()).plan.dayKey;
const leave = () => { app.state.plan = null; location.hash = '#ajustes'; };
const order = (t) => { if (!t) return -1; const [a, b] = t.split(':').map(Number); return (a < 4 ? a + 24 : a) * 60 + b; };

// Copia del plan mientras se edita; se guarda al pulsar el botón
const draft = () => (app.state.plan ??= { json: c().plan(), day: todayKey() });
function frame(title, help, d, body, before) {
  const save = () => attempt(() => { before?.(); c().editPlan(d.json); app.state.plan = null; toast('Guardado'); location.hash = '#ajustes'; });
  show(backHead(title, () => { if (JSON.stringify(d.json) === JSON.stringify(c().plan()) || confirm('¿Salir sin guardar los cambios?')) leave(); }), h('p', { class: 'apagado' }, help),
    choices(DAYS, d.day, (v) => { d.day = v; app.render(); }, { label: 'Día', cls: 'dias-semana' }), h('h2', {}, NAMES[d.day]), body, h('button', { class: 'principal ancho grande', onclick: save }, 'Guardar cambios'));
}

export function viewSchedule() {
  const d = draft(), week = (d.json.horario ??= {}), items = (week[d.day] ??= []);
  const row = (it, i) => h('li', {}, h('div', { class: 'fila3' }, field(`de-${i}`, 'De', h('input', { type: 'time', id: `de-${i}`, value: it[0] ?? '', onchange: (e) => { it[0] = e.target.value || null; } })), field(`a-${i}`, 'A (opcional)', h('input', { type: 'time', id: `a-${i}`, value: it[1] ?? '', onchange: (e) => { it[1] = e.target.value || null; } })),
    h('button', { class: 'quitar', type: 'button', 'aria-label': `Quitar ${it[3]}`, onclick: () => { items.splice(i, 1); app.render(); } }, icon('quitar'))),
  h('div', { class: 'par' }, field(`tipo-${i}`, 'Qué es', h('select', { id: `tipo-${i}`, onchange: (e) => { const old = TYPES.find(([k]) => k === it[2])?.[1]; it[2] = e.target.value; if (!it[3] || it[3] === old) { it[3] = TYPES.find(([k]) => k === it[2])[1]; app.render(); } } }, TYPES.map(([k, t]) => h('option', { value: k, selected: k === it[2] }, t)))), field(`nombre-${i}`, 'Cómo lo llamas', h('input', { type: 'text', id: `nombre-${i}`, maxlength: 60, value: it[3], oninput: (e) => { it[3] = e.target.value; } }))));
  frame('Mi horario', 'Se repite cada semana. Lo que cambies aquí lo tienen en cuenta Hoy y el entrenador.', d, [items.length ? h('ul', { class: 'editable' }, items.map(row)) : h('p', { class: 'apagado' }, 'Nada este día.'), h('button', { class: 'ancho', onclick: () => { items.push(['18:00', null, 'otro', 'Otra cosa']); app.render(); scrollTo(0, document.body.scrollHeight); } }, 'Añadir algo')],
    () => { for (const k of Object.keys(week)) week[k].sort((x, y) => order(x[0]) - order(y[0])); });
}

export function viewRoutine() {
  const d = draft(), all = (d.json.rutina ??= {}), r = all[d.day], groups = [...new Set(Object.values(EXERCISES).map((e) => e.group))], int = (id, v, set, label) => h('input', { type: 'text', inputmode: 'numeric', id, value: v, 'aria-label': label, onfocus: (e) => e.target.select(), oninput: (e) => { set(Number(e.target.value) || 0); } });
  if (!r) return frame('Mi rutina', 'Los pesos los sigue calculando la app con tus reglas.', d, [h('p', { class: 'apagado' }, 'Este día no tiene rutina.'), h('button', { class: 'ancho', onclick: () => { all[d.day] = { titulo: 'Entrenamiento', ejercicios: [{ id: 'press_banca', series: 3, reps: [8, 10], rir: [2, 2] }] }; app.render(); } }, 'Crear una'), h('p', { class: 'apagado peq' }, 'Acuérdate de añadir también "Gimnasio" a ese día en Mi horario.')]);
  const list = r.ejercicios, move = (i, n) => { const [x] = list.splice(i, 1); list.splice(i + n, 0, x); app.render(); };
  const row = (x, i) => h('li', {}, h('div', { class: 'fila-guardar' }, field(`ej-${i}`, `Ejercicio ${i + 1}`, h('select', { id: `ej-${i}`, onchange: (e) => { x.id = e.target.value; delete x.nota; } }, groups.map((g) => h('optgroup', { label: g[0].toUpperCase() + g.slice(1) }, Object.entries(EXERCISES).filter(([, e]) => e.group === g).map(([id, e]) => h('option', { value: id, selected: id === x.id }, e.name)))))), h('button', { class: 'quitar', type: 'button', 'aria-label': `Quitar ${EXERCISES[x.id].name}`, onclick: () => { list.splice(i, 1); app.render(); } }, icon('quitar'))),
    h('div', { class: 'cuatro' }, field(`se-${i}`, 'Series', int(`se-${i}`, x.series, (v) => { x.series = v; }, 'Series')), ...[['reps', 'Repeticiones'], ['rir', 'RIR']].map(([k, t]) => h('div', { class: 'campo' }, h('label', { for: `${k}-${i}` }, t), h('div', { class: 'doble' }, int(`${k}-${i}`, x[k][0], (v) => { x[k][0] = v; }, `${t}, mínimo`), h('span', {}, 'a'), int(`${k}b-${i}`, x[k][1], (v) => { x[k][1] = v; }, `${t}, máximo`))))),
    list.length > 1 ? h('div', { class: 'mover' }, i ? h('button', { class: 'arriba', type: 'button', 'aria-label': 'Subir', onclick: () => move(i, -1) }, icon('atras')) : null, i < list.length - 1 ? h('button', { class: 'abajo', type: 'button', 'aria-label': 'Bajar', onclick: () => move(i, 1) }, icon('delante')) : null) : null);
  frame('Mi rutina', 'Al cambiar un ejercicio, lo que ya apuntaste no se borra. Las semanas de adaptación y descarga ajustan las series solas.', d, [field('titulo', 'Nombre de la sesión', h('input', { type: 'text', id: 'titulo', maxlength: 50, value: r.titulo, oninput: (e) => { r.titulo = e.target.value; } })), h('ol', { class: 'editable' }, list.map(row)), h('button', { class: 'ancho', onclick: () => { list.push({ id: 'laterales', series: 3, reps: [10, 12], rir: [1, 2] }); app.render(); scrollTo(0, document.body.scrollHeight); } }, 'Añadir ejercicio'),
    h('button', { class: 'ancho borrar', onclick: () => { if (confirm(`¿Dejar el ${NAMES[d.day].toLowerCase()} sin rutina?`)) { delete all[d.day]; app.render(); } } }, 'Quitar la rutina de este día')]);
}
