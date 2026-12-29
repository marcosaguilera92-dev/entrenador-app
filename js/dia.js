// El día dibujado: el perfil de horas de la portada (se recorre con el dedo), la tira de la semana y
// el horario por bloques, cada uno con la altura de lo que dura.
import { app, h, icon, fmtInt, fmt } from './ui.js';
import { clockMins, clockText } from '../core/rules/dates.js';

// Cada cosa del horario: su grupo (color y altura en el perfil), su icono y su foto
const sport = (i, p) => ['deporte', i, p], food = ['comer', 'cubiertos', 'h-comida'];
const LOOK = { gimnasio: sport('gimnasio', 'h-pin'), boxeo: sport('guante', 'h-boxeo'), futbol: sport('balon', 'h-futbol'), partido: sport('balon', 'h-futbol'), cinta: ['paseo', 'pasos', 'h-pasos'], movilidad: ['paseo', 'estirar', 'h-descanso'],
  desayuno: food, comida: food, merienda: food, cena: food, trabajo: ['trabajo', 'maletin', 'h-descanso'], siesta: ['descanso', 'luna', 'h-descanso'], dormir: ['descanso', 'cama', 'h-descanso'], llegada: ['otro', 'sitio', 'h-futbol'], otro: ['otro', 'reloj', 'h-descanso'] };
export const lookOf = (type) => { const [group, ico, photo] = LOOK[type] ?? LOOK.otro; return { group, icon: ico, photo }; };
const LEN = { comida: 40, cena: 40, merienda: 20, desayuno: 20, llegada: 25, partido: 105, dormir: 30, movilidad: 10, otro: 30 }; // si el horario no dice cuándo acaba

// "45 min", "1 h", "1 h 30 min"
export const span = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
// Con las horas en minutos. Lo que ocurre dentro de otra cosa (la cinta mientras teletrabajo) va metido en ella
export function timed(items) {
  const all = items.filter((i) => i.start && !i.removed).map((i) => { const s = clockMins(i.start), len = i.end ? Math.max(5, clockMins(i.end) - s) : LEN[i.type] ?? 30; return { ...i, s, e: s + len, len, look: lookOf(i.type), inside: [], key: `${i.type}-${i.start}` }; }).sort((a, b) => a.s - b.s || b.len - a.len), top = [];
  for (const i of all) { const box = top.at(-1); if (box?.end && i.s >= box.s && i.e <= box.e) box.inside.push(i); else top.push(i); }
  return { all, top };
}

// ---------- Perfil del día: barras altas donde toca apretar ----------
export function skyline(all, { now, start, onPick }) {
  const from = Math.floor((Math.min(...all.map((i) => i.s), now ?? 1e9) - 10) / 60) * 60, to = Math.ceil((Math.max(...all.map((i) => i.e), now ?? 0) + 5) / 60) * 60, at = (m) => Math.max(0, Math.min(100, ((m - from) / (to - from)) * 100));
  const bars = all.map((i) => h('i', { class: `g-${i.look.group}`, style: `left:${at(i.s)}%;width:${Math.max(1.1, at(i.e) - at(i.s))}%` })), ticks = []; for (let m = Math.ceil(from / 180) * 180; m <= to - 45; m += 180) ticks.push(h('span', { style: `left:${at(m)}%` }, clockText(m).slice(0, 2)));
  let sel = null; const pick = (i, quiet) => { if (i === sel) return; sel = i; bars.forEach((b, n) => { b.className = `g-${all[n].look.group}${all[n] === i ? ' si' : ''}`; }); box.setAttribute('aria-valuenow', all.indexOf(i)); box.setAttribute('aria-valuetext', `${i.start}, ${i.label}`); if (!quiet) onPick(i); };
  const near = (e) => { const r = box.getBoundingClientRect(), m = from + ((e.clientX - r.left) / r.width) * (to - from), hit = all.filter((i) => m >= i.s && m <= i.e).sort((a, b) => a.len - b.len)[0]; return hit ?? all.reduce((a, i) => (Math.min(Math.abs(i.s - m), Math.abs(i.e - m)) < Math.min(Math.abs(a.s - m), Math.abs(a.e - m)) ? i : a)); };
  let down = false; const box = h('div', { class: 'perfil', role: 'slider', tabindex: 0, 'aria-label': 'Recorre tu día', 'aria-valuemin': 0, 'aria-valuemax': all.length - 1, onpointerdown: (e) => { down = true; box.setPointerCapture?.(e.pointerId); pick(near(e)); }, onpointermove: (e) => { if (down) pick(near(e)); }, onpointerup: () => { down = false; }, onpointercancel: () => { down = false; },
    onkeydown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); pick(all[Math.max(0, Math.min(all.length - 1, all.indexOf(sel) + d))]); } } }, h('div', { class: 'barras' }, bars, now != null ? h('b', { style: `left:${at(now)}%` }) : null), h('div', { class: 'horas' }, ticks));
  if (start) pick(start, true); return box;
}

