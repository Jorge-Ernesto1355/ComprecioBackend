/** Las cuentas del inicio. Nada se inventa: sin con qué comparar, no hay cifra. */
import { addDays } from '@/shared/time/business-day.js';

export interface MonthData {
  spent: number;
  /** Tickets del mes. */
  tickets: number;
  /** Renglones confiables del mes, con su precio de referencia si existe. */
  items: { paid: number; quantity: number; average: number | null; regularPrice: number | null }[];
}

/** Una compra de este teléfono. */
export interface Purchase {
  productId: string;
  name: string;
  ticketId: string;
  storeKey: string | null;
  store: string | null;
  price: number;
  date: string;
}

/** Último precio en una tienda de un producto que este teléfono ha comprado. */
export interface StoreOffer {
  productId: string;
  name: string;
  /** En cuántos tickets propios aparece. */
  times: number;
  store: string;
  price: number;
  date: string;
  /** Solo se comparan tiendas de la misma ciudad. */
  city?: string;
  cityKey?: string | null;
}

export const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function monthSummary({ spent, tickets, items }: MonthData) {
  let saved = 0;
  let comparedItems = 0;
  for (const item of items) {
    const reference = item.average ?? (item.regularPrice || null);
    if (reference === null) continue;
    comparedItems += 1;
    saved += Math.max(0, reference - item.paid) * item.quantity;
  }
  return {
    spent: money(spent),
    tickets,
    saved: comparedItems ? money(saved) : null,
    comparedItems,
  };
}

/** `purchases` llega de la compra más nueva a la más vieja. */
export function mostBought(purchases: Purchase[], limit = 5) {
  const byProduct = Map.groupBy(purchases, (purchase) => purchase.productId);
  return [...byProduct.values()]
    .map((list) => ({ list, times: new Set(list.map((p) => p.ticketId)).size }))
    .sort(
      (a, b) =>
        b.times - a.times ||
        b.list[0]!.date.localeCompare(a.list[0]!.date) ||
        a.list[0]!.name.localeCompare(b.list[0]!.name),
    )
    .slice(0, limit)
    .map(({ list, times }) => {
      const last = list[0]!;
      const before = list.find(
        (p) =>
          p.ticketId !== last.ticketId &&
          p.storeKey !== null &&
          p.storeKey === last.storeKey &&
          // De hace más de un año (o con el año mal leído) ya no dice si subió.
          p.date >= addDays(last.date, -365),
      );
      const difference = before ? money(last.price - before.price) : 0;
      return {
        productId: last.productId,
        name: last.name,
        times,
        price: last.price,
        store: last.store,
        date: last.date,
        change: difference
          ? {
              direction: difference > 0 ? ('up' as const) : ('down' as const),
              amount: Math.abs(difference),
            }
          : null,
      };
    });
}

/** `offers` llega de barato a caro. */
export function cheapestIn(offers: StoreOffer[], limit = 5) {
  const places = Map.groupBy(offers, (offer) => `${offer.productId}|${offer.cityKey ?? ''}`);
  const seen = new Set<string>();
  return (
    [...places.values()]
      .flatMap((group) => {
        const best = group[0];
        const next = group.find((offer) => offer.store !== best?.store);
        // Se necesitan dos tiendas y una más barata que la otra.
        if (!best || !next || money(next.price - best.price) <= 0) return [];
        return [{ best, next, difference: money(next.price - best.price) }];
      })
      .sort(
        (a, b) =>
          b.best.times - a.best.times ||
          b.difference - a.difference ||
          a.best.name.localeCompare(b.best.name),
      )
      // El mismo producto en dos ciudades ocupa un solo lugar: el de más diferencia.
      .filter(({ best }) => !seen.has(best.productId) && seen.add(best.productId))
      .slice(0, limit)
      .map(({ best, next, difference }) => ({
        productId: best.productId,
        name: best.name,
        store: best.store,
        price: best.price,
        date: best.date,
        ...(best.city && { city: best.city }),
        next: { store: next.store, price: next.price },
        difference,
      }))
  );
}
