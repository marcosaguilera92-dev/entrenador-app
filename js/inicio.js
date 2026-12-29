// Primera vez y desbloqueo: instalar en el iPhone, crear el PIN, cargar el plan y mis pesos.
import { app, h, icon, show, toast, attempt, act, busy, readJsonFile, field, numInput, backHead, $tabs } from './ui.js';
import { hasPin, createPin, unlock, validPin, saveApiKey, wipe } from './store.js';
import { EXERCISES } from '../core/rules/exercises.js';

const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const mobile = () => /iPhone|iPad|Android/i.test(navigator.userAgent);
const photo = (name) => h('img', { class: 'fondo', src: `fotos/${name}.avif`, alt: '' });

// Teclado propio: más rápido que el del iPhone y sin que la pantalla salte
function keypad(title, sub, onDone, extra = null) {
  let pin = ''; const dots = h('div', { class: 'puntos', role: 'status' }), info = h('p', { class: 'sub' }, sub), ok = h('button', { class: 'ok', 'aria-label': 'Aceptar', onclick: () => submit() }, icon('hecho'));
  const paint = () => { dots.replaceChildren(...Array.from({ length: Math.max(4, pin.length) }, (_, i) => h('i', { class: i < pin.length ? 'lleno' : '' }))); dots.setAttribute('aria-label', `${pin.length} cifras`); };
  const key = (k) => { if (ok.disabled) return; if (k === 'x') pin = pin.slice(0, -1); else if (pin.length < 8) pin += k; paint(); };
  const submit = async () => { if (!validPin(pin)) return toast('El PIN tiene entre 4 y 8 cifras', true); ok.disabled = true; const p = pin; pin = ''; paint(); const msg = await attempt(() => onDone(p)); ok.disabled = false; if (msg) { info.textContent = msg; info.classList.add('mal'); } };
  const onKey = (e) => { if (!dots.isConnected) return removeEventListener('keydown', onKey); if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('x'); else if (e.key === 'Enter') { e.preventDefault(); submit(); } }; addEventListener('keydown', onKey);
  paint();
  show(h('div', { class: 'pin' }, photo('h-pin'), h('div', { class: 'pin-texto' }, h('h1', {}, title), info, dots), h('div', { class: 'teclado' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => h('button', { onclick: () => key(k) }, k)), h('button', { class: 'plano', 'aria-label': 'Borrar', onclick: () => key('x') }, icon('atras')), h('button', { onclick: () => key('0') }, '0'), ok), extra));
}

export async function askPin(done) {
  $tabs.hidden = true;
  if (await hasPin()) return keypad('Entrenador', 'Escribe tu PIN', async (p) => { const m = await unlock(p); if (!m) done(); return m; }, h('button', { class: 'enlace', onclick: () => { if (confirm('El PIN no se puede recuperar. Lo único posible es borrar todo de este móvil y empezar con tu última copia. ¿Borrar todo?') && confirm('¿Seguro? Lo que no esté en una copia se pierde.')) attempt(async () => { await wipe(); location.reload(); }); } }, 'He olvidado el PIN'));
  if (mobile() && !installed() && !sessionStorage.getItem('seguir')) return viewInstall(() => askPin(done));
  let first = null;
  const again = () => keypad('Entrenador', first ? 'Repítelo para confirmar' : 'Crea un PIN de 4 a 8 cifras, mejor 6 o más', async (p) => { if (!first) { first = p; again(); return; } if (p !== first) { first = null; again(); toast('No coinciden. Empieza de nuevo.', true); return; } await createPin(p); done(); });
  again();
}

function viewInstall(next) {
  show(h('div', { class: 'bienvenida' }, photo('h-boxeo'), h('div', { class: 'bienvenida-texto' }, h('h1', {}, 'Primero, instálala'), h('p', {}, 'Así funciona a pantalla completa, sin internet y con tus datos a salvo en el iPhone.'),
    h('ol', { class: 'pasos' }, h('li', {}, 'Abre esta página en Safari.'), h('li', {}, 'Toca el botón Compartir (el cuadrado con la flecha hacia arriba).'), h('li', {}, 'Elige "Añadir a pantalla de inicio".'), h('li', {}, 'Ábrela desde el icono nuevo y sigue ahí.')),
    h('p', { class: 'apagado' }, 'Lo que apuntes en Safari no pasa a la app instalada: son dos sitios distintos.'), h('button', { class: 'ancho', onclick: () => { sessionStorage.setItem('seguir', '1'); next(); } }, 'Solo quiero probarla aquí'))));
}

const fileButton = (text, cls, onFile) => { const i = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = i.files[0]; i.value = ''; if (f) attempt(() => onFile(f)); } }); return [h('button', { class: cls, onclick: () => i.click() }, text), i]; };

export function viewSetup(done) {
  $tabs.hidden = true; const c = app.core;
  show(h('div', { class: 'bienvenida' }, photo('h-futbol'), h('div', { class: 'bienvenida-texto' }, h('h1', {}, 'Carga tu plan'), h('p', {}, 'Tu horario, tu rutina y tus objetivos van en un archivo que se queda en este móvil.'),
    fileButton('Cargar mi plan', 'principal ancho grande', async (f) => { c.loadPlan(await readJsonFile(f)); toast('Plan cargado'); viewWeights(done, true); }),
    fileButton('Recuperar una copia', 'ancho', async (f) => { const r = c.importData(await readJsonFile(f)); toast(`Recuperados ${r.count} registros`); done(); }),
    h('button', { class: 'enlace', onclick: () => attempt(async () => { c.loadPlan(await (await fetch('plan-ejemplo.json')).json()); done(); }) }, 'Probar con un plan de ejemplo'))));
}

