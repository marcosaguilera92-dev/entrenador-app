// El entrenador: reúne todo lo que se sabe hoy y conversa. Lo que me cuentan se apunta al momento
// y se puede deshacer; lo que cambia el entreno se queda en un botón para confirmarlo.
import { AppError, text, round, kc } from './util.js';
import { EXERCISES } from './rules/exercises.js';
import { principlesFor } from './rules/evidence.js';
import { healthAlerts } from './rules/review.js';
import { addDays, mondayOf, DAY_KEYS } from './rules/dates.js';
import { MEALS, THE_MEAL, macroKcal } from './rules/nutrition.js';
import { sameFood, parseMeal, parseWater, stripTalk } from './rules/foodtext.js';
import { litres } from './rules/water.js';
import { amount } from './rules/menu.js';
import { KINDS } from './rules/load.js';
import { getPlan, getTargets, getStage, planFor, bodyWeightOn, fatigueLevel, isLight } from './context.js';
import { gymView, strength, history, saveGoal, saveExerciseSettings, machineOf, catalog } from './gym.js';
import { foodDay, listFoods, createFood, forgetFood, addEntries, setPantry, likeFood, removeEntry } from './food.js';
import { menuDay, mealNow, listDishes, swapDish, undoSwap, skipMeal, saveDish, likeDish, learned } from './menu.js';
import { waterDay, addWater, removeWater, weighDay, measureSweat } from './water.js';
import { cleanDish, cleanFoods } from './ai.js';
import { weekFacts, decide } from './progress.js';
import { getLog, saveLog, activitiesOn, addActivity, removeActivity, feeling, listNotes, addNote, removeNote, stepsView } from './wellness.js';
import { balanceText } from './balance.js';
import { WINDOW, foodChat, messagesOf, chatMemory, searchChats, record, dropEmpty } from './chats.js';

const kg = (load, w) => (w == null ? null : load === 'corporal' ? (w === 0 ? 'sin lastre' : w > 0 ? `+${w} kg de lastre` : `${-w} kg de ayuda`) : `${w} kg${load === 'mancuernas' ? ' cada una' : ''}`);
const setsText = (load, sets) => sets.map((s) => `${kg(load, s.weight) ?? ''} x${s.reps}${s.rir == null ? '' : ` RIR ${s.rir}`}`.trim()).join('; ');

// El menú de un día en pocas palabras, para la IA. Los números son los de la app.
export function menuText(db, date, now) {
  const m = menuDay(db, date, now), f = foodDay(db, date), of = (k) => f.meals.find((x) => x.key === k), k = (t) => ({ kcal: Math.round(t.kcal), proteina_g: Math.round(t.protein) });
  return { fecha: date, llevo: k(m.eaten), me_quedan: { kcal: Math.max(0, m.left.kcal), proteina_g: m.left.protein }, ...(m.left.kcal < 0 ? { me_he_pasado_kcal: -m.left.kcal } : {}), asi_acabaria_el_dia: k(m.forecast), comidas: m.slots.map((s) => ({ momento: s.key, hora: s.time, estado: s.state,
    ...(s.state === 'hecho' ? { comido: of(s.key).entries.map((e) => `${e.name}${e.grams ? ` ${round(e.grams)} ${e.unit}` : ''}${e.estimated ? ' (estimado)' : ''}`).join(', '), ...k(of(s.key).total) }
      : s.dish ? { plato: s.dish.name, clave: s.dish.key, lleva: s.dish.items.map(amount).join(', '), ...k(s.dish.total) } : s.budget ? { plato: null, hueco_kcal: s.budget.kcal, hueco_proteina_g: s.budget.protein } : {}) })) };
}
const foodLine = (f) => `${f.id}: ${f.name}${f.brand ? `, ${f.brand}` : ''}${f.serving_g ? ` (ración ${round(f.serving_g)} ${f.unit})` : f.usual_g ? ` (suele ponerse ${f.usual_g} ${f.unit})` : ''}`;

