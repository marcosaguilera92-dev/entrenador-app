// Las conversaciones con el entrenador. Hay varias, con una memoria común: lo que recuerda de mí, un
// resumen de cada charla y un buscador en todo lo hablado. Reiniciar una la deja en blanco sin olvidarla.
import { AppError, text } from './util.js';
import { today as dayOf } from './rules/dates.js';
import { addNote } from './wellness.js';

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const dateOf = (at) => dayOf(new Date(at));
export const WINDOW = 16; // mensajes de una charla que se mandan enteros; lo de antes va resumido

export const foodChat = (db) => db.prepare("SELECT id FROM chats WHERE kind = 'comida'").get().id;
const row = (db, id) => { const c = db.prepare('SELECT * FROM chats WHERE id = ?').get(Number(id)); if (!c) throw new AppError('Esa conversación ya no está', 404); return c; };
const cleanTitle = (t) => { const s = t.replace(/\s+/g, ' ').trim().replace(/^[¿¡\s]+/, ''); return s ? cut(s[0].toUpperCase() + s.slice(1), 40) : 'Conversación'; };

// Los mensajes, del más antiguo al más nuevo. Sin chat, los de todos
export function messagesOf(db, { chat = null, limit = 1000 } = {}) {
  return db.prepare(`SELECT m.* FROM messages m LEFT JOIN chats c ON c.id = m.chat_id WHERE (:chat IS NULL OR m.chat_id = :chat) AND m.id > COALESCE(c.cleared, 0) ORDER BY m.id DESC LIMIT :limit`)
    .all({ chat, limit }).reverse().map((m) => ({ ...m, actions: JSON.parse(m.actions) }));
}
export function listChats(db) {
  return db.prepare('SELECT * FROM chats ORDER BY at DESC, id DESC').all().map((c) => {
    const last = messagesOf(db, { chat: c.id, limit: 1 })[0]; return { id: c.id, food: c.kind === 'comida', title: c.title ?? 'Conversación', summary: c.summary, at: c.at, count: db.prepare('SELECT COUNT(*) n FROM messages WHERE chat_id = ? AND id > ?').get(c.id, c.cleared).n, last: last ? cut((last.body || last.actions[0]?.label || '').replace(/\s*\[e:[a-z_]+\]/gi, '').replace(/\s+/g, ' '), 90) : null };
  });
}
export const getChat = (db, id) => { const c = row(db, id); return { id: c.id, food: c.kind === 'comida', title: c.title ?? 'Conversación', summary: c.summary, restarted: c.cleared > 0 }; };

// Guarda lo hablado. Sin chat, empieza uno nuevo con el nombre de la primera frase
export function record(db, { chat = null, place = null, at, ask, body, actions = [] }) {
  const id = chat ?? Number(db.prepare('INSERT INTO chats (title, at) VALUES (NULL, ?)').run(at).lastInsertRowid), add = db.prepare('INSERT INTO messages (at, role, body, actions, place, chat_id) VALUES (?, ?, ?, ?, ?, ?)');
  add.run(at, 'user', ask, '[]', place, id); add.run(at + 1, 'assistant', body, JSON.stringify(actions), place, id);
  db.prepare('UPDATE chats SET at = ?, title = COALESCE(title, ?) WHERE id = ?').run(at, cleanTitle(ask), id); return id;
}
export const renameChat = (db, id, title) => { const c = row(db, id); if (c.kind === 'comida') throw new AppError('A esta no se le cambia el nombre'); db.prepare('UPDATE chats SET title = ?, titled = 1 WHERE id = ?').run(text(title, 'Nombre', { max: 40 }), c.id); };
// En blanco otra vez, pero lo hablado sigue en la memoria
export function restartChat(db, id) { const c = row(db, id), last = db.prepare('SELECT MAX(id) m FROM messages WHERE chat_id = ?').get(c.id).m ?? 0; db.prepare('UPDATE chats SET cleared = ? WHERE id = ?').run(last, c.id); if (!c.titled) db.prepare('UPDATE chats SET title = NULL WHERE id = ?').run(c.id); }
// Borrarla sí la olvida, con su resumen. Los datos y las notas de la memoria no se tocan
export function removeChat(db, id) { const c = row(db, id); if (c.kind === 'comida') throw new AppError('Esta no se borra, pero la puedes reiniciar'); db.prepare('DELETE FROM messages WHERE chat_id = ?').run(c.id); db.prepare('DELETE FROM chats WHERE id = ?').run(c.id); }
export function removeAll(db) { db.exec("DELETE FROM messages; DELETE FROM chats WHERE kind <> 'comida'; UPDATE chats SET at = 0, cleared = 0, summary = NULL, summary_to = 0"); }
// Una charla que se queda sin nada desaparece de la lista
export function dropEmpty(db) { db.exec("DELETE FROM chats WHERE kind <> 'comida' AND summary IS NULL AND id NOT IN (SELECT chat_id FROM messages WHERE chat_id IS NOT NULL)"); }

