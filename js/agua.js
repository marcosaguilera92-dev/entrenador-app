// Agua y pasos: su apartado propio, y las dos piezas que los resumen en Hoy.
import { app, h, icon, show, toast, act, attempt, fmt, fmtInt, parseNum, plural, dateText, longDate, stepper, field, numInput, backHead, fold, table } from './ui.js';
import { litres } from '../core/rules/water.js';
import { clockText, minsOf } from '../core/rules/dates.js';
import { KINDS } from '../core/rules/load.js';
import { columns } from './grafica.js';

const c = () => app.core, L = (ml) => fmt(Math.round(ml / 10) / 100);
const add = (ml, at) => act(() => c().addWater({ date: app.state.date, ml, at }), `Apuntado: ${litres(ml)}`, (r) => c().removeWater(r.id));

// ---------- La botella: 13 fotos, de vacía a llena ----------
const levelOf = (w) => (w.drunk >= w.goal ? 12 : Math.min(11, Math.max(w.drunk ? 1 : 0, Math.round((w.drunk / w.goal) * 12))));
let shown = null; // el último nivel que se ha visto: al beber, se llena desde ahí
function bottle(w) {
  const now = levelOf(w), from = shown?.date === w.date && Math.abs(shown.level - now) <= 6 ? shown.level : now, pic = (n, i) => h('img', { src: `fotos/agua-${n}.avif`, alt: '', width: 900, height: 946, class: i ? 'sube' : null, style: i ? `animation-delay:${(i - 1) * 130}ms` : null }), step = now > from ? 1 : -1, list = [pic(from, 0)];
  for (let n = from, i = 1; n !== now; i += 1) { n += step; list.push(pic(n, i)); }
  shown = { date: w.date, level: now }; return h('div', { class: 'botella', role: 'img', 'aria-label': `Has bebido ${litres(w.drunk)} de ${litres(w.goal)}` }, list);
}
export const waterTile = (w, isToday) => h('div', { class: 'pieza p-agua' }, bottle(w), h('a', { class: 'cubre', href: '#agua' }, h('b', {}, L(w.drunk)), h('span', {}, `de ${L(w.goal)} litros`)), isToday ? h('button', { class: 'un-vaso', 'aria-label': 'Apuntar un vaso de agua, 250 ml', onclick: () => add(250) }, icon('mas'), '250 ml') : null);
export const stepsTile = (s, isToday) => { const avg = s.week.average, top = Math.max(s.goal, ...s.days.map((d) => d.steps ?? 0)); return h('div', { class: 'pieza p-pasos' }, h('img', { src: 'fotos/h-pasos.avif', alt: '', width: 1170, height: 1230 }), h('a', { class: 'cubre', href: '#agua/pasos' }, avg == null && s.day == null ? [h('b', { class: 'corto' }, 'Tus pasos'), h('span', {}, 'Tráelos de Salud')] : [h('b', {}, fmtInt(avg ?? s.day)), h('span', {}, avg == null ? (isToday ? 'pasos hoy' : 'pasos') : 'pasos de media')], h('i', { class: 'mini-barras' }, s.days.slice(-7).map((d) => h('i', { class: d.steps >= s.goal ? 'llega' : null, style: `height:${d.steps ? Math.max(6, (d.steps / top) * 100) : 3}%` }))))); };

// ---------- El apartado ----------
export function viewAgua(part) {
  const steps = part === 'pasos', nav = h('nav', { class: 'secciones' }, [['#agua', 'Agua', !steps], ['#agua/pasos', 'Pasos', steps]].map(([href, t, on]) => h('a', { href, 'aria-current': on ? 'true' : null }, t)));
  return steps ? viewSteps(nav) : viewWater(nav);
}
const cover = (media, text, cls) => h('header', { class: `portada ${cls}` }, media, h('div', { class: 'esquina izquierda' }, h('button', { 'aria-label': 'Volver a Hoy', onclick: () => { location.hash = '#hoy'; } }, icon('atras'))), h('div', { class: 'portada-texto' }, text));
const dayName = (iso) => (iso === c().today() ? 'Hoy' : longDate(iso));

