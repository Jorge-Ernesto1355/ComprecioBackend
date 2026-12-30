/** Deshacer una unión: el nombre separado conserva su ficha aunque las reglas lo juntarían. */
import { createHash } from 'node:crypto';
import { tidy } from './tidy.js';

/** Como se escribe en la caja, sin distinguir mayúsculas, acentos ni espacios de más. */
export const splitName = (name: string) =>
  tidy(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

/** `#` no aparece en ninguna clave normal. */
export const splitKey = (key: string, name: string) =>
  `${key} #${createHash('sha256').update(splitName(name)).digest('hex').slice(0, 12)}`;
