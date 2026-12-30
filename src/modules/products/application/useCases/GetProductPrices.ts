import { addDays, businessDay } from '@/shared/time/business-day.js';
import { CATEGORY_LABELS, categoryOf } from '../../domain/categories.js';
import { contentOf } from '../../domain/content.js';
import { isByKilo, kiloKey } from '../../domain/normalize.js';
import { ProductNotFoundError, RECENT_DAYS } from '../../domain/product.js';
import { similar, similarStems } from '../../domain/similar.js';
import type { ProductRepository } from '../ports/ProductRepository.js';

const HISTORY_DAYS = 365;

export class GetProductPrices {
  constructor(private readonly repository: ProductRepository) {}

  async execute(id: string, now = new Date()) {
    const product = await this.repository.find(id);
    if (!product) throw new ProductNotFoundError();
    const { key, ...found } = product;
    const slug = categoryOf(found.name);
    const today = businessDay(now);
    return {
      ...found,
      unit: await this.unit(key, found.name),
      content: isByKilo(key, found.name) ? null : contentOf(key),
      category: { slug, label: CATEGORY_LABELS.get(slug)! },
      prices: await this.repository.prices(id),
      history: await this.repository.history(id, addDays(today, -HISTORY_DAYS), today),
      similar: await this.similar(product, now),
    };
  }

  /** Solo cuando hay duda: el mismo nombre también se vende por kilo, o el precio es por kilo. */
  private async unit(key: string, name: string) {
    if (isByKilo(key, name)) return 'kilo';
    return (await this.repository.hasKey(kiloKey(key))) ? 'pieza' : null;
  }

  private async similar({ id, key, name }: { id: string; key: string; name: string }, now: Date) {
    const stems = similarStems(key);
    if (stems.length < 2) return [];
    const matches = (await this.repository.candidates(id, stems, 50))
      .filter(
        (other) =>
          similar(key, other.key) &&
          // El precio por kilo no se compara con el de una pieza.
          isByKilo(key, name) === isByKilo(other.key, other.name),
      )
      .slice(0, 5);
    const prices = await this.repository.latest(matches.map((match) => match.id));
    const since = addDays(businessDay(now), -RECENT_DAYS);
    return matches.flatMap(({ id, name }) => {
      // Vienen de barato a caro: el mejor vigente y, si no hay, el más barato que se conoce.
      const own = prices.filter((price) => price.productId === id);
      const best = own.find((price) => price.date >= since) ?? own[0];
      return best ? [{ id, name, store: best.store, price: best.price, date: best.date }] : [];
    });
  }
}
