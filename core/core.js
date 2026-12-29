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
import { exportData, importData, hasData } from './backup.js';
import { DEFAULT_MODEL } from './ai.js';

export function createCore({ db, ai, now = () => new Date(), onChange = () => {} }) {
  const today = () => todayOf(now());
  const write = (fn) => (...a) => { const out = db.tx(() => fn(...a)); onChange(); return out ?? { ok: true }; };
  const readAi = (fn) => async (...a) => fn(...a), dropEntry = (id) => { food.removeEntry(db, id); coach.dropTrace(db, 'comida', Number(id)); };
  if (db.tx(() => coach.purgeUndone(db))) onChange();
  const setFatigue = (date, level) => db.prepare('INSERT INTO fatigue (week_monday, level) VALUES (?, ?) ON CONFLICT(week_monday) DO UPDATE SET level = excluded.level').run(mondayOf(isoDate(date)), num(level, { min: 0, max: 3, int: true, name: 'Nivel', need: true }));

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
    settings: () => { const p = ctx.getPlan(db); return { startDate: p.start, targets: ctx.getTargets(db), stage: ctx.getStage(db), stages: STAGES, model: getSetting(db, 'model', DEFAULT_MODEL), lastBackup: getSetting(db, 'last_backup'), sound: getSetting(db, 'sound', '1') === '1', weighDays: water.weighDays(db), waterBase: Number(getSetting(db, 'water_base', 2000)) }; },
    model: () => getSetting(db, 'model', DEFAULT_MODEL),
    saveSettings: write((b) => {
      if (b.startDate !== undefined) { if (weekday(isoDate(b.startDate, 'fecha de inicio')) !== 1) throw new AppError('El plan tiene que empezar en lunes'); setSetting(db, 'start_date', b.startDate); }
      if (b.stage !== undefined && !Object.hasOwn(STAGES, b.stage)) throw new AppError('Etapa desconocida');
      if (b.targets) ctx.setKcal(db, today(), food.saveTargets(db, b.targets), 'Cambio a mano en Ajustes');
      if (b.stage) ctx.setStage(db, today(), b.stage);
      if (b.model !== undefined) { const m = text(b.model, 'Modelo', { max: 60 }); if (!/^claude-[a-z0-9.-]+$/.test(m)) throw new AppError('Ese nombre de modelo no es válido'); setSetting(db, 'model', m); }
      if (b.sound !== undefined) setSetting(db, 'sound', b.sound ? '1' : '0');
      if (b.weighDays !== undefined) water.saveWeighDays(db, b.weighDays);
      if (b.waterBase !== undefined) setSetting(db, 'water_base', num(b.waterBase, { min: 1000, max: 3500, int: true, name: 'Agua', need: true }));
    }),
    evidence: () => evidenceFor(ctx.getPlan(db), ctx.getTargets(db), ctx.bodyWeightOn(db, today())),

    // ---------- Hoy ----------
    day(date) {
      isoDate(date); const t = today(), plan = ctx.planFor(db, date);
      return { today: t, plan, log: well.getLog(db, date), activities: well.activitiesOn(db, date), feeling: well.feeling(db, date), fatigueLevel: ctx.fatigueLevel(db, date), cuts: ctx.getPlan(db).cuts,
        steps: well.weekSteps(db, date, ctx.getTargets(db).steps), season: season(plan.week), food: food.foodSummary(db, date), workout: gym.currentWorkout(db), setsDone: db.prepare('SELECT COUNT(*) n FROM sets WHERE date = ?').get(date).n,
        water: water.waterDay(db, date, now()), weigh: water.weighDay(db, date, now()), menu: menu.menuDay(db, date, now()), kcalProposal: date === t ? prog.kcalProposal(db, t) : null, reviewReady: date === t && prog.reviewReady(db, t), lastBackup: getSetting(db, 'last_backup'), hasData: hasData(db) };
    },
    saveLog: write((date, b) => well.saveLog(db, date, b)),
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

    // ---------- Menú y platos ----------
    // Mirar el menú puede elegir platos nuevos: si lo hace, se guarda
    menu: (date) => { const m = db.tx(() => menu.menuDay(db, date, now())); if (m.changed) onChange(); return m; },
    mealNow: (date) => menu.mealNow(db, isoDate(date), now()), mealBudget: (date, meal) => menu.mealBudget(db, date, meal, now()), otherDishes: (date, meal) => menu.otherDishes(db, isoDate(date), meal, now()),
    swapDish: write((date, meal, o = {}) => { menu.swapDish(db, date, meal, o, now()); }), skipMeal: write((date, meal, on) => { menu.skipMeal(db, date, meal, on); }), eatPlanned: write((date, meal, items) => menu.eatPlanned(db, date, meal, items, now())),
    dishes: () => menu.listDishes(db), saveDish: write((b) => menu.saveDish(db, b, today())), removeDish: write((id) => menu.removeDish(db, id)), likeDish: write((id, v) => menu.likeDish(db, id, v)), learned: () => menu.learned(db, today()),
    cook: readAi((b) => menu.cook(db, ai, b, now())),
    inventDishes: async (b) => { const list = await menu.inventDishes(db, ai, { date: today(), ...b }); db.tx(() => { for (const d of list) menu.saveDish(db, d, today()); }); onChange(); return { count: list.length }; },

    // ---------- Agua y pesadas ----------
    water: (date) => water.waterDay(db, isoDate(date), now()), addWater: write((b) => water.addWater(db, b, now())), removeWater: write((id) => { water.removeWater(db, id); coach.dropTrace(db, 'agua', Number(id)); }), measureSweat: write((b) => water.measureSweat(db, b)),
    calendar: (o) => toIcs(reminders({ ...o, schedule: ctx.getPlan(db).schedule, dayKeys: DAY_KEYS, weighDays: water.weighDays(db) }), today()),
    weigh: (date) => water.weighDay(db, isoDate(date), now()),

    // ---------- Progreso ----------
    progress: () => ({ today: today(), ...prog.progressView(db, today()) }),
    answerKcal: write((b) => prog.answerKcal(db, today(), b)),
    makeReview: async () => { const r = await prog.makeReview(db, ai, today()); onChange(); return r; },
    addMeasurement: write((b) => prog.addMeasurement(db, today(), b)), removeMeasurement: write((d) => prog.removeMeasurement(db, d)),

    // ---------- Entrenador ----------
    messages: (limit) => coach.listMessages(db, limit), clearChat: write(() => coach.clearMessages(db)), urgent: coach.urgentNotice,
    chat: async (message, onText, { place = null, onAct } = {}) => { const r = await coach.chat(db, ai, { message, today: today(), now: now(), onText, onAct, place, write: (fn) => { const out = db.tx(fn); onChange(); return out; } }); db.tx(() => r.save()); onChange(); },
    tellLocal: (message) => { const ok = db.tx(() => coach.tellLocal(db, { message, today: today(), now: now() })); if (ok) onChange(); return ok; },
    runAction: write((id, i) => coach.runAction(db, id, i, setFatigue)), undoAction: write((id, i) => coach.undoAction(db, id, i)),
    notes: () => well.listNotes(db), addNote: write((b) => well.addNote(db, today(), b)), removeNote: write((id) => { well.removeNote(db, id); coach.dropTrace(db, 'nota', Number(id)); }),

    // ---------- Copia ----------
    exportData: () => exportData(db, now()), backupDone: write(() => setSetting(db, 'last_backup', today())),
    importData: write((copy) => { const n = importData(db, copy); if (getSetting(db, 'plan')) readPlan(JSON.parse(getSetting(db, 'plan'))); return { count: n }; }),
  };
}
