// Comida: hablar de lo que he comido, el menú del día, la cocina con lo que hay en casa y mis alimentos.
import { app, h, icon, show, toast, attempt, act, busy, shrink, photoButton, fmt, fmtInt, parseNum, plural, longDate, addDays, stepper, choices, field, photoHead, backHead, fold, table, goTo } from './ui.js';
import { portion, total, checkFood, MEALS, THE_MEAL } from '../core/rules/nutrition.js';
import { today as dayOf } from '../core/rules/dates.js';
import { amount } from '../core/rules/menu.js';
import { bubble, liveBubbles, talking, send, composer } from './charla.js';

const c = () => app.core;
const go = (food) => { app.state.food = food; app.render(); scrollTo(0, 0); };
const home = () => go({ view: 'dia' });
const top = (title, back = home, dated = false) => [backHead(title, back), dated && app.state.date !== c().today() ? h('p', { class: 'nota' }, `Se apuntará en el ${longDate(app.state.date)}, no en hoy.`) : null];
const g0 = (n) => `${fmtInt(n ?? 0)} g`, lower = (t) => t[0].toLowerCase() + t.slice(1);
const tag = () => [' ', h('span', { class: 'estimado' }, 'Estimado')];
const mealNow = () => c().mealNow(app.state.date);
const mealPicker = (draft, onPick = () => {}) => choices(Object.entries(MEALS), draft.meal, (v) => { draft.meal = v; onPick(v); }, { label: '¿En qué comida va?', cls: 'dos' });
const sections = (now) => h('nav', { class: 'secciones' }, [['dia', 'El día'], ['cocina', 'Cocina'], ['lista', 'Mis alimentos']].map(([v, t]) => h('button', { 'aria-current': v === now ? 'true' : null, onclick: () => go({ view: v }) }, t)));
const grams = (i) => (i.unit_g ? plural(Math.round(i.grams / i.unit_g), 'unidad', 'unidades') : `${fmt(i.grams)} ${i.unit}`);
const recipeLine = (d) => d.items.map(amount).join(', ');

export function viewComida() {
  const f = app.state.food;
  return { dia: viewDay, revisar: viewReview, alimento: viewFood, mano: viewManual, lista: viewList, cocina: viewKitchen, plato: viewDish, cambiar: viewChange }[f.view](f);
}

// Sin IA (o sin internet): lo que reconozco se revisa, y el resto se apunta a mano
async function parse(text, meal) {
  const r = await c().parseText(text), items = [...r.items, ...r.estimates];
  if (r.aiError) toast(r.aiError, true);
  if (!items.length) { if (!r.aiError) toast('Ahí no reconozco ninguna comida', true); return; }
  go({ view: 'revisar', items, foods: c().foods(), unknown: r.unknown, meal });
}
// Me lo cuentas y yo decido el camino más corto: lo tuyo, al instante; lo demás, hablando
async function tell(text) {
  if (c().tellLocal(text)) return app.refresh?.();
  if (c().ai.ready && navigator.onLine) { requestAnimationFrame(() => document.querySelector('.cuentame')?.scrollIntoView({ behavior: 'smooth' })); return send(text, { place: 'comida' }); }
  return parse(text, mealNow());
}

// Varias etiquetas de una vez: se van leyendo de tres en tres mientras confirmas las primeras
async function readMany(files) {
  const jobs = []; for (const f of files) { const job = (async () => { if (jobs.length >= 3) await jobs[jobs.length - 3].catch(() => {}); return c().readLabel(await shrink(f)); })(); job.catch(() => {}); jobs.push(job); }
  return confirmLabel(jobs, 0);
}
async function confirmLabel(jobs, at) {
  if (at >= jobs.length) return go({ view: 'lista' });
  show(backHead('Leyendo etiquetas', () => go({ view: 'lista' })), h('p', { class: 'pensando' }, `Foto ${at + 1} de ${jobs.length}…`)); scrollTo(0, 0);
  try { const r = await jobs[at]; go({ view: 'alimento', food: { ...r.food, pantry: true }, fromPhoto: true, jobs, at }); } catch (e) { toast(`Foto ${at + 1}: ${e.message}`, true); return confirmLabel(jobs, at + 1); }
}

// Si faltan platos para el menú, los pide solo: como mucho dos veces al día, para no gastar de más
let inventing = false;
export function keepStocked(m) {
  if (inventing || !m.need.length || !c().ai.ready || !navigator.onLine) return;
  const key = `${c().today()}|${m.home}|${m.need.join()}`, past = JSON.parse(localStorage.getItem('platos') ?? '[]').filter((k) => k.startsWith(c().today())); if (past.length >= 2 || past.includes(key)) return;
  localStorage.setItem('platos', JSON.stringify([...past, key])); invent({ meals: m.need });
}
async function invent(o) {
  if (inventing) return; inventing = true; const paint = () => { const v = location.hash.slice(1).split('/')[0] || 'hoy', st = app.state; if ((v === 'comida' && ['dia', 'cocina'].includes(st.food.view)) || (v === 'hoy' && !st.log && !st.rounds && !document.activeElement?.matches('input, textarea'))) (app.refresh ?? app.render)(); }; paint();
  await attempt(async () => { const { count } = await c().inventDishes(o); inventing = false; toast(`${plural(count, 'plato nuevo', 'platos nuevos')} en tu cocina`); }); inventing = false; paint();
}

