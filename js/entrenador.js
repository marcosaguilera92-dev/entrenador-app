// Entrenador: la conversación entera y lo que recuerda de ti.
import { app, h, icon, show, act, longDate } from './ui.js';
import { NOTE_KINDS } from '../core/wellness.js';
import { bubble, liveBubbles, talking, send, composer } from './charla.js';

const c = () => app.core, dayOf = (m) => longDate(new Date(m.at).toLocaleDateString('sv'));
const IDEAS = ['¿Qué hago hoy, viendo cómo estoy?', 'Voy justo de tiempo: ¿qué ejercicios quito?', '¿Voy bien para mi objetivo?', '¿Bebo agua esta noche o mejor no?', 'Te cuento lo que movía antes en cada ejercicio'];

export function viewEntrenador() {
  const st = app.state; if (st.memory) return viewMemory();
  const log = h('div', { class: 'charla', 'aria-live': 'polite' }), end = () => scrollTo(0, document.body.scrollHeight), nearEnd = () => innerHeight + scrollY > document.body.scrollHeight - 260;
  let many = 40; const older = () => { many += 60; const h0 = document.body.scrollHeight; paint(); scrollTo(0, scrollY + document.body.scrollHeight - h0); };
  const paint = () => { const all = c().messages(many); log.replaceChildren(...(all.length === many ? [h('button', { class: 'enlace', onclick: older }, 'Ver mensajes anteriores')] : []), ...all.flatMap((m, i) => [!i || dayOf(m) !== dayOf(all[i - 1]) ? h('p', { class: 'dia-charla' }, dayOf(m)) : null, bubble(m)].filter(Boolean)), ...liveBubbles()); };
  const say = (t) => { if (!log.isConnected) app.render(); return send(t, 'entrenador', () => { if (nearEnd()) end(); }); };
  const head = h('header', { class: 'cab fila' }, h('h1', {}, 'Entrenador'), h('button', { class: 'enlace', onclick: () => { st.memory = true; app.render(); scrollTo(0, 0); } }, 'Lo que recuerdo'));
  if (!c().ai.ready) return show(head, h('div', { class: 'vacio-grande' }, h('p', {}, 'Para hablar conmigo hace falta la clave de la IA. El resto de la app funciona sin ella.'), h('button', { class: 'principal ancho', onclick: () => { location.hash = '#ajustes/ia'; } }, 'Poner la clave')));
  const form = composer({ id: 'mensaje', cls: 'escribir', placeholder: 'Cuéntame cómo vas…', label: 'Mensaje', onSend: say }), any = c().messages(1).length || talking();
  if (any) { app.refresh = () => { paint(); requestAnimationFrame(end); }; paint(); show(head, log, form); requestAnimationFrame(end); return; }
  show(head, h('div', { class: 'vacio-grande' }, h('p', { class: 'texto' }, 'Conozco tu plan, tu horario, tus pesos, lo que comes y cómo dices que estás. Pregúntame o cuéntame algo.'), h('div', { class: 'ideas' }, IDEAS.map((t) => h('button', { onclick: () => (t.startsWith('Te cuento') ? (form.box.value = 'Antes del parón movía: ', form.box.focus()) : form.box.value = t, t.startsWith('Te cuento') || form.requestSubmit()) }, t)))), form); scrollTo(0, 0);
}

function viewMemory() {
  const st = app.state, notes = c().notes(), learned = c().learned(), input = h('input', { type: 'text', id: 'nota', maxlength: 400, placeholder: 'En mi gimnasio no hay polea doble' });
  show(h('header', { class: 'subcab' }, h('button', { 'aria-label': 'Volver', onclick: () => { st.memory = false; app.render(); } }, icon('atras')), h('h1', {}, 'Lo que recuerdo')), h('p', { class: 'apagado' }, 'Lo tengo en cuenta cada vez que hablamos. Puedes añadir o borrar lo que quieras.'),
    h('form', { class: 'fila-guardar', onsubmit: (e) => { e.preventDefault(); act(() => c().addNote({ kind: 'contexto', body: input.value }), 'Lo recordaré'); } }, input, h('button', { type: 'submit' }, 'Añadir')),
    learned.length ? h('section', {}, h('h2', {}, 'Lo que he aprendido de cómo comes'), h('ul', { class: 'aprendido' }, learned.map((t) => h('li', {}, t))), h('p', { class: 'apagado peq' }, 'Sale solo de lo que apuntas y cambia contigo.')) : null,
    notes.length ? Object.entries(NOTE_KINDS).map(([k, t]) => { const own = notes.filter((n) => n.kind === k); return own.length ? h('section', {}, h('h2', {}, t), h('ul', { class: 'series' }, own.map((n) => h('li', {}, h('span', {}, n.body, h('span', { class: 'apagado bloque' }, longDate(n.date))), h('button', { class: 'quitar', 'aria-label': 'Olvidar', onclick: () => { if (confirm('¿Lo olvido?')) act(() => c().removeNote(n.id), 'Olvidado'); } }, icon('quitar')))))) : null; }) : h('p', { class: 'texto' }, 'Todavía nada. Cuéntame molestias, material de tu gimnasio, gustos o cambios de horario.'),
    c().messages(1).length ? h('button', { class: 'ancho borrar', onclick: () => { if (confirm('¿Borrar toda la conversación? Lo que recuerdo no se borra.')) { st.memory = false; act(() => c().clearChat(), 'Conversación borrada'); } } }, 'Borrar la conversación') : null);
}
