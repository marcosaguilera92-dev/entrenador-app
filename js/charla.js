// Una conversación. La usan Entrenador (cada chat, entero) y Comida (lo último del suyo). Aquí están las burbujas, lo
// que se apunta al momento con su "Deshacer", y el envío.
import { app, h, icon, toast, act, attempt } from './ui.js';

const c = () => app.core;
let live = null; // lo que se está contestando ahora mismo, y en qué chat (null: uno nuevo)
export const talking = () => live;

// Títulos de los estudios. Se calculan una vez por repintado, no una por mensaje
let memo = null; const names = () => { if (!memo) { memo = new Map(c().evidence().flatMap((a) => a.items).map((i) => [i.id, i.title])); queueMicrotask(() => { memo = null; }); } return memo; };
// Texto del entrenador: párrafos, listas y las marcas [e:…] convertidas en enlaces a los estudios
export function rich(text) {
  const titles = text.includes('[e:') ? names() : new Map();
  const inline = (t) => t.replace(/\*\*/g, '').split(/(\[e:[a-z_]+\])/i).map((p) => { const m = p.match(/^\[e:([a-z_]+)\]$/i); return m ? (titles.has(m[1]) ? h('a', { class: 'fuente', href: `#evidencia/${m[1]}` }, titles.get(m[1])) : '') : p.replace(/\[e?:?[a-z_]*$/i, ''); });
  const out = []; let list = null;
  for (const line of text.split('\n').map((l) => l.trim())) { if (!line) { list = null; continue; } const item = line.match(/^[-•*]\s+(.*)/) ?? line.match(/^\d+[.)]\s+(.*)/); if (item) { if (!list) out.push(list = h('ul', {})); list.append(h('li', {}, inline(item[1]))); } else { list = null; out.push(h('p', {}, inline(line))); } }
  return out;
}

// Lo ya apuntado, con "Deshacer"; y las propuestas, con su botón para confirmar
const noted = (m, a, i) => h('div', { class: 'apuntado' }, icon('hecho'), h('span', {}, a.label), m && a.undo ? h('button', { class: 'enlace', 'aria-label': `Deshacer: ${a.label}`, onclick: () => act(() => c().undoAction(m.id, i), 'Borrado') }, 'Deshacer') : null);
export function bubble(m) {
  const now = m.actions.map((a, i) => [a, i]).filter(([a]) => !a.input), ask = m.actions.map((a, i) => [a, i]).filter(([a]) => a.input), todo = ask.filter(([a]) => !a.done);
  return h('div', { class: `globo ${m.role === 'user' ? 'mio' : ''}` }, now.map(([a, i]) => noted(m, a, i)), rich(m.body),
    ask.length ? h('div', { class: 'propuestas' }, ask.map(([a, i]) => h('button', { class: a.done ? 'hecha' : '', disabled: a.done, onclick: () => act(() => c().runAction(m.id, i), 'Hecho') }, a.done ? icon('hecho') : null, a.label)),
      todo.length > 1 ? h('button', { class: 'todas', onclick: () => act(() => { for (const [, i] of todo) c().runAction(m.id, i); }, 'Todo aplicado') }, 'Confirmar todo') : null) : null);
}
export const liveBubbles = () => (live ? [h('div', { class: 'globo mio' }, h('p', {}, live.ask)), live.urgent ? h('div', { class: 'aviso', role: 'alert' }, live.urgent) : null,
  h('div', { class: 'globo' }, live.acts.map((a) => noted(null, a)), h('div', { id: 'llegando' }, live.text ? rich(live.text) : h('p', { class: 'pensando' }, live.acts.length ? 'Rehaciendo tu plan…' : 'Mirando tus datos…')))].filter(Boolean)
  : app.state.urgent ? [h('div', { class: 'aviso', role: 'alert' }, app.state.urgent)] : []);

// Repinta la conversación solo si se está viendo
const seen = () => (location.hash.startsWith('#entrenador') && !app.state.chats && !app.state.memory) || (location.hash.startsWith('#comida') && app.state.food.view === 'dia');
const repaint = () => { if (seen()) (app.refresh ?? app.render)(); };
// place: 'comida' va siempre a su chat. chat: null empieza uno nuevo, y la pantalla sigue en él
export async function send(text, { place = 'entrenador', chat = null, onText = () => {} } = {}) {
  if (live) return; live = { ask: text, text: '', acts: [], urgent: c().urgent(text), chat: place === 'comida' ? c().foodChat() : chat }; app.state.urgent = live.urgent; repaint(); let failed = null;
  try { const id = await c().chat(text, (t) => { live.text = t; const el = document.getElementById('llegando'); if (el) { el.replaceChildren(...rich(t)); onText(); } }, { place, chat, onAct: (l) => { live.acts = [...l]; repaint(); } }); if (place !== 'comida' && app.state.chat === chat) app.state.chat = id; } catch (e) { failed = e; } finally { live = null; }
  if (failed) { app.state.draft = text; repaint(); const box = document.querySelector('.redactar textarea'); if (box && !box.value) box.value = text; throw failed; } repaint();
}

// Caja para escribir. onSend recibe el texto; si falla, vuelve a la caja.
export function composer({ id, placeholder, label, onSend, cls = '' }) {
  const st = app.state, grow = () => { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, 150)}px`; };
  const box = h('textarea', { rows: 1, id, maxlength: 2000, placeholder, 'aria-label': label, enterkeyhint: 'send', oninput: () => { st.draft = box.value; grow(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } } }, st.draft ?? '');
  const go = () => attempt(async () => { const t = box.value.trim(); if (!t) return; if (live) return toast('Espera a que termine de contestar'); st.draft = ''; box.value = ''; grow(); box.blur(); await onSend(t); });
  const form = h('form', { class: `redactar ${cls}`, onsubmit: (e) => { e.preventDefault(); go(); } }, box, h('button', { class: 'principal', type: 'submit', 'aria-label': 'Enviar' }, icon('enviar'))); form.box = box; return form;
}