// ---------- El día ----------
function viewDay() {
  const st = app.state, date = st.date, isToday = date === c().today(), move = (n) => { st.date = addDays(st.date, n); app.render(); };
  const big = h('div', {}), meter = h('div', { class: 'medidores' }), talk = h('div', { class: 'charla corta', 'aria-live': 'polite' }), menu = h('section', { class: 'menu' });
  const paint = () => {
    const d = c().foodDay(date), m = c().menu(date), { targets: t, total: sum, left } = d, over = left.kcal < 0;
    big.replaceChildren(h('p', { class: 'dia' }, isToday ? 'Hoy' : [longDate(date), ' ', h('button', { class: 'enlace', onclick: () => { st.date = d.today; app.render(); } }, 'Volver a hoy')]), h('h1', { class: 'hora' }, fmtInt(Math.abs(left.kcal))), h('p', { class: 'que' }, over ? `kcal por encima de ${fmtInt(t.kcal)}` : `kcal te quedan de ${fmtInt(t.kcal)}`));
    meter.replaceChildren(h('p', {}, h('b', {}, g0(sum.protein)), ` de proteína. ${left.protein ? `Te faltan ${left.protein} g` : sum.protein > t.proteinMax ? 'Más de la que necesitas' : 'Vas bien'}`), h('progress', { max: t.proteinMin, value: Math.max(0, Math.min(sum.protein, t.proteinMin)), 'aria-label': `${g0(sum.protein)} de ${t.proteinMin}` }), h('p', { class: 'apagado' }, `Hidratos ${g0(sum.carbs)}, grasa ${g0(sum.fat)}`));
    if (isToday) { const chat = c().foodChat(), last = c().messages({ chat, limit: 2 }).filter((x) => dayOf(new Date(x.at)) === d.today); talk.replaceChildren(...(talking() ? [] : last.map(bubble)), ...liveBubbles(), last.length || talking() ? h('button', { class: 'enlace todo', onclick: () => goTo('#entrenador', { chat }) }, 'Toda la conversación') : ''); }
    menu.replaceChildren(...menuNodes(m, d, isToday)); if (isToday) keepStocked(m);
  };
  const etiqueta = photoButton([icon('camara'), 'Etiqueta'], { 'aria-label': 'Foto de una etiqueta' }, 'Leyendo…', async (file) => { const r = await c().readLabel(await shrink(file)); go({ view: 'alimento', food: { ...r.food, pantry: true }, fromPhoto: true }); });
  const plato = photoButton([icon('comida'), 'Plato'], { 'aria-label': 'Foto de un plato' }, 'Mirando…', async (file) => { const { items } = await c().readDish(await shrink(file)); go({ view: 'revisar', items, foods: c().foods(), meal: mealNow(), fromDish: true }); });
  const quick = c().foods().filter((x) => x.usual_g || x.serving_g).slice(0, 6), form = composer({ id: 'que', cls: 'decir', placeholder: 'Un pincho de tortilla…', label: 'Cuéntame qué has comido o qué te apetece', onSend: tell });
  const eatNow = (x) => act(() => c().addEntries({ date, meal: mealNow(), items: [{ food_id: x.id, grams: x.usual_g || x.serving_g }] }), `Apuntado: ${x.name}, ${fmt(x.usual_g || x.serving_g)} ${x.unit}`, (r) => r.ids.forEach((id) => c().removeEntry(id)));
  paint();
  show(photoHead('h-comida', big, { corner: [h('button', { 'aria-label': 'Día anterior', onclick: () => move(-1) }, icon('atras')), h('button', { 'aria-label': 'Día siguiente', onclick: () => move(1) }, icon('delante'))], small: true }),
    sections('dia'), meter,
    isToday ? h('section', { class: 'cuentame' }, h('h2', {}, 'Cuéntame'), talk, form) : null,
    date <= c().today() ? [h('div', { class: 'vias' }, etiqueta, plato, h('button', { onclick: () => go({ view: 'mano', meal: mealNow() }) }, icon('lapiz'), 'A mano')), quick.length ? h('div', { class: 'recientes', 'aria-label': 'Apuntar otra vez' }, quick.map((x) => h('button', { onclick: () => eatNow(x) }, x.name))) : null] : null,
    c().ai.ready ? null : h('p', { class: 'apagado peq' }, 'Sin la clave de la IA puedes usar tus alimentos y apuntar a mano, pero no conversar ni leer fotos. ', h('a', { href: '#ajustes/ia' }, 'Ponerla en Ajustes')),
    menu, h('p', { class: 'apagado peq pie' }, h('a', { href: '#evidencia/proteina' }, 'Cuánta proteína en cada comida'), ' y ', h('a', { href: '#progreso' }, 'lo que gastas frente a lo que comes')));
  app.refresh = paint; // desde aquí se repinta sin perder lo que estés escribiendo
}

