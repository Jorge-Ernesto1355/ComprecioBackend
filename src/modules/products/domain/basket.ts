/** Cuánto cuesta la misma lista en cada tienda, sin esconder lo que le falta. */

import { cityKey } from './place.js';

export interface BasketItem {
  productId: string;
  name: string;
  quantity: number;
}

export interface BasketPrice {
  productId: string;
  storeKey: string;
  store: string;
  city?: string;
  online?: true;
  price: number;
  date: string;
  /** Ya no se presume vigente. */
  old: boolean;
  /** Precio que pide membresía, mayoreo u otra condición. */
  promo?: string;
}

/** Se paga solo si se cumple algo que esta lista no garantiza. */
export const CONDITIONAL = new Set(['socio', 'mayoreo', '2x1', '3x2', '4x3', 'segundo', 'combo']);

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const placeOf = (price: BasketPrice) =>
  [price.storeKey, cityKey(price.city) ?? '', price.online ? 'en línea' : ''].join('|');

export function compareBasket(
  items: BasketItem[],
  prices: BasketPrice[],
  city: string | null = null,
) {
  const stores = [...Map.groupBy(prices, placeOf).values()].map((own) => {
    const found = items.flatMap((item) => {
      const price = own.find((one) => one.productId === item.productId);
      return price ? [{ item, price }] : [];
    });
    const [{ store, city: where, online }] = own as [BasketPrice];
    return {
      store,
      ...(where && { city: where }),
      ...(online && { online }),
      total: money(found.reduce((sum, { item, price }) => sum + price.price * item.quantity, 0)),
      found: found.length,
      complete: found.length === items.length,
      missing: items
        .filter((item) => !found.some((one) => one.item === item))
        .map((i) => i.productId),
      old: found.filter(({ price }) => price.old).map(({ item }) => item.productId),
      conditions: found.flatMap(({ item, price }) =>
        price.promo && CONDITIONAL.has(price.promo)
          ? [{ productId: item.productId, promo: price.promo }]
          : [],
      ),
    };
  });
  // Primero a la que menos le falta: a una lista incompleta le cuesta menos porque le faltan cosas.
  stores.sort((a, b) => b.found - a.found || a.total - b.total || a.store.localeCompare(b.store));
  const wanted = cityKey(city);
  const complete = stores.filter(
    (one) =>
      one.complete && !one.old.length && (!wanted || (!one.online && cityKey(one.city) === wanted)),
  );
  const places = new Set(complete.map((one) => `${cityKey(one.city) ?? ''}|${!!one.online}`));
  return {
    stores,
    /** Solo gana una canasta completa y vigente, contra otra igual del mismo lugar. */
    cheapest: complete.length > 1 && places.size === 1 ? stores.indexOf(complete[0]!) : null,
  };
}
