// Puerta única entre la pantalla y los datos. Cada cambio se hace entero o no se hace, y al
// terminar avisa (onChange) para que se guarde en el móvil.
import { getSetting, setSetting } from './db.js';
import { AppError, isoDate, num, text, oneOf, image } from './util.js';
import { readPlan } from './rules/plan.js';
import { today as todayOf, addDays, weekday, mondayOf } from './rules/dates.js';
import { weekInfo } from './rules/plan.js';
import { STAGES } from './rules/calories.js';
import { evidenceFor } from './rules/evidence.js';
import { toIcs, reminders } from './rules/calendar.js';
import { DAY_KEYS } from './rules/dates.js';
import * as ctx from './context.js';
import * as gym from './gym.js';
import * as food from './food.js';
import * as menu from './menu.js';
import * as water from './water.js';
import * as well from './wellness.js';
import * as prog from './progress.js';
import * as coach from './coach.js';
import * as chats from './chats.js';
import * as bal from './balance.js';
import { parseSteps } from './rules/steps.js';
import { exportData, importData, hasData } from './backup.js';
import { DEFAULT_MODEL } from './ai.js';

export function createCore({ db, ai, now = () => new Date(), onChange = () => {} }) {
  const today = () => todayOf(now());
  const write = (fn) => (...a) => { const out = db.tx(() => fn(...a)); onChange(); return out ?? { ok: true }; };
  const readAi = (fn) => async (...a) => fn(...a), dropEntry = (id) => { food.removeEntry(db, id); coach.dropTrace(db, 'comida', Number(id)); };
  if (db.tx(() => coach.purgeUndone(db))) onChange();
  const setFatigue = (date, level) => db.prepare('INSERT INTO fatigue (week_monday, level) VALUES (?, ?) ON CONFLICT(week_monday) DO UPDATE SET level = excluded.level').run(mondayOf(isoDate(date)), num(level, { min: 0, max: 3, int: true, name: 'Nivel', need: true }));

  // Resume lo que se ha quedado atrás en las conversaciones, para acordarse sin mandarlo todo cada vez
  let digesting = false; const failed = new Set();
  const digest = async (current = null) => {
    const d = !digesting && ai.ready && chats.toDigest(db, current, failed); if (!d) return false; digesting = true;
    try { const r = await ai.digest({ ...d, notes: well.listNotes(db).map((n) => n.body) }); db.tx(() => chats.saveDigest(db, d, r, today())); onChange(); return true; } catch (e) { failed.add(d.id); throw e; } finally { digesting = false; } // si falla, no se insiste hasta volver a abrir la app
  };

  // Tira de temporada: fase de cada semana (al menos 16, o 4 más que la actual)
  const season = (week) => { const plan = ctx.getPlan(db); return Array.from({ length: Math.max(16, week + 4) }, (_, i) => { const { rules, ...x } = weekInfo(plan, addDays(plan.start, i * 7)); return x; }); };

  return {
    today, now, ai,
    hasPlan: () => Boolean(getSetting(db, 'plan')), hasData: () => hasData(db),

    // ---------- Arranque y ajustes ----------
    // Carga un plan nuevo. Conserva todo lo apuntado; las mediciones del archivo se añaden si faltan.
    loadPlan: write((json) => {
      const plan = readPlan(json);
      setSetting(db, 'plan', JSON.stringify(json));
      for (const k of ['kcal_target', 'protein_min', 'protein_max', 'weight_goal', 'start_date']) setSetting(db, k, null);
      for (const m of plan.measurements) db.prepare('INSERT OR IGNORE INTO measurements (date, weight, fat_kg, fat_pct, muscle_kg) VALUES (?, ?, ?, ?, ?)').run(isoDate(m.fecha), m.peso, m.grasa_kg ?? null, m.grasa_pct ?? null, m.musculo_kg ?? null);
    }),
    // Cambios hechos en el móvil al horario o a la rutina
    plan: () => JSON.parse(getSetting(db, 'plan')),
    editPlan: write((json) => { readPlan(json); setSetting(db, 'plan', JSON.stringify(json)); }),
    settings: () => { const p = ctx.getPlan(db); return { startDate: p.start, targets: ctx.getTargets(db), stage: ctx.getStage(db), stages: STAGES, model: getSetting(db, 'model', DEFAULT_MODEL), lastBackup: getSetting(db, 'last_backup'), sound: getSetting(db, 'sound', '1') === '1', weighDays: water.weighDays(db), waterBase: Number(getSetting(db, 'water_base', 2000)), body: bal.bodyData(db), askRir: getSetting(db, 'ask_rir', '0') === '1', beltApart: getSetting(db, 'belt_apart', '0') === '1' }; },
    model: () => getSetting(db, 'model', DEFAULT_MODEL),
    saveSettings: write((b) => {
      if (b.startDate !== undefined) { if (weekday(isoDate(b.startDate, 'fecha de inicio')) !== 1) throw new AppError('El plan tiene que empezar en lunes'); setSetting(db, 'start_date', b.startDate); }
      if (b.stage !== undefined && !Object.hasOwn(STAGES, b.stage)) throw new AppError('Etapa desconocida');
      if (b.targets) ctx.setKcal(db, today(), food.saveTargets(db, b.targets), 'Cambio a mano en Ajustes');
      if (b.stage) ctx.setStage(db, today(), b.stage);
      if (b.model !== undefined) { const m = text(b.model, 'Modelo', { max: 60 }); if (!/^claude-[a-z0-9.-]+$/.test(m)) throw new AppError('Ese nombre de modelo no es válido'); setSetting(db, 'model', m); }
      if (b.sound !== undefined) setSetting(db, 'sound', b.sound ? '1' : '0');
      if (b.body !== undefined) bal.saveBody(db, b.body);
      if (b.beltApart !== undefined) setSetting(db, 'belt_apart', b.beltApart ? '1' : '0');
      if (b.askRir !== undefined) setSetting(db, 'ask_rir', b.askRir ? '1' : '0');
      if (b.weighDays !== undefined) water.saveWeighDays(db, b.weighDays);
      if (b.waterBase !== undefined) setSetting(db, 'water_base', num(b.waterBase, { min: 1000, max: 3500, int: true, name: 'Agua', need: true }));
    }),
    evidence: () => evidenceFor(ctx.getPlan(db), ctx.getTargets(db), ctx.bodyWeightOn(db, today())),

    // ---------- Hoy ----------
    day(date) {
      isoDate(date); const t = today(), plan = ctx.planFor(db, date), day = menu.menuDay(db, date, now());
      return { today: t, plan, log: well.getLog(db, date), activities: well.activitiesOn(db, date), feeling: well.feeling(db, date), fatigueLevel: ctx.fatigueLevel(db, date), cuts: ctx.getPlan(db).cuts,
        steps: well.stepsView(db, date, t, ctx.getTargets(db).steps), balance: bal.balanceView(db, date, now(), day), season: season(plan.week), food: food.foodSummary(db, date), workout: gym.currentWorkout(db), setsDone: db.prepare('SELECT COUNT(*) n FROM sets WHERE date = ?').get(date).n,
        water: water.waterDay(db, date, now()), weigh: water.weighDay(db, date, now()), menu: day, kcalProposal: date === t ? prog.kcalProposal(db, t) : null, reviewReady: date === t && prog.reviewReady(db, t), lastBackup: getSetting(db, 'last_backup'), hasData: hasData(db) };
    },
    // La semana de una fecha, con el deporte de cada día y si está hecho
    week(date) {
      const monday = mondayOf(isoDate(date)), t = today(); return Array.from({ length: 7 }, (_, i) => {
        const d = addDays(monday, i), p = ctx.planFor(db, d), done = new Set(well.activitiesOn(db, d).map((a) => a.kind)), kinds = p.items.filter((x) => !x.removed && ['gimnasio', 'boxeo', 'futbol', 'partido'].includes(x.type)).map((x) => ({ type: x.type, label: x.type === 'gimnasio' && p.gym ? p.gym.title : x.label, done: done.has(x.type) }));
        return { date: d, name: p.dayName, today: d === t, kinds }; });
    },
    saveLog: write((date, b) => well.saveLog(db, date, b)),
    // Pasos: leer lo copiado de Salud no guarda nada; se enseña y se confirma
    steps: (date) => well.stepsView(db, isoDate(date), today(), ctx.getTargets(db).steps), readSteps: (t) => parseSteps(t, today()), saveSteps: write((l) => well.saveSteps(db, l)), saveStepsAverage: write((n) => well.saveStepsAverage(db, today(), n)),
    balance: (date) => bal.balanceView(db, isoDate(date), now()), activityKcal: (date, a) => bal.activityKcal(db, isoDate(date), a),
    setFatigue: write(setFatigue),
    addActivity: write((b) => well.addActivity(db, b)), removeActivity: write((id) => { well.removeActivity(db, id); coach.dropTrace(db, 'actividad', Number(id)); }),

    // ---------- Gimnasio ----------
    gym: (date, day) => gym.gymView(db, isoDate(date), day ? oneOf(day, Object.keys(ctx.getPlan(db).routine), 'Rutina') : null),
    catalog: () => gym.catalog(db), history: (id) => gym.history(db, id), exerciseSettings: (id) => gym.exerciseSettings(db, id),
    addSet: write((b) => gym.addSet(db, b, now().getTime())), removeSet: write((id) => { db.prepare('DELETE FROM sets WHERE id = ?').run(Number(id)); }),
    saveExercise: write((id, b) => gym.saveExerciseSettings(db, id, b)),
    saveGoal: write((id, b) => gym.saveGoal(db, id, b, today())), removeGoal: write((id) => { db.prepare('DELETE FROM goals WHERE exercise_id = ?').run(id); }),
    startWorkout: write((b) => gym.startWorkout(db, b, now().getTime())), swapExercise: write((from, to) => gym.swapExercise(db, from, to)), pauseWorkout: write((on) => gym.pauseWorkout(db, on, now().getTime())), finishWorkout: write((b) => gym.finishWorkout(db, b, now().getTime())),
    identifyMachine: readAi((photo) => ai.identifyMachine(image(photo), gym.catalog(db))),
    saveMachine: write((b) => gym.saveMachine(db, b)), unlinkMachine: write((id) => gym.unlinkMachine(db, id)), machinePhoto: (id) => gym.machinePhoto(db, id),
    machineNotes: write((id, notes) => { db.prepare('UPDATE machines SET notes = ? WHERE id = ?').run(text(notes, 'Tus ajustes', { optional: true, max: 200 }), Number(id)); }),

    // ---------- Comida ----------
    foodDay: (date) => ({ today: today(), ...food.foodDay(db, isoDate(date)) }), foods: () => food.listFoods(db),
    createFood: write((b) => food.createFood(db, b)), updateFood: write((id, b) => food.updateFood(db, id, b)), removeFood: write((id) => food.removeFood(db, id)), setPantry: write((id, on) => food.setPantry(db, id, on)),
    addEntries: write((b) => food.addEntries(db, b)), resizeEntry: write((id, b) => food.resizeEntry(db, id, b)), removeEntry: write(dropEntry), clearMeal: write((date, meal) => { for (const e of food.foodDay(db, isoDate(date)).meals.find((m) => m.key === meal)?.entries ?? []) dropEntry(e.id); }),
    readLabel: readAi((photo) => food.readLabel(ai, image(photo))), readDish: readAi((photo) => food.readDish(db, ai, image(photo))), parseText: readAi((t) => food.parseText(db, ai, t)), likeFood: write((id, v) => food.likeFood(db, id, v)),
    leftovers: () => food.leftovers(db), clearLeftovers: write(() => { for (const f of food.leftovers(db)) food.forgetFood(db, f.id); }),

    // ---------- Menú y platos ----------
    // Mirar el menú puede elegir platos nuevos: si lo hace, se guarda
    menu: (date) => { const m = db.tx(() => menu.menuDay(db, date, now())); if (m.changed) onChange(); return m; },
    mealNow: (date) => menu.mealNow(db, isoDate(date), now()), mealBudget: (date, meal) => menu.mealBudget(db, date, meal, now()), otherDishes: (date, meal) => menu.otherDishes(db, isoDate(date), meal, now()),
    swapDish: write((date, meal, o = {}) => { menu.swapDish(db, date, meal, o, now()); }), skipMeal: write((date, meal, on) => { menu.skipMeal(db, date, meal, on); }), eatPlanned: write((date, meal, items) => menu.eatPlanned(db, date, meal, items, now())),
    dishes: () => menu.listDishes(db), saveDish: write((b) => menu.saveDish(db, b, today())), removeDish: write((id) => menu.removeDish(db, id)), likeDish: write((id, v) => menu.likeDish(db, id, v)), learned: () => menu.learned(db, today()),
    cook: readAi((b) => menu.cook(db, ai, b, now())),
    inventDishes: async (b) => { const list = await menu.inventDishes(db, ai, { date: today(), ...b }); db.tx(() => { for (const d of list) menu.saveDish(db, d, today()); }); onChange(); return { count: list.length }; },

    // ---------- Agua y pesadas ----------
    water: (date) => water.waterDay(db, isoDate(date), now()), waterWeek: (date) => water.waterWeek(db, isoDate(date)), addWater: write((b) => water.addWater(db, b, now())), removeWater: write((id) => { water.removeWater(db, id); coach.dropTrace(db, 'agua', Number(id)); }), measureSweat: write((b) => water.measureSweat(db, b)),
    calendar: (o) => toIcs(reminders({ ...o, schedule: ctx.getPlan(db).schedule, dayKeys: DAY_KEYS, weighDays: water.weighDays(db) }), today()),
    weigh: (date) => water.weighDay(db, isoDate(date), now()),

    // ---------- Progreso ----------
    progress: () => ({ today: today(), ...prog.progressView(db, today()) }),
    answerKcal: write((b) => prog.answerKcal(db, today(), b)),
    makeReview: async () => { const r = await prog.makeReview(db, ai, today()); onChange(); return r; },
    addMeasurement: write((b) => prog.addMeasurement(db, today(), b)), removeMeasurement: write((d) => prog.removeMeasurement(db, d)),

    // ---------- Entrenador ----------
    // messages({ chat, limit }): sin chat, los de todas las conversaciones
    messages: (o = {}) => chats.messagesOf(db, typeof o === 'number' ? { limit: o } : o), urgent: coach.urgentNotice,
    chats: () => chats.listChats(db), chatInfo: (id) => chats.getChat(db, id), foodChat: () => chats.foodChat(db), searchChats: (q) => chats.searchChats(db, q, 30),
    renameChat: write((id, t) => chats.renameChat(db, id, t)), restartChat: write((id) => chats.restartChat(db, id)), removeChat: write((id) => chats.removeChat(db, id)), clearChats: write(() => chats.removeAll(db)),
    // Devuelve en qué conversación se ha guardado (chat: null empieza una nueva)
    chat: async (message, onText, { place = null, chat = null, onAct } = {}) => { const r = await coach.chat(db, ai, { message, today: today(), now: now(), onText, onAct, place, chat, write: (fn) => { const out = db.tx(fn); onChange(); return out; } }), id = db.tx(() => r.save()); onChange(); digest(id).catch(() => {}); return id; },
    digest,
    tellLocal: (message) => { const ok = db.tx(() => coach.tellLocal(db, { message, today: today(), now: now() })); if (ok) onChange(); return ok; },
    runAction: write((id, i) => coach.runAction(db, id, i, setFatigue)), undoAction: write((id, i) => coach.undoAction(db, id, i)),
    notes: () => well.listNotes(db), addNote: write((b) => well.addNote(db, today(), b)), removeNote: write((id) => { well.removeNote(db, id); coach.dropTrace(db, 'nota', Number(id)); }),

    // ---------- Copia ----------
    exportData: () => exportData(db, now()), backupDone: write(() => setSetting(db, 'last_backup', today())),
    importData: write((copy) => { const n = importData(db, copy); if (getSetting(db, 'plan')) readPlan(JSON.parse(getSetting(db, 'plan'))); return { count: n }; }),
  };
}
