// Gráficas en SVG: una línea (y puntos sueltos si los hay), el objetivo y una lectura que
// cambia al tocar. Sirve para el peso y para la fuerza de cada ejercicio.
import { h, fmt, fmtInt, dateText } from './ui.js';

const NS = 'http://www.w3.org/2000/svg', DAY = 86400000;
const s = (tag, attrs = {}, text) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); if (text !== undefined) el.textContent = text; return el; };
const time = (iso) => Date.parse(iso + 'T12:00:00Z');

// points: [{ date, line|null, dot|null }]; read(p): lo que se lee debajo; gap: días sin datos que cortan la línea
function chart(points, { goal = null, width, read, name, gap = 14, H = 240, minSpan = 6 }) {
  const L = 34, R = 50, T = 14, B = 26, W = width, values = points.flatMap((p) => [p.line, p.dot]).filter((v) => v != null);
  let lo = Math.min(...values), hi = Math.max(...values); const span = Math.max(hi - lo, 1), showGoal = goal != null && goal > lo - Math.max(9, span * 2) && goal < hi + Math.max(9, span * 2); // si queda lejísimos aplastaría la línea
  lo -= span * 0.06; hi += span * 0.06; if (showGoal) { lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((x) => (hi - lo) / x <= 5) ?? 200; lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
  const t0 = time(points[0].date), t1 = Math.max(time(points.at(-1).date), t0 + minSpan * DAY), x = (iso) => L + ((time(iso) - t0) / (t1 - t0)) * (W - L - R), y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B), day = (iso) => dateText(iso, { day: 'numeric', month: 'short' });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'grafica', tabindex: 0, role: 'img' }), first = points[0].date, last = points.at(-1).date;
  for (let v = lo; v <= hi + 1e-9; v += step) svg.append(s('line', { class: 'reja', x1: L, x2: W - R, y1: y(v), y2: y(v) }), s('text', { class: 'eje', x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
  svg.append(s('text', { class: 'eje', x: L, y: H - 6 }, day(first))); if (x(last) - L > 110) svg.append(s('text', { class: 'eje', x: x(last), y: H - 6, 'text-anchor': 'end' }, day(last)));
  if (showGoal) svg.append(s('line', { class: 'meta', x1: L, x2: W - R, y1: y(goal), y2: y(goal) }), s('text', { class: 'eje meta-texto', x: L + 4, y: y(goal) - 6 }, `Meta: ${fmt(goal)}`));
  const cross = s('line', { class: 'cruz', y1: T, y2: H - B, visibility: 'hidden' }); svg.append(cross);
  for (const p of points) if (p.dot != null) svg.append(s('circle', { class: 'pesada', cx: x(p.date), cy: y(p.dot), r: points.length > 60 ? 2.5 : 3.5 }));
  let d = '', pen = false, prev = null; // donde faltan datos la línea se corta: no se inventa el tramo
  for (const p of points) { if (p.line == null) { pen = false; continue; } if (prev && time(p.date) - time(prev) > gap * DAY) pen = false; d += `${pen ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.line).toFixed(1)}`; pen = true; prev = p.date; }
  if (d) svg.append(s('path', { class: 'media', d }));
  const end = points.findLast((p) => p.line != null); if (end) svg.append(s('circle', { class: 'fin', cx: x(end.date), cy: y(end.line), r: 5 }), s('text', { class: 'fin-texto', x: x(end.date) + 10, y: y(end.line) + 5 }, fmt(end.line)));
  const mark = s('circle', { class: 'fin', r: 5, visibility: 'hidden' }); svg.append(mark);
  const out = h('p', { class: 'lectura', role: 'status' }); let at = points.length - 1;
  const select = (i, active) => { at = i; const p = points[i], v = p.line ?? p.dot; out.replaceChildren(...read(p)); cross.setAttribute('x1', x(p.date)); cross.setAttribute('x2', x(p.date)); cross.setAttribute('visibility', active ? 'visible' : 'hidden'); mark.setAttribute('visibility', active && p.line != null ? 'visible' : 'hidden'); mark.setAttribute('cx', x(p.date)); mark.setAttribute('cy', y(v)); };
  const point = (e) => { const px = ((e.clientX - svg.getBoundingClientRect().left) / svg.clientWidth) * W; select(points.reduce((b, p, i) => (Math.abs(x(p.date) - px) < Math.abs(x(points[b].date) - px) ? i : b), 0), true); };
  svg.addEventListener('pointerdown', point); svg.addEventListener('pointermove', point); svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') select(points.length - 1, false); });
  svg.addEventListener('keydown', (e) => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); select(Math.max(0, Math.min(points.length - 1, at + m)), true); } });
  svg.setAttribute('aria-label', `${name}, del ${day(first)} al ${day(last)}${end ? `. Último valor: ${fmt(end.line)}` : ''}. Usa las flechas para recorrerla.`); select(at, false);
  return [svg, out];
}
const when = (iso) => dateText(iso, { weekday: 'long', day: 'numeric', month: 'long' });

export const weightChart = (points, goal, width) => [h('div', { class: 'clave-grafica' }, h('span', {}, h('i', { class: 'raya' }), 'Media de 7 días'), h('span', {}, h('i', { class: 'bola' }), 'Cada pesada')),
  chart(points.map((p) => ({ ...p, line: p.avg, dot: p.weight })), { goal, width, name: 'Peso', read: (p) => [h('b', {}, `${fmt(p.weight)} kg`), ` el ${when(p.date)}. `, p.avg == null ? 'Aún sin media: hacen falta 3 pesadas en 7 días.' : `Media de 7 días: ${fmt(p.avg)} kg.`] })];

