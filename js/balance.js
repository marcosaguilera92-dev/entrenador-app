// Balance: lo que gasto frente a lo que como, por día, semana y mes, y lo que dice la báscula.
import { app, h, toast, act, attempt, fmt, fmtInt, dateText, addDays, choices, field, numInput, table, fold, goTo } from './ui.js';
import { balanceChart } from './grafica.js';
import { KG } from '../core/rules/energy.js';

const c = () => app.core, ten = (n) => Math.round(n / 10) * 10, big = (n) => fmtInt(ten(n)), sign = (n) => (ten(n) === 0 ? '0' : `${n < 0 ? '−' : '+'}${big(Math.abs(n))}`);
const kg = (n) => { const a = Math.abs(n); return a < 1 ? `${fmtInt(Math.round((a * 1000) / 10) * 10)} g` : `${fmt(Math.round(a * 10) / 10)} kg`; };
const sportOf = (e) => e.sports.reduce((a, s) => a + s.kcal, 0);

// La pieza de Hoy
export function balanceTile(b) {
  const d = b.day, top = Math.max(d.spend, d.intake, 1), bar = (cls, v, t) => h('span', { class: 'linea' }, h('small', {}, t), h('i', { class: cls, style: `width:${(v / top) * 100}%` }));
  return h('div', { class: 'pieza p-balance' }, h('button', { class: 'cubre', onclick: () => goTo('#progreso', { prog: 'balance', span: 'dia' }) }, h('span', { class: 'dos-lineas' }, bar('gasto', d.spend, `Gastas ${big(d.spend)}`), bar('come', d.intake, `Comes ${big(d.intake)}`)), h('b', {}, d.diff == null ? '–' : sign(d.diff)), h('span', {}, d.diff == null ? 'Falta comida por apuntar' : b.isToday ? 'kcal, hoy' : 'kcal ese día')));
}

// Lo que va sobre la foto: la diferencia, enorme, y a cuánto equivale
function headline(b, span) {
  if (span === 'dia') { const d = b.day; return d.diff == null ? [h('h1', {}, 'Balance'), h('p', { class: 'que' }, 'Ese día no está apuntado entero')] : [h('h1', { class: 'hora' }, sign(d.diff)), h('p', { class: 'que' }, b.isToday ? 'kcal hoy, si sigues el plan' : 'kcal ese día'), h('p', { class: 'fase' }, meaning(d.diff, 1))]; }
  const r = span === 'semana' ? b.week : b.month; return r.diff == null ? [h('h1', {}, 'Balance'), h('p', { class: 'que' }, 'Lo que gastas y lo que comes')] : [h('h1', { class: 'hora' }, sign(r.diff)), h('p', { class: 'que' }, 'kcal al día, de media'), h('p', { class: 'fase' }, `${r.full} de ${r.days.length} días bien apuntados`)];
}
export function balanceBlock() {
  const st = app.state, t = c().today(), b = c().balance(st.date > t ? t : st.date), span = st.span ??= 'semana', data = { sex: b.missing.includes('sex'), rest: b.missing.filter((k) => k !== 'sex') };
  const tabs = choices([['dia', b.isToday ? 'Hoy' : 'Ese día'], ['semana', 'Semana'], ['mes', 'Mes']], span, (v) => { st.span = v; app.render(); }, { label: 'Periodo', cls: 'tres' });
  return { head: headline(b, span), body: [data.sex || data.rest.length ? askBody(b, data) : null, h('section', { class: 'primera' }, tabs, span === 'dia' ? dayPart(b) : rangePart(b, span)), h('div', { class: 'dobleces' }, partsFold(b), trustFold(b), bodyFold())] };
}

// El cálculo cambia entre hombre y mujer, y no viene en el plan: se pregunta una vez
function askBody(b, need) {
  const v = {}; return h('div', { class: 'aviso' }, h('p', {}, need.rest.length ? 'Para calcular lo que gastas me faltan unos datos.' : 'Para afinar el cálculo: la fórmula del gasto es distinta para hombre y para mujer.'),
    need.rest.length ? h('div', { class: 'par' }, need.rest.includes('height') ? field('b-alto', 'Altura', numInput('b-alto', null, (x) => { v.height = x > 3 ? x / 100 : x; }), 'cm') : null, need.rest.includes('age') ? field('b-edad', 'Edad', numInput('b-edad', null, (x) => { v.age = x; }), 'años') : null) : null,
    h('div', { class: 'par' }, [['h', 'Hombre'], ['m', 'Mujer']].map(([k, t]) => h('button', { onclick: () => act(() => c().saveSettings({ body: { ...v, sex: k } }), 'Guardado') }, t))));
}