// El menú: una fila por comida, con sus kcal. Al abrirla, la tabla de alimentos
function menuNodes(m, d, isToday) {
  const next = m.slots.find((s) => s.state === 'pendiente')?.key, future = m.date > d.today, title = h('h2', {}, isToday ? 'Tu menú de hoy' : future ? 'Tu menú' : 'Lo que comiste');
  if (m.home < 3 && m.date >= d.today && !m.slots.some((s) => s.dish)) return [title, h('p', {}, m.home ? `Tienes ${plural(m.home, 'alimento marcado', 'alimentos marcados')} como "en casa". Con 3 ya puedo hacerte el menú.` : 'Para hacerte el menú necesito saber qué hay en tu cocina. Haz una foto a la etiqueta de cada cosa.'), h('button', { class: 'ancho', onclick: () => go({ view: 'lista' }) }, 'Llenar mi cocina'), h('div', { class: 'dobleces' }, m.slots.filter((s) => s.state === 'hecho').map((s) => slotFold(s, m, d, {})))];
  const over = m.forecast.kcal - m.targets.kcal, open = m.slots.some((s) => s.dish), say = !open ? null : over > 250 ? `Hoy acabarás unas ${fmtInt(Math.round(over / 50) * 50)} kcal por encima. No pasa nada: mañana, el plan normal.` : over < -250 ? `Con esto te quedas unas ${fmtInt(Math.round(-over / 50) * 50)} kcal corto. Si tienes hambre, añade algo.` : `Con este menú acabas el día en ${fmtInt(m.forecast.kcal)} kcal y ${fmtInt(m.forecast.protein)} g de proteína.`;
  return [title, h('div', { class: 'dobleces' }, m.slots.map((s) => slotFold(s, m, d, { next: s.key === next && isToday, future }))), say ? h('p', { class: 'apagado' }, say, over > 250 ? [' ', h('a', { href: '#evidencia/compensar' }, 'Por qué')] : null) : null];
}
const dishTable = (dish) => table(['Alimento', 'Cantidad', 'kcal'], dish.items.map((i) => [i.name, grams(i), fmtInt(i.kcal ?? 0)]), ['Total', '', fmtInt(dish.total.kcal)]);
function slotFold(s, m, d, { next = false, future = false }) {
  const own = d.meals.find((x) => x.key === s.key), date = m.date, dish = s.dish, id = `menu-${s.key}`;
  const eat = (label, cls) => h('button', { class: cls, onclick: () => act(() => { c().eatPlanned(date, s.key); }, 'Apuntado', () => c().clearMeal(date, s.key)) }, label), change = () => h('button', { onclick: () => go({ view: 'cambiar', meal: s.key }) }, 'Cambiarlo');
  const name = h('span', { class: 'de-menu' }, h('span', { class: 'h' }, s.time), h('span', {}, s.name.replace(' o batido', ''), h('small', {}, s.state === 'hecho' ? own.entries.map((e) => e.name).join(', ') : s.state === 'saltada' ? 'Te la saltas' : s.state === 'pasado' ? 'Nada apuntado' : s.state === 'sin_apuntar' ? '¿Qué has tomado?' : dish ? dish.name : inventing ? 'Pensando platos…' : 'Sin plato aún')));
  const value = s.state === 'hecho' ? fmtInt(own.total.kcal) : dish && ['pendiente', 'sin_apuntar'].includes(s.state) ? h('span', { class: 'previsto' }, fmtInt(dish.total.kcal)) : '';
  const body = () => (s.state === 'hecho' ? [eatenTable(own, date), own.entries.length > 1 ? h('button', { class: 'enlace todo', onclick: () => { if (confirm(`¿Borrar todo lo de ${THE_MEAL[s.key]}?`)) act(() => c().clearMeal(date, s.key), 'Borrado'); } }, 'Borrar todo') : null]
    : s.state === 'saltada' ? h('p', { class: 'apagado' }, h('button', { class: 'enlace', onclick: () => act(() => c().skipMeal(date, s.key, false)) }, 'Volver a ponerla'))
      : s.state === 'pasado' ? h('p', { class: 'apagado' }, 'Si te acuerdas, apúntalo con «A mano».')
        : s.state === 'sin_apuntar' ? [dish ? [h('p', { class: 'apagado' }, `Tocaba ${lower(dish.name)}.`), dishTable(dish)] : null, h('div', { class: 'acciones' }, dish ? eat('Eso mismo', '') : null, h('button', { onclick: () => { const b = document.getElementById('que'); b.value = `En ${THE_MEAL[s.key]} he tomado `; b.focus(); b.dispatchEvent(new Event('input')); } }, 'Otra cosa'), h('button', { onclick: () => act(() => c().skipMeal(date, s.key, true)) }, 'Nada'))]
          : dish ? [dishTable(dish), dish.habit ? h('p', { class: 'apagado peq' }, `Como casi siempre ${dish.habit.work ? 'los días de trabajo' : 'los días libres'}.`) : null, h('div', { class: 'acciones' }, future ? null : eat('Me lo he comido', next ? 'principal' : ''), dish.steps?.length ? h('button', { onclick: () => go({ view: 'plato', meal: s.key }) }, 'Cómo se hace') : null, change())]
            : [h('p', { class: 'apagado' }, `Hueco de ${fmtInt(s.budget.kcal)} kcal y ${s.budget.protein} g de proteína.`), c().ai.ready && m.home >= 3 && !inventing ? h('button', { onclick: () => invent({ meals: [s.key] }) }, 'Buscarme un plato') : null]);
  return fold(id, name, value, body, { open: next || s.state === 'sin_apuntar', cls: `${s.state}${next ? ' ahora' : ''}` });
}

