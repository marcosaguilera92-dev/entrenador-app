// "En qué se basa": cada regla con su nivel de respaldo y sus estudios.
import { app, h, show, backHead } from './ui.js';
import { SOURCES, LEVELS } from '../core/rules/evidence.js';

export function viewEvidencia(id) {
  show(backHead('En qué se basa', () => history.back()), h('p', { class: 'apagado' }, 'Cada regla del plan, con lo que dicen los estudios y cuánto respaldo tiene. Un estudio habla de promedios: no sustituye a un profesional que te conozca.'),
    app.core.evidence().map((a) => h('section', {}, h('h2', {}, a.area), a.items.map((i) => h('article', { class: `prueba${i.id === id ? ' señalada' : ''}`, id: `e-${i.id}` }, h('h3', {}, i.title), h('p', { class: `nivel ${i.level}` }, LEVELS[i.level]), h('p', {}, i.text), h('ul', {}, i.src.map((k) => h('li', {}, h('a', { href: SOURCES[k].url, target: '_blank', rel: 'noopener noreferrer' }, SOURCES[k].label)))))))),
    h('p', { class: 'apagado peq' }, 'Fuentes leídas en PubMed en diciembre de 2026, casi siempre su resumen oficial. Están en inglés.'));
  if (id) requestAnimationFrame(() => document.getElementById(`e-${id}`)?.scrollIntoView({ block: 'start' }));
}