// ---------- La semana ----------
export function weekStrip(days, date, go) {
  return h('div', { class: 'semana', role: 'group', 'aria-label': 'Días de esta semana' }, days.map((d) => h('button', { class: d.today ? 'hoy' : null, 'aria-pressed': String(d.date === date), 'aria-label': `${d.name} ${Number(d.date.slice(8))}${d.kinds.length ? `: ${d.kinds.map((k) => k.label).join(', ')}` : ''}`, onclick: () => go(d.date) },
    h('span', {}, d.name === 'Miércoles' ? 'X' : d.name[0]), h('b', {}, Number(d.date.slice(8))), h('span', { class: 'que-toca' }, d.kinds.length ? d.kinds.map((k) => h('i', { class: k.done ? 'si' : null }, icon(lookOf(k.type).icon))) : h('i', { class: 'nada' })))));
}

// ---------- El horario por bloques ----------
const height = (i) => Math.round(i.look.group === 'deporte' ? 46 + 48 * (i.len / 60) : i.look.group === 'trabajo' ? 74 + i.inside.length * 34 : 54);
// info(i): { title, sub, value, done, more: () => nodos } de cada bloque
export function timeline(top, { now, info }) {
  const st = app.state, out = []; let prev = null;
  const line = (m) => h('li', { class: 'ahora-linea', 'aria-label': `Ahora son las ${clockText(m)}` }, h('span', {}, clockText(m)));
  for (const i of top) {
    if (prev && i.s - prev.e >= 45) out.push(h('li', { class: 'hueco', style: `height:${Math.min(46, 16 + (i.s - prev.e) / 6)}px` }, h('span', {}, `${span(i.s - prev.e)} libre`)));
    const d = info(i), inNow = now != null && now >= i.s && now < i.e, past = now != null && i.e <= now, open = st.block === i.key;
    if (now != null && now < i.s && (!prev || now >= prev.e)) out.push(line(now));
    out.push(h('li', { class: ['b', `g-${i.look.group}`, past ? 'pasado' : '', d.done ? 'hecho' : '', open ? 'abierto' : ''].filter(Boolean).join(' ') }, h('span', { class: 'b-hora' }, i.start), h('div', { class: 'b-caja', style: `min-height:${height(i)}px` },
      i.look.group === 'deporte' ? h('img', { src: `fotos/${i.look.photo}.avif`, alt: '', loading: 'lazy', width: 1170, height: 1230 }) : null, inNow ? h('i', { class: 'b-ahora', style: `height:${((now - i.s) / i.len) * 100}%` }) : null,
      h('button', { class: 'b-tapa', 'aria-expanded': d.more ? String(open) : null, disabled: !d.more, onclick: () => { st.block = open ? null : i.key; (app.refresh ?? app.render)(); } }, icon(d.done ? 'hecho' : i.look.icon), h('span', { class: 'b-texto' }, h('span', { class: 'b-nombre' }, d.title), d.sub ? h('span', { class: 'b-sub' }, d.sub) : null), inNow ? h('span', { class: 'b-valor ahora' }, 'Ahora') : d.value ? h('span', { class: 'b-valor' }, d.value) : null),
      i.inside.length ? h('ul', { class: 'b-dentro' }, i.inside.map((x) => { const y = info(x), o = st.block === x.key; return h('li', { class: y.done ? 'hecho' : null }, h('button', { 'aria-expanded': String(o), onclick: () => { st.block = o ? null : x.key; (app.refresh ?? app.render)(); } }, icon(y.done ? 'hecho' : x.look.icon), h('span', {}, `${x.start} ${y.title}`), h('span', { class: 'apagado' }, span(x.len))), o && y.more ? h('div', { class: 'b-mas' }, y.more()) : null); })) : null,
      open && d.more ? h('div', { class: 'b-mas' }, d.more()) : null)));
    prev = i;
  }
  if (now != null && prev && now >= prev.e) out.push(line(now));
  return h('ol', { class: 'dia-bloques' }, out);
}
export const kcalOf = (n) => [fmtInt(n), h('small', {}, ' kcal')], kilos = (n) => fmt(Math.round(Math.abs(n) * 10) / 10);
