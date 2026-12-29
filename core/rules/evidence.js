import { weeklyVolume } from './exercises.js';
import { kc } from '../util.js';

// En qué se basa cada regla. Norma del proyecto: nada se recomienda sin fuente comprobada.
// level: 'solido' (metaanálisis o consenso), 'razonable' (apoyo parcial), 'costumbre' (práctica
// de entrenadores, sin prueba directa), 'aviso' (la evidencia pide cuidado o contradice el plan).
// Fuentes leídas en PubMed el 28 y el 29-12-2026 (el Compendio, además, en su web). Al añadir una, léela antes: no se cita de memoria.
const pm = (id, label) => ({ id, label, url: `https://pubmed.ncbi.nlm.nih.gov/${id}/` });

export const SOURCES = {
  saw: pm(26423706, 'Saw y otros, 2016: preguntar cómo te sientes, revisión'),
  rpe: pm(29163016, 'Haddad y otros, 2017: esfuerzo percibido de la sesión, revisión'),
  acsm26: pm(41843416, 'Colegio Americano de Medicina del Deporte (ACSM), 2026: 137 revisiones'),
  acsm09: pm(19204579, 'ACSM, 2009: modelos de progresión'),
  pelland: pm(41343037, 'Pelland y otros, 2026: series por semana, metaanálisis'),
  robinson: pm(38970765, 'Robinson y otros, 2024: cercanía al fallo, metaanálisis'),
  halperin: pm(34542869, 'Halperin y otros, 2022: precisión del RIR, metaanálisis'),
  singer: pm(39205815, 'Singer y otros, 2024: descanso entre series, metaanálisis'),
  schumann: pm(34757594, 'Schumann y otros, 2022: fuerza y cardio juntos, metaanálisis'),
  halonen: pm(39364857, 'Halonen y otros, 2024: parar 10 semanas y volver'),
  bosquet: pm(23347054, 'Bosquet y otros, 2013: efecto de dejar de entrenar, metaanálisis'),
  transicion: pm(32929321, 'Regla 50/30/20/10 de NSCA y CSCCa, explicada en HSS Journal, 2020'),
  carga: pm(27535989, 'Comité Olímpico Internacional, 2016: carga y lesiones'),
  delphi: pm(37730925, 'Bell y otros, 2023: consenso de entrenadores sobre descargas'),
  coleman: pm(38274324, 'Coleman y otros, 2024: ensayo sobre la semana de descarga'),
  garthe: pm(21558571, 'Garthe y otros, 2011: ritmo de bajada en deportistas de élite'),
  murphy: pm(34623696, 'Murphy y Koehler, 2022: déficit y músculo, metaanálisis'),
  morton: pm(28698222, 'Morton y otros, 2018: proteína y fuerza, metaanálisis'),
  helmsProt: pm(24092765, 'Helms y otros, 2014: proteína en déficit'),
  comidas: pm(29497353, 'Schoenfeld y Aragon, 2018: proteína por comida'),
  superavit: pm(37914977, 'Helms y otros, 2023: superávit pequeño o grande'),
  hall: pm(23774459, 'Hall y Chow, 2013: por qué falla la regla de las 7.700 kcal'),
  reds: pm(37752011, 'Comité Olímpico Internacional, 2023: déficit de energía en el deporte (REDs)'),
  debate: pm(39287777, 'Revisión crítica de 2024: ¿existe el síndrome REDs?'),
  uefa: pm(33097528, 'UEFA, 2021: nutrición en el fútbol'),
  hidratos: pm(40261535, 'Revisión de 2025 sobre hidratos en futbolistas'),
  bia: pm(41718193, 'Oliver y otros, 2026: fiabilidad de las básculas de impedancia'),
  ritmos: pm(24504358, 'Orsama y otros, 2014: el peso cambia según el día de la semana'),
  pasos: pm(40713949, 'Ding y otros, 2025: pasos diarios y salud, metaanálisis'),
  sueno: pm(33144349, 'Consenso de expertos, 2021: el sueño del deportista'),
  isquios: pm(30808663, 'van Dyk y otros, 2019: prevención de lesiones de isquios, metaanálisis'),
  lauersen: pm(30131332, 'Lauersen y otros, 2018: la fuerza previene lesiones, metaanálisis'),
  aguaDia: pm(30563134, 'Armstrong y Johnson, 2018: agua al día, con las cifras de la autoridad europea (EFSA)'),
  acsmAgua: pm(17277604, 'ACSM, 2007: ejercicio y reposición de líquidos'),
  belval: pm(31324008, 'Belval y otros, 2019: hidratación práctica para cada deporte'),
  sudor: pm(31230518, 'Barnes y otros, 2019: cuánto suda cada deportista, 1.303 casos'),
  fpf: pm(34527279, 'Federación Portuguesa de Fútbol, 2021: consenso de nutrición'),
  kenefick: pm(29368181, 'Kenefick, 2018: beber con plan o según la sed'),
  hiponatremia: pm(28316971, 'Hew-Butler y otros, 2017: el peligro de beber de más'),
  cheuvront: pm(15673099, 'Cheuvront y otros, 2004: cuánto cambia el peso de una mañana a otra'),
  bhutani: pm(28676555, 'Bhutani y otros, 2017: de qué están hechos los cambios de peso en 2 semanas'),
  glucogeno: pm(25911631, 'Fernández-Elías y otros, 2015: los hidratos se guardan con agua'),
  sal: pm(28414302, 'Rakova y otros, 2017: con más sal, el cuerpo guarda agua'),
  zheng: pm(25521523, 'Zheng y otros, 2015: pesarse a menudo, revisión'),
  benn: pm(26742706, 'Benn y otros, 2016: cómo nos afecta pesarnos, metaanálisis'),
  wing: pm(8788323, 'Wing y otros, 1996: ensayo con menús detallados y lista de la compra'),
  conlin: pm(34187492, 'Conlin y otros, 2021: dieta flexible o rígida en gente que entrena'),
  cioffi: pm(30583725, 'Cioffi y otros, 2018: comer menos a días o todos los días, metaanálisis'),
  block: pm(23704170, 'Block y otros, 2013: calorías calculadas a ojo en restaurantes de comida rápida'),
  harvey: pm(30801989, 'Harvey y otros, 2019: apuntar a menudo, 142 personas'),
  reposo: pm(25275434, 'ten Haaf y Weijs, 2014: gasto en reposo de deportistas de 18 a 35 años'),
  compendio: pm(38242596, 'Compendio de Actividades Físicas, 2024: lo que gasta cada actividad'),
  digestion: pm(15507147, 'Westerterp, 2004: lo que cuesta digerir'),
  pretemporada: pm(41760574, 'Futbolistas profesionales en pretemporada, 2026: gasto medido con agua marcada'),
  eredivisie: pm(30773995, 'Brinkmans y otros, 2019: gasto medido en 41 futbolistas de la liga holandesa'),
  premier: pm(28050927, 'Anderson y otros, 2017: gasto medido en futbolistas de la Premier League'),
  futsal: pm(26808850, 'Wilke y otros, 2016: entrenos de fútbol sala profesional'),
  boxeo: pm(21217532, 'Arseneau y otros, 2011: lo que exige cada ejercicio de boxeo'),
  cadencia: pm(30654810, 'Tudor-Locke y otros, 2019: pasos por minuto y gasto'),
  relojes: pm(30194221, "O'Driscoll y otros, 2020: lo que fallan pulseras y relojes, metaanálisis"),
  iphone: pm(30626569, 'Amagasa y otros, 2019: cómo cuenta los pasos el iPhone'),
  ahorro: pm(34453886, 'Careau y otros, 2021: el cuerpo compensa lo que te mueves, 1.754 personas'),
  kilo: pm(17848938, 'Hall, 2008: cuántas calorías cuesta perder un kilo'),
  kiloReal: pm(22257646, 'Heymsfield y otros, 2012: calorías por kilo perdido, semana a semana'),
  bascula28: pm(21562087, 'Hall y Chow, 2011: saber lo que comes a partir del peso'),
  sanghvi: pm(26040640, 'Sanghvi y otros, 2015: el mismo método, comprobado en 140 personas'),
  apuntar: pm(31920966, 'Burrows y otros, 2019: casi todos apuntamos de menos, 59 estudios'),
};

