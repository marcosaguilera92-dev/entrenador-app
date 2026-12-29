// Entrenador: varios chats, cambiar de uno a otro, reiniciarlos o borrarlos, y lo que recuerda de ti,
// que es común a todos.
import { app, h, icon, show, act, longDate, plural, fold } from './ui.js';
import { today as dayText, addDays } from '../core/rules/dates.js';
import { NOTE_KINDS } from '../core/wellness.js';
import { bubble, liveBubbles, talking, send, composer } from './charla.js';

const c = () => app.core, dayOf = (at) => dayText(new Date(at)), when = (at) => { const d = dayOf(at), t = c().today(); return d === t ? 'Hoy' : d === addDays(t, -1) ? 'Ayer' : longDate(d); };
const IDEAS = ['¿Qué hago hoy, viendo cómo estoy?', 'Voy justo de tiempo: ¿qué ejercicios quito?', '¿Cuánto estoy gastando y cuánto como?', '¿Voy bien para mi objetivo?', '¿Bebo agua esta noche o mejor no?'];
const open = (id) => { Object.assign(app.state, { chat: id, chats: false, opts: null, draft: '' }); app.render(); };

export function viewEntrenador() {
  const st = app.state; if (st.memory) return viewMemory(); if (st.chats) return viewChats();
  const all = c().chats(); if (st.chat === undefined || (st.chat && !all.some((x) => x.id === st.chat))) st.chat = all.find((x) => !x.food && x.count)?.id ?? null; // el último que usaste
  const chat = all.find((x) => x.id === st.chat) ?? null, log = h('div', { class: 'charla', 'aria-live': 'polite' }), end = () => scrollTo(0, document.body.scrollHeight), nearEnd = () => innerHeight + scrollY > document.body.scrollHeight - 260, mine = () => talking() && talking().chat === st.chat;
  const head = h('header', { class: 'cab-chat' }, h('button', { 'aria-label': 'Mis chats', onclick: () => { st.chats = true; app.render(); scrollTo(0, 0); } }, icon('chats')),
    h('button', { class: 'titulo-chat', 'aria-expanded': String(st.opts === st.chat && chat != null), disabled: !chat, onclick: () => { st.opts = st.opts === chat.id ? null : chat.id; app.render(); } }, h('b', {}, chat?.title ?? 'Chat nuevo'), chat ? h('span', {}, 'Opciones') : null), h('button', { 'aria-label': 'Chat nuevo', onclick: () => { open(null); document.getElementById('mensaje')?.focus(); } }, icon('nuevo')));
  const top = [head, chat && st.opts === chat.id ? options(chat) : null];
  if (!c().ai.ready) return show(top, h('div', { class: 'vacio-grande' }, h('p', {}, 'Para hablar conmigo hace falta la clave de la IA. El resto de la app funciona sin ella.'), h('button', { class: 'principal ancho', onclick: () => { location.hash = '#ajustes/ia'; } }, 'Poner la clave'), memoryLink()));
  let many = 40; const older = () => { many += 60; const h0 = document.body.scrollHeight; paint(); scrollTo(0, scrollY + document.body.scrollHeight - h0); };
  const paint = () => { const l = st.chat ? c().messages({ chat: st.chat, limit: many }) : []; log.replaceChildren(...(l.length === many ? [h('button', { class: 'enlace', onclick: older }, 'Ver mensajes anteriores')] : []), ...l.flatMap((m, i) => [!i || dayOf(m.at) !== dayOf(l[i - 1].at) ? h('p', { class: 'dia-charla' }, when(m.at)) : null, bubble(m)].filter(Boolean)), ...(mine() || app.state.urgent ? liveBubbles() : [])); };
  const say = (t) => { if (!log.isConnected) app.render(); if (chat?.food && c().tellLocal(t)) return (app.refresh ?? app.render)(); return send(t, chat?.food ? { place: 'comida' } : { chat: st.chat, onText: () => { if (nearEnd()) end(); } }); };
  const form = composer({ id: 'mensaje', cls: 'escribir', placeholder: chat?.food ? 'He comido…' : 'Cuéntame cómo vas…', label: 'Mensaje', onSend: say }), drawn = st.chat;
  if (chat?.count || mine()) { app.refresh = () => { if (app.state.chat !== drawn) return app.render(); paint(); requestAnimationFrame(end); }; paint(); show(top, log, form); if (st.opts == null) requestAnimationFrame(end); return; }
  show(top, h('div', { class: 'vacio-grande' }, h('p', { class: 'texto' }, chat ? 'Este chat está en blanco, pero me sigo acordando de lo que hablamos.' : all.some((x) => x.count) ? 'Empezamos otro tema. Me acuerdo de lo que me has contado en los demás chats.' : 'Conozco tu plan, tu horario, tus pesos, lo que comes, lo que gastas y cómo dices que estás. Pregúntame o cuéntame algo.'), h('div', { class: 'ideas' }, IDEAS.map((t) => h('button', { onclick: () => { form.box.value = t; form.requestSubmit(); } }, t))), memoryLink()), form); scrollTo(0, 0);
}
const memoryLink = () => h('button', { class: 'enlace', onclick: () => { app.state.memory = true; app.render(); scrollTo(0, 0); } }, 'Lo que recuerdo de ti');