// Lo comido: un alimento por fila. Al tocarlo se corrige la cantidad o se borra
function eatenTable(own, date) {
  const st = app.state, rows = []; for (const e of own.entries) {
    const open = st.entry === e.id; rows.push({ cells: [[e.name, e.estimated ? tag() : null], e.grams ? `${fmt(e.grams)} ${e.unit}` : '–', fmtInt(e.kcal)], cls: open ? 'elegida' : null, onclick: () => { st.entry = open ? null : e.id; (app.refresh ?? app.render)(); } });
  }
  const e = own.entries.find((x) => x.id === st.entry); let g = e?.grams;
  return [table(['Alimento', 'Cantidad', 'kcal'], rows, own.entries.length > 1 ? ['Total', '', fmtInt(own.total.kcal)] : null), e ? h('div', { class: 'editar' }, h('p', { class: 'apagado' }, `${e.name}: ${fmt(e.protein)} g de proteína${e.carbs != null ? `, ${fmt(e.carbs)} de hidratos` : ''}${e.fat != null ? `, ${fmt(e.fat)} de grasa` : ''}.`), e.grams ? stepper(e.unit === 'ml' ? 'Mililitros' : 'Gramos', e.grams, 10, 0, (v) => { g = v; }) : null, h('div', { class: 'par' }, h('button', { onclick: () => { st.entry = null; act(() => c().removeEntry(e.id), 'Borrado'); } }, 'Borrar'), e.grams ? h('button', { class: 'principal', onclick: () => { if (!g) return toast('Escribe los gramos', true); st.entry = null; act(() => c().resizeEntry(e.id, { grams: g }), 'Guardado'); } }, 'Guardar') : null)) : null];
}

// ---------- Revisar antes de guardar ----------
function viewReview(f) {
  const sum = h('div', { class: 'suma', role: 'status' });
  const values = (it) => {
    const src = it.food_id ? f.foods.find((x) => x.id === it.food_id) : it.per100;
    return it.grams && !Number.isNaN(it.grams) ? portion(src, it.grams) : null;
  };
  const refresh = () => {
    const t = total(f.items.map(values).filter(Boolean));
    sum.replaceChildren(h('b', {}, `${fmtInt(t.kcal)} kcal`), h('span', {}, `${fmt(t.protein)} g de proteína`));
  };
  const rows = f.items.map((it, i) => {
    const food = it.food_id ? f.foods.find((x) => x.id === it.food_id) : null;
    const out = h('span', { class: 'plato-kcal' });
    const paint = () => { const v = values(it); out.replaceChildren(v ? fmtInt(v.kcal) : '?', h('small', {}, ' kcal')); refresh(); };
    const label = (x) => [x.name, x.brand].filter(Boolean).join(', ');
    const node = h('li', { class: 'revisar' },
      h('div', { class: 'revisar-cab' }, h('span', { class: 'plato-nombre' }, food ? label(food) : it.name, !food || food.estimated || it.estimated ? tag() : null), out,
        h('button', { class: 'quitar', 'aria-label': `Quitar ${food?.name || it.name}`, onclick: () => { f.items.splice(i, 1); if (f.items.length) app.render(); else home(); } }, icon('quitar'))),
      it.options?.length > 1 ? h('div', {}, h('label', { for: `op-${i}` }, 'Tienes varios parecidos. ¿Cuál es?'),
        h('select', { id: `op-${i}`, onchange: (e) => { it.food_id = Number(e.target.value); app.render(); } },
          it.options.map((id) => h('option', { value: id, selected: id === it.food_id }, label(f.foods.find((x) => x.id === id)))))) : null,
      stepper(food?.unit === 'ml' ? 'Mililitros' : 'Gramos', it.grams, 10, 0, (v) => { it.grams = v; paint(); }),
      food ? null : h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: it.remember, onchange: (e) => { it.remember = e.target.checked; } }), 'Guardarlo en mis alimentos como estimado'));
    paint();
    return node;
  });
  const save = h('button', { class: 'principal ancho', onclick: () => {
    if (f.items.some((it) => !it.grams || Number.isNaN(it.grams))) return toast('Falta poner los gramos', true);
    busy(save, 'Guardando…', async () => { c().addEntries({ date: app.state.date, meal: f.meal, items: f.items }); toast('Apuntado'); home(); });
  } }, 'Apuntar');
  show(top('Revisa y apunta', home, true),
    f.unknown?.length ? h('p', { class: 'nota' }, `No he podido calcular: ${f.unknown.join(', ')}. Apúntalo a mano.`) : null,
    f.fromDish ? h('p', { class: 'apagado' }, 'Calculado a ojo con la foto. Corrige los gramos si los sabes; el aceite y las salsas casi no se ven.') : null,
    h('ul', { class: 'platos' }, rows),
    h('section', { class: 'bloque' }, h('h2', {}, '¿En qué comida?'), mealPicker(f)), sum, save);
  refresh();
}

