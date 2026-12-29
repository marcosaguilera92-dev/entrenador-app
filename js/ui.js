// Piezas comunes de la interfaz: elementos, iconos, avisos, números y fotos de portada.
import { addDays } from '../core/rules/dates.js';
export { addDays };

export const $app = document.getElementById('app'), $tabs = document.getElementById('tabs'), $toast = document.getElementById('toast');
// Lo pone en marcha main.js
// refresh: lo pone una pantalla que sabe repintarse sin perder lo que estás escribiendo
export const app = { core: null, state: null, render: () => {}, refresh: null, next: null };
export const freshState = () => ({ date: app.core?.today() ?? null, day: null, ex: 0, drafts: {}, food: { view: 'dia' }, machine: null, prog: 'balance', range: 84, open: {}, vital: 'agua' }); // open: qué secciones plegadas he abierto

// Ir a otra pantalla dejándola en un punto concreto (main.js aplica el estado al cambiar)
export function goTo(hash, state = {}) { if (location.hash === hash) { Object.assign(app.state, state); app.render(); scrollTo(0, 0); } else { app.next = state; location.hash = hash; } }

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v; // así lo permite la política de seguridad de la página
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c))); // el texto, siempre como texto
  return el;
}

const ICONS = {
  hoy: ['M4 6.5h16v13H4z', 'M4 10.5h16', 'M8.5 4v4', 'M15.5 4v4', 'M8 15h4'],
  comida: ['M3.5 11.5h17a8.5 8.5 0 0 1-17 0z', 'M9 8.5c0-2 1.8-2 1.8-4', 'M13.5 8.5c0-2 1.8-2 1.8-4'],
  gimnasio: ['M9 12h6', 'M6.5 6.5v11', 'M9 8v8', 'M17.5 6.5v11', 'M15 8v8', 'M3.5 10v4', 'M20.5 10v4'],
  entrenador: ['M4 5h16v11.5h-8.5L7 20v-3.5H4z', 'M8 9.2h8', 'M8 12.5h5'],
  progreso: ['M4 4.5v15h16', 'M7.5 15l4-4.5 3 2.5 5-6.5'],
  ajustes: ['M4 8h7', 'M16 8h4', 'M4 16h3', 'M12 16h8', 'M13.5 5.5v5', 'M9.5 13.5v5'],
  camara: ['M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4z', 'M12 16.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6z'], lapiz: ['M5 19l1-4L16 5l3 3L9 18z', 'M14 7l3 3'],
  lista: ['M8.5 7H20', 'M8.5 12H20', 'M8.5 17H20', 'M4.5 7h.01', 'M4.5 12h.01', 'M4.5 17h.01'], casa: ['M4 11l8-6.5 8 6.5', 'M6.5 9.5V19h11V9.5', 'M10 19v-5h4v5'],
  atras: ['M14.5 6l-6 6 6 6'], delante: ['M9.5 6l6 6-6 6'], menos: ['M6 12h12'], mas: ['M6 12h12', 'M12 6v12'], hecho: ['M5 12.5l4.5 4.5L19 7.5'], quitar: ['M7 7l10 10', 'M17 7L7 17'],
  gota: ['M12 3.8c3.6 4.3 6 7 6 10.2a6 6 0 0 1-12 0c0-3.2 2.4-5.9 6-10.2z'], corazon: ['M12 19.5l-7.2-7.2a4.4 4.4 0 0 1 7.2-4.9 4.4 4.4 0 0 1 7.2 4.9z'], cambiar: ['M4.5 8h14', 'M15.5 5l3 3-3 3', 'M19.5 16h-14', 'M8.5 13l-3 3 3 3'],
  pausa: ['M9 6v12', 'M15 6v12'], seguir: ['M8.5 6l9 6-9 6z'], reloj: ['M12 20a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z', 'M12 8.5v4l2.5 2', 'M9.5 2.8h5'],
  balon: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z', 'M12 8.3l3.5 2.5-1.3 4.1H9.8l-1.3-4.1z', 'M12 3.5v4.8', 'M20 9.6l-4.5 1.2', 'M17 18.8l-2.8-3.9', 'M7 18.8l2.8-3.9', 'M4 9.6l4.5 1.2'],
  guante: ['M8 16v-2.8C5.9 12.8 4.8 11 5.6 9.4c.5-1.1 1.6-1.4 2.4-1.1C8.2 5.8 10 4 12.6 4h1.6C17 4 19 6 19 8.8V12a4 4 0 0 1-2.5 3.7v.3', 'M8 16h8.5v4H8z', 'M8 8.3c1.5.4 2.2 1.6 2.2 3.2h3'],
  pasos: ['M8.2 4.5c1.7 0 2.8 1.7 2.6 4l-.5 4.2H6.6L6 8.6C5.7 6.2 6.6 4.5 8.2 4.5z', 'M6.8 15.2h3.4l-.1 1a1.7 1.7 0 0 1-3.3 0z', 'M15.8 7.5c1.6 0 2.5 1.7 2.2 4l-.6 4.2h-3.7l-.5-4.2c-.2-2.3.9-4 2.6-4z', 'M13.8 18.2h3.4l-.1 1a1.7 1.7 0 0 1-3.3 0z'],
  cama: ['M3.5 18.5V6', 'M3.5 14.5h17v4', 'M20.5 14.5v-2a3 3 0 0 0-3-3H10v5', 'M6.8 11.7a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z'], luna: ['M19.5 14.2A8 8 0 1 1 9.8 4.5a6.4 6.4 0 0 0 9.7 9.7z'],
  maletin: ['M4 8.5h16V19H4z', 'M9 8.5v-3h6v3', 'M4 13h16'], cubiertos: ['M7.5 4v16', 'M5 4v4.5a2.5 2.5 0 0 0 5 0V4', 'M16.5 20V4c2.5 1 3 4 3 6.5s-1 3.5-3 3.5'], sitio: ['M12 20.5c4-4.5 6-7.6 6-10.3a6 6 0 0 0-12 0c0 2.7 2 5.8 6 10.3z', 'M12 12.3a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z'],
  estirar: ['M12 6.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z', 'M5 8c2 1.8 4.2 2.7 7 2.7S17 9.8 19 8', 'M12 10.7v4.6', 'M8 21l4-5.7L16 21'], llama: ['M12 20.5c3.6 0 6-2.3 6-5.6 0-3.9-3.6-5.2-3.4-9.9-3 1-5 3.7-4.6 6.9-1-.5-1.6-1.4-1.7-2.5C6.7 11 6 12.9 6 14.9c0 3.3 2.4 5.6 6 5.6z'],
  chats: ['M4 5.5h11.5v8H9.5l-3 2.5v-2.5H4z', 'M18.5 9H20v8h-1.5v2.5L15.5 17H11'], nuevo: ['M19.5 13v6.5h-15v-15H11', 'M10 14l.6-3.2L17.5 4l2.6 2.6-6.9 6.8z'], reiniciar: ['M5 12a7 7 0 0 1 12-4.9L19 9', 'M19 4.5V9h-4.5', 'M19 12a7 7 0 0 1-12 4.9L5 15', 'M5 19.5V15h4.5'], puntos: ['M5.5 12h.01', 'M12 12h.01', 'M18.5 12h.01'],
  pegar: ['M8 6H5.5v14h13V6H16', 'M9 4.2h6V8H9z', 'M8.5 12.5h7', 'M8.5 16h4.5'], buscar: ['M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z', 'M15.3 15.3L20 20'], enviar: ['M12 19V5.5', 'M6 11l6-6 6 6'], meta: ['M6 20V4.5', 'M6 5h12l-2.5 4L18 13H6'],
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'icono');
  for (const d of ICONS[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}

export const show = (...nodes) => $app.replaceChildren(...nodes.flat(Infinity).filter((n) => n instanceof Node));
// undo: qué hacer si toca "Deshacer" en el propio aviso
export function toast(msg, isError = false, undo = null) {
  $toast.replaceChildren(h('span', {}, msg), undo ? h('button', { onclick: () => { $toast.hidden = true; undo(); } }, 'Deshacer') : ''); $toast.className = isError ? 'error' : ''; $toast.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { $toast.hidden = true; }, isError ? 4500 : undo ? 4200 : 1900);
}
// Ejecuta una acción y enseña el error si falla
export const attempt = async (fn) => { try { return await fn(); } catch (e) { if (!e.status) console.error(e); toast(e.status ? e.message : `Algo ha fallado: ${e.message}`, true); } };
// Cambia un dato y repinta. undo(lo que devolvió): cómo quitarlo desde el propio aviso
export const act = (fn, msg, undo = null) => attempt(async () => { const out = await fn(); if (msg) toast(msg, false, undo && (() => act(() => undo(out), 'Borrado'))); (app.refresh ?? app.render)(); });
// Botón que mientras trabaja lo dice y no deja pulsar dos veces
export async function busy(button, text, fn) {
  const old = [...button.childNodes]; button.disabled = true; button.replaceChildren(text);
  await attempt(fn);
  button.disabled = false; button.replaceChildren(...old);
}

