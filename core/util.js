// Errores, validaciones y base64. Sin nada del navegador: también corre en las pruebas.
import { parseDate } from './rules/dates.js';

// Error con un mensaje pensado para enseñarlo en pantalla
export class AppError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'AppError'; this.status = status; }
}

export function isoDate(v, name = 'fecha') {
  try { parseDate(v); return v; } catch { throw new AppError(`La ${name} no es válida`); }
}
export function num(v, { min, max, int = false, name, need = false }) {
  if (v === null || v === undefined || v === '') { if (need) throw new AppError(`Falta: ${name}`); return null; }
  const n = typeof v === 'boolean' ? NaN : Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) throw new AppError(`${name}: tiene que estar entre ${String(min).replace('.', ',')} y ${max}`);
  return n;
}
export function text(v, name, { optional = false, max = 100 } = {}) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) { if (optional) return null; throw new AppError(`Falta: ${name}`); }
  if (s.length > max) throw new AppError(`${name}: demasiado largo (máximo ${max} letras)`);
  return s;
}
export function oneOf(v, options, name) { if (!options.includes(v)) throw new AppError(`${name}: opción desconocida`); return v; }

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export function image(b, max = 10_000_000) {
  if (!IMAGE_TYPES.includes(b?.mediaType)) throw new AppError('Ese formato de imagen no vale. Usa JPG, PNG o WebP');
  if (typeof b.data !== 'string' || !b.data || b.data.length > max || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.data)) throw new AppError('La foto no ha llegado bien. Prueba otra vez');
  return { data: b.data, mediaType: b.mediaType };
}

export function toBase64(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
export const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const round = (v, d = 0) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
export const kc = (n) => n.toLocaleString('es-ES', { useGrouping: 'always' });
