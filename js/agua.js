// Agua: el bloque que sale en Hoy y en Comida, y su pantalla con todo el detalle.
import { app, h, icon, show, toast, act, attempt, fmt, stepper, field, numInput, backHead } from './ui.js';
import { litres } from '../core/rules/water.js';
import { clockText, minsOf } from '../core/rules/dates.js';
import { KINDS } from '../core/rules/load.js';

const c = () => app.core, L = (ml) => fmt(Math.round(ml / 10) / 100);
const add = (ml) => act(() => { c().addWater({ date: app.state.date, ml }); }, `Apuntado: ${litres(ml)}`);
// La marca blanca es por dónde deberías ir a esta hora
const level = (w) => h('div', { class: 'nivel-agua', role: 'img', 'aria-label': `Has bebido ${litres(w.drunk)} de ${litres(w.goal)}` }, h('i', { style: `width:${Math.min(100, (w.drunk / w.goal) * 100)}%` }), w.expected && w.expected < w.goal && w.drunk < w.goal ? h('b', { style: `left:${(w.expected / w.goal) * 100}%` }) : null);
const head = (w) => h('p', { class: 'dato-agua' }, h('b', {}, L(w.drunk)), ` de ${L(w.goal)} litros`);

export function waterBlock(w, z) {
  const open = () => { app.state.food = { view: 'agua' }; if (location.hash.startsWith('#comida')) app.render(); else location.hash = '#comida'; scrollTo(0, 0); };
  return h('section', { class: 'agua' }, h('div', { class: 'toma-cab' }, h('h2', {}, 'Agua'), h('button', { class: 'enlace', onclick: open }, 'Ver el día')), head(w), level(w), w.advice ? h('p', { class: `consejo ${w.advice.kind}` }, w.advice.text) : null,
    w.advice ? h('div', { class: 'agua-botones' }, [250, 500].map((ml) => h('button', { onclick: () => add(ml) }, icon('gota'), `${ml} ml`)), h('button', { onclick: open }, 'Otra cantidad')) : null,
    w.evening && z?.tomorrow ? h('p', { class: 'nota' }, 'Mañana toca pesarte. Cena y bebe normal: dejar de beber baja el número, no la grasa. ', h('a', { href: '#evidencia/agua_noche' }, 'Por qué')) : null);
}

export function viewWater(back) {
  const st = app.state, w = c().water(st.date), isToday = st.date === c().today(), v = { ml: 330, at: isToday ? clockText(minsOf(c().now())) : '12:00' }, t = { kind: w.sweat && Object.keys(w.sweat)[0] || 'futbol', drunk: 0 };
  const num = (k, label, unit) => field(`s-${k}`, label, numInput(`s-${k}`, t[k] || null, (x) => { t[k] = x; }), unit), out = h('div', { role: 'status' });
  show(backHead('Agua', back), head(w), level(w), w.advice ? h('p', { class: 'consejo' }, w.advice.text) : null,
    h('section', {}, h('h2', {}, 'Apuntar'), h('div', { class: 'par' }, stepper('Mililitros', v.ml, 50, 0, (x) => { v.ml = x; }), field('hora-agua', 'A qué hora', h('input', { type: 'time', id: 'hora-agua', value: v.at, onchange: (e) => { v.at = e.target.value; } }))), h('button', { class: 'principal ancho', onclick: () => act(() => { c().addWater({ date: st.date, ml: v.ml, at: v.at }); }, 'Apuntado') }, 'Apuntar agua'),
      h('p', { class: 'apagado peq' }, 'Café solo, infusiones y refrescos sin azúcar cuentan igual.')),
    w.drinks.length ? h('section', {}, h('h2', {}, isToday ? 'Hoy' : 'Ese día'), h('ul', { class: 'series' }, w.drinks.map((d) => h('li', {}, h('span', {}, h('strong', {}, litres(d.ml))), h('span', { class: 'apagado' }, d.at), h('button', { class: 'quitar', 'aria-label': `Quitar ${litres(d.ml)}`, onclick: () => act(() => c().removeWater(d.id), 'Quitado') }, icon('quitar')))))) : null,
    h('section', {}, h('h2', {}, 'De dónde sale tu objetivo'), h('p', {}, `${L(w.base)} litros de base${w.extra ? ` y ${L(w.extra)} por lo que se suele sudar con lo que entrenas ${isToday ? 'hoy' : 'ese día'}` : ''}. Son números de partida: si tienes sed, bebe. `, h('a', { href: '#evidencia/agua' }, 'En qué se basa')),
      Object.keys(w.sweat).length ? h('p', { class: 'apagado' }, `Medido en ti: ${Object.entries(w.sweat).map(([k, ml]) => `${litres(ml)} por hora en ${KINDS[k].toLowerCase()}`).join(', ')}.`) : null),
    h('details', { class: 'plegable' }, h('summary', {}, 'Medir cuánto sudas tú'), h('p', { class: 'apagado' }, 'Un día, pésate justo antes y justo después de entrenar, sin ropa mojada y secándote el sudor. Con eso ajusto tu objetivo.'),
      h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); attempt(() => { const r = c().measureSweat(t); out.replaceChildren(h('p', { class: 'nota' }, `Sudas unos ${litres(r.rate)} por hora. ${r.text}`)); toast('Guardado'); }); } },
        field('s-kind', 'Qué has hecho', h('select', { id: 's-kind', onchange: (e) => { t.kind = e.target.value; } }, ['futbol', 'partido', 'boxeo', 'gimnasio', 'cinta'].map((k) => h('option', { value: k, selected: k === t.kind }, KINDS[k])))),
        h('div', { class: 'par' }, num('before', 'Peso antes', 'kg'), num('after', 'Peso después', 'kg')), h('div', { class: 'par' }, num('minutes', 'Duración', 'min'), num('drunk', 'Has bebido', 'ml')), h('button', { class: 'ancho', type: 'submit' }, 'Calcular'), out)));
}
