/** «MERMELADA FRESA» sin tamaño puede ser la de 270 g o la de 350 g: con esa duda no se une. */
import { createHash } from 'node:crypto';
import { categoryOf } from './categories.js';
import { lacksLabel } from './medicines.js';
import { isMeasure } from './normalize.js';

const isSize = (word: string) => isMeasure(word) || /^\d+PZ$/.test(word) || /^\d{3,}$/.test(word);

/** "CON" no dice cuál es; la dosis de una medicina sí. */
const isSpecific = (word: string) => word !== 'CON' && /^([A-ZÑ]{2,}|\d+MG$)/.test(word);

export const lacksSize = (key: string) => !key.split(' ').some(isSize);

/** La fruta, la verdura y la carne se venden sin presentación. */
const FRESH = ['frutas-verduras', 'carnes-pescados'];

/**
 * Hay duda si el nombre es de un producto muy concreto, o si se conocen 2 productos con tamaño o
 * más que podrían ser este: traen todas sus palabras, aunque a una la haya cortado la orilla.
 */
export function ambiguous(name: string, key: string, sized: Iterable<string[]>): boolean {
  if (lacksLabel(key)) return true;
  if (!lacksSize(key) || FRESH.includes(categoryOf(name))) return false;
  const words = key.split(' ');
  // Con clase, marca y variedad escritas, lo que falta es la presentación: se cortó o se omitió.
  if (words.filter(isSpecific).length > 2) return true;
  const seen = new Set<string>();
  for (const other of sized) {
    const missing = words.filter((word) => !other.includes(word));
    const cut = missing[0];
    if (missing.length > 1 || (cut && !other.some((word) => word.startsWith(cut)))) continue;
    seen.add(other.join(' '));
    if (seen.size > 1) return true;
  }
  return false;
}

/** Marca de las claves propias; ninguna clave normal la trae. */
export const OWN = '?';

/**
 * Clave de un nombre con duda: solo se junta con lo que el mismo teléfono compró en la misma
 * tienda. No se publica ni se compara con lo de nadie más.
 */
export const ownKey = (key: string, tokenHash: string, storeKey: string | null) =>
  `${key} ${OWN}${createHash('sha256')
    .update(`${tokenHash} ${storeKey ?? ''}`)
    .digest('hex')
    .slice(0, 16)}`;

/** Las dos palabras más largas alcanzan para buscar candidatos aunque una venga cortada. */
export const longestWords = (key: string) =>
  key
    .split(' ')
    .sort((a, b) => b.length - a.length)
    .slice(0, 2);
