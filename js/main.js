// Arranque: abre la base de datos del móvil, pide el PIN y reparte las pantallas.
import initSqlJs from '../vendor/sql.js';
import { openDb } from '../core/db.js';
import { createCore } from '../core/core.js';
import { createAi } from '../core/ai.js';
import * as store from './store.js';
import { app, h, icon, show, toast, freshState, $tabs, $app } from './ui.js';
import { viewHoy } from './hoy.js';
import { viewGimnasio, clearTimers } from './gimnasio.js';
import { viewComida } from './comida.js';
import { viewEntrenador } from './entrenador.js';
import { viewProgreso } from './progreso.js';
import { viewAgua } from './agua.js';
import { viewAjustes } from './ajustes.js';
import { viewEvidencia } from './evidencia.js';
import { askPin, viewSetup } from './inicio.js';
import { restState, onRest } from './timer.js';

const TABS = { hoy: ['Hoy', viewHoy], gimnasio: ['Gimnasio', viewGimnasio], comida: ['Comida', viewComida], entrenador: ['Entrenador', viewEntrenador], progreso: ['Progreso', viewProgreso] };
const VIEWS = { ...Object.fromEntries(Object.entries(TABS).map(([k, [, v]]) => [k, v])), agua: viewAgua, ajustes: viewAjustes, evidencia: viewEvidencia };
const route = () => { const [name, part] = location.hash.slice(1).split('/'); return VIEWS[name] ? [name, part] : ['hoy']; };

const strip = h('button', { class: 'tira-descanso', hidden: true, onclick: () => { location.hash = '#gimnasio'; } });
const version = h('button', { class: 'tira-descanso version', hidden: true, onclick: () => location.reload() }, 'Hay una versión nueva: toca para ponerla');
app.render = () => {
  if (!app.ready) return;
  clearTimers(); app.refresh = null; const [name, part] = route();
  $app.className = `v-${name}`; $tabs.hidden = false; for (const a of $tabs.children) a.toggleAttribute('data-on', a.dataset.tab === (name === 'agua' ? 'hoy' : name));
  try { VIEWS[name](part); } catch (e) { console.error(e); show(h('header', { class: 'cab' }, h('h1', {}, 'Algo ha fallado')), h('p', {}, e.message), h('button', { class: 'ancho', onclick: () => { app.state = freshState(); location.hash = '#hoy'; app.render(); } }, 'Volver a Hoy')); }
  tickStrip();
};
function tickStrip() { // el descanso se ve también fuera de Gimnasio
  const r = app.ready ? restState() : null, on = r && route()[0] !== 'gimnasio'; strip.hidden = !on;
  if (on) { const s = Math.ceil(r.left); strip.textContent = s > 0 ? `Descanso ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Descanso terminado: siguiente serie'; }
}

addEventListener('hashchange', () => { const s = app.state; if (!s) return; Object.assign(s, { machine: null, pick: null, block: null, entry: null, opts: null, log: null, rounds: null, exercise: null, memory: false, chats: false, paste: null, plan: null, swap: null, day: null }); if (route()[0] !== 'comida') s.food = { view: 'dia' }; Object.assign(s, app.next); app.next = null; scrollTo(0, 0); app.render(); });
let day = null; // si cambia el día con la app abierta, se pasa al nuevo
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !app.ready) return; const t = app.core.today(); if (day && t !== day && app.state.date === day) app.state.date = t; day = t; if (!document.activeElement?.matches('input, textarea')) app.render(); });

async function start() {
  const SQL = await initSqlJs({ locateFile: () => 'vendor/sql.wasm' }); let db;
  try { db = openDb(SQL, await store.loadDb()); db.prepare('SELECT COUNT(*) n FROM settings').get(); } catch (e) { console.error(e); db = openDb(SQL, await store.loadPrevious()); setTimeout(() => toast('He recuperado los datos de la última copia automática', true), 800); }
  const save = () => store.saveSoon(() => db.bytes(), () => toast('No se ha podido guardar. ¿Queda espacio en el móvil?', true));
  const ai = createAi({ key: () => store.apiKey, model: () => app.core.model() });
  app.core = createCore({ db, ai, onChange: save }); app.state = freshState(); day = app.core.today();
  $tabs.replaceChildren(strip, version, ...Object.entries(TABS).map(([k, [t]]) => h('a', { href: `#${k}`, 'data-tab': k }, icon(k), h('span', {}, t))));
  const enter = () => { if (!app.core.hasPlan()) return viewSetup(enter); app.ready = true; app.render(); scrollTo(0, 0); navigator.storage?.persist?.(); };
  if (await store.hasPin() && await store.resume()) enter(); else askPin(enter);
  setInterval(tickStrip, 500); onRest(tickStrip);
}
start().catch((e) => { console.error(e); show(h('div', { class: 'cab' }, h('h1', {}, 'No puedo arrancar'), h('p', {}, 'Cierra la app del todo y vuelve a abrirla. Si sigue igual, actualiza el iPhone: hace falta iOS 16.4 o posterior.'), h('p', { class: 'apagado peq' }, e.message))); });
if ('serviceWorker' in navigator) {
  let had = Boolean(navigator.serviceWorker.controller); // la primera vez no es una versión nueva: es la instalación
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) version.hidden = false; had = true; });
  navigator.serviceWorker.register('sw.js').then((r) => { // el iPhone deja la app dormida días: al volver, mira si hay algo nuevo (cada media hora como mucho)
    let asked = Date.now(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - asked > 1_800_000) { asked = Date.now(); r.update().catch(() => {}); } });
  }).catch(() => {});
}
