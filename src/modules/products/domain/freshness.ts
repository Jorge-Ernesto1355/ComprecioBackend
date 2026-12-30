/** Cuánto dura vigente un precio, según lo que es. Estimado: ajústalo con datos reales. */
import { addDays } from '@/shared/time/business-day.js';
import { categoryOf } from './categories.js';
import { RECENT_DAYS } from './product.js';

/** La fruta y la carne cambian de precio cada semana; lo empacado, mucho menos. */
const DAYS: Record<string, number> = {
  'frutas-verduras': 10,
  'carnes-pescados': 14,
  'pan-tortillas': 30,
  'lacteos-huevo': 30,
};

export const freshDays = (name: string) => DAYS[categoryOf(name)] ?? RECENT_DAYS;

/** Desde qué día es vigente, si lo de vigencia más larga lo es desde `since`. */
export const freshSince = (name: string, since: string) =>
  addDays(since, RECENT_DAYS - freshDays(name));
