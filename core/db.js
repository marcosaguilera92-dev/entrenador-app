// Base de datos SQLite dentro del móvil. Este archivo la adapta a una forma cómoda de usar
// (prepare → get, all, run) y crea las tablas.

// SQL: el módulo sql.js ya iniciado. bytes: contenido guardado, o nada si es nueva.
export function openDb(SQL, bytes) {
  const raw = new SQL.Database(bytes);
  const args = (a) => {
    const [o] = a, named = a.length === 1 && o && typeof o === 'object' && !(o instanceof Uint8Array);
    const fix = (v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);
    return named ? Object.fromEntries(Object.entries(o).map(([k, v]) => [`:${k}`, fix(v)])) : a.map(fix);
  };
  // Con parámetros por nombre, SQLite rechaza los que la consulta no usa
  const used = (sql, p) => (Array.isArray(p) ? p : Object.fromEntries(Object.entries(p).filter(([k]) => new RegExp(`${k}\\b`).test(sql))));
  const ready = new Map(); // consultas ya preparadas: repetirlas así es mucho más rápido
  const db = {
    exec(sql) { raw.exec(sql); },
    prepare(sql) {
      const query = (a, one) => {
        let st = ready.get(sql); if (!st) ready.set(sql, st = raw.prepare(sql)); const rows = [];
        try { st.bind(used(sql, args(a))); const names = st.getColumnNames(); while (st.step()) { const v = st.get(), o = {}; for (let i = 0; i < names.length; i++) o[names[i]] = v[i]; rows.push(o); if (one) break; } } finally { st.reset(); }
        return rows;
      };
      return {
        get: (...a) => query(a, true)[0],
        all: (...a) => query(a, false),
        run(...a) { query(a, false); return { changes: raw.getRowsModified(), lastInsertRowid: raw.exec('SELECT last_insert_rowid()')[0].values[0][0] }; },
      };
    },
    tx(fn) {
      raw.exec('BEGIN');
      try { const out = fn(); raw.exec('COMMIT'); return out; } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
    bytes() { ready.clear(); const b = raw.export(); raw.exec('PRAGMA foreign_keys = ON'); return b; }, // al exportar, sql.js cierra las consultas
  };
  raw.exec('PRAGMA foreign_keys = ON');
  migrate(db);
  return db;
}

// Cada paso se aplica una sola vez y en orden. Para cambiar tablas se añade uno al final;
// los anteriores no se tocan: ya están aplicados en el móvil.
export const STEPS = [`
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE daily_log (
  date TEXT PRIMARY KEY, weight REAL, steps INTEGER,
  sleep_h REAL, energy INTEGER, soreness INTEGER,      -- sensaciones: energía y agujetas, de 1 a 5
  unwell INTEGER NOT NULL DEFAULT 0, light INTEGER NOT NULL DEFAULT 0, note TEXT  -- light: hoy entreno suave
);
CREATE TABLE activities (                              -- fútbol, boxeo, cinta… y cada sesión de gimnasio
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, kind TEXT NOT NULL,
  minutes INTEGER NOT NULL, rpe INTEGER, note TEXT, workout_id INTEGER
);
CREATE INDEX activities_by_date ON activities (date);
CREATE TABLE workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, day_key TEXT NOT NULL,
  started_at INTEGER NOT NULL, ended_at INTEGER, paused_ms INTEGER NOT NULL DEFAULT 0, paused_at INTEGER,
  swaps TEXT NOT NULL DEFAULT '{}'                     -- ejercicios cambiados solo ese día
);
CREATE TABLE fatigue (week_monday TEXT PRIMARY KEY, level INTEGER NOT NULL);
CREATE TABLE exercise_settings (
  exercise_id TEXT PRIMARY KEY,
  previous_max REAL, previous_reps INTEGER,            -- lo que movía antes
  current_max REAL,                                    -- lo que muevo ahora, si ya lo sé
  increment REAL, bar_weight REAL, rest_s INTEGER
);
CREATE TABLE goals (exercise_id TEXT PRIMARY KEY, weight REAL NOT NULL, reps INTEGER NOT NULL, due TEXT, created TEXT NOT NULL, start_e1rm REAL, achieved TEXT);
CREATE TABLE sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, exercise_id TEXT NOT NULL,
  weight REAL, reps INTEGER NOT NULL, rir INTEGER, at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX sets_by_exercise ON sets (exercise_id, date);
CREATE TABLE foods (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, brand TEXT, unit TEXT NOT NULL DEFAULT 'g',
  kcal REAL NOT NULL, protein REAL NOT NULL, carbs REAL, fat REAL, serving_g REAL, package_g REAL,
  estimated INTEGER NOT NULL DEFAULT 0, pantry INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0,
  outside INTEGER NOT NULL DEFAULT 0,                  -- de fuera de casa: un bar, un restaurante
  liked INTEGER NOT NULL DEFAULT 0                     -- -1 no me gusta, 1 me gusta
);
CREATE TABLE meal_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, meal TEXT NOT NULL, food_id INTEGER REFERENCES foods(id),
  name TEXT NOT NULL, grams REAL, unit TEXT NOT NULL DEFAULT 'g',
  kcal REAL NOT NULL, protein REAL NOT NULL, carbs REAL, fat REAL, estimated INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX meal_entries_by_date ON meal_entries (date);
CREATE INDEX meal_entries_by_food ON meal_entries (food_id);
CREATE TABLE recipes (                                 -- platos: los que propone la IA y los míos
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, minutes INTEGER, items TEXT NOT NULL, steps TEXT NOT NULL,
  extras TEXT NOT NULL DEFAULT '[]', meals TEXT NOT NULL DEFAULT '[]', liked INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL
);
CREATE TABLE menu (                                    -- qué plato toca en cada comida. pick: 'r12' o una costumbre
  date TEXT NOT NULL, meal TEXT NOT NULL, pick TEXT, skipped INTEGER NOT NULL DEFAULT 0, banned TEXT NOT NULL DEFAULT '[]', PRIMARY KEY (date, meal)
);
CREATE TABLE dish_log (id INTEGER PRIMARY KEY AUTOINCREMENT, dish TEXT NOT NULL, date TEXT NOT NULL, meal TEXT NOT NULL, what TEXT NOT NULL); -- comido o rechazado
CREATE TABLE water (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, at TEXT NOT NULL, ml INTEGER NOT NULL);
CREATE INDEX water_by_date ON water (date);
CREATE TABLE machines (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, maker TEXT, notes TEXT, look TEXT, model TEXT,
  stack_min REAL, stack_step REAL, stack_max REAL, photo BLOB
);
CREATE TABLE exercise_machines (exercise_id TEXT PRIMARY KEY, machine_id INTEGER NOT NULL REFERENCES machines(id));
CREATE TABLE measurements (date TEXT PRIMARY KEY, weight REAL NOT NULL, fat_kg REAL, fat_pct REAL, muscle_kg REAL);
CREATE TABLE kcal_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, previous INTEGER NOT NULL, kcal INTEGER NOT NULL, reason TEXT NOT NULL);
CREATE TABLE reviews (week_monday TEXT PRIMARY KEY, week INTEGER NOT NULL, source TEXT NOT NULL, alerts TEXT NOT NULL, body TEXT NOT NULL, facts TEXT NOT NULL);
CREATE TABLE notes (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, role TEXT NOT NULL, body TEXT NOT NULL, actions TEXT NOT NULL DEFAULT '[]', place TEXT);
`,
// 2: varios chats, y qué alimentos se guardaron solos al apuntar algo
`
CREATE TABLE chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL DEFAULT 'chat',  -- 'comida': el de la pantalla Comida
  title TEXT, titled INTEGER NOT NULL DEFAULT 0,         -- titled: el nombre lo he puesto yo
  at INTEGER NOT NULL DEFAULT 0,                         -- último mensaje
  cleared INTEGER NOT NULL DEFAULT 0,                    -- reiniciado hasta este mensaje: no se enseña, pero se recuerda
  summary TEXT, summary_to INTEGER NOT NULL DEFAULT 0    -- de qué se ha hablado, y hasta qué mensaje
);
ALTER TABLE messages ADD COLUMN chat_id INTEGER;
CREATE INDEX messages_by_chat ON messages (chat_id);
ALTER TABLE foods ADD COLUMN auto INTEGER NOT NULL DEFAULT 0; -- se guardó solo al apuntarlo: si borro lo que comí, se va
`];

// Pone al día los datos de una versión anterior: al actualizar la app y al recuperar una copia antigua.
// Se puede repetir sin que pase nada.
export function adapt(db, from) {
  if (from < 2) db.exec(`UPDATE foods SET auto = 1 WHERE outside = 1 OR (estimated = 1 AND pantry = 0 AND id IN (SELECT food_id FROM meal_entries));
    DELETE FROM foods WHERE outside = 1 AND liked = 0 AND id NOT IN (SELECT food_id FROM meal_entries WHERE food_id IS NOT NULL);`);
  db.exec(`INSERT INTO chats (kind, title, titled) SELECT 'comida', 'Comida', 1 WHERE NOT EXISTS (SELECT 1 FROM chats WHERE kind = 'comida');
    INSERT INTO chats (title, at) SELECT 'Primera conversación', MAX(at) FROM messages WHERE chat_id IS NULL AND COALESCE(place, '') <> 'comida' HAVING COUNT(*) > 0;
    UPDATE messages SET chat_id = (SELECT id FROM chats WHERE kind = 'comida') WHERE chat_id IS NULL AND place = 'comida';
    UPDATE messages SET chat_id = (SELECT MAX(id) FROM chats WHERE kind = 'chat') WHERE chat_id IS NULL;
    UPDATE chats SET at = COALESCE((SELECT MAX(at) FROM messages WHERE chat_id = chats.id), at);`);
}

export const SCHEMA = STEPS.length;
function migrate(db) {
  const v = db.prepare('PRAGMA user_version').get().user_version;
  if (v < STEPS.length) db.tx(() => { for (let i = v; i < STEPS.length; i++) db.exec(STEPS[i]); adapt(db, v); db.exec(`PRAGMA user_version = ${STEPS.length}`); });
}

export function getSetting(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}
export function setSetting(db, key, value) {
  if (value === null) db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  else db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}