// Reiniciar, cambiar el nombre o borrar
function options(chat) {
  const st = app.state, name = h('input', { type: 'text', maxlength: 40, value: chat.title, 'aria-label': 'Nombre del chat' }), done = (fn, msg) => act(() => { fn(); st.opts = null; app.refresh = null; }, msg);
  return h('div', { class: 'caja opciones-chat' }, h('div', { class: 'par' }, h('button', { class: 'con-icono', onclick: () => done(() => c().restartChat(chat.id), 'En blanco. Me sigo acordando') }, icon('reiniciar'), 'Reiniciar'), chat.food ? null : h('button', { class: 'con-icono', onclick: () => { if (confirm(`¿Borrar «${chat.title}»? Lo que se habló aquí se olvida, salvo lo que esté en «Lo que recuerdo».`)) done(() => { c().removeChat(chat.id); if (st.chat === chat.id) st.chat = null; }, 'Borrado'); } }, icon('quitar'), 'Borrar')),
    chat.food ? h('p', { class: 'apagado peq' }, 'Aquí va lo que cuentas en Comida.') : h('form', { class: 'fila-guardar', onsubmit: (e) => { e.preventDefault(); done(() => c().renameChat(chat.id, name.value), 'Guardado'); } }, name, h('button', { type: 'submit' }, 'Cambiar nombre')), h('p', { class: 'apagado peq' }, 'Reiniciar deja el chat en blanco sin olvidar lo hablado. Borrar sí lo olvida.'));
}

// ---------- La lista de chats ----------
function viewChats() {
  const st = app.state, all = c().chats().filter((x) => x.count || !x.food), found = h('div', {}), rows = h('ul', { class: 'lista-chats' }, all.map((x) => h('li', { class: x.id === st.chat ? 'este' : null }, h('button', { class: 'un-chat', onclick: () => open(x.id) }, icon(x.food ? 'comida' : 'entrenador'), h('span', {}, h('b', {}, x.title), h('span', { class: 'apagado' }, x.last ?? 'En blanco')), h('small', {}, x.at ? when(x.at) : '')), h('button', { class: 'puntos', 'aria-label': `Opciones de ${x.title}`, 'aria-expanded': String(st.opts === x.id), onclick: () => { st.opts = st.opts === x.id ? null : x.id; app.render(); } }, icon('puntos')), st.opts === x.id ? options(x) : null)));
  const seek = (q) => { const hits = q.trim().length > 2 ? c().searchChats(q).reverse() : null; rows.hidden = Boolean(hits); found.replaceChildren(...(hits ? (hits.length ? [h('ul', { class: 'lista-chats' }, hits.map((m) => h('li', {}, h('div', { class: 'hallado' }, h('small', {}, `${m.chat}, ${longDate(m.fecha)}`), h('p', {}, `${m.quien === 'usuario' ? 'Tú: ' : ''}${m.texto.replace(/\s*\[e:[a-z_]+\]/gi, '')}`)))))] : [h('p', { class: 'apagado' }, 'No aparece en ningún chat.')]) : [])); };
  show(h('header', { class: 'cab-chat' }, h('button', { 'aria-label': 'Volver al chat', onclick: () => { st.chats = false; app.render(); } }, icon('atras')), h('span', { class: 'titulo-chat' }, h('b', {}, 'Mis chats')), h('button', { 'aria-label': 'Chat nuevo', onclick: () => open(null) }, icon('nuevo'))),
    h('button', { class: 'principal ancho con-icono', onclick: () => open(null) }, icon('nuevo'), 'Chat nuevo'), all.length ? h('input', { type: 'search', placeholder: 'Buscar en todo lo hablado', 'aria-label': 'Buscar en todo lo hablado', oninput: (e) => seek(e.target.value) }) : h('p', { class: 'apagado' }, 'Aún no hay ninguno.'), found, rows, memoryLink());
}

