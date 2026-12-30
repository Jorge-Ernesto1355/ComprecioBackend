import { addDays, businessDay } from '@/shared/time/business-day.js';
import { CATEGORY_LABELS, categoryOf } from '../../domain/categories.js';
import { CategoryNotFoundError, RECENT_DAYS } from '../../domain/product.js';
import type { ProductRepository } from '../ports/ProductRepository.js';

const MAX_PRODUCTS = 60;

export class GetCategories {
  constructor(private readonly repository: ProductRepository) {}

  /** Solo las que tienen productos, en el orden del súper. */
  async execute() {
    const groups = Map.groupBy(await this.repository.listed(), ({ name }) => categoryOf(name));
    return [...CATEGORY_LABELS].flatMap(([slug, label]) => {
      const products = groups.get(slug)?.length;
      return products ? [{ slug, label, products }] : [];
    });
  }

  async one(slug: string, now = new Date(), city?: string) {
    const label = CATEGORY_LABELS.get(slug);
    if (!label) throw new CategoryNotFoundError();
    const rows = (await this.repository.listed()).filter(({ name }) => categoryOf(name) === slug);
    const since = addDays(businessDay(now), -RECENT_DAYS);
    return {
      slug,
      label,
      products: await this.repository.withBestPrice(rows.slice(0, MAX_PRODUCTS), since, city),
    };
  }
}
