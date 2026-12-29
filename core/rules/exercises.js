// Catálogo de ejercicios de tren superior y core. El plan de cada uno elige de aquí.
// load: 'externa' (barra, máquina o polea), 'mancuernas' (kg de cada una), 'corporal'
// (lastre; negativo = ayuda) o 'sin_carga'. visual: qué foto lo representa.
// group/helps: músculo principal y los que ayudan (cuentan media serie).
const e = (name, load, visual, group, helps = []) => ({ name, load, visual, group, helps });

export const EXERCISES = {
  dominadas: e('Dominadas', 'corporal', 'dominadas', 'espalda', ['biceps']),
  remo_pecho_apoyado: e('Remo con pecho apoyado', 'externa', 'asiento', 'espalda', ['biceps', 'hombro posterior']),
  jalon_neutro: e('Jalón neutro', 'externa', 'neutro', 'espalda', ['biceps']),
  jalon_ancho: e('Jalón al pecho', 'externa', 'neutro', 'espalda', ['biceps']),
  jalon_una_mano: e('Jalón a una mano', 'externa', 'mango', 'espalda', ['biceps']),
  remo_sentado_polea: e('Remo sentado en polea', 'externa', 'neutro', 'espalda', ['biceps', 'hombro posterior']),
  remo_mancuerna: e('Remo con mancuerna', 'mancuernas', 'mancuerna', 'espalda', ['biceps', 'hombro posterior']),
  pullover_polea: e('Pullover en polea', 'externa', 'cuerda', 'espalda'),
  curl_inclinado: e('Curl inclinado', 'mancuernas', 'mancuerna', 'biceps'),
  curl_barra: e('Curl con barra', 'externa', 'barra', 'biceps'),
  curl_martillo: e('Curl martillo', 'mancuernas', 'mancuerna', 'biceps'),
  curl_polea: e('Curl en polea', 'externa', 'mango', 'biceps'),
  press_pecho_maquina: e('Press de pecho en máquina', 'externa', 'asiento', 'pecho', ['triceps']),
  press_inclinado_mancuernas: e('Press inclinado con mancuernas', 'mancuernas', 'mancuerna', 'pecho', ['triceps']),
  press_inclinado_barra: e('Press inclinado con barra', 'externa', 'barra', 'pecho', ['triceps']),
  press_banca: e('Press de banca', 'externa', 'barra', 'pecho', ['triceps']),
  fondos: e('Fondos', 'corporal', 'fondos', 'pecho', ['triceps']),
  aperturas_polea_alta: e('Aperturas en polea de arriba abajo', 'externa', 'mango', 'pecho'),
  aperturas_maquina: e('Aperturas en máquina', 'externa', 'asiento', 'pecho'),
  triceps_cabeza_polea: e('Tríceps por encima de la cabeza en polea', 'externa', 'cuerda', 'triceps'),
  triceps_cuerda: e('Extensión de tríceps en polea con cuerda', 'externa', 'cuerda', 'triceps'),
  triceps_cabeza: e('Tríceps por encima de la cabeza', 'mancuernas', 'mancuerna', 'triceps'),
  press_militar: e('Press militar con mancuernas', 'mancuernas', 'mancuerna', 'hombro', ['triceps']),
  laterales_polea: e('Elevaciones laterales en polea', 'externa', 'mango', 'hombro lateral'),
  laterales: e('Elevaciones laterales', 'mancuernas', 'mancuerna', 'hombro lateral'),
  pajaros: e('Pájaros', 'mancuernas', 'mancuerna', 'hombro posterior'),
  face_pull: e('Face pull', 'externa', 'cuerda', 'hombro posterior'),
  rueda_abdominal: e('Rueda abdominal', 'sin_carga', 'rueda', 'core'),
  press_pallof: e('Press Pallof', 'externa', 'mango', 'core'),
  crunch_polea: e('Crunch en polea', 'externa', 'cuerda', 'core'),
};

export const defaultIncrement = (load) => (load === 'mancuernas' ? 2 : 2.5);
// Descanso por defecto entre series, en segundos (ver evidence.js, "descanso")
export const defaultRest = (repsMax) => (repsMax <= 6 ? 180 : repsMax <= 10 ? 120 : 90);

// Series semanales por músculo: directas y contando a la mitad las que ayudan
export function weeklyVolume(routine) {
  const out = {};
  for (const day of Object.values(routine)) for (const x of day.exercises) {
    const ex = EXERCISES[x.id]; if (!ex) continue;
    (out[ex.group] ??= { direct: 0, total: 0 }).direct += x.sets; out[ex.group].total += x.sets;
    for (const g of ex.helps) (out[g] ??= { direct: 0, total: 0 }).total += x.sets / 2;
  }
  return out;
}