// ---------- Números y fechas ----------
const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }), ni = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
export const fmt = (n) => (n === null || n === undefined ? '' : nf.format(n));
export const fmtInt = (n) => ni.format(n);
export const parseNum = (s) => {
  let t = String(s ?? '').trim().replace('−', '-');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replaceAll('.', ''); // 1.200 son mil doscientos
  t = t.replace(',', '.'); if (t === '') return null;
  const n = Number(t); return Number.isFinite(n) ? n : NaN;
};
export const dateText = (iso, opts) => new Intl.DateTimeFormat('es-ES', { ...opts, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
export const longDate = (iso) => dateText(iso, { day: 'numeric', month: 'long', year: iso.slice(0, 4) === app.core.today().slice(0, 4) ? undefined : 'numeric' });
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const range = (a, b) => (a === b ? `${a}` : `${a} a ${b}`);
export const clock = (s) => { const t = Math.max(0, Math.round(s)), hh = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), p = (n) => String(n).padStart(2, '0'); return hh ? `${hh}:${p(m)}:${p(t % 60)}` : `${m}:${p(t % 60)}`; };
export const kg = (w, load) => {
  if (load === 'sin_carga' || w === null || w === undefined) return '';
  if (load === 'corporal') return w === 0 ? 'sin lastre' : w > 0 ? `+${fmt(w)} kg` : `${fmt(-w)} kg de ayuda`;
  return `${fmt(w)} kg`;
};
// Número grande y su unidad, para el marcador
export const bigKg = (w, load) => (w == null ? ['?', 'kg'] : load === 'corporal' ? (w === 0 ? ['0', 'kg, tu peso'] : [fmt(Math.abs(w)), w > 0 ? 'kg de lastre' : 'kg de ayuda']) : [fmt(w), load === 'mancuernas' ? 'kg cada una' : 'kg']);

// ---------- Piezas ----------
// Portada con foto a sangre. Los textos van encima, abajo a la izquierda.
export const photoHead = (photo, content, { small = false, corner = null } = {}) => h('header', { class: `portada${small ? ' baja' : ''}` },
  h('img', { src: `fotos/${photo}.avif`, alt: '', width: 1170, height: 1230, decoding: 'async' }), corner ? h('div', { class: 'esquina' }, corner) : null, h('div', { class: 'portada-texto' }, content));
export const backHead = (title, back, extra) => h('header', { class: 'subcab' }, h('button', { 'aria-label': 'Volver', onclick: back }, icon('atras')), h('h1', {}, title), extra);

// Sección plegada: a la vista, el título y su dato; el resto, al tocar. Recuerda si estaba abierta.
// content: una función, para no calcular nada hasta que se abre
export function fold(id, title, value, content, { open = false, cls = '' } = {}) {
  const saved = app.state.open ??= {}, isOpen = saved[id] ?? open, body = h('div', { class: 'doblado' }), fill = () => { if (!body.childNodes.length) body.append(...[content()].flat(Infinity).filter((n) => n instanceof Node)); }; if (isOpen) fill();
  return h('details', { class: `doblez ${cls}`, open: isOpen, ontoggle: (e) => { saved[id] = e.currentTarget.open; if (saved[id]) fill(); } }, h('summary', {}, h('span', { class: 'doblez-titulo' }, title), h('span', { class: 'doblez-dato' }, value)), body);
}
// Tabla: la primera columna es el nombre. Fila: [celda, …] o { cells, onclick, cls }
export function table(head, rows, foot = null) {
  const row = (r, tag = 'td') => { const { cells, onclick, cls = null } = Array.isArray(r) ? { cells: r } : r; return h('tr', { class: cls }, cells.map((c, i) => (i ? h(tag, {}, c) : h('th', { scope: 'row' }, onclick ? h('button', { class: 'fila', onclick }, c) : c)))); };
  return h('table', { class: 'tabla' }, head ? h('thead', {}, h('tr', {}, head.map((t) => h('th', { scope: 'col' }, t)))) : null, h('tbody', {}, rows.filter(Boolean).map((r) => row(r))), foot ? h('tfoot', {}, row(foot)) : null);
}

// from: desde dónde empieza a contar si está vacío
export function stepper(label, value, step, min, onChange, { signed = false, from = 0 } = {}) {
  const input = h('input', { type: 'text', inputmode: signed ? 'text' : 'decimal', value: fmt(value), 'aria-label': label, placeholder: from ? '–' : '0', oninput: () => onChange(parseNum(input.value)), onfocus: () => input.select() });
  const bump = (d) => { const c = parseNum(input.value), n = c == null && from ? from : Math.max(min, Math.round(((Number.isNaN(c) ? 0 : c ?? 0) + d * step) * 100) / 100); input.value = fmt(n); onChange(n); };
  // Dejar pulsado avanza solo
  const hold = (d) => { let t, r; const stop = () => { clearTimeout(t); clearInterval(r); }; return { onpointerdown: (e) => { e.preventDefault(); bump(d); t = setTimeout(() => { r = setInterval(() => bump(d), 90); }, 420); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop, onclick: (e) => { if (e.detail === 0) bump(d); }, oncontextmenu: (e) => e.preventDefault() }; };
  const node = h('div', { class: 'paso' }, h('span', { class: 'rotulo' }, label), h('div', { class: 'paso-caja' }, h('button', { type: 'button', 'aria-label': `Menos: ${label}`, ...hold(-1) }, icon('menos')), input, h('button', { type: 'button', 'aria-label': `Más: ${label}`, ...hold(1) }, icon('mas'))));
  node.set = (v) => { input.value = fmt(v); };
  return node;
}
// Fila de opciones: [[valor, texto]]
export function choices(options, value, onPick, { label, cls = '' } = {}) {
  const bs = options.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => { bs.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v))); onPick(v); } }, t));
  return h('div', { class: `opciones ${cls}`, role: 'group', 'aria-label': label }, bs);
}
export function field(id, label, input, unit) { return h('div', { class: 'campo' }, h('label', { for: id }, label), unit ? h('div', { class: 'campo-unidad' }, input, h('span', { class: 'unidad' }, unit)) : input); }
export const numInput = (id, value, onChange, extra = {}) => h('input', { type: 'text', inputmode: 'decimal', id, value: fmt(value), oninput: (e) => onChange(parseNum(e.target.value)), ...extra });