// Todos mis pesos de antes y de ahora, de una vez
export function viewWeights(done, first = false) {
  const c = app.core, list = c.catalog().filter((x) => EXERCISES[x.id].load !== 'sin_carga'), v = {}, goals = { on: true };
  const row = (x) => { const s = c.exerciseSettings(x.id), body = EXERCISES[x.id].load === 'corporal', ex = v[x.id] = {}, extra = body ? { inputmode: 'text' } : {}; return h('fieldset', { class: 'pesos' }, h('legend', {}, x.name, body ? h('small', {}, ' lastre; en negativo, ayuda') : EXERCISES[x.id].load === 'mancuernas' ? h('small', {}, ' kg de cada mancuerna') : null),
    field(`a-${x.id}`, 'Antes', numInput(`a-${x.id}`, s.previousMax, (n) => { ex.previous_max = n; }, extra), 'kg'), field(`r-${x.id}`, 'Repeticiones', numInput(`r-${x.id}`, s.previousReps, (n) => { ex.previous_reps = n; })), field(`n-${x.id}`, 'Ahora', numInput(`n-${x.id}`, s.currentMax, (n) => { ex.current_max = n; }, extra), 'kg')); };
  const save = h('button', { class: 'principal ancho grande', type: 'submit' }, 'Guardar mis pesos');
  show(first ? h('header', { class: 'cab' }, h('h1', {}, 'Tus pesos')) : backHead('Tus pesos', done), h('p', { class: 'texto' }, 'Pon lo que movías antes del parón: empezarás al 60 % y subirás desde ahí. Si ya sabes lo que mueves ahora, ponlo y empezamos en ese peso.'), h('p', { class: 'apagado' }, 'Deja en blanco lo que no recuerdes: te lo preguntaré al llegar a ese ejercicio. ', h('a', { href: '#evidencia/vuelta' }, first ? '' : 'En qué se basa')),
    h('form', { onsubmit: (e) => { e.preventDefault(); busy(save, 'Guardando…', async () => {
      for (const [id, b] of Object.entries(v)) { if (Object.values(b).some(Number.isNaN)) throw Object.assign(new Error(`Revisa los números de ${EXERCISES[id].name}`), { status: 400 }); if (Object.keys(b).length) c.saveExercise(id, b); }
      if (goals.on) for (const { id } of list) { const s = c.exerciseSettings(id); if (s.previousMax != null && !c.history(id).goal) c.saveGoal(id, { weight: s.previousMax, reps: s.previousReps ?? list.find((x) => x.id === id).repsMin }); }
      toast('Guardado'); if (first) viewKey(done); else done();
    }); } }, list.map(row), h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { goals.on = e.target.checked; } }), 'Ponerme como objetivo recuperar mis pesos de antes'), save, first ? h('button', { class: 'ancho', type: 'button', onclick: () => viewKey(done) }, 'Ahora no') : null)); scrollTo(0, 0);
}

export function keyForm(after) {
  const input = h('input', { type: 'password', id: 'clave', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'sk-ant-…' }), ok = h('button', { class: 'principal ancho', type: 'submit' }, 'Guardar clave');
  return h('form', { class: 'ficha', onsubmit: (e) => { e.preventDefault(); const k = input.value.trim(); if (!/^sk-ant-[\w-]{20,}$/.test(k)) return toast('Eso no parece una clave de Claude. Empieza por sk-ant-', true); busy(ok, 'Comprobando…', async () => {
    await saveApiKey(k);
    try { await app.core.ai.check(); } catch (err) { if (/clave|permiso/.test(err.message)) { await saveApiKey(null); throw err; } toast(`La he guardado, pero no he podido comprobarla. ${err.message}`, true); after(); return; }
    input.value = ''; toast('Clave comprobada y guardada'); after();
  }); } }, field('clave', 'Clave de la IA', input), ok);
}
function viewKey(done) {
  show(h('header', { class: 'cab' }, h('h1', {}, 'Tu entrenador')), h('p', { class: 'texto' }, 'Para leer etiquetas y máquinas, cocinar contigo y hablar, la app usa Claude con una clave tuya.'),
    h('ol', { class: 'pasos' }, h('li', {}, 'Entra en ', h('a', { href: 'https://platform.claude.com', target: '_blank', rel: 'noopener noreferrer' }, 'platform.claude.com'), ' y crea una clave solo para esta app.'), h('li', {}, 'Ponle un límite de gasto mensual bajo.'), h('li', {}, 'Cópiala y pégala aquí.')), keyForm(done), h('p', { class: 'apagado peq' }, 'Se guarda cifrada en este móvil y solo se envía a Claude. Si pierdes el iPhone, anúlala en esa misma web.'), h('button', { class: 'ancho', onclick: done }, 'Ahora no')); scrollTo(0, 0);
}