// ---------- Memoria ----------
function viewMemory() {
  const st = app.state, notes = c().notes(), learned = c().learned(), talks = c().chats().filter((x) => x.summary), input = h('input', { type: 'text', id: 'nota', maxlength: 400, placeholder: 'En mi gimnasio no hay polea doble', 'aria-label': 'Algo que debo recordar' }), kinds = Object.entries(NOTE_KINDS).map(([k, t]) => [k, t, notes.filter((n) => n.kind === k)]).filter(([, , l]) => l.length);
  show(h('header', { class: 'subcab' }, h('button', { 'aria-label': 'Volver', onclick: () => { st.memory = false; app.render(); } }, icon('atras')), h('h1', {}, 'Lo que recuerdo')), h('p', { class: 'apagado' }, 'Vale para todos los chats, también para los nuevos. Además de esto, tengo delante tus datos de la app. Puedes añadir o borrar lo que quieras.'),
    h('form', { class: 'fila-guardar', onsubmit: (e) => { e.preventDefault(); act(() => c().addNote({ kind: 'contexto', body: input.value }), 'Lo recordaré'); } }, input, h('button', { type: 'submit' }, 'Añadir')),
    notes.length || learned.length || talks.length ? null : h('p', { class: 'texto' }, 'Todavía nada. Cuéntame molestias, material de tu gimnasio, gustos o cambios de horario.'),
    h('div', { class: 'dobleces' }, kinds.map(([k, t, l]) => fold(`nota-${k}`, t, String(l.length), () => h('ul', { class: 'series' }, l.map((n) => h('li', {}, h('span', {}, n.body, h('span', { class: 'apagado bloque peq' }, longDate(n.date))), h('span', {}), h('button', { class: 'quitar', 'aria-label': 'Olvidar', onclick: () => act(() => c().removeNote(n.id), 'Olvidado') }, icon('quitar'))))), { open: true })),
      talks.length ? fold('de-que', 'De qué hemos hablado', plural(talks.length, 'chat', 'chats'), () => h('ul', { class: 'historial' }, talks.map((x) => h('li', {}, h('strong', {}, x.title), h('span', {}, x.summary))))) : null,
      learned.length ? fold('aprendido', 'Cómo comes', '', () => [h('ul', { class: 'aprendido' }, learned.map((t) => h('li', {}, t))), h('p', { class: 'apagado peq' }, 'Sale solo de lo que apuntas y cambia contigo.')]) : null),
    c().messages(1).length ? h('button', { class: 'ancho borrar', onclick: () => { if (confirm('¿Borrar todos los chats y olvidar lo hablado? Tus datos y estas notas se quedan.')) { Object.assign(st, { memory: false, chat: null }); act(() => c().clearChats(), 'Chats borrados'); } } }, 'Borrar todos los chats') : null);
}