function viewWater(nav) {
  const st = app.state, w = c().water(st.date), z = c().weigh(st.date), isToday = st.date === c().today(), left = w.goal - w.drunk, v = { ml: 330, at: isToday ? clockText(minsOf(c().now())) : '12:00' }, t = { kind: Object.keys(w.sweat)[0] || 'futbol', drunk: 0 };
  const num = (k, label, unit) => field(`s-${k}`, label, numInput(`s-${k}`, t[k] || null, (x) => { t[k] = x; }), unit), out = h('div', { role: 'status' }), week = c().waterWeek(st.date);
  show(cover(bottle(w), [h('p', { class: 'dia' }, dayName(st.date)), h('h1', { class: 'hora' }, L(w.drunk)), h('p', { class: 'que' }, `de ${L(w.goal)} litros`), h('p', { class: 'fase' }, left > 0 ? `Te quedan ${litres(left)}` : 'Objetivo cumplido')], 'de-agua'), nav,
    h('div', { class: 'beber' }, [[250, 'Un vaso'], [500, 'Una botella']].map(([ml, name]) => h('button', { onclick: () => add(ml) }, h('b', {}, `+${ml}`), h('span', {}, name))), h('button', { 'aria-expanded': String(Boolean(st.open['otra-agua'])), onclick: () => { st.open['otra-agua'] = !st.open['otra-agua']; app.render(); } }, icon('lapiz'), h('span', {}, 'Otra'))),
    st.open['otra-agua'] ? h('div', { class: 'caja' }, h('div', { class: 'par' }, stepper('Mililitros', v.ml, 50, 0, (x) => { v.ml = x; }), field('hora-agua', 'A qué hora', h('input', { type: 'time', id: 'hora-agua', value: v.at, onchange: (e) => { v.at = e.target.value; } }))), h('button', { class: 'principal ancho', onclick: () => { st.open['otra-agua'] = false; add(v.ml, v.at); } }, 'Apuntar'), h('p', { class: 'apagado peq' }, 'Café solo, infusiones y refrescos sin azúcar cuentan igual.')) : null,
    w.advice ? h('p', { class: `consejo ${w.advice.kind}` }, w.advice.text) : null,
    w.evening && z.tomorrow ? h('p', { class: 'nota' }, 'Mañana toca pesarte. Cena y bebe normal: dejar de beber baja el número, no la grasa. ', h('a', { href: '#evidencia/agua_noche' }, 'Por qué')) : null,
    h('div', { class: 'dobleces' }, fold('bebido', isToday ? 'Lo que has bebido hoy' : 'Lo que bebiste', w.drinks.length ? plural(w.drinks.length, 'vez', 'veces') : 'Nada aún', () => (w.drinks.length ? table(['Hora', 'Cantidad', ''], w.drinks.map((d) => [d.at, litres(d.ml), h('button', { class: 'quitar', 'aria-label': `Quitar ${litres(d.ml)}`, onclick: () => act(() => c().removeWater(d.id), 'Borrado') }, icon('quitar'))]), ['Total', litres(w.drunk), '']) : h('p', { class: 'apagado' }, 'Toca un vaso o una botella cada vez que bebas.'))),
      fold('agua-semana', 'Esta semana', week.some((d) => d.ml) ? `${L(week.filter((d) => d.ml).reduce((a, d) => a + d.ml, 0) / week.filter((d) => d.ml).length)} L al día` : 'Sin datos', () => columns(week.map((d) => ({ date: d.date, value: d.ml, goal: d.goal })), { read: (d) => [h('b', {}, litres(d.value)), ` el ${dateText(d.date, { weekday: 'long' })}, de ${litres(d.goal)}.`] })),
      fold('agua-meta', 'De dónde sale tu objetivo', `${L(w.goal)} L`, () => [table(null, [['Un día sin deporte', litres(w.base)], w.extra ? ['Lo que se suele sudar con lo de hoy', `+ ${litres(w.extra)}`] : null], ['Objetivo', litres(w.goal)]), h('p', { class: 'apagado peq' }, 'Son números de partida: si tienes sed, bebe. ', Object.keys(w.sweat).length ? `Medido en ti: ${Object.entries(w.sweat).map(([k, ml]) => `${litres(ml)} por hora en ${KINDS[k].toLowerCase()}`).join(', ')}. ` : '', h('a', { href: '#evidencia/agua' }, 'En qué se basa'))]),
      fold('sudor', 'Medir cuánto sudas tú', Object.keys(w.sweat).length ? 'Hecho' : '', () => [h('p', { class: 'apagado' }, 'Un día, pésate justo antes y justo después de entrenar, sin ropa mojada y secándote el sudor. Con eso ajusto tu objetivo.'),
        h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); attempt(() => { const r = c().measureSweat(t); out.replaceChildren(h('p', { class: 'nota' }, `Sudas unos ${litres(r.rate)} por hora. ${r.text}`)); toast('Guardado'); }); } },
          field('s-kind', 'Qué has hecho', h('select', { id: 's-kind', onchange: (e) => { t.kind = e.target.value; } }, ['futbol', 'partido', 'boxeo', 'gimnasio', 'cinta'].map((k) => h('option', { value: k, selected: k === t.kind }, KINDS[k])))),
          h('div', { class: 'par' }, num('before', 'Peso antes', 'kg'), num('after', 'Peso después', 'kg')), h('div', { class: 'par' }, num('minutes', 'Duración', 'min'), num('drunk', 'Has bebido', 'ml')), h('button', { class: 'ancho', type: 'submit' }, 'Calcular'), out)])));
}

