// Copia de todos los datos en un archivo, y cómo recuperarla. No lleva el PIN ni la clave.
import { AppError, toBase64, fromBase64 } from './util.js';
import { SCHEMA, adapt } from './db.js';

export const TABLES = ['settings', 'daily_log', 'activities', 'workouts', 'fatigue', 'exercise_settings', 'goals', 'sets', 'foods', 'meal_entries', 'recipes', 'menu', 'dish_log', 'water', 'machines', 'exercise_machines', 'measurements', 'kcal_changes', 'reviews', 'notes', 'chats', 'messages'];

export function exportData(db, now = new Date()) {
  const data = {};
  for (const t of TABLES) data[t] = db.prepare(`SELECT * FROM ${t}`).all().map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Uint8Array ? { base64: toBase64(v) } : v])));
  return { app: 'entrenador', tipo: 'copia', version: SCHEMA, fecha: now.toISOString(), data };
}
export const hasData = (db) => ['daily_log', 'sets', 'meal_entries', 'foods'].some((t) => db.prepare(`SELECT 1 x FROM ${t} LIMIT 1`).get());

// Sustituye todo lo que hay. La pantalla pide confirmación antes si ya hay datos.
export function importData(db, copy) {
  if (copy?.app !== 'entrenador' || copy?.tipo !== 'copia' || typeof copy.data !== 'object') throw new AppError('Ese archivo no es una copia de esta app.');
  if (copy.version > SCHEMA) throw new AppError('La copia es de una versión más nueva. Cierra la app, vuelve a abrirla con internet y prueba otra vez.');
  let count = 0;
  for (const t of [...TABLES].reverse()) db.exec(`DELETE FROM ${t}`);
  for (const t of TABLES) {
    const columns = new Set(db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name));
    for (const row of copy.data[t] ?? []) {
      const keys = Object.keys(row).filter((k) => columns.has(k));
      db.prepare(`INSERT INTO ${t} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => (row[k]?.base64 !== undefined ? fromBase64(row[k].base64) : row[k])));
      count += 1;
    }
  }
  adapt(db, copy.version ?? 1); // una copia de antes puede no traer todo lo de ahora
  return count;
}