// ---------- Ficha de un alimento (de una etiqueta, nuevo o para corregir) ----------
const FIELDS = [['kcal', 'Energía', 'kcal'], ['protein', 'Proteína', 'g'], ['carbs', 'Hidratos', 'g'], ['fat', 'Grasa', 'g']];
function viewFood(f) {
  const x = f.food, back = f.id || f.jobs ? () => go({ view: 'lista' }) : home, inputs = {}, more = f.jobs && f.at + 1 < f.jobs.length; // more: quedan etiquetas por confirmar
  const text = (key, label, optional) => {
    inputs[key] = h('input', { type: 'text', id: `f-${key}`, maxlength: 80, value: x[key] ?? '', placeholder: optional ? 'Opcional' : '', oninput: (e) => { x[key] = e.target.value; } });
    return h('div', {}, h('label', { for: `f-${key}` }, label), inputs[key]);
  };
  const number = (key, label, unit, optional) => {
    const wrap = h('div', { class: 'campo-unidad' });
    const mark = () => wrap.classList.toggle('falta', Boolean(f.fromPhoto) && x[key] == null && !optional);
    inputs[key] = h('input', { type: 'text', inputmode: 'decimal', id: `f-${key}`, value: fmt(x[key]), placeholder: optional ? '' : f.fromPhoto ? 'No se lee' : '', oninput: (e) => { x[key] = parseNum(e.target.value); mark(); check(); } });
    wrap.append(inputs[key], h('span', { class: 'unidad' }, unit)); mark();
    return h('div', {}, h('label', { for: `f-${key}` }, label), wrap);
  };
  const warn = h('div', { class: 'avisos', role: 'status' });
  const check = () => warn.replaceChildren(...checkFood(x).map((w) => h('div', { class: 'aviso' }, h('p', {}, w.text),
    w.fix != null ? h('button', { type: 'button', onclick: () => { x.kcal = w.fix; inputs.kcal.value = w.fix; inputs.kcal.parentNode.classList.remove('falta'); check(); } }, `Poner ${w.fix} kcal`) : null)));
  const unit = x.unit || 'g';
  let eat = false;
  const save = h('button', { class: 'principal ancho', type: 'submit', onclick: () => { eat = false; } }, f.id ? 'Guardar cambios' : more ? 'Está bien, siguiente' : 'Está bien, guardar');
  show(top(f.id ? 'Corregir alimento' : f.fromPhoto ? 'Comprueba los números' : 'Alimento nuevo', back), f.jobs?.length > 1 ? h('div', { class: 'cola' }, h('span', {}, `Foto ${f.at + 1} de ${f.jobs.length}`), h('button', { class: 'enlace', onclick: () => attempt(() => confirmLabel(f.jobs, f.at + 1)) }, more ? 'Saltar esta' : 'Descartarla')) : null,
    f.fromPhoto ? h('p', { class: 'apagado' }, 'Compáralos con la etiqueta. ', x.converted ? `Venían por ración de ${fmt(x.serving_g)} ${unit} y los he pasado a 100.` : 'Lo que no se leía bien está vacío.') : null,
    x.needsServing ? h('p', { class: 'nota' }, 'La etiqueta solo da valores por ración y no se lee cuánto pesa. Rellena los números por 100 a mano.') : null,
    h('form', { class: 'ficha', onsubmit: (e) => {
      e.preventDefault();
      if (!x.name?.trim()) return toast('Ponle un nombre', true);
      if ([...FIELDS.map(([k]) => k), 'serving_g', 'package_g'].some((k) => Number.isNaN(x[k]))) return toast('Revisa los números', true);
      if (x.kcal == null || x.protein == null) return toast('Faltan las kcal o la proteína', true);
      const serious = checkFood(x).find((w) => w.code !== 'macros');
      if (serious && !confirm(`${serious.text}\n\n¿Guardarlo así de todas formas?`)) return;
      busy(save, 'Guardando…', async () => {
        if (f.id) { c().updateFood(f.id, x); toast('Guardado'); go({ view: 'lista' }); return; }
        const { id } = c().createFood(x);
        toast('Guardado en tus alimentos');
        if (f.jobs && !eat) return confirmLabel(f.jobs, f.at + 1);
        if (eat) go({ view: 'revisar', items: [{ food_id: id, grams: x.serving_g || 100 }], foods: c().foods(), meal: mealNow() }); else go({ view: 'lista' });
      });
    } },
      text('name', 'Nombre'), text('brand', 'Marca', true),
      h('h2', {}, `Por 100 ${unit}`), h('div', { class: 'par' }, FIELDS.map(([k, l, u]) => number(k, l, u))), warn,
      h('div', { class: 'par' }, number('serving_g', 'Una ración o unidad', unit, true), number('package_g', 'Envase entero', unit, true)),
      x.outside ? null : h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: x.pantry, onchange: (e) => { x.pantry = e.target.checked; } }), 'Lo tengo en casa (para la cocina)'),
      f.id ? choices([[1, 'Me gusta'], [0, 'Me da igual'], [-1, 'No me gusta']], x.liked, (v) => attempt(() => { x.liked = v; c().likeFood(f.id, v); toast(v < 0 ? 'No saldrá en tus menús' : 'Guardado'); }), { label: '¿Te gusta?', cls: 'tres' }) : null,
      save, f.id || more ? null : h('button', { class: 'ancho', type: 'submit', onclick: () => { eat = true; } }, 'Guardar y apuntar que me lo he comido')),
    f.id ? h('button', { class: 'ancho borrar', onclick: () => { if (confirm(`¿Borrar ${x.name} de tus alimentos? Lo que ya apuntaste no cambia.`)) attempt(() => { c().removeFood(f.id); toast('Borrado'); go({ view: 'lista' }); }); } }, 'Borrar alimento') : null);
  check();
}

// ---------- A mano ----------
function viewManual(f) {
  const v = f.values ??= {};
  const field = (key, label, unit, optional) => h('div', {}, h('label', { for: `m-${key}` }, label), h('div', { class: 'campo-unidad' },
    h('input', { type: 'text', inputmode: 'decimal', id: `m-${key}`, placeholder: optional ? 'Opcional' : '', oninput: (e) => { v[key] = parseNum(e.target.value); } }), h('span', { class: 'unidad' }, unit)));
  const save = h('button', { class: 'principal ancho', type: 'submit' }, 'Apuntar');
  show(top('Apuntar a mano', home, true), h('p', { class: 'apagado' }, 'Pon lo que has comido en total, no por 100 g.'),
    h('form', { class: 'ficha', onsubmit: (e) => {
      e.preventDefault();
      if (!v.name?.trim()) return toast('Escribe qué es', true);
      if (['kcal', 'protein', 'carbs', 'fat'].some((k) => Number.isNaN(v[k]))) return toast('Revisa los números', true);
      if (v.kcal == null || v.protein == null) return toast('Faltan las kcal o la proteína', true);
      busy(save, 'Guardando…', async () => { c().addEntries({ date: app.state.date, meal: f.meal, items: [v] }); toast('Apuntado'); home(); });
    } },
      h('div', {}, h('label', { for: 'm-name' }, 'Qué es'), h('input', { type: 'text', id: 'm-name', maxlength: 80, oninput: (e) => { v.name = e.target.value; } })),
      h('div', { class: 'par' }, field('kcal', 'Energía', 'kcal'), field('protein', 'Proteína', 'g'), field('carbs', 'Hidratos', 'g', true), field('fat', 'Grasa', 'g', true)),
      h('label', { class: 'marcar' }, h('input', { type: 'checkbox', onchange: (e) => { v.estimated = e.target.checked; } }), 'Son números aproximados'),
      h('h2', {}, '¿En qué comida?'), mealPicker(f), save));
}

