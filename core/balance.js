// Lo que como frente a lo que gasto, por día, semana y mes, junto a lo que dice la báscula.
import { AppError, num } from './util.js';
import { getSetting, setSetting } from './db.js';
import { addDays, daysBetween, minsOf, clockMins, today as todayOf } from './rules/dates.js';
import { dayEnergy, sportKcal, realFactor, kilosOf, rhythm } from './rules/energy.js';
import { MIN_WEIGHINS } from './rules/weight.js';
import { KINDS } from './rules/load.js';
import { getPlan, getStage, planFor, getTargets } from './context.js';
import { menuDay } from './menu.js';

const MONTH = 28, GUESS = 5000; // pasos que se suponen si no hay ninguno apuntado: un día de oficina

// Lo que hace falta para la fórmula. El sexo no viene en el plan: se pregunta una vez
export function bodyData(db) { const p = getPlan(db).profile, b = JSON.parse(getSetting(db, 'body', '{}')); return { height: b.height ?? p.altura_m ?? null, age: b.age ?? p.edad ?? null, sex: b.sex ?? null }; }
export function saveBody(db, b) {
  const old = bodyData(db), v = { height: num(b.height ?? old.height, { min: 1.2, max: 2.3, name: 'Altura en metros', need: true }), age: num(b.age ?? old.age, { min: 14, max: 90, int: true, name: 'Edad', need: true }), sex: b.sex ?? old.sex };
  if (v.sex !== null && !['h', 'm'].includes(v.sex)) throw new AppError('Elige una de las dos opciones'); setSetting(db, 'body', JSON.stringify(v));
}

// Todo lo apuntado entre dos fechas, día a día
function record(db, from, to) {
  const beltApart = getSetting(db, 'belt_apart') === '1', b = bodyData(db), body = { height: b.height ?? 1.75, age: b.age ?? 25, sex: b.sex }, by = (sql) => { const m = new Map(); for (const r of db.prepare(sql).all(from, to)) m.set(r.date, r); return m; };
  const eaten = by('SELECT date, SUM(kcal) kcal, COUNT(DISTINCT meal) meals FROM meal_entries WHERE date BETWEEN ? AND ? GROUP BY date'), skipped = by('SELECT date, COUNT(*) n FROM menu WHERE date BETWEEN ? AND ? AND skipped = 1 GROUP BY date'), logs = by('SELECT date, steps, sleep_h, weight FROM daily_log WHERE date BETWEEN ? AND ?'), acts = new Map();
  for (const a of db.prepare('SELECT date, kind, minutes, rpe FROM activities WHERE date BETWEEN ? AND ? ORDER BY id').all(from, to)) acts.set(a.date, [...(acts.get(a.date) ?? []), { ...a, name: KINDS[a.kind] ?? a.kind }]);
  let weight = db.prepare('SELECT weight FROM daily_log WHERE weight IS NOT NULL AND date < ? ORDER BY date DESC LIMIT 1').get(from)?.weight ?? [...logs.values()].find((l) => l.weight != null)?.weight ?? getPlan(db).profile.peso_inicial_kg ?? 75;
  const known = [...logs.values()].filter((l) => l.steps != null).map((l) => l.steps), usual = known.length ? Math.round(known.reduce((x, y) => x + y, 0) / known.length) : GUESS;
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
    const date = addDays(from, i), l = logs.get(date), e = eaten.get(date), meals = e?.meals ?? 0; weight = l?.weight ?? weight;
    return { date, beltApart, body: { ...body, weight }, weight: l?.weight ?? null, sleep: l?.sleep_h ?? null, steps: l?.steps ?? usual, guessed: l?.steps == null, sports: acts.get(date) ?? [], intake: e?.kcal ?? 0, complete: meals >= 3 || (meals >= 2 && meals + (skipped.get(date)?.n ?? 0) >= 4) };
  });
}

// La corrección con mi peso real mira 4 semanas, y nunca las 2 primeras del plan: al empezar se va sobre todo agua
function correction(days, end, start) {
  const list = days.filter((d) => d.date <= end && daysBetween(d.date, end) < MONTH && daysBetween(start, d.date) >= 14), x = (d) => daysBetween(list[0].date, d.date);
  return list.length ? realFactor(list.map((d) => ({ x: x(d), intake: d.complete ? d.intake : null, spend: dayEnergy(d).total })), list.filter((d) => d.weight != null).map((d) => ({ x: x(d), weight: d.weight }))) : { factor: 1, ready: false, weighins: 0, span: 0, days: 0 };
}
const average = (days, end) => { const w = days.filter((d) => d.weight != null && d.date <= end && daysBetween(d.date, end) < 7).map((d) => d.weight); return w.length >= MIN_WEIGHINS ? w.reduce((a, b) => a + b, 0) / w.length : null; };