// Foto de la situación actual. Es lo único del usuario que viaja a la IA, junto con el chat.
// food: hablamos de comida; no hace falta mandar los pesos ni la rutina
// chat: en qué conversación estamos, para no repetirle lo que ya va en ella
export function coachData(db, today, now, { food = false, chat = null } = {}) {
  const foods = listFoods(db), w = waterDay(db, today, now), z = weighDay(db, today, now), plan = getPlan(db), p = planFor(db, today), t = getTargets(db), g = gymView(db, today), monday = mondayOf(today), d = decide(db, today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7)), facts = weekFacts(db, monday, today), st = stepsView(db, today, today, t.steps);
  const item = (i) => `${i.start ?? ''}${i.end ? `-${i.end}` : ''} ${i.label}${i.removed ? ` (quitado: ${i.reason})` : ''}`.trim();
  const all = {
    ahora: `${p.dayName} ${today}, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    perfil: plan.profile, plan: { semana: p.week, fase: p.phaseName, descarga: p.deload, etapa: getStage(db), objetivos: { kcal: t.kcal, proteina_g: `${t.proteinMin}-${t.proteinMax}`, peso_kg: t.weightGoal, pasos_media: t.steps } },
    horario_hoy: p.items.map(item), avisos_hoy: p.notes,
    horario_semana: Object.fromEntries(DAY_KEYS.map((k) => [k, (plan.schedule[k] ?? []).filter((i) => !['comida', 'cena', 'merienda', 'dormir'].includes(i.type)).map(item)])),
    gimnasio_hoy: g.exercises.length ? { titulo: g.title, modo_suave: isLight(db, today), ejercicios: g.exercises.map((e) => ({ id: e.id, nombre: e.name, objetivo: `${e.sets} series de ${e.target.reps[0]} con ${kg(e.load, e.target.weight) ?? 'peso corporal'}, RIR ${e.rirMin}-${e.rirMax}`, por_que: e.target.reason, hecho_hoy: setsText(e.load, e.todaySets) || null, ultima_vez: e.last ? `${e.last.date}: ${setsText(e.load, e.last.sets)}` : null })) } : 'Hoy no hay gimnasio',
    rutina_semana: Object.fromEntries(Object.entries(plan.routine).map(([k, r]) => [k, `${r.title}: ${r.exercises.map((x) => EXERCISES[x.id].name).join(', ')}`])),
    fuerza: food ? null : strength(db).filter((s) => s.last || s.previousMax != null || s.goal).map((s) => ({ ejercicio: s.id, antes_kg: s.previousMax, ultimo: s.last ? `${s.last.date}: ${kg(s.load, s.last.top) ?? ''} x${s.last.reps}`.trim() : null, sesiones: s.sessions, objetivo: s.goal ? `${kg(s.load, s.goal.weight)} x${s.goal.reps}${s.goal.due ? ` para ${s.goal.due}` : ''} (${s.goal.percent} %)` : null })),
    sensaciones_hoy: (({ sleep_h, energy, soreness, unwell, note }) => ({ sueno_h: sleep_h ?? null, energia_1a5: energy ?? null, agujetas_1a5: soreness ?? null, dolor_o_agotamiento: Boolean(unwell), nota: note ?? null }))(getLog(db, today)),
    valoracion_de_la_app: feeling(db, today), semana_cargada_nivel: fatigueLevel(db, today),
    ultimos_dias: days.map((x) => { const l = getLog(db, x), a = activitiesOn(db, x); return l.weight || l.energy || l.sleep_h || l.note || a.length ? { fecha: x, peso: l.weight, sueno_h: l.sleep_h, energia: l.energy, agujetas: l.soreness, nota: l.note, actividades: a.map((y) => `${y.name} ${y.minutes} min${y.rpe ? `, esfuerzo ${y.rpe}` : ''}`) } : null; }).filter(Boolean),
    actividades_hoy: activitiesOn(db, today).map((y) => `${y.name} ${y.minutes} min${y.rpe ? `, esfuerzo ${y.rpe}` : ''}`),
    semana_en_curso: { peso: facts.peso, comida: facts.comida, deporte: facts.deporte }, pasos: { hoy: st.day, media_7_dias: st.week.average, media_28_dias: st.month.average, objetivo_de_media: st.goal }, balance: balanceText(db, today, now), calorias: d.text,
    menu_hoy: menuText(db, today, now), comido_estos_dias: days.slice(-3).map((x) => { const e = foodDay(db, x); return e.count ? `${x}, ${Math.round(e.total.kcal)} kcal: ${e.meals.filter((m) => m.entries.length).map((m) => `${m.key}, ${m.entries.map((y) => y.name.toLowerCase()).join(' y ')}`).join('; ')}` : null; }).filter(Boolean), en_casa: foods.filter((x) => x.pantry).slice(0, 90).map(foodLine), otros_alimentos: foods.filter((x) => !x.pantry).slice(0, 40).map((x) => `${foodLine(x)}${x.outside ? ', de fuera' : ''}, ${round(x.kcal)} kcal por 100`),
    platos_disponibles: listDishes(db, foods).filter((d) => d.liked >= 0 && d.items.every((i) => i.home) && d.complete).slice(0, 30).map((d) => `${d.key}: ${d.name} (${d.meals.join(', ')})`),
    agua: { objetivo_ml: w.goal, llevo_ml: w.drunk, que_hacer_ahora: w.advice?.text ?? null }, pesada: { toca_hoy: z.today && z.weight == null, toca_manana: z.tomorrow, siguiente: z.next, peso_de_hoy: z.weight, comentario: z.note }, lo_aprendido: learned(db, today), memoria: listNotes(db).map((n) => `${n.date}: ${n.body}`), conversaciones: chatMemory(db, chat, food ? 3 : 8), peso_actual_kg: bodyWeightOn(db, today), avisos_salud: healthAlerts(facts),
  };
  if (food) { for (const k of ['fuerza', 'rutina_semana', 'horario_semana', 'ultimos_dias', 'semana_cargada_nivel']) delete all[k]; all.gimnasio_hoy = g.exercises.length ? g.title : 'Hoy no hay gimnasio'; }
  return all;
}

// Señales de urgencia en lo que escribe: el aviso sale siempre, conteste lo que conteste la IA
const URGENT = /dolor (en|de) (el )?pecho|me (he )?desmay|p[eé]rdida de conocimiento|no puedo respirar|me ahogo|me falta (el )?aire|opresi[oó]n (en|de) (el )?pecho/i;
export const urgentNotice = (s) => (URGENT.test(s) ? 'Lo que cuentas puede ser urgente. Para ahora mismo y llama al 112.' : null);

// ---------- Lo que se hace al momento ----------
// Cada una devuelve lo que se le contesta a la IA (out), lo que ve el usuario (label) y cómo deshacerlo
// "Cena: costillas, cerveza, unas 1.670 kcal"
function mealLabel(db, u) {
  const rows = foodDay(db, u.date).meals.find((m) => m.key === u.meal).entries.filter((e) => u.ids.includes(e.id)), kcal = rows.reduce((a, e) => a + e.kcal, 0), rough = rows.some((e) => e.estimated);
  return `${MEALS[u.meal]}${u.ayer ? ' de ayer' : ''}: ${rows.map((e) => e.name.toLowerCase()).join(', ')}, ${rough ? 'unas ' : ''}${kc(rough ? Math.round(kcal / 10) * 10 : Math.round(kcal))} kcal`;
}
const NOW = {
  apuntar_comida(db, i, { today, now }) {
    const foods = listFoods(db), date = i.ayer ? addDays(today, -1) : today, items = (i.alimentos ?? []).map((a) => {
      const own = foods.find((f) => f.id === a.id) ?? sameFood(a.nombre, foods); if (own) return { food_id: own.id, grams: a.gramos };
      if (a.id != null) throw new AppError(`El id ${a.id} no es de ninguno de sus alimentos. Usa uno de la lista, o id null y estímalo.`);
      const [ok] = cleanFoods({ alimentos: [a] }); if (!ok) throw new AppError(`Los números de ${a.nombre} no son posibles. Revísalos y vuelve a apuntarlo.`);
      if (macroKcal(ok.per100) > ok.per100.kcal * 1.35 + 25) throw new AppError(`Las kcal de ${a.nombre} no cuadran con sus macros: por 4/4/9 saldrían unas ${Math.round(macroKcal(ok.per100))} por 100 g. Corrígelo.`);
      return { ...ok, remember: true, outside: a.de_fuera === true }; // se guarda, y la próxima vez ya se sabe
    });
    const { ids } = addEntries(db, { date, meal: i.momento, items }), rows = foodDay(db, date).meals.find((m) => m.key === i.momento).entries.filter((e) => ids.includes(e.id)), known = new Set(foods.map((f) => f.id));
    const undo = { kind: 'comida', ids, date, meal: i.momento, ayer: Boolean(i.ayer), made: rows.map((e) => e.food_id).filter((id) => id && !known.has(id)) };
    return { label: mealLabel(db, undo), undo, out: { apuntado: rows.map((e) => ({ nombre: e.name, gramos: e.grams, kcal: Math.round(e.kcal), proteina_g: Math.round(e.protein) })), menu: menuText(db, date, now) } };
  },
  cambiar_plato(db, i, { today, now }) {
    const date = i.dia === 'manana' ? addDays(today, 1) : today, { before, log, liked } = swapDish(db, date, i.momento, { reason: i.motivo, pick: i.plato || null }, now), menu = menuText(db, date, now);
    return { label: `${MEALS[i.momento]}${i.dia === 'manana' ? ' de mañana' : ''}: ahora toca ${menu.comidas.find((m) => m.momento === i.momento).plato?.toLowerCase() ?? 'otra cosa'}`, undo: { kind: 'menu', row: before, log, liked }, out: menu };
  },
  poner_plato(db, i, { today, now }) {
    const home = new Set(listFoods(db).filter((f) => f.pantry).map((f) => f.id)), d = cleanDish({ ...i, momentos: [i.momento] }, [i.momento]), date = i.dia === 'manana' ? addDays(today, 1) : today;
    if (!d.items.length || d.items.some((x) => !home.has(x.food_id))) throw new AppError('Algún ingrediente no está en "en_casa". Usa solo sus id.');
    const { id, made } = saveDish(db, d, today), { before } = swapDish(db, date, i.momento, { pick: `r${id}` }, now);
    return { label: `${MEALS[i.momento]}${i.dia === 'manana' ? ' de mañana' : ''}: ahora toca ${d.name.toLowerCase()}`, undo: { kind: 'menu', row: before, dish: made ? id : null }, out: menuText(db, date, now) };
  },
  saltar_comida(db, i, { today, now }) { const date = i.dia === 'manana' ? addDays(today, 1) : today, { before } = skipMeal(db, date, i.momento, i.saltar); return { label: i.saltar ? `${i.dia === 'manana' ? 'Mañana' : 'Hoy'}, sin ${THE_MEAL[i.momento].split(' ')[1]}` : `${MEALS[i.momento]}: otra vez en el menú`, undo: { kind: 'menu', row: before }, out: menuText(db, date, now) }; },
  guardar_alimentos(db, i, { today, now }) {
    const foods = listFoods(db), made = [], back = [], names = []; if (!i.alimentos?.length) throw new AppError('No hay nada que guardar.');
    for (const a of i.alimentos) {
      const own = sameFood(a.nombre, foods.filter((f) => !f.outside)); if (own) { back.push([own.id, own.pantry]); setPantry(db, own.id, true); names.push(own.name); continue; }
      const [ok] = cleanFoods({ alimentos: [{ ...a, gramos: 100 }] }); if (!ok || macroKcal(ok.per100) > ok.per100.kcal * 1.35 + 25) throw new AppError(`Los números de ${a.nombre} no cuadran. Revísalos.`);
      made.push(createFood(db, { ...ok.per100, name: ok.name, unit: a.unidad, serving_g: a.pieza_g > 0 && a.pieza_g < 3000 ? a.pieza_g : null, estimated: true, pantry: true }).id); names.push(ok.name);
    }
    return { label: `En tu cocina: ${names.map((n) => n.toLowerCase()).join(', ')}`, undo: { kind: 'cocina', made, back }, out: { guardado: names, menu: menuText(db, today, now) } };
  },
  despensa(db, i, { today, now }) {
    const foods = new Map(listFoods(db).map((f) => [f.id, f])), pick = (l) => [...new Set(l ?? [])].map((id) => foods.get(id)).filter((f) => f && !f.outside), yes = pick(i.hay), no = pick(i.no_hay); if (!yes.length && !no.length) throw new AppError('Esos id no son de sus alimentos.');
    for (const f of yes) setPantry(db, f.id, true); for (const f of no) setPantry(db, f.id, false); const names = (l) => l.map((f) => f.name.toLowerCase()).join(', ');
    return { label: [no.length && `Ya no hay ${names(no)}`, yes.length && `En casa: ${names(yes)}`].filter(Boolean).join('. '), undo: { kind: 'despensa', rows: [...yes, ...no].map((f) => [f.id, f.pantry]) }, out: menuText(db, today, now) };
  },
  gusto(db, i, { today, now }) {
    const food = i.tipo === 'alimento', all = food ? listFoods(db) : listDishes(db), x = all.find((o) => String(food ? o.id : o.key) === String(i.clave) || o.name.toLowerCase() === String(i.clave).toLowerCase()); if (!x) throw new AppError('No encuentro eso entre sus alimentos ni sus platos.');
    (food ? likeFood : likeDish)(db, x.id, i.gusta ? 1 : -1); return { label: `${i.gusta ? 'Te gusta' : 'No te gusta'}: ${x.name.toLowerCase()}`, undo: { kind: 'gusto', food, id: x.id, liked: x.liked }, out: menuText(db, today, now) };
  },
  apuntar_agua(db, i, { today, now }) { const { id } = addWater(db, { date: today, ml: i.ml, at: i.hora }, now), w = waterDay(db, today, now); return { label: `Agua: ${litres(i.ml)}`, undo: { kind: 'agua', id }, out: { llevo_ml: w.drunk, objetivo_ml: w.goal, que_hacer_ahora: w.advice.text, pesada_manana: weighDay(db, today, now).tomorrow } }; },
  medir_sudor(db, i) { const r = measureSweat(db, { kind: i.deporte, before: i.antes_kg, after: i.despues_kg, drunk: i.bebido_ml, minutes: i.minutos }); return { label: `Sudas unos ${litres(r.rate)} por hora en ${(KINDS[i.deporte] ?? 'ese deporte').toLowerCase()}`, out: r }; },
  anotar_peso(db, i, { today, now }) {
    const prev = getLog(db, today).weight ?? null, last = bodyWeightOn(db, today), kilos = round(i.kg, 1); if (last && Math.abs(kilos - last) > 5) throw new AppError(`Se aleja mucho de su último peso (${last} kg). Pregúntale si es correcto antes de apuntarlo.`);
    saveLog(db, today, { weight: kilos }); return { label: `Peso: ${String(kilos).replace('.', ',')} kg`, undo: { kind: 'registro', date: today, prev: { weight: prev } }, out: { apuntado_kg: kilos, comentario: weighDay(db, today, now).note } };
  },
  anotar_sensaciones(db, i, { today }) {
    const l = getLog(db, today), b = {}; if (i.sueno_h != null) b.sleep_h = i.sueno_h; if (i.energia_1a5 != null) b.energy = i.energia_1a5; if (i.agujetas_1a5 != null) b.soreness = i.agujetas_1a5; if (i.dolor) b.unwell = true; if (i.nota) b.note = [l.note, i.nota].filter(Boolean).join('. ').slice(0, 500);
    const what = [i.sueno_h != null && `sueño ${i.sueno_h} h`, i.energia_1a5 != null && `energía ${i.energia_1a5} de 5`, i.agujetas_1a5 != null && `agujetas ${i.agujetas_1a5} de 5`, i.dolor && 'dolor o agotamiento'].filter(Boolean); if (!Object.keys(b).length) throw new AppError('No hay nada que apuntar.');
    saveLog(db, today, b); return { label: what.length ? `Cómo estás: ${what.join(', ')}` : 'Nota de hoy guardada', undo: { kind: 'registro', date: today, prev: Object.fromEntries(Object.keys(b).map((k) => [k, l[k] ?? null])) }, out: { apuntado: true, valoracion_de_la_app: feeling(db, today) } };
  },
  anotar_actividad(db, i, { today, now }) { const date = i.dia === 'ayer' ? addDays(today, -1) : today, { id } = addActivity(db, { date, kind: i.tipo, minutes: i.minutos, rpe: i.esfuerzo_1a10 }); return { label: `${KINDS[i.tipo]}${i.dia === 'ayer' ? ' de ayer' : ''}: ${i.minutos} min${i.esfuerzo_1a10 ? `, esfuerzo ${i.esfuerzo_1a10}` : ''}`, undo: { kind: 'actividad', id }, out: { apuntado: true, balance: balanceText(db, date, now) } }; },
  apuntar_pasos(db, i, { today }) { const date = i.dia === 'ayer' ? addDays(today, -1) : today, prev = getLog(db, date).steps ?? null; saveLog(db, date, { steps: i.pasos }); const s = stepsView(db, today, today, getTargets(db).steps); return { label: `Pasos${i.dia === 'ayer' ? ' de ayer' : ''}: ${kc(i.pasos)}`, undo: { kind: 'registro', date, prev: { steps: prev } }, out: { apuntado: true, media_7_dias: s.week.average, objetivo_de_media: s.goal } }; },
  recordar(db, i, { today }) { const r = addNote(db, today, { kind: i.tipo, body: i.texto }); return { label: r.old ? null : `Lo recordaré: ${i.texto}`, undo: { kind: 'nota', id: r.id }, out: 'Guardado en la memoria.' }; },
  buscar_en_chats(db, i) { const l = searchChats(db, i.texto); return { out: l.length ? l.map(({ id, ...m }) => m) : 'No aparece en ninguna conversación.' }; },
  ver_ejercicio(db, i) { const h = history(db, i.ejercicio), m = machineOf(db, i.ejercicio); return { out: { ejercicio: h.name, movia_antes_kg: h.settings.previousMax, mejor: h.best, objetivo: h.goal, maquina: m ? [m.name, m.notes, m.look].filter(Boolean).join('. ') : null, sesiones: h.sessions.slice(-15).map((x) => ({ fecha: x.date, series: setsText(h.load, x.sets), fuerza_estimada_kg: x.e1rm })) } }; },
};
const UNDO = {
  comida: (db, u) => { for (const id of u.ids) try { removeEntry(db, id); } catch { /* ya lo había quitado */ } for (const id of u.made ?? []) forgetFood(db, id); }, menu: undoSwap, agua: (db, u) => removeWater(db, u.id), actividad: (db, u) => removeActivity(db, u.id), nota: (db, u) => removeNote(db, u.id),
  despensa: (db, u) => { for (const [id, on] of u.rows) setPantry(db, id, on); }, cocina: (db, u) => { for (const id of u.made) forgetFood(db, id); for (const [id, on] of u.back) setPantry(db, id, on); }, gusto: (db, u) => (u.food ? likeFood : likeDish)(db, u.id, u.liked), registro: (db, u) => saveLog(db, u.date, u.prev),
};

// chat: en qué conversación; sin él, empieza una nueva. write: guarda un cambio entero (o nada). onAct:
// avisa a la pantalla de que algo ha cambiado
export async function chat(db, ai, { message, today, now, onText, onAct = () => {}, place = null, chat: own = null, write }) {
  const body = text(message, 'Mensaje', { max: 2000 }), plan = getPlan(db), done = [], urgent = urgentNotice(body);
  const id = place === 'comida' ? foodChat(db) : own, past = id ? messagesOf(db, { chat: id, limit: WINDOW }).filter((m) => m.body) : []; while (past.length && past[0].role !== 'user') past.shift();
  const run = (name, i) => {
    if (!NOW[name]) throw new AppError('Esa herramienta no existe'); const { out, label, undo } = write(() => NOW[name](db, i, { today, now }));
    if (label) { done.push({ name, label, undo: undo ?? null, done: true }); onAct(done); } return typeof out === 'string' ? out : JSON.stringify(out);
  };
  const principles = principlesFor(plan, getTargets(db), bodyWeightOn(db, today)); let r;
  try { r = await ai.chat({ principles, noLegs: Boolean(plan.profile.sin_pierna), exercises: Object.keys(EXERCISES), history: past, data: coachData(db, today, now, { food: place === 'comida', chat: id }), message: body, onText, run, quick: place === 'comida' }); } catch (e) {
    if (!done.length) throw e; r = { text: 'Eso ya está apuntado, pero se ha cortado mi respuesta. Pregúntame lo que quieras.', proposals: [] }; // lo hecho no se pierde ni se repite
  }
  // Marcas de estudios que no existan se quitan
  const valid = new Set(principles.map((p) => p.id)), clean = r.text.replace(/\s*\[e:([a-z_]+)\]/gi, (m, id) => (valid.has(id) ? m : ''));
  const actions = [...done, ...r.proposals.map((p) => describe(p)).filter(Boolean).map((a) => ({ ...a, date: today, done: false }))];
  // Se guarda todo junto, cuando ya hay respuesta. Devuelve en qué conversación
  return { save: () => record(db, { chat: id, place, at: now.getTime(), ask: body, body: [urgent, clean || (r.proposals.length ? 'Confírmalo y lo apunto.' : 'Apuntado.')].filter(Boolean).join('\n\n'), actions }) };
}
// Lo que se entiende sin IA: mis alimentos con su cantidad, o agua. Es inmediato, gratis y va sin internet.
// Devuelve false si no está claro del todo: entonces lo lee la IA.
export function tellLocal(db, { message, today, now }) {
  const body = text(message, 'Mensaje', { max: 2000 }), ml = parseWater(body), ctx = { today, now }; let r, say;
  if (ml) { r = NOW.apuntar_agua(db, { ml, hora: null }, ctx); say = r.out.que_hacer_ahora; } else {
    const { meal, rest } = stripTalk(body), { items, unknown } = parseMeal(rest, listFoods(db)); if (!items.length || unknown.length || items.some((i) => !i.grams || i.options.length > 1)) return false;
    r = NOW.apuntar_comida(db, { momento: meal ?? mealNow(db, today, now), ayer: false, alimentos: items.map((i) => ({ id: i.food_id, nombre: '', gramos: i.grams })) }, ctx);
    const m = menuDay(db, today, now), next = m.slots.find((s) => s.state === 'pendiente' && s.dish), over = m.left.kcal < 0;
    say = `${over ? `Llevas ${kc(-m.left.kcal)} kcal por encima. No pasa nada: lo que queda, más ligero, y mañana el plan normal.` : `Te quedan ${kc(m.left.kcal)} kcal${m.left.protein ? ` y ${m.left.protein} g de proteína` : ''}.`}${next ? ` En ${THE_MEAL[next.key]} toca ${next.dish.name.toLowerCase()}: ${next.dish.items.map(amount).join(', ')}.` : ''}`;
  }
  record(db, { chat: foodChat(db), place: 'comida', at: now.getTime(), ask: body, body: say, actions: [{ name: ml ? 'apuntar_agua' : 'apuntar_comida', label: r.label, undo: r.undo, done: true }] });
  return true;
}
// ---------- Deshacer: borra del todo, también de la conversación ----------
// Guarda lo que queda de un mensaje. Si ya no queda nada, se va entero, con lo que escribí yo.
function keep(db, m, actions) {
  if (actions.length) return db.prepare('UPDATE messages SET actions = ? WHERE id = ?').run(JSON.stringify(actions), m.id);
  const ask = db.prepare("SELECT id FROM messages WHERE id < ? AND role = 'user' AND chat_id IS ? ORDER BY id DESC LIMIT 1").get(m.id, m.chat_id); for (const id of [m.id, ask?.id]) if (id) db.prepare('DELETE FROM messages WHERE id = ?').run(id);
  dropEmpty(db);
}
export function undoAction(db, messageId, index) {
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(messageId)), actions = m ? JSON.parse(m.actions) : [], a = actions[index]; if (!a?.undo) throw new AppError('Eso ya no se puede deshacer');
  UNDO[a.undo.kind](db, a.undo); keep(db, m, actions.filter((_, i) => i !== index));
}
// Si algo se borra desde su pantalla, tampoco sigue en la conversación
export function dropTrace(db, kind, id) {
  for (const m of db.prepare('SELECT * FROM messages WHERE actions LIKE ?').all(`%"kind":"${kind}"%`)) {
    let hit = false; const left = JSON.parse(m.actions).filter((a) => {
      const u = a.undo; if (u?.kind !== kind || !(u.ids ?? [u.id]).includes(id)) return true; hit = true; if (!u.ids) return false;
      u.ids = u.ids.filter((x) => x !== id); if (u.ids.length && u.date) a.label = mealLabel(db, u); return u.ids.length > 0;
    }); if (hit) keep(db, m, left);
  }
}
// La primera versión solo tachaba lo deshecho: esto lo termina de borrar. Devuelve si había algo.
export function purgeUndone(db) {
  const old = db.prepare(`SELECT * FROM messages WHERE actions LIKE '%"undone":true%'`).all(); if (!old.length) return false;
  for (const m of old) keep(db, m, JSON.parse(m.actions).filter((a) => !a.undone));
  const used = new Set(db.prepare('SELECT items FROM recipes').all().flatMap((r) => JSON.parse(r.items).map((i) => i.food_id)));
  for (const f of db.prepare('SELECT id FROM foods WHERE estimated = 1 AND pantry = 0 AND liked = 0').all()) if (!used.has(f.id)) forgetFood(db, f.id);
  return true;
}

// Texto del botón de cada propuesta
function describe({ name, input: i }) {
  const ex = EXERCISES[i.ejercicio], a = (label) => ({ name, input: i, label });
  switch (name) {
    case 'entreno_suave': return a(i.activar ? 'Entrenar suave hoy' : 'Volver al entreno normal');
    case 'semana_cargada': return a(['Volver a la semana normal', 'Esta semana, sin cinta', 'Sin cinta ni el segundo boxeo', 'Sin cinta, segundo boxeo ni un gimnasio'][i.nivel]);
    case 'poner_objetivo': return ex ? a(`Objetivo en ${ex.name.toLowerCase()}: ${kg(ex.load, i.kilos)} x${i.repeticiones}`) : null;
    case 'pesos_de_referencia': return ex ? a(`${ex.name}: ${[i.antes_kg != null && `antes ${kg(ex.load, i.antes_kg)}`, i.ahora_kg != null && `ahora ${kg(ex.load, i.ahora_kg)}`].filter(Boolean).join(', ')}`) : null;
    default: return null;
  }
}

// El usuario ha pulsado el botón: se comprueban los límites igual que si lo escribiera a mano
export function runAction(db, messageId, index, setFatigue) {
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(messageId)), actions = m ? JSON.parse(m.actions) : [], a = actions[index];
  if (!a) throw new AppError('Esa propuesta ya no está');
  if (a.done) return { already: true };
  const i = a.input, date = a.date;
  switch (a.name) {
    case 'entreno_suave': saveLog(db, date, { light: i.activar }); break;
    case 'semana_cargada': setFatigue(date, i.nivel); break;
    case 'poner_objetivo': saveGoal(db, i.ejercicio, { weight: i.kilos, reps: i.repeticiones, due: /^\d{4}-\d{2}-\d{2}$/.test(i.fecha ?? '') ? i.fecha : null }, date); break;
    case 'pesos_de_referencia': { const b = {}; if (i.antes_kg != null) b.previous_max = i.antes_kg; if (i.antes_repeticiones != null) b.previous_reps = i.antes_repeticiones; if (i.ahora_kg != null) b.current_max = i.ahora_kg; saveExerciseSettings(db, i.ejercicio, b); break; }
    default: throw new AppError('Propuesta desconocida');
  }
  a.done = true;
  db.prepare('UPDATE messages SET actions = ? WHERE id = ?').run(JSON.stringify(actions), m.id);
}
