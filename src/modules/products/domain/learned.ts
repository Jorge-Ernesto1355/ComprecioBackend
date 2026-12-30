/** Lo que se aprende de las correcciones de la gente, y cuándo basta. */

/** Personas distintas que corrigieron igual. */
export const LEARN_VOTES = 3;
/** De quienes corrigieron ese mismo nombre, cuántas deben coincidir. */
export const LEARN_SHARE = 0.75;

/** Tamaños, dosis y piezas. El cero de "ARR0Z" es una letra mal leída, no una cantidad. */
const digits = (text: string) =>
  text
    .split(/\s+/)
    .filter((word) => /^\d[\d.,/]*([A-Z]{1,5})?$/i.test(word))
    .map((word) => word.replace(/\D/g, ''))
    .join();

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

/**
 * null si la corrección no enseña nada. Una que cambia los números no se aprende: "500MG" por
 * "850MG" o "1L" por "2L" es otro producto.
 */
export function learnable(read: string | undefined, name: string): string | null {
  const text = read && plain(read);
  if (!text || text === plain(name) || digits(text) !== digits(name)) return null;
  return text;
}
