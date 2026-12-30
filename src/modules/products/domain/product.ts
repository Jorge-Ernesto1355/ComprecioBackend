import { AppError } from '@/shared/errors/app-error.js';

/** Un precio más viejo que esto ya no se presume vigente. */
export const RECENT_DAYS = 60;

/**
 * Con al menos estos votos (teléfono y tienda), un precio muy lejos de la mediana no se compara.
 * Con menos, si uno es más de MAX_PRICE_RATIO veces otro, no se compara ninguno.
 */
export const PRICE_VOTES = 3;
export const MIN_PRICE_RATIO = 0.4;
export const MAX_PRICE_RATIO = 2.5;

/**
 * Con estos votos recientes en la misma tienda, un precio que se aleja del de los demás espera a
 * que otros lo confirmen. Una oferta sí puede alejarse.
 */
export const STORE_VOTES = 4;
export const STORE_DAYS = 14;
export const STORE_MIN_RATIO = 0.6;
export const STORE_MAX_RATIO = 1.6;

/**
 * Los primeros `FIRST_VOTES` que coinciden fijan el precio conocido. Para moverlo lejos hacen falta
 * el doble de personas y en días distintos: varias cuentas de acuerdo en una tarde no bastan.
 */
export const FIRST_VOTES = 3;
export const CHANGE_VOTES = 2;
export const CHANGE_DAYS = 3;

/** Lo que hay que cumplir para pagar el precio de oferta. */
export const PROMOS = ['2x1', '3x2', '4x3', 'segundo', 'socio', 'mayoreo', 'combo'] as const;
export type Promo = (typeof PROMOS)[number];

export interface StorePrice {
  store: string;
  price: number;
  date: string;
  /** Solo aparece si el ticket marcaba un precio normal más alto. */
  offer?: true;
  /** La condición de esa oferta, si se conoce. */
  promo?: Promo;
  /** Dónde está esa tienda. Sin ella no se sabe, y así se dice. */
  city?: string;
  /** Precio de un pedido en línea, no de la tienda. */
  online?: true;
}

/** En la ficha, además, cuántas personas subieron ese mismo precio. */
export interface PriceDetail extends StorePrice {
  people: number;
}

/** Los precios creíbles de una tienda, del más viejo al más nuevo. */
export interface StoreHistory {
  store: string;
  city?: string;
  online?: true;
  points: { date: string; price: number }[];
}

export interface ProductSummary {
  id: string;
  name: string;
  best: StorePrice | null;
  /** El precio es por kilo aunque el nombre no lo diga. */
  unit?: 'kilo';
}

export class CategoryNotFoundError extends AppError {
  constructor() {
    super('No se encontró la categoría', 404, 'CATEGORY_NOT_FOUND');
  }
}

export class ProductNotFoundError extends AppError {
  constructor() {
    super('No se encontró el producto', 404, 'PRODUCT_NOT_FOUND');
  }
}