// Si en la cinta no llevo el iPhone encima, esos pasos no los cuenta nadie: hay que sumarla aparte
export const phonePlace = (then = () => {}) => h('div', { class: 'escala' }, h('span', { class: 'rotulo' }, 'En la cinta, ¿dónde va el iPhone?'), choices([[false, 'En el bolsillo'], [true, 'En la mesa']], c().settings().beltApart, (v) => attempt(() => { c().saveSettings({ beltApart: v }); then(); }), { label: 'Dónde va el iPhone', cls: 'dos' }), h('p', { class: 'apagado peq' }, 'En el bolsillo, tus pasos ya la cuentan. En la mesa, la sumo aparte. Me lo guardo para la próxima.'));

// ---------- Un día ----------
function dayPart(b) {
  const d = b.day, top = Math.max(d.spend, d.intake) || 1, row = (name, cls, total, now) => h('div', { class: 'medida' }, h('p', {}, name, h('b', {}, big(total)), h('small', {}, ' kcal')), h('div', { class: `barra ${cls}` }, h('i', { class: 'previsto', style: `width:${(total / top) * 100}%` }), h('i', { style: `width:${(Math.min(now, total) / top) * 100}%` })), b.isToday ? h('p', { class: 'apagado peq' }, `${big(Math.min(now, total))} hasta ahora`) : null);
  return [row('Gastas', 'gasto', d.spend, d.spendNow), row('Comes', 'come', d.intake, d.intakeNow),
    d.forgotten.length ? h('p', { class: 'nota' }, `En tu horario estaba ${d.forgotten.map((x) => x.name.toLowerCase()).join(' y ')} y no está apuntado. Si lo hiciste, `, h('button', { class: 'enlace', onclick: () => goTo('#hoy', { log: { kind: d.forgotten[0].kind, label: d.forgotten[0].name, minutes: d.forgotten[0].minutes, rpe: null, note: '' } }) }, 'apúntalo'), ' y cuadrará.') : null];
}
// "Unos 90 g de grasa": lo que representa, no lo que marcará la báscula
const meaning = (diff, days) => (Math.abs(diff * days) < 40 ? 'Lo comido por lo gastado' : diff < 0 ? `Sale de tus reservas: unos ${kg((diff * days) / KG)}${days === 1 ? ' de grasa' : ''}` : `De más: unos ${kg((diff * days) / KG)}`);

// ---------- Semana y mes ----------
const SAY = {
  rapido: ['Es mucho déficit. Por encima de unas 500 kcal al día cuesta más conservar el músculo, y sin energía rindes menos. Si la báscula lo confirma, te propondré subir las calorías.', 'ritmo'], bien: ['Vas al ritmo bueno para perder grasa sin perder músculo.', 'ritmo'], lento: ['Es poca diferencia: bajarás despacio. Está bien si lo que quieres es recuperar músculo a la vez.', 'ritmo'],
  sube: ['Comes tanto o más de lo que gastas. Así el peso no baja.', 'ritmo'], corto: ['Comes bastante menos de lo que gastas, y ahora no toca bajar.', 'energia'], mucho: ['Comes bastante más de lo que gastas. Para construir músculo sobra con un poco.', 'mantenimiento'],
};
function rangePart(b, span) {
  const r = span === 'semana' ? b.week : b.month, word = span === 'semana' ? '7 días' : '4 semanas', say = r.rhythm && SAY[r.rhythm];
  if (!r.full) return [balanceChart(r.days), h('p', { class: 'texto' }, `Gastas unas ${big(r.spend)} kcal al día. Para compararlo con lo que comes necesito días enteros: al menos 3 comidas apuntadas.`)];
  return [balanceChart(r.days),
    table(null, [['Gastas de media', `${big(r.spend)} kcal`], ['Comes de media', `${big(r.intake)} kcal`], [`En ${word}, según las cuentas`, `${r.kilos < 0 ? '−' : '+'}${kg(r.kilos)}`], ['Según tu báscula', r.scale == null ? 'Faltan pesadas' : `${r.scale < 0 ? '−' : r.scale > 0 ? '+' : ''}${kg(r.scale)}`]]),
    say ? h('p', { class: r.rhythm === 'rapido' || r.rhythm === 'corto' ? 'nota' : 'consejo' }, say[0], ' ', h('a', { href: `#evidencia/${say[1]}` }, 'En qué se basa')) : null,
    r.scale == null || Math.abs(r.scale - r.kilos) <= (span === 'semana' ? 0.7 : 1) ? null : span === 'semana' ? h('p', { class: 'apagado' }, 'Las dos cifras no coinciden, y en una semana es normal: la báscula también mueve agua. ', h('a', { href: '#evidencia/agua_noche' }, 'Por qué'))
      : h('p', { class: 'apagado' }, `Las cuentas y la báscula no coinciden, y en un mes manda la báscula. ${r.scale > r.kilos ? 'O gastas menos de lo que dice la fórmula, o falta comida por apuntar' : 'O gastas más de lo que dice la fórmula, o apuntas de más'}. ${b.fix.ready ? 'Ya lo estoy corrigiendo.' : 'Lo corregiré cuando tenga datos suficientes.'} `, h('a', { href: '#evidencia/balance' }, 'Cómo')),
    fold(`dias-${span}`, 'Día a día', '', () => table(['Día', 'Comes', 'Gastas', 'Diferencia'], [...r.days].reverse().map((d) => ({ cells: [dateText(d.date, { weekday: 'short', day: 'numeric', month: 'numeric' }), d.complete ? big(d.intake) : 'sin apuntar', big(d.spend), d.diff == null ? '' : sign(d.diff)], onclick: () => { Object.assign(app.state, { date: d.date, span: 'dia' }); app.render(); scrollTo(0, 0); } }))))];
}