// sessions de core.history(); text(set): "50 kg x 8"
export const strengthChart = (h_, goal, width, text) => chart(h_.sessions.map((x) => ({ ...x, line: x.e1rm ?? x.reps, dot: null })), { goal, width, gap: 400, name: h_.name,
  read: (p) => { const top = p.sets.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) || ((b.weight ?? 0) === (a.weight ?? 0) && b.reps > a.reps) ? b : a)); return [h('b', {}, text(top)), ` el ${when(p.date)}, ${p.sets.length === 1 ? 'en 1 serie' : `en ${p.sets.length} series`}.`, p.e1rm ? ` Fuerza estimada: ${fmt(p.e1rm)} kg.` : '']; } });

// Columnas de los últimos días, con su meta. Al tocar una, se lee debajo (o se la queda quien la pide).
// days: [{ date, value|null, goal, live }]; live: el día de hoy, que aún no ha acabado
export function columns(days, { goal = null, read = null, onPick = null }) {
  const top = Math.max(...days.map((d) => Math.max(d.value ?? 0, d.goal ?? 0)), 1) * 1.04, out = read ? h('p', { class: 'lectura', role: 'status' }) : null; let at = days.length - 1;
  const bars = days.map((d, i) => h('button', { class: ['col', d.value != null && d.goal && d.value >= d.goal ? 'llega' : '', d.live ? 'viva' : ''].join(' '), 'aria-label': `${dateText(d.date, { weekday: 'long', day: 'numeric' })}: ${d.value == null ? 'sin datos' : fmt(d.value)}`, onclick: () => pick(i) }, h('i', { style: `height:${d.value ? Math.max(2, (d.value / top) * 100) : 0}%` }), h('span', {}, dateText(d.date, { weekday: 'narrow' }).toUpperCase())));
  const pick = (i, quiet) => { at = i; bars.forEach((b, n) => b.setAttribute('aria-pressed', String(n === at))); if (out) out.replaceChildren(...read(days[at])); if (!quiet) onPick?.(days[at]); };
  pick(at, true); return h('div', { class: 'columnas' }, h('div', { class: 'cols' }, goal ? h('b', { class: 'raya-meta', style: `--y:${goal / top}` }, h('span', {}, fmtInt(goal))) : null, bars), out?.childNodes.length ? out : null);
}

// Comer y gastar, día a día. Detrás, en rojo, lo que gasto; delante, en claro, lo que como: el rojo que
// queda a la vista es lo que sale de mis reservas.
export function balanceChart(days) {
  const top = Math.max(...days.map((d) => Math.max(d.spend, d.complete ? d.intake : 0)), 1) * 1.02, out = h('p', { class: 'lectura', role: 'status' }), many = days.length > 14, ten = (n) => fmtInt(Math.round(n / 10) * 10);
  const read = (d) => [h('b', {}, dateText(d.date, { weekday: 'long', day: 'numeric' })), d.complete ? `: comiste ${ten(d.intake)} y gastaste ${ten(d.spend)}. ${Math.abs(d.diff) < 25 ? 'Empate.' : `${d.diff < 0 ? 'Faltan' : 'Sobran'} ${ten(Math.abs(d.diff))}.`}` : `: gastaste ${ten(d.spend)}. La comida no está apuntada entera.`];
  const bars = days.map((d, i) => h('button', { class: `col doble${d.complete ? '' : ' hueca'}`, 'aria-label': `${dateText(d.date, { weekday: 'long', day: 'numeric' })}: ${d.complete ? `come ${ten(d.intake)}, ` : ''}gasta ${ten(d.spend)}`, onclick: () => pick(i) }, h('i', { class: 'gasto', style: `height:${(d.spend / top) * 100}%` }), d.complete ? h('i', { class: 'come', style: `height:${(d.intake / top) * 100}%` }) : null, h('span', {}, many ? (i % 7 === 6 ? dateText(d.date, { day: 'numeric' }) : '') : dateText(d.date, { weekday: 'narrow' }).toUpperCase())));
  const pick = (i) => { bars.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i))); out.replaceChildren(...read(days[i])); }; pick(days.findLastIndex((d) => d.complete) < 0 ? days.length - 1 : days.findLastIndex((d) => d.complete));
  return h('div', { class: `columnas balance${many ? ' muchas' : ''}` }, h('div', { class: 'clave-grafica' }, h('span', {}, h('i', { class: 'c-gasto' }), 'Lo que gastas'), h('span', {}, h('i', { class: 'c-come' }), 'Lo que comes')), h('div', { class: 'cols' }, bars), out);
}

// Línea diminuta para las listas
export function spark(values, w = 84, H = 30) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), y = (v) => H - 4 - ((v - lo) / (hi - lo || 1)) * (H - 8), x = (i) => 3 + (i / (values.length - 1)) * (w - 8), svg = s('svg', { viewBox: `0 0 ${w} ${H}`, width: w, height: H, class: 'chispa', 'aria-hidden': 'true' });
  svg.append(s('path', { class: 'media', d: values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('') }), s('circle', { class: 'fin', cx: x(values.length - 1), cy: y(values.at(-1)), r: 3.5 })); return svg;
}
