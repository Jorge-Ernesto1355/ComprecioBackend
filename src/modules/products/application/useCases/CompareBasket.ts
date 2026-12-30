import { addDays, businessDay } from '@/shared/time/business-day.js';
import { compareBasket } from '../../domain/basket.js';
import { freshSince } from '../../domain/freshness.js';
import { cityKey } from '../../domain/place.js';
import { ProductNotFoundError, RECENT_DAYS } from '../../domain/product.js';
import type { ProductRepository } from '../ports/ProductRepository.js';
import { findSimilar } from './GetProductPrices.js';

const MAX_SUBSTITUTES = 2;

export class CompareBasket {
  constructor(private readonly repository: ProductRepository) {}

  async execute(
    wanted: { productId: string; quantity: number }[],
    city: string | null,
    now = new Date(),
  ) {
    const products = await this.repository.many(wanted.map((item) => item.productId));
    const known = wanted.flatMap((item) => {
      const product = products.find((one) => one.id === item.productId);
      return product ? [{ ...product, ...item }] : [];
    });
    if (!known.length) throw new ProductNotFoundError();
    const since = addDays(businessDay(now), -RECENT_DAYS);
    const names = new Map(known.map((item) => [item.productId, item.name]));
    const prices = (await this.repository.latest([...names.keys()])).flatMap((price) => {
      // Lo de otra ciudad no sirve para ir de compras a la mía; sin ciudad, se avisa.
      if (city && price.city && cityKey(price.city) !== cityKey(city)) return [];
      return [{ ...price, old: price.date < freshSince(names.get(price.productId)!, since) }];
    });
    const result = compareBasket(known, prices, city);
    // Otros que podrían servir: se enseñan, nunca se suman solos.
    const missing = new Set(result.stores.flatMap((store) => store.missing));
    const substitutes = await Promise.all(
      known
        .filter((item) => missing.has(item.productId))
        .slice(0, 10)
        .map(async ({ id, key, name }) => ({
          productId: id,
          options: (await findSimilar(this.repository, { id, key, name }, now, city)).slice(
            0,
            MAX_SUBSTITUTES,
          ),
        })),
    );
    return {
      items: known.map(({ productId, name, quantity }) => ({ productId, name, quantity })),
      gone: wanted.flatMap((item) => (names.has(item.productId) ? [] : [item.productId])),
      ...result,
      substitutes: substitutes.filter((one) => one.options.length),
    };
  }
}
