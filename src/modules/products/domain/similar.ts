import { VARIANTS } from './abbreviations.js';
import { isMedicine, sameMedicine } from './medicines.js';
import { isMeasure } from './normalize.js';

const LINKS = new Set(['CON', 'SIN']);

/** Un paquete de 6 de 355 ml no es una pieza de 355 ml. */
const isSize = (word: string) => isMeasure(word) || /^\d+PZ$/.test(word);

const split = (key: string) => {
  const words = key.split(' ');
  return {
    words: words.filter((word) => !isSize(word)),
    measure: words.filter(isSize).sort().join(' '),
  };
};

/** "COCA 600" sin unidad puede ser la de 600 ml, no la de 2.5 L. */
const otherSize = (bare: ReturnType<typeof split>, full: ReturnType<typeof split>) => {
  const size = bare.words.find((word) => /^\d{3}$/.test(word));
  return !!size && !bare.measure && !!full.measure && parseFloat(full.measure) !== Number(size);
};

/** La misma palabra, o una abreviatura de 4 letras o más de ella. */
const matches = (a: string, b: string) =>
  a === b || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b));

/**
 * Puede que sean el mismo (no se juntan, se sugieren): un nombre contiene al otro, comparten
 * 2 palabras idénticas o más y la medida no se contradice. Recibe claves canónicas.
 */
export function similar(a: string, b: string): boolean {
  const first = split(a);
  const second = split(b);
  if ((isMedicine(a) || isMedicine(b)) && !sameMedicine(a, b)) return false;
  if (first.measure && second.measure && first.measure !== second.measure) return false;
  if (otherSize(first, second) || otherSize(second, first)) return false;
  // La light o sin azúcar no es la regular.
  const has = (words: string[], variant: string) => words.includes(variant);
  if (VARIANTS.some((v) => has(first.words, v) !== has(second.words, v))) return false;
  const [small, big] =
    first.words.length <= second.words.length
      ? [first.words, second.words]
      : [second.words, first.words];
  // Las iguales primero, para que un prefijo no le quite la pareja a otra palabra.
  const free = [...big];
  const pending = small.filter((word) => {
    const at = free.indexOf(word);
    if (at >= 0) free.splice(at, 1);
    return at < 0;
  });
  const contained = pending.every((word) => {
    const at = free.findIndex((other) => matches(word, other));
    if (at >= 0) free.splice(at, 1);
    return at >= 0;
  });
  // Con una sola idéntica, «CAFE SOLUBLE» se parecería a «CAFETERA SOLUBLE».
  const same = small.filter((word) => !LINKS.has(word) && !pending.includes(word));
  return contained && same.length >= 2;
}

/** Las palabras que sirven para buscar candidatos, recortadas para alcanzar abreviaturas. */
export const similarStems = (key: string) => [
  ...new Set(
    split(key)
      .words.filter((word) => !LINKS.has(word))
      .map((word) => word.slice(0, 4)),
  ),
];