// ---------- Mis alimentos ----------
function viewList() {
  const st = app.state, foods = c().foods(), old = c().leftovers(), plain = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), list = h('div', { class: 'dobleces' });
  const house = (x) => h('button', { class: 'en-casa', 'aria-pressed': String(x.pantry), 'aria-label': `${x.name}: ${x.pantry ? 'lo tengo en casa' : 'no lo tengo'}`, onclick: () => act(() => c().setPantry(x.id, !x.pantry), x.pantry ? `Ya no hay ${lower(x.name)}` : `${x.name}, en casa`, () => c().setPantry(x.id, x.pantry)) }, icon('casa'));
  const rows = (l, out) => table(out ? ['Alimento', 'Ración', 'kcal'] : ['Alimento', 'kcal en 100', ''], l.map((x) => ({ cells: [[x.name, x.brand ? h('small', {}, x.brand) : null, x.estimated && !out ? tag() : null], ...(out ? [`${fmt(x.serving_g ?? 100)} ${x.unit}`, fmtInt((x.kcal * (x.serving_g ?? 100)) / 100)] : [fmtInt(x.kcal), house(x)])], onclick: () => go({ view: 'alimento', id: x.id, food: { ...x } }) })));
  const paint = (q = '') => {
    if (q) { const hits = foods.filter((x) => plain(`${x.name} ${x.brand}`).includes(plain(q))); return list.replaceChildren(hits.length ? rows(hits, false) : h('p', { class: 'apagado' }, 'Ninguno se llama así.')); }
    const groups = [['casa', 'En casa', foods.filter((x) => x.pantry), 'Con esto te hago el menú. Toca la casita cuando se acabe algo.'], ['acabado', 'No me queda', foods.filter((x) => !x.pantry && !x.outside), null], ['fuera', 'De fuera', foods.filter((x) => x.outside), 'Lo que has comido en bares o en otras casas. Son estimaciones.']];
    list.replaceChildren(...groups.filter(([, , l]) => l.length).map(([k, t, l, help]) => fold(`al-${k}`, t, String(l.length), () => [help ? h('p', { class: 'apagado peq' }, help) : null, rows(l, k === 'fuera'), k === 'acabado' && old.length ? h('button', { class: 'ancho', onclick: () => { if (confirm(`¿Borrar ${old.map((x) => x.name.toLowerCase()).join(', ')}? Son estimaciones que ni has comido ni tienes en casa.`)) act(() => c().clearLeftovers(), 'Borrados'); } }, `Borrar ${plural(old.length, 'que no uso', 'que no uso')}`) : null], { open: k === 'casa' })));
  };
  paint(); const label = photoButton([icon('camara'), 'Fotos de etiquetas'], { class: 'principal ancho con-icono', 'aria-label': 'Fotos de etiquetas' }, 'Leyendo…', readMany, true);
  show(h('header', { class: 'cab' }, h('h1', {}, 'Mis alimentos')), sections('lista'), label,
    foods.length ? null : h('p', { class: 'apagado' }, 'Aún no tienes ninguno. Haz una foto a la etiqueta de cada cosa que tengas en casa: puedes hacerlas todas y elegirlas aquí juntas, y las leo mientras confirmas.'),
    foods.length > 5 ? h('input', { type: 'search', placeholder: `Buscar entre ${foods.length}`, 'aria-label': 'Buscar en mis alimentos', oninput: (e) => paint(e.target.value) }) : null, list,
    h('div', { class: 'dobleces' }, fold('al-mas', 'Añadir sin etiqueta', '', () => [c().ai.ready ? [h('p', { class: 'apagado' }, 'Fruta, verdura, carne o pescado al corte: escríbelo y lo guardo con valores de tablas.'), composer({ id: 'compra', placeholder: 'Plátanos, tomates, pollo…', label: 'Lo que tienes sin etiqueta', cls: 'compra', onSend: (t) => { home(); requestAnimationFrame(() => document.querySelector('.cuentame')?.scrollIntoView()); return send(`Tengo en casa: ${t}. Guárdalo en mi cocina.`, { place: 'comida' }); } })] : null, h('button', { class: 'ancho', onclick: () => go({ view: 'alimento', food: { unit: 'g', pantry: true } }) }, 'Escribir los números a mano')], { open: !foods.length })));
  if (st.food.top) scrollTo(0, 0);
}

