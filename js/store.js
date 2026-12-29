// Lo que se guarda en el móvil (IndexedDB): la base de datos, el PIN y la clave de la IA.
// La clave va cifrada con una llave que solo se puede fabricar con el PIN.
const open = new Promise((ok, ko) => {
  const r = indexedDB.open('entrenador', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function kv(mode, fn) {
  const db = await open;
  return new Promise((ok, ko) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => ko(t.error); });
}
export const get = (k) => kv('readonly', (s) => s.get(k));
export const put = (k, v) => kv('readwrite', (s) => s.put(v, k));
export const del = (k) => kv('readwrite', (s) => s.delete(k));

// ---------- PIN y clave ----------
const enc = new TextEncoder(), dec = new TextDecoder(), ROUNDS = 600_000, KEEP = 12 * 3600_000; // se vuelve a pedir tras 12 h sin usarla
export const validPin = (p) => /^\d{4,8}$/.test(p);
async function derive(pin, salt) {
  const raw = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); // no se puede extraer
}
const seal = async (key, text) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)) }; };
const unseal = async (key, box) => dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data));

let lock = null; // la llave, solo mientras la app está abierta
export let apiKey = null;
export const hasPin = async () => Boolean(await get('pin'));

export async function createPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await derive(pin, salt), old = apiKey;
  await put('pin', { salt, check: await seal(key, 'entrenador') }); lock = key;
  if (old) await put('key', await seal(key, old)); else await del('key');
  await touch();
}
// Devuelve '' si ha entrado, o el motivo si no
export async function unlock(pin) {
  const tries = (await get('tries')) ?? { n: 0, until: 0 }, wait = tries.until - Date.now();
  if (wait > 0) return `Demasiados intentos. Espera ${wait > 60000 ? `${Math.ceil(wait / 60000)} min` : `${Math.ceil(wait / 1000)} s`}.`;
  const p = await get('pin'), key = await derive(pin, p.salt);
  try { await unseal(key, p.check); } catch {
    const n = tries.n + 1; await put('tries', { n, until: n >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 5)) * 1000 : 0 });
    return 'PIN incorrecto';
  }
  await del('tries'); await enter(key); return '';
}
async function enter(key) { lock = key; const box = await get('key'); apiKey = box ? await unseal(key, box) : null; await touch(); }
const touch = () => put('session', { key: lock, at: Date.now() });
export async function resume() { // ¿sigue abierta desde hace poco?
  const s = await get('session');
  if (!s?.key || Date.now() - s.at > KEEP) return false;
  try { await enter(s.key); return true; } catch { return false; }
}
export async function lockNow() { lock = null; apiKey = null; await del('session'); }
export async function saveApiKey(k) { apiKey = k; if (k) await put('key', await seal(lock, k)); else await del('key'); }
document.addEventListener('visibilitychange', () => { if (lock && document.visibilityState === 'hidden') touch(); });

// ---------- Base de datos ----------
export const loadDb = () => get('db');
export const loadPrevious = () => get('db_prev');
let pending = null, saving = Promise.resolve();
export function saveSoon(getBytes, onError) { // junta cambios seguidos; al cerrar la app se guarda ya
  pending = { getBytes, onError }; clearTimeout(saveSoon.t); saveSoon.t = setTimeout(flush, 120);
}
export function flush() {
  if (!pending) return saving;
  const { getBytes, onError } = pending; pending = null; clearTimeout(saveSoon.t);
  const bytes = getBytes(), day = new Date().toDateString();
  saving = saving.then(async () => {
    if (await get('db_day') !== day) { const old = await get('db'); if (old) await put('db_prev', old); await put('db_day', day); } // copia de seguridad diaria, por si acaso
    await put('db', bytes);
  }).catch(onError);
  return saving;
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
export const wipe = async () => { await kv('readwrite', (s) => s.clear()); };