// ---------- Fotos ----------
export async function shrink(file, max = 2000, quality = 0.9) { // menos datos, más rápido y sin la ubicación que guarda el iPhone
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw Object.assign(new Error('No puedo abrir esa foto. Prueba con otra.'), { status: 400 }); }
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = h('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { mediaType: 'image/jpeg', data: c.toDataURL('image/jpeg', quality).split(',')[1] };
  } finally { URL.revokeObjectURL(url); }
}
// Botón que abre la cámara o la fototeca. many: deja elegir varias y las entrega todas juntas
export function photoButton(content, attrs, working, onPhoto, many = false) {
  const input = h('input', { type: 'file', accept: 'image/*', multiple: many, hidden: true, 'aria-label': attrs['aria-label'] ?? 'Foto', onchange: () => { const l = [...input.files]; input.value = ''; if (l.length) busy(button, working, () => onPhoto(many ? l : l[0])); } });
  const button = h('button', { type: 'button', ...attrs, onclick: () => input.click() }, content);
  return [button, input];
}
const urls = new Map(); // fotos de máquinas: salen de la base de datos
export function machineSrc(id) {
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([app.core.machinePhoto(id)], { type: 'image/jpeg' })));
  return urls.get(id);
}
export async function shareFile(file) { // en el iPhone, "Guardar en Archivos"; en un ordenador, la descarga
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file), a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
export const readJsonFile = async (file) => { try { return JSON.parse(await file.text()); } catch { throw Object.assign(new Error('Ese archivo no se puede leer. ¿Es el correcto?'), { status: 400 }); } };