export const LEVELS = { solido: 'Respaldo sólido', razonable: 'Respaldo parcial', costumbre: 'Práctica habitual, sin prueba directa', aviso: 'Ojo aquí' };

// Las cifras propias (series, calorías, proteína) salen del plan guardado en el móvil.
export function evidenceFor(plan, targets, bodyWeight) {
  const v = weeklyVolume(plan.routine), bw = bodyWeight ?? plan.profile.peso_inicial_kg ?? null, es = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  const names = Object.entries(v).filter(([, x]) => x.total >= 1).sort((a, b) => b[1].total - a[1].total).map(([g, x]) => `${g} ${es(x.total)}`);
  const per = bw ? `Son ${es(targets.proteinMin / bw)}-${es(targets.proteinMax / bw)} g por kilo. ` : '';
  const two = bw ? ` (en tu caso, ${es(bw * 0.02)} kg)` : '';
  const sports = Object.values(plan.schedule).flat().some((i) => i.type === 'futbol' || i.type === 'partido');
  return [
    { area: 'Entrenamiento', items: [
      { id: 'volumen', level: 'solido', title: 'Series por semana', text: `Para ganar músculo ayudan 10 o más series semanales por grupo. Tu plan completo, contando a la mitad las que solo ayudan: ${names.join(', ')}.`, src: ['acsm26', 'pelland'] },
      { id: 'rir', level: 'solido', title: 'Dejar repeticiones en reserva (RIR)', text: 'Para el músculo conviene acercarse al fallo; para la fuerza apenas influye. No hace falta llegar a fallar. Y casi todos calculamos mal: solemos tener una repetición más de la que creemos.', src: ['robinson', 'acsm26', 'halperin'] },
      { id: 'progresion', level: 'razonable', title: 'Subir peso al llegar al tope', text: 'La guía clásica es subir entre un 2 y un 10 % cuando te sobran repeticiones. Con pesos ligeros, el salto mínimo puede ser más: la app te avisa cuando pasa del 10 %.', src: ['acsm09'] },
      { id: 'descanso', level: 'razonable', title: 'Descansar entre series', text: 'Más de 60 segundos parece algo mejor para el músculo, y pasar de 90 no añade mucho. En series muy pesadas, de 6 repeticiones o menos, se recomiendan de 3 a 5 minutos.', src: ['singer', 'acsm09'] },
      { id: 'vuelta', level: 'razonable', title: 'Volver poco a poco tras un parón', text: 'Las guías de vuelta empiezan al 50 % del volumen y suben hasta el 100 % en la quinta semana. Lo perdido vuelve rápido: en un estudio con principiantes, tras 10 semanas parados, la fuerza y el tamaño se recuperaron pronto.', src: ['transicion', 'halonen', 'bosquet'] },
      { id: 'sesenta', level: 'costumbre', title: 'Empezar al 60 % y bajar un 5 %', text: 'No hay estudios que fijen esos números. Son puntos de partida prudentes: lo que manda es que te salga el RIR marcado.', src: ['bosquet'] },
      { id: 'descarga', level: 'costumbre', title: 'Semana de descarga', text: 'Los entrenadores suelen hacerla cada 4-6 semanas, pero la prueba es floja. En un ensayo, parar del todo una semana no ayudó al músculo y se ganó menos fuerza. Por eso aquí se reducen series y no se para.', src: ['delphi', 'coleman'] },
      { id: 'concurrente', level: 'solido', title: 'Juntar fuerza y cardio', text: 'No frena el músculo ni la fuerza máxima. Sí puede restar algo de explosividad si van en la misma sesión; con 3 horas o más entre medias, no se vio ese efecto.', src: ['schumann'] },
      ...(plan.profile.sin_pierna && sports ? [{ id: 'pierna', level: 'aviso', title: 'Un plan sin pierna haciendo deporte', text: 'Aquí la evidencia no acompaña: el trabajo de fuerza reduce las lesiones deportivas y los programas de prevención reducen cerca de la mitad las de isquios. Es tu decisión y la app no te propondrá ejercicios. Coméntalo con el preparador físico o el fisio de tu club.', src: ['isquios', 'lauersen'] }] : []),
      { id: 'carga', level: 'aviso', title: 'Cambios bruscos de carga', text: 'Son un factor de riesgo de lesión. Si vuelves de un parón, entra poco a poco en todo: gimnasio, deporte de equipo y cardio.', src: ['carga', 'transicion'] },
    ] },
    { area: 'Comida y peso', items: [
      { id: 'ritmo', level: 'solido', title: 'Bajar despacio', text: 'En deportistas de élite, bajar un 0,7 % del peso por semana permitió ganar músculo; al doble de velocidad, no. Pasar de unas 500 kcal de déficit al día frena la ganancia de músculo.', src: ['garthe', 'murphy'] },
      { id: 'proteina', level: 'solido', title: `${targets.proteinMin}-${targets.proteinMax} g de proteína en 4 comidas`, text: `${per}A partir de 1,6 g no se gana más músculo en general, y en déficit conviene ir algo por encima. Repartirla en 4 comidas de al menos 0,4 g por kilo es una recomendación razonable.`, src: ['morton', 'helmsProt', 'comidas'] },
      { id: 'energia', level: 'aviso', title: 'Comer lo suficiente para lo que entrenas', text: `Tu objetivo es de ${kc(targets.kcal)} kcal. Comer poco para lo que gastas perjudica la salud y el rendimiento, y no hay un número que avise con seguridad. Señales posibles: cansancio que no se va, peor rendimiento, dormir mal o menos deseo sexual. Hay debate entre expertos y pueden tener otras causas, así que no te diagnostiques: si aparecen, consulta a un médico o dietista-nutricionista deportivo.`, src: ['reds', 'debate'] },
      ...(sports ? [{ id: 'hidratos', level: 'solido', title: 'Hidratos para el deporte de equipo', text: 'Para futbolistas se recomiendan de 3 a 8 g de hidratos por kilo al día, ajustados al entrenamiento y a los partidos. Dentro de tus calorías, pon más arroz, pasta, pan o patata los días de más carga.', src: ['uefa', 'hidratos'] }] : []),
      { id: 'menu', level: 'razonable', title: 'Tener el menú pensado', text: 'En un ensayo con mujeres con sobrepeso, quienes recibieron un menú detallado y lista de la compra perdieron más peso en 6 meses: 12 kg frente a 8. Y cambiar un plato por otro no estropea nada: en gente que entrena, una dieta flexible y una rígida dieron el mismo resultado.', src: ['wing', 'conlin'] },
      { id: 'fuera', level: 'razonable', title: 'Comer fuera, calculado a ojo', text: 'Al comer fuera calculamos de menos: 175 kcal de media en comida rápida, y más cuanto más grande es el menú. Por eso la app estima con raciones reales y lo marca como estimado. Apuntar varias veces al día se asocia a mejores resultados, aunque no sea perfecto.', src: ['block', 'harvey'] },
      { id: 'compensar', level: 'razonable', title: 'Si un día te pasas', text: 'Cuenta la media, no un día: comer mucho menos unos días y normal los otros dio la misma pérdida de peso que comer un poco menos siempre. Si te pasas, lo que queda del día va más ligero y mañana vuelves al plan. Sin ayunos.', src: ['cioffi'] },
      { id: 'medias', level: 'razonable', title: 'Decidir con medias semanales', text: 'El peso sube el fin de semana y baja entre semana sin que cambie tu grasa. Pésate cada semana los mismos días para que las medias se puedan comparar.', src: ['ritmos'] },
      { id: 'mantenimiento', level: 'razonable', title: 'Mantenimiento y después construir', text: 'Las 450 kcal que se suman al llegar al objetivo son una estimación gruesa: el gasto cambia al adelgazar y se corrige mirando el peso. Para construir, un superávit grande suma sobre todo grasa, así que uno pequeño tiene sentido.', src: ['hall', 'superavit'] },
      { id: 'bascula', level: 'aviso', title: 'Medir grasa y músculo con báscula', text: 'Las de impedancia fallan mucho en una persona concreta: hasta 15-20 puntos entre un extremo y otro en el porcentaje de grasa. Mira la tendencia de varios meses, no una medición suelta. La app no decide nada con ellas.', src: ['bia'] },
    ] },
    { area: 'Lo que gastas y lo que comes', items: [
      { id: 'gasto', level: 'razonable', title: 'Cómo se calcula lo que gastas', text: 'Se suma lo que gasta tu cuerpo en reposo, con una fórmula hecha con deportistas de 18 a 35 años; el día normal; los pasos; el deporte, y un 10 % de digestión. Es una estimación y puede fallar un 10 % o más. Sirve de referencia que a futbolistas profesionales se les han medido, de media, entre 3.170 y 3.570 kcal al día.', src: ['reposo', 'compendio', 'digestion', 'pretemporada', 'eredivisie', 'premier'] },
      { id: 'gasto_deporte', level: 'razonable', title: 'Fútbol, boxeo, gimnasio y pasos', text: `Un entreno de fútbol cuesta entre 7 y 9,5 veces lo que gastas en reposo, según lo duro que te haya parecido; un partido, 9,5. El boxeo, entre 5,8 y 7,8. Las pesas, entre 3,5 y 5: el tope es más bajo que el del Compendio, que es 6, ${plan.profile.sin_pierna ? 'porque no llevas pierna' : 'para no pasarse'}. Andar a 100 pasos por minuto son unas 3 veces el reposo. Los relojes y las pulseras también fallan, y mucho según la actividad.`, src: ['compendio', 'futsal', 'boxeo', 'cadencia', 'relojes'] },
      { id: 'gasto_ahorro', level: 'razonable', title: 'No todo lo que te mueves se suma', text: 'Cuando te mueves más, el cuerpo ahorra en otras cosas. En 1.754 personas, de cada 100 kcal de actividad solo 72 acababan sumando al total del día. Por eso se resta un 28 %. Es una media: cambia de una persona a otra.', src: ['ahorro'] },
      { id: 'kilo', level: 'razonable', title: 'Cuántas calorías son un kilo', text: 'Un kilo de grasa corporal guarda unas 7.700 kcal. Pero no todo lo que se pierde es grasa: en hombres a dieta se midieron unas 6.100 por kilo, y las primeras semanas todavía menos, porque se va agua. Con pesas y proteína se pierde sobre todo grasa, así que la app usa 7.700.', src: ['kiloReal', 'kilo', 'garthe'] },
      { id: 'balance', level: 'razonable', title: 'Corregir el gasto con tu báscula', text: 'Lo que comes y lo que cambia tu peso dicen lo que gastas de verdad. El método está comprobado frente a mediciones de laboratorio, pero pide pesarse a menudo durante más de 4 semanas; por eso la app espera y corrige poco a poco. Cuánto se fía de cada cosa es una decisión de la app, no de un estudio. Y ojo: casi todo el mundo apunta de menos. Si falta comida, parecerá que gastas menos.', src: ['bascula28', 'sanghvi', 'apuntar'] },
    ] },
    { area: 'Agua y báscula', items: [
      { id: 'agua', level: 'razonable', title: 'Cuánta agua al día', text: 'En Europa se consideran adecuados 2,5 litros al día para un hombre, contando la que lleva la comida, que suele ser entre un cuarto y un tercio. De ahí salen los 2 litros de bebida de base, más lo que se suele sudar en cada entreno. No hay una cifra exacta para cada persona: en reposo, la sed es buena guía.', src: ['aguaDia', 'kenefick'] },
      { id: 'agua_deporte', level: 'solido', title: 'Beber antes y después de entrenar', text: `La idea es empezar bien hidratado y no perder más del 2 % de tu peso${two}. Un futbolista suda cerca de 1 litro por hora, pero cambia mucho de uno a otro: pésate antes y después un día y lo sabrás. Luego, 1,5 litros por cada kilo perdido, en 2-4 horas.`, src: ['acsmAgua', 'belval', 'sudor', 'fpf'] },
      { id: 'agua_tope', level: 'aviso', title: 'Beber de más también es malo', text: 'El riñón elimina entre medio litro y 1 litro por hora. Beber muy por encima de la sed al hacer deporte puede bajar el sodio de la sangre, y eso es peligroso. No acabes nunca un entreno pesando más que al empezar.', src: ['hiponatremia', 'kenefick'] },
      { id: 'pesarse', level: 'razonable', title: 'Cuándo pesarte', text: 'Al levantarte, después del baño y antes de beber o comer, los mismos días cada semana. De una mañana a otra, el peso de un hombre activo se mueve cerca de medio kilo. Pesarse a menudo se asocia a controlarlo mejor y, en general, no a problemas de ánimo, aunque no a todo el mundo le sienta igual: si te agobia, dímelo y lo espaciamos.', src: ['cheuvront', 'ritmos', 'zheng', 'benn'] },
      { id: 'agua_noche', level: 'razonable', title: 'No dejar de beber para pesar menos', text: 'Un litro de agua pesa 1 kilo hasta que lo eliminas. Dejar de beber por la noche baja el número, no la grasa. Una cena con más hidratos o más sal lo sube: cada gramo de hidrato que guardas lleva unos 3 de agua. En dos semanas, más del 80 % de lo que cambia el peso no es grasa. Con tu objetivo cumplido, parar un par de horas antes de dormir solo sirve para no levantarte: eso es sentido común.', src: ['bhutani', 'glucogeno', 'sal'] },
    ] },
    { area: 'Recuperación', items: [
      { id: 'sensaciones', level: 'solido', title: 'Decir cómo te sientes', text: 'Preguntar al deportista por sus sensaciones refleja la carga de entrenamiento con más sensibilidad que muchas medidas objetivas, como el pulso o la sangre. Por eso la app te lo pregunta cada día.', src: ['saw'] },
      { id: 'esfuerzo', level: 'solido', title: 'Puntuar el esfuerzo de cada sesión', text: 'Multiplicar los minutos por el esfuerzo que sentiste (de 1 a 10) es una forma válida de medir la carga, y sirve igual para el gimnasio, el fútbol o el boxeo.', src: ['rpe'] },
      { id: 'pasos', level: 'razonable', title: `${kc(plan.targets.steps)} pasos de media`, text: 'No hay un número mágico: con unos 7.000 al día ya se ve la mayor parte del beneficio para la salud. Si vas cargado, quitar cinta es lo primero con sentido. El iPhone cuenta de menos cuando no lo llevas encima: un 12 % menos en un estudio.', src: ['pasos', 'iphone'] },
      { id: 'sueno', level: 'razonable', title: 'Dormir', text: 'Dormir habitualmente menos de 7 horas se asocia a más infecciones. Cada deportista necesita una cantidad distinta: guíate por cómo te levantas. Sobre la siesta todavía falta investigación.', src: ['sueno'] },
    ] },
  ];
}

// Lo que puede usar el entrenador (la IA) al aconsejar: solo esto y los datos del usuario.
// "pierna" no va: lo decide el usuario y no hay que sacarlo cada semana.
export const principlesFor = (plan, targets, bw) => evidenceFor(plan, targets, bw).flatMap((a) => a.items).filter((i) => i.id !== 'pierna').map((i) => ({ id: i.id, title: i.title, level: LEVELS[i.level], text: i.text }));
