/** Qué se le puede decir a alguien de su ticket. Sin con qué comparar, no se afirma nada. */
import { CONDITIONAL } from '@/modules/products/domain/basket.js';
import { freshDays } from '@/modules/products/domain/freshness.js';
import { addDays } from '@/shared/time/business-day.js';
import { money } from './home.js';

export interface ReviewLine {
  productId: string;
  name: string;
  quantity: number;
  /** Lo que de verdad se pagó por unidad. */
  price: number;
  offer: boolean;
}

/** Último precio de un producto en una tienda, como lo publica `latestPrices`. */
export interface ReviewPrice {
  productId: string;
  storeKey: string;
  store: string;
  price: number;
  date: string;
  promo: string | null;
  cityKey: string | null;
  online: boolean;
}

/** Un renglón de una compra propia anterior. */
export interface PastLine {
  productId: string;
  ticketId: string;
  quantity: number;
  price: number;
  offer: boolean;
  date: string;
  storeKey: string | null;
  cityKey: string | null;
  online: boolean;
}

export interface ReviewData {
  day: string;
  storeKey: string | null;
  cityKey: string | null;
  online: boolean;
  /** Solo los renglones que sirven: con producto, sin duda y con precio. */
  lines: ReviewLine[];
  prices: ReviewPrice[];
  /** De la compra más nueva a la más vieja, solo anteriores al ticket. */
  past: PastLine[];
}

/** Varios renglones del mismo producto son uno: cantidad total y precio promedio. */
function merged(lines: { quantity: number; price: number; offer: boolean }[]) {
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const paid = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  return { quantity, price: money(paid / quantity), offer: lines.some((line) => line.offer) };
}

export function reviewTicket({ day, storeKey, cityKey, online, lines, prices, past }: ReviewData) {
  const products = [...Map.groupBy(lines, (line) => line.productId)].map(([productId, own]) => ({
    productId,
    name: own[0]!.name,
    ...merged(own),
  }));
  // Sin saber dónde fue la compra no hay contra qué compararla.
  const comparable = cityKey && storeKey && !online;
  const stores = new Map<
    string,
    {
      store: string;
      items: { productId: string; name: string; paid: number; price: number; date: string }[];
      saving: number;
    }
  >();
  let compared = 0;
  // Neto contra el promedio: lo que se ganó menos lo que se pagó de más.
  let difference = 0;
  const averaged = new Set<string>();
  const elsewhere: {
    productId: string;
    name: string;
    store: string;
    /** Todo lo que compró de ese producto: piezas o kilos. */
    quantity: number;
    paid: number;
    price: number;
    saving: number;
    date: string;
  }[] = [];
  for (const product of comparable ? products : []) {
    const days = freshDays(product.name);
    const near = prices.filter(
      (one) =>
        one.productId === product.productId &&
        !one.online &&
        one.cityKey === cityKey &&
        one.storeKey !== storeKey &&
        !(one.promo && CONDITIONAL.has(one.promo)) &&
        one.date >= addDays(day, -days) &&
        one.date <= addDays(day, days),
    );
    if (!near.length) continue;
    compared += 1;
    // `latestPrices` ya trae un solo precio por tienda en la ciudad.
    const average = near.reduce((sum, one) => sum + one.price, 0) / near.length;
    difference += (average - product.price) * product.quantity;
    for (const one of near) averaged.add(one.storeKey);
    const [low] = near.toSorted((a, b) => a.price - b.price || a.store.localeCompare(b.store));
    const saving = money((product.price - low!.price) * product.quantity);
    if (saving >= 1) {
      elsewhere.push({
        productId: product.productId,
        name: product.name,
        store: low!.store,
        quantity: Math.round(product.quantity * 1000) / 1000,
        paid: product.price,
        price: low!.price,
        saving,
        date: low!.date,
      });
    }
    for (const one of near) {
      if (one.price >= product.price) continue;
      const found = stores.get(one.storeKey) ?? { store: one.store, items: [], saving: 0 };
      found.items.push({
        productId: product.productId,
        name: product.name,
        paid: product.price,
        price: one.price,
        date: one.date,
      });
      found.saving += (product.price - one.price) * product.quantity;
      stores.set(one.storeKey, found);
    }
  }
  const [best] = [...stores.values()].sort(
    (a, b) => b.saving - a.saving || a.store.localeCompare(b.store),
  );

  const rises = products
    .flatMap((product) => {
      if (!storeKey || product.offer) return [];
      const same = past.filter(
        (line) =>
          line.productId === product.productId &&
          line.storeKey === storeKey &&
          line.cityKey === cityKey &&
          line.online === online &&
          line.date < day &&
          line.date >= addDays(day, -365),
      );
      const [last] = same;
      if (!last) return [];
      const before = merged(same.filter((line) => line.ticketId === last.ticketId));
      const amount = money(product.price - before.price);
      if (before.offer || amount < 2 || amount < before.price * 0.05) return [];
      return [{ productId: product.productId, name: product.name, amount, since: last.date }];
    })
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    .slice(0, 5);

  return {
    products: products.length,
    compared,
    cheaper: best && money(best.saving) >= 1 ? { ...best, saving: money(best.saving) } : null,
    rises,
    average: compared ? { difference: money(difference), stores: averaged.size } : null,
    elsewhere: elsewhere.sort((a, b) => b.saving - a.saving || a.name.localeCompare(b.name)),
  };
}