// ---------- Pasos ----------
const WHY = { vacio: 'Ahí no veo pasos. Ejecuta antes el atajo y vuelve a pegar.', mezcla: 'Unas líneas llevan fecha y otras no. Copia todas igual.', sin_agrupar: 'Salen demasiados números. En el atajo falta poner «Agrupar por: Día».' };
function review(text) {
  const st = app.state, r = c().readSteps(text); if (r.problem) { st.open.salud = true; app.render(); return toast(WHY[r.problem], true); }
  st.paste = r; app.render(); scrollTo(0, 0);
}
async function paste() { // el iPhone enseña su propio botón "Pegar" antes de dejar leer
  let text; try { text = await navigator.clipboard.readText(); } catch { app.state.open['pegar-mano'] = true; app.render(); return toast('No me ha dejado leer lo copiado. Pégalo tú aquí debajo.', true); } review(text);
}
function viewPaste(p) {
  const st = app.state, close = () => { st.paste = null; app.render(); }, list = p.flip ? p.days.map((d, i) => ({ date: d.date, steps: p.days[p.days.length - 1 - i].steps })) : p.days, name = (iso) => { const t = c().today(); return iso === t ? 'Hoy' : dateText(iso, { weekday: 'long', day: 'numeric', month: 'long' }); };
  show(backHead('¿Cuadra con Salud?', close), h('p', { class: 'apagado' }, p.dated ? 'Compáralo con la app Salud antes de guardarlo.' : 'Los he puesto en orden, empezando por hoy. Compáralos con la app Salud.'), table(['Día', 'Pasos'], list.map((d) => [name(d.date), fmtInt(d.steps)])),
    h('button', { class: 'principal ancho grande', onclick: () => attempt(() => { c().saveSteps(list); toast(`${plural(list.length, 'día guardado', 'días guardados')}`); close(); }) }, 'Sí, guardar'), p.dated || list.length < 2 ? null : h('button', { class: 'ancho', onclick: () => { p.flip = !p.flip; app.render(); } }, 'Están al revés'), h('button', { class: 'ancho borrar', onclick: close }, 'Cancelar')); scrollTo(0, 0);
}
function viewSteps(nav) {
  const st = app.state; if (st.paste) return viewPaste(st.paste); const s = c().steps(st.date), avg = s.week.average, isToday = st.date === c().today(), box = h('textarea', { rows: 4, id: 'pegado', placeholder: '3245\n9876\n10102', 'aria-label': 'Pasos copiados de Salud' }), own = { avg: null };
  let at = s.days.at(-1); const edit = h('div', {}), paint = (d) => { at = s.days.find((x) => x.date === d.date) ?? at; const i = h('input', { type: 'text', inputmode: 'numeric', id: 'pasos-dia', value: at.steps ?? '', placeholder: 'Pasos' }); edit.replaceChildren(h('form', { class: 'fila-guardar', onsubmit: (e) => { e.preventDefault(); const n = parseNum(i.value); if (Number.isNaN(n)) return toast('Escribe un número', true); const date = at.date; act(() => c().saveLog(date, { steps: n }), 'Guardado'); } }, field('pasos-dia', at.date === c().today() ? 'Hoy' : dateText(at.date, { weekday: 'long', day: 'numeric', month: 'long' }), i, 'pasos'), h('button', { type: 'submit' }, 'Guardar'))); };
  const change = avg != null && s.before.average != null ? avg - s.before.average : null, weeks = [['Últimos 7 días', s.week], ['Los 7 de antes', s.before], ['Últimos 28 días', s.month]].filter(([, x]) => x.average != null);
  paint(at);
  show(cover(h('img', { src: 'fotos/h-pasos.avif', alt: '', width: 1170, height: 1230 }), avg == null ? [h('p', { class: 'dia' }, dayName(st.date)), h('h1', {}, s.day == null ? 'Tus pasos' : fmtInt(s.day)), h('p', { class: 'que' }, s.day == null ? 'Aún no hay ninguno' : 'pasos hoy')] : [h('p', { class: 'dia' }, s.day == null ? dayName(st.date) : `${dayName(st.date)}: ${fmtInt(s.day)}`), h('h1', { class: 'hora' }, fmtInt(avg)), h('p', { class: 'que' }, 'pasos de media'), h('p', { class: 'fase' }, change == null || Math.abs(change) < 100 ? `En ${s.week.days === 7 ? 'los últimos 7 días' : plural(s.week.days, 'día apuntado', 'días apuntados')}` : `${fmtInt(Math.abs(Math.round(change / 100) * 100))} ${change > 0 ? 'más' : 'menos'} que la semana anterior`)], 'de-pasos'), nav,
    h('div', { class: 'par traer' }, h('button', { class: 'principal con-icono', onclick: () => attempt(paste) }, icon('pegar'), 'Pegar de Salud'), h('button', { onclick: () => { st.open.salud = true; app.render(); requestAnimationFrame(() => document.getElementById('guia-salud')?.scrollIntoView({ behavior: 'smooth' })); } }, 'Cómo se hace')),
    s.days.some((d) => d.steps != null) ? columns(s.days.map((d) => ({ date: d.date, value: d.steps, goal: s.goal, live: isToday && d.date === st.date })), { goal: s.goal, onPick: paint, read: () => [] }) : null, edit,
    s.need ? h('p', { class: 'consejo' }, s.need <= s.goal ? `Vas de sobra: con ${fmtInt(s.need)} al día hasta el domingo acabas la semana en ${fmtInt(s.goal)} de media.` : `Para acabar la semana en ${fmtInt(s.goal)} de media te tocan ${fmtInt(s.need)} al día hasta el domingo.`) : h('p', { class: 'apagado' }, `Tu meta es una media de ${fmtInt(s.goal)}, no llegar cada día. `, h('a', { href: '#evidencia/pasos' }, 'Por qué')),
    h('div', { class: 'dobleces' }, weeks.length ? fold('medias', 'Tus medias', `${fmtInt(s.month.average)} en 28 días`, () => [table(['', 'Media', 'Días'], weeks.map(([t, x]) => [t, fmtInt(x.average), x.days])), s.best ? h('p', { class: 'apagado peq' }, `Tu mejor día del último mes: ${fmtInt(s.best.steps)}, el ${dateText(s.best.date, { weekday: 'long', day: 'numeric', month: 'long' })}. El de hoy no entra en la media hasta que acaba.`) : null]) : null,
      h('div', { id: 'guia-salud' }, fold('salud', 'Traer los pasos de Salud', 'Se monta una vez', guide)),
      fold('media-mano', 'Solo sé mi media', '', () => [h('p', { class: 'apagado' }, 'En Salud, toca Pasos y después «S». Arriba sale tu media de la semana: escríbela aquí y la reparto entre los días que no tengas.'), h('form', { class: 'fila-guardar', onsubmit: (e) => { e.preventDefault(); act(() => c().saveStepsAverage(own.avg), 'Guardado'); } }, field('media-pasos', 'Media de los últimos 7 días', numInput('media-pasos', null, (x) => { own.avg = x; }), 'pasos'), h('button', { type: 'submit' }, 'Guardar'))]),
      fold('pegar-mano', 'Pegar a mano', '', () => [h('p', { class: 'apagado' }, 'Mantén el dedo en el recuadro y elige «Pegar».'), box, h('button', { class: 'ancho', onclick: () => review(box.value) }, 'Leer')])));
}
// Una app web no puede abrir Salud por su cuenta: solo las de la App Store. La app Atajos sí, y copia los pasos
const guide = () => [h('p', {}, 'Apple no deja que una app como esta lea Salud directamente. La app Atajos del iPhone sí puede: le montas un botón que copia tus pasos y aquí los pegas.'),
  h('ol', { class: 'pasos' }, [['Abre ', 'Atajos', ' y toca ', '+', ' arriba a la derecha.'], ['Busca y añade la acción ', 'Buscar muestras de salud', '. En ', 'Tipo', ' elige ', 'Pasos', '.'], ['Añade un filtro: ', 'Fecha de inicio', ', ', 'está en los últimos', ', ', '14 días', '.'], ['Ordenar por: ', 'Fecha de inicio', ', ', 'Más reciente primero', '. Agrupar por: ', 'Día', '.'], ['Añade la acción ', 'Copiar al portapapeles', '. Toca las palabras azules ', 'Muestras de salud', ' y elige ', 'Valor', '.'], ['Ponle de nombre ', 'Mis pasos', ' y ejecútalo. La primera vez te pedirá permiso para leer Salud: dile que sí.'], ['Vuelve aquí y toca ', 'Pegar de Salud', '. Antes de guardar te enseño los días para que compruebes que cuadran.']].map((l) => h('li', {}, l.map((t, i) => (i % 2 ? h('b', {}, t) : t))))),
  h('p', { class: 'apagado peq' }, 'Alguna palabra puede cambiar un poco según tu versión de iOS. Los siguientes días son dos toques: ejecutar «Mis pasos» y pegar.')];