// ---------- Cocina ----------
function viewKitchen(f) {
  const pantry = c().foods().filter((x) => x.pantry), meal = f.meal ??= mealNow(), b = c().mealBudget(app.state.date, meal), saved = c().dishes(); f.kcal ??= b.kcal; f.protein ??= b.protein;
  const cook = h('button', { class: 'principal ancho grande', onclick: () => busy(cook, 'Pensando platos…', async () => { const r = await c().cook({ date: app.state.date, meal: f.meal, kcal: f.kcal, protein: f.protein, wish: f.wish }); f.result = r; app.render(); document.querySelector('.recetas')?.scrollIntoView({ behavior: 'smooth' }); }) }, f.result ? 'Proponer otros platos' : 'Proponer platos');
  // Mis platos, plegados: nombre y kcal; dentro, los ingredientes
  const mine = (r) => { const miss = r.items.filter((x) => !x.home).map((x) => lower(x.name)); return fold(`plato-${r.id}`, h('span', { class: r.liked < 0 ? 'vetado' : null }, r.name, miss.length || r.liked ? h('small', {}, r.liked < 0 ? 'No sale en tus menús' : miss.length ? `Te falta ${miss.join(', ')}` : 'Te gusta') : null), fmtInt(r.total.kcal), () => [table(['Alimento', 'Cantidad', 'kcal'], r.items.map((i) => [i.name, grams(i), fmtInt((i.food.kcal * i.grams) / 100)]), ['Total', `${fmtInt(r.total.protein)} g prot.`, fmtInt(r.total.kcal)]), h('button', { class: 'ancho', onclick: () => go({ view: 'plato', recipe: r, own: true, meal: f.meal, from: f }) }, 'Abrir el plato')]); };
  const card = (r) => h('li', {}, h('button', { onclick: () => go({ view: 'plato', recipe: r, own: false, meal: f.meal, from: f }) }, h('strong', {}, r.name), h('span', { class: 'rec-num' }, h('b', {}, fmtInt(r.total.kcal)), ' kcal ', h('b', {}, fmtInt(r.total.protein)), ' g de proteína'), h('span', { class: 'apagado' }, [r.minutes ? `${r.minutes} min` : null, `Lleva ${r.items.map((x) => lower(x.name)).join(', ')}`, r.fits ? null : 'Se queda lejos de tu objetivo'].filter(Boolean).join('. '))));
  const more = h('button', { class: 'ancho', disabled: inventing, onclick: () => invent({}) }, inventing ? 'Pensando platos…' : 'Ideas nuevas para todo el día');
  const ask = () => [mealPicker(f, () => { f.kcal = f.protein = null; f.result = null; app.render(); }), h('p', { class: 'apagado' }, `Hoy te quedan ${fmtInt(Math.max(0, b.left.kcal))} kcal y ${b.left.protein} g de proteína para ${plural(b.meals, 'comida', 'comidas')}.`),
    h('div', { class: 'par' }, stepper('Calorías', f.kcal, 50, 150, (v) => { f.kcal = v; }), stepper('Proteína', f.protein, 5, 0, (v) => { f.protein = v; })), field('antojo', '¿Algo que tener en cuenta?', h('input', { type: 'text', id: 'antojo', maxlength: 200, value: f.wish ?? '', placeholder: 'Rápido, para llevar, sin horno…', oninput: (e) => { f.wish = e.target.value; } })), cook, f.result ? h('ol', { class: 'recetas' }, f.result.recipes.map(card)) : null];
  show(h('header', { class: 'cab' }, h('h1', {}, 'Cocina')), sections('cocina'),
    pantry.length < 3 ? h('div', { class: 'vacio-grande' }, h('p', {}, pantry.length ? `Solo tienes ${plural(pantry.length, 'alimento marcado', 'alimentos marcados')} como "en casa". Con 3 ya puedo proponerte algo.` : 'Primero dime qué hay en tu cocina. Haz fotos de las etiquetas y márcalas como "en casa".'), h('button', { class: 'principal ancho', onclick: () => go({ view: 'lista' }) }, 'Llenar mi cocina')) : null,
    h('div', { class: 'dobleces' }, pantry.length < 3 ? null : fold('ideas', 'Pedir ideas para una comida', '', ask, { open: Boolean(f.result) || !saved.length })), saved.length || pantry.length >= 3 ? h('section', { class: 'mis-platos' }, h('h2', {}, 'Mis platos'), h('p', { class: 'apagado' }, 'De aquí sale tu menú de cada día.'), h('div', { class: 'dobleces' }, saved.map(mine)), pantry.length >= 3 && c().ai.ready ? more : null) : null);
}