// ---------- De dónde sale ----------
function partsFold(b) {
  const e = b.day.parts, r = (t, v) => [t, sign(v).replace('+', '')], sports = e.sports.map((s) => [`${s.name}, ${s.minutes} min${s.planned ? ' (previsto)' : ''}`, s.inSteps ? 'en tus pasos' : big(s.kcal)]);
  return fold('gasto', b.isToday ? 'De dónde sale lo de hoy' : 'De dónde sale', `${big(sportOf(e) + e.walk)} por moverte`, () => [table(null, [r('Tu cuerpo en reposo', e.rest), r('El resto del día, sentado o de pie', e.light), r(`Pasos (${fmtInt(b.day.steps)}${b.day.stepsGuessed ? ', calculados' : ''})`, e.walk), ...sports, r('Lo que el cuerpo ahorra al moverte más', -e.saved), r('Hacer la digestión', e.digestion), Math.abs(e.fix) >= 5 ? r(`Corrección con tu báscula (${b.fix.percent} %)`, e.fix) : null], ['Total', `${big(e.total)} kcal`]),
    b.day.stepsGuessed ? h('p', { class: 'apagado peq' }, b.isToday ? 'Los pasos de hoy se calculan con tu media hasta que los traigas. ' : 'No hay pasos de ese día: uso tu media. ', h('a', { href: '#agua/pasos' }, 'Traer mis pasos')) : null,
    h('p', { class: 'apagado peq' }, h('a', { href: '#evidencia/gasto' }, 'En qué se basa el cálculo'), ' y ', h('a', { href: '#evidencia/gasto_ahorro' }, 'por qué el cuerpo ahorra'))]);
}
const trustFold = (b) => fold('fiable', '¿Cuánto me puedo fiar?', b.fix.ready ? 'Corregido contigo' : 'Aún sin corregir', () => [h('p', {}, b.fix.ready ? `Con tu peso y lo que has comido estas 4 semanas, he ${b.fix.percent < 0 ? 'bajado' : 'subido'} tu gasto un ${Math.abs(b.fix.percent)} %. Se va ajustando solo.` : b.fix.odd ? 'Tu peso y lo que apuntas no cuadran entre sí. Casi siempre es comida que se queda sin apuntar: aceite, salsas, picoteo. Mientras, uso solo la fórmula.' : `De momento es una estimación con fórmulas: puede fallar un 10 % o más. Cuando lleves 4 o 5 semanas de plan (hacia el ${dateText(b.fix.from > b.date ? b.fix.from : addDays(b.date, 7), { day: 'numeric', month: 'long' })}), con 3 pesadas por semana y la comida apuntada, la corrijo con tu peso real.`), h('p', { class: 'peq' }, h('a', { href: '#evidencia/balance' }, 'Cómo se corrige'))]);
function bodyFold() {
  const s = c().settings().body, v = { ...s }; return fold('cuerpo', 'Tus datos para la fórmula', [s.sex === 'h' ? 'Hombre' : s.sex === 'm' ? 'Mujer' : null, s.height && `${fmt(s.height)} m`, s.age && `${s.age} años`].filter(Boolean).join(', '), () => h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); if ([v.height, v.age].some(Number.isNaN)) return toast('Revisa los números', true); act(() => c().saveSettings({ body: v }), 'Guardado'); } },
    choices([['h', 'Hombre'], ['m', 'Mujer']], s.sex, (x) => { v.sex = x; }, { label: 'Fórmula', cls: 'dos' }), h('div', { class: 'par' }, field('b-altura', 'Altura', numInput('b-altura', s.height ? Math.round(s.height * 100) : null, (x) => { v.height = x == null ? null : x / 100; }), 'cm'), field('b-anos', 'Edad', numInput('b-anos', s.age, (x) => { v.age = x; }), 'años')), h('button', { class: 'ancho', type: 'submit' }, 'Guardar'), phonePlace(() => app.render())));
}
