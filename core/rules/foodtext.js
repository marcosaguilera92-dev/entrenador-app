// Entiende frases como "una hamburguesa y 150 g de patatas" buscando en los alimentos
// guardados, sin IA. Lo que no reconoce lo devuelve en "unknown" para que lo estime la IA.

const NUMBERS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, medio: 0.5, media: 0.5 };
const UNITS = { g: 1, gr: 1, grs: 1, gramo: 1, gramos: 1, ml: 1, cl: 10, kg: 1000, kilo: 1000, kilos: 1000, l: 1000, litro: 1000, litros: 1000 };
const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'al', 'a', 'en', 'mi', 'mis']);
const QTY = `(\\d+(?:[.,]\\d+)?|${Object.keys(NUMBERS).join('|')})`;
const UNIT = `(${Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|')})`;

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
// Quita el plural: patatas → patata, yogures → yogur
const singular = (w) => (w.length > 4 && /[rlndzj]es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const words = (s) => plain(s).split(/[^a-z0-9%]+/).filter((w) => w && !STOP.has(w)).map(singular);
const number = (s) => NUMBERS[s] ?? Number(s.replace(',', '.'));

export function parsePart(raw) {
  const s = plain(raw).replace(/\s+/g, ' ');
  let m;
  if ((m = s.match(new RegExp(`^${QTY}\\s*${UNIT}\\.?\\s+(?:de\\s+)?(.+)$`)))) return { grams: number(m[1]) * UNITS[m[2]], count: null, name: m[3] };
  if ((m = s.match(new RegExp(`^(.+?)[\\s:]+\\(?${QTY}\\s*${UNIT}\\)?$`)))) return { grams: number(m[2]) * UNITS[m[3]], count: null, name: m[1] };
  if ((m = s.match(new RegExp(`^${QTY}\\s+(.+)$`)))) return { grams: null, count: number(m[1]), name: m[2] };
  return { grams: null, count: null, name: s };
}

// Alimentos guardados que encajan, del más al menos parecido
export function findFoods(name, foods) {
  const q = words(name);
  if (!q.length) return [];
  return foods.map((food) => {
    const own = words(food.name), all = new Set([...own, ...words(food.brand || '')]);
    if (!q.every((w) => all.has(w))) return null;
    const hits = own.filter((w) => q.includes(w)).length;
    return hits ? { food, score: hits / own.length } : null;
  }).filter(Boolean).sort((a, b) => b.score - a.score).map((x) => x.food);
}

// El mismo alimento con todas sus palabras (para fotos de platos: aquí no vale "parecido")
export function sameFood(name, foods) {
  const key = (s) => [...new Set(words(s))].sort().join(' ');
  return key(name) ? foods.find((f) => key(f.name) === key(name)) ?? null : null;
}

export function parseMeal(text, foods) {
  const parts = text.split(/\n|;|\+|,(?!\d)|\s+y\s+/i).map((s) => s.trim()).filter(Boolean);
  const items = [], unknown = [];
  for (const part of parts) {
    const p = parsePart(part);
    const found = findFoods(p.name, foods);
    if (!found.length) { unknown.push(part); continue; }
    const food = found[0];
    // Sin gramos escritos: unidades por la ración de la etiqueta; si no la hay, lo que se suele poner.
    // Si tampoco se sabe, se pregunta.
    const grams = p.grams ?? (food.serving_g ? Math.round((p.count ?? 1) * food.serving_g) : p.count == null ? food.usual_g ?? null : null);
    items.push({ food_id: food.id, grams, options: found.slice(0, 6).map((f) => f.id) });
  }
  return { items, unknown };
}

// ---------- Frases del día a día que se entienden sin IA ----------
const VERBS = { desayunado: 'desayuno', almorzado: 'comida', comido: null, tomado: null, merendado: 'merienda', cenado: 'cena' };
// "He cenado 200 g de arroz" → { meal: 'cena', rest: '200 g de arroz' }
export function stripTalk(raw) {
  const at = raw.trim().match(/^(?:en|para)\s+(?:el|la)\s+(desayuno|comida|merienda|cena)[,\s]+(?:me\s+)?(?:he\s+\w+\s+)?(.+)$/is); if (at) return { meal: at[1].toLowerCase(), rest: at[2].replace(/[.!]+$/, '') };
  const m = raw.trim().replace(/[.!]+$/, '').match(/^(?:(?:pues|hoy|ahora|y)[,\s]+)*(?:me\s+)?(?:he|acabo de)\s+(\w+)\s+(.+)$/is), verb = m && plain(m[1]);
  return m && verb in VERBS ? { meal: VERBS[verb], rest: m[2] } : { meal: null, rest: raw.trim().replace(/[.!]+$/, '') };
}
const GLASS = { vaso: 250, vasos: 250, botella: 500, botellas: 500, botellin: 330, botellines: 330 };
// "Medio litro de agua", "2 vasos de agua", "500 ml de agua" → mililitros. null si dice algo más
export function parseWater(raw) {
  const s = plain(raw).replace(/[.!]+$/, '').replace(/\s+/g, ' ').replace(/^(?:(?:pues|hoy|ahora) )*(?:me )?(?:(?:he|acabo de) (?:bebido|beber|tomado|tomar) )?/, '');
  const m = s.match(new RegExp(`^${QTY} ?(l|litros?|ml|cl|${Object.keys(GLASS).join('|')}) de agua$`)); if (!m) return null;
  const ml = Math.round(number(m[1]) * (GLASS[m[2]] ?? UNITS[m[2]])); return ml >= 10 && ml <= 5000 ? ml : null;
}