// Un plato: el del menú (con los gramos de hoy), uno mío o una propuesta
function viewDish(f) {
  const st = app.state, date = st.date, s = f.recipe ? null : c().menu(date).slots.find((x) => x.key === f.meal), r = f.recipe ?? s?.dish; if (!r) return home();
  const back = () => (f.from ? go(f.from) : home()), future = date > c().today(), id = f.recipe ? (f.own ? r.id : null) : r.id, items = r.items.map((i) => ({ food_id: i.food_id, grams: i.grams })), into = MEALS[f.meal];
  const put = () => attempt(() => { const key = id ? `r${id}` : `r${c().saveDish({ ...r, meals: [f.meal] }).id}`; c().swapDish(date, f.meal, { pick: key }); toast('Puesto en tu menú'); home(); });
  const like = (v) => attempt(() => { c().likeDish(id, v); toast(v > 0 ? 'Saldrá más a menudo' : v < 0 ? 'No volverá a salir' : 'Guardado'); if (f.recipe) f.recipe.liked = v; if (v < 0 && !f.recipe) { c().swapDish(date, f.meal, { reason: 'otro' }); home(); } });
  show(backHead(r.name, back), h('div', { class: 'suma' }, h('b', {}, `${fmtInt(r.total.kcal)} kcal`), h('span', {}, `${fmtInt(r.total.protein)} g de proteína, ${fmtInt(r.total.carbs)} g de hidratos, ${fmtInt(r.total.fat)} g de grasa`)), h('p', { class: 'apagado' }, [s ? `${into}, ${s.time}` : null, r.minutes ? `Se hace en ${r.minutes} minutos` : null, s ? 'Cantidades ajustadas a lo que te queda hoy' : null].filter(Boolean).join('. ')),
    table(['Ingrediente', 'Cantidad', 'kcal'], [...r.items.map((i) => [i.name, i.unit_g ? `${grams(i)} (${fmt(i.grams)} ${i.unit})` : grams(i), fmtInt(i.kcal ?? (i.food ? (i.food.kcal * i.grams) / 100 : 0))]), ...(r.extras ?? []).map((x) => ({ cells: [x, 'al gusto', ''], cls: 'apagado' }))], ['Total', '', fmtInt(r.total.kcal)]), r.steps?.length ? [h('p', { class: 'apagado peq' }, 'Pesa en crudo y en seco, como en la etiqueta.'), h('h2', {}, 'Cómo se hace'), h('ol', { class: 'pasos' }, r.steps.map((x) => h('li', {}, x)))] : null,
    s ? [future ? null : h('button', { class: 'principal ancho grande', onclick: () => attempt(() => { c().eatPlanned(date, f.meal); toast('Apuntado'); home(); }) }, 'Me lo he comido'), h('div', { class: 'par' }, future ? null : h('button', { onclick: () => go({ view: 'revisar', items, foods: c().foods(), meal: f.meal }) }, 'Otras cantidades'), h('button', { onclick: () => go({ view: 'cambiar', meal: f.meal }) }, 'Cambiarlo'))]
      : [h('button', { class: 'principal ancho grande', onclick: put }, `Ponerlo en ${THE_MEAL[f.meal]}`), future ? null : h('button', { class: 'ancho', onclick: () => go({ view: 'revisar', items, foods: c().foods(), meal: f.meal }) }, 'Ya me lo he comido'), f.own ? null : h('button', { class: 'ancho', onclick: () => attempt(() => { c().saveDish(r); toast('Guardado en Mis platos'); }) }, 'Guardar en Mis platos')],
    id ? [h('p', { class: 'rotulo' }, '¿Te gusta este plato?'), choices([[1, 'Me gusta'], [0, 'Me da igual'], [-1, 'No más']], r.liked, like, { label: '¿Te gusta este plato?', cls: 'tres' })] : null,
    f.own ? h('button', { class: 'ancho borrar', onclick: () => { if (confirm(`¿Borrar ${r.name}?`)) attempt(() => { c().removeDish(r.id); toast('Borrado'); back(); }); } }, 'Borrar plato') : null);
}

// "No me apetece" o "no lo tengo": otros platos posibles, o decir qué quiero
function viewChange(f) {
  const date = app.state.date, s = c().menu(date).slots.find((x) => x.key === f.meal), now = s?.dish, list = c().otherDishes(date, f.meal).slice(0, 5), into = THE_MEAL[f.meal], today = date === c().today();
  const swap = (o, msg) => attempt(() => { c().swapDish(date, f.meal, o); toast(msg); home(); }), ask = (t) => { home(); return send(`Para ${into} de hoy: ${t}`, { place: 'comida' }); };
  show(top(`Cambiar ${into}`), now ? h('p', { class: 'apagado' }, `Ahora toca ${lower(now.name)}.`) : null,
    list.length ? [h('h2', {}, 'Puedes hacer'), h('ol', { class: 'recetas' }, list.map((d) => h('li', {}, h('button', { onclick: () => swap({ reason: 'no_apetece', pick: d.key }, 'Cambiado') }, h('strong', {}, d.name), h('span', { class: 'rec-num' }, h('b', {}, fmtInt(d.total.kcal)), ' kcal ', h('b', {}, fmtInt(d.total.protein)), ' g de proteína'), h('span', { class: 'apagado' }, `${recipeLine(d)}${d.minutes ? `. ${d.minutes} min` : ''}`)))))] : h('p', {}, 'No te queda otro plato guardado para esta comida.'),
    today && c().ai.ready ? h('section', {}, h('h2', {}, '¿Qué te apetece?'), composer({ id: 'antojo', placeholder: 'Algo frío y rápido, con huevo…', label: 'Qué te apetece', onSend: ask })) : null,
    now && !now.habit ? h('section', {}, h('h2', {}, '¿No tienes algo?'), h('p', { class: 'apagado' }, 'Tócalo y dejo de contar con ello hasta que lo vuelvas a marcar.'), h('div', { class: 'fichas' }, now.items.map((i) => h('button', { onclick: () => attempt(() => { c().setPantry(i.food_id, false); toast(`Sin ${lower(i.name)}: menú rehecho`); home(); }) }, i.name)))) : null,
    h('section', {}, now && !now.habit ? h('button', { class: 'ancho', onclick: () => swap({ reason: 'no_gusta' }, 'No volverá a salir') }, 'No me gusta: que no vuelva a salir') : null, h('button', { class: 'ancho', onclick: () => attempt(() => { c().skipMeal(date, f.meal, true); toast('Su parte pasa a las demás'); home(); }) }, `${today ? 'Hoy' : 'Ese día'} me salto ${into}`)));
}