// menu: el de ese día, si ya está calculado (es lo que más cuesta)
export function balanceView(db, date, now, menu = null) {
  const today = todayOf(now), isToday = date === today, end = isToday ? addDays(date, -1) : date, start = getPlan(db).start, all = record(db, addDays(end, -MONTH - 6), date), fix = correction(all, end, start), stage = getStage(db), missing = Object.entries(bodyData(db)).filter(([, v]) => v == null).map(([k]) => k);
  const rows = all.filter((d) => d.date <= end).map((d) => { const spend = dayEnergy({ ...d, factor: fix.factor }).total; return { date: d.date, intake: d.intake, complete: d.complete, spend, diff: d.complete ? d.intake - spend : null }; });
  const range = (n) => {
    const list = rows.slice(-n), full = list.filter((d) => d.complete), mean = (k) => (full.length ? full.reduce((a, d) => a + d[k], 0) / full.length : null), diff = full.length ? mean('diff') : null, now_ = average(all, end), then = average(all, addDays(end, -n));
    return { days: list, full: full.length, intake: mean('intake'), spend: full.length ? mean('spend') : list.reduce((a, d) => a + d.spend, 0) / list.length, diff, kilos: diff == null ? null : kilosOf(diff * n), scale: now_ != null && then != null ? now_ - then : null, rhythm: diff == null || full.length < 3 ? null : rhythm(diff, stage) };
  };
  return { date, isToday, missing, stage, target: getTargets(db).kcal, fix: { ready: fix.ready, odd: Boolean(fix.odd), percent: Math.round((fix.factor - 1) * 100), weighins: fix.weighins ?? null, from: addDays(start, 14 + 20) }, day: dayView(db, all.at(-1), now, fix.factor, menu), week: range(7), month: range(MONTH) };
}

// Un día con sus partes. Si es hoy, lo que falta se calcula con lo previsto: el horario (si el
// plan ya ha empezado), el menú y mis pasos de siempre
function dayView(db, d, now, factor, menu) {
  const isToday = d.date === todayOf(now), done = new Set(d.sports.map((s) => s.kind)), len = (i) => (i.end ? clockMins(i.end) - clockMins(i.start) : i.type === 'partido' ? 90 : 10);
  const plan = planFor(db, d.date), planned = (plan.week ? plan.items : []).filter((i) => !i.removed && KINDS[i.type] && !done.has(i.type) && (i.start || i.type === 'movilidad')).map((i) => ({ kind: i.type, name: i.label, minutes: len({ ...i, start: i.start ?? '09:00' }), rpe: null, planned: true }));
  const logged = db.prepare('SELECT steps FROM daily_log WHERE date = ?').get(d.date)?.steps ?? null, usual = db.prepare('SELECT AVG(steps) a FROM (SELECT steps FROM daily_log WHERE steps IS NOT NULL AND date < ? ORDER BY date DESC LIMIT 7)').get(d.date).a ?? GUESS, steps = isToday ? Math.max(logged ?? 0, Math.round(usual)) : d.steps;
  const e = dayEnergy({ ...d, steps, sports: [...d.sports, ...(isToday ? planned : [])], factor }), m = isToday ? menu ?? menuDay(db, d.date, now) : null, intake = isToday ? m.forecast.kcal : d.intake, so = isToday ? Math.min(1, Math.max(0, (minsOf(now) - 240) / 1440)) : 1;
  const real = dayEnergy({ ...d, steps: logged ?? 0, factor }), upTo = isToday ? (real.rest + real.light + real.digestion + real.fix) * so + (real.walk + real.sports.reduce((a, s) => a + s.kcal, 0)) - real.saved : e.total;
  return { date: d.date, spend: e.total, parts: e, steps, stepsGuessed: isToday ? (logged ?? 0) < steps : d.guessed, spendNow: upTo, intake, intakeNow: d.intake, complete: isToday || d.complete, diff: isToday || d.complete ? intake - e.total : null, forgotten: isToday ? [] : planned.filter((p) => p.kind !== 'movilidad' && p.kind !== 'cinta') };
}
// Lo que gasta una actividad concreta, para enseñarlo al apuntarla
export function activityKcal(db, date, a) { const [d] = record(db, date, date); return sportKcal(a, d.body); }

// En pocas palabras, para la IA
export function balanceText(db, date, now, menu = null) {
  const b = balanceView(db, date, now, menu), r = (n) => (n == null ? null : Math.round(n)), k = (x) => ({ dias_bien_apuntados: x.full, como_de_media_kcal: r(x.intake), gasto_de_media_kcal: r(x.spend), diferencia_kcal_al_dia: r(x.diff), equivale_a_kg: x.kilos == null ? null : Math.round(x.kilos * 10) / 10, la_bascula_dice_kg: x.scale == null ? null : Math.round(x.scale * 10) / 10 });
  return { hoy_previsto: { gasto_kcal: r(b.day.spend), comere_kcal: r(b.day.intake), diferencia_kcal: r(b.day.diff), de_ello_deporte_kcal: r(b.day.parts.sports.reduce((a, s) => a + s.kcal, 0)), pasos_kcal: r(b.day.parts.walk) }, ultimos_7_dias: k(b.week), ultimos_28_dias: k(b.month), corregido_con_su_peso: b.fix.ready ? `${b.fix.percent} %` : 'aún no hay datos suficientes' };
}