// ---------- Memoria ----------
// Lo que hay que saber de lo hablado en este chat y en los demás
export function chatMemory(db, id, max = 8) {
  const own = id ? row(db, id) : null, last = (c) => db.prepare("SELECT body FROM messages WHERE chat_id = ? AND id > ? AND role = 'user' ORDER BY id DESC LIMIT 1").get(c.id, c.summary_to)?.body;
  const recent = own && own.cleared > own.summary_to ? db.prepare("SELECT body FROM messages WHERE chat_id = ? AND id > ? AND id <= ? AND role = 'user' ORDER BY id DESC LIMIT 4").all(own.id, own.summary_to, own.cleared).reverse().map((m) => cut(m.body, 160)) : [];
  return { antes_en_este_chat: own?.summary ?? null, ...(recent.length ? { lo_que_dijo_antes_de_reiniciarlo: recent } : {}), otras: db.prepare('SELECT * FROM chats WHERE id <> ? ORDER BY at DESC LIMIT ?').all(id ?? 0, max).map((c) => { const l = last(c); return c.summary || l ? { titulo: c.title ?? 'Conversación', ultima_vez: dateOf(c.at), ...(c.summary ? { resumen: c.summary } : {}), ...(l ? { lo_ultimo_que_dijo: cut(l, 160) } : {}) } : null; }).filter(Boolean) };
}
const STOP = new Set(['que', 'los', 'las', 'una', 'uno', 'con', 'por', 'para', 'del', 'como', 'sobre', 'cuando', 'dije', 'dijo', 'cosa', 'algo', 'chat', 'hablamos', 'mis', 'sus']);
// Busca en todo lo hablado, también en lo reiniciado
export function searchChats(db, query, limit = 8) {
  const roots = [...new Set(plain(String(query ?? '')).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 5 ? w.slice(0, -2) : w.length > 3 ? w.replace(/s$/, '') : w)))]; if (!roots.length) return [];
  return db.prepare('SELECT m.id, m.at, m.role, m.body, c.title FROM messages m LEFT JOIN chats c ON c.id = m.chat_id').all().map((m) => { const t = plain(m.body); return { ...m, hits: roots.filter((r) => t.includes(r)).length }; }).filter((m) => m.hits)
    .sort((a, b) => b.hits - a.hits || b.id - a.id).slice(0, limit).sort((a, b) => a.id - b.id).map((m) => ({ id: m.id, fecha: dateOf(m.at), chat: m.title ?? 'Conversación', quien: m.role === 'user' ? 'usuario' : 'entrenador', texto: cut(m.body, 420) }));
}

// Qué conviene resumir ahora, si hay algo: otra charla que se dejó a medias, o lo antiguo de esta
export function toDigest(db, current = null, skip = new Set()) {
  const loose = (c, before = 1e15) => db.prepare('SELECT id, role, body FROM messages WHERE chat_id = ? AND id > ? AND id <= ? ORDER BY id').all(c.id, c.summary_to, before); let best = null;
  for (const c of db.prepare('SELECT * FROM chats').all().filter((x) => !skip.has(x.id))) {
    const old = c.id === current ? Math.max(c.cleared, db.prepare('SELECT id FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?').get(c.id, WINDOW)?.id ?? 0) : undefined, list = loose(c, old), need = c.kind === 'comida' ? 12 : c.id === current && c.cleared <= c.summary_to ? 10 : 4; // en Comida casi todo son apuntes, que ya están en los datos
    if (list.length >= need && (!best || list.length > best.messages.length)) best = { id: c.id, title: c.title, previous: c.summary, messages: list.slice(0, 60) };
  }
  return best;
}
export function saveDigest(db, d, r, today) {
  if (!db.prepare('SELECT 1 x FROM chats WHERE id = ?').get(d.id)) return; // la borró mientras tanto
  db.prepare("UPDATE chats SET summary = ?, summary_to = ?, title = CASE WHEN titled = 0 AND ? <> '' THEN ? ELSE title END WHERE id = ?").run(r.summary, d.messages.at(-1).id, r.title ?? '', r.title ?? '', d.id);
  for (const n of r.remember) try { addNote(db, today, n); } catch { /* memoria llena: el resumen ya lo lleva */ }
}
