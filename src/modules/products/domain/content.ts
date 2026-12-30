/** Cuánto trae la presentación, para comparar por litro, kilo o pieza. */
import { isMeasure } from './normalize.js';

export interface Content {
  amount: number;
  unit: 'litro' | 'kilo' | 'pieza';
}

/** null si el nombre no lo dice, si dice dos medidas o si ya es justo una unidad. */
export function contentOf(key: string): Content | null {
  const words = key.split(' ');
  const measures = words.filter(isMeasure);
  const packs = words.filter((word) => /^\d+PZ$/.test(word));
  if (measures.length > 1 || packs.length > 1) return null;
  const pieces = packs.length ? parseInt(packs[0]!, 10) : 1;
  const [measure] = measures;
  // Enteros hasta el final: 3 piezas de 355 ml son 1.065, no 1.0649999.
  const amount = measure
    ? Math.round(parseFloat(measure) * pieces * 1000) / 1_000_000
    : packs.length
      ? pieces
      : 0;
  if (amount <= 0 || amount === 1) return null;
  return { amount, unit: !measure ? 'pieza' : measure.endsWith('ML') ? 'litro' : 'kilo' };
}
