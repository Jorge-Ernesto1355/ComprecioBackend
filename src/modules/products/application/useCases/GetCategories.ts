import { addDays, businessDay } from '@/shared/time/business-day.js';
import { CATEGORY_LABELS } from '../../domain/categories.js';
import { CategoryNotFoundError, RECENT_DAYS } from '../../domain/product.js';
import type { Cursor, ProductRepository } from '../ports/ProductRepository.js';

const MAX_PRODUCTS = 60;

export class GetCategories {
  constructor(private readonly repository: ProductRepository) {}

  /** Solo las que tienen productos, en el orden del súper. */
  async execute() {
    const counts = new Map(
      (await this.repository.categories()).map(({ slug, products }) => [slug, products]),
    );
    return [...CATEGORY_LABELS].flatMap(([slug, label]) => {
      const products = counts.get(slug);
      return products ? [{ slug, label, products }] : [];
    });
  }

  /** Una página; `next` se manda como `after` para pedir la que sigue. */
  async one(
    slug: string,
    now = new Date(),
    city?: string,
    { limit = MAX_PRODUCTS, after }: { limit?: number; after?: Cursor } = {},
  ) {
    const label = CATEGORY_LABELS.get(slug);
    if (!label) throw new CategoryNotFoundError();
    // Uno de más dice si hay otra página.
    const rows = await this.repository.inCategory(slug, limit + 1, after);
    const page = rows.slice(0, limit);
    const last = rows.length > limit ? page.at(-1) : undefined;
    const since = addDays(businessDay(now), -RECENT_DAYS);
    return {
      slug,
      label,
      products: await this.repository.withBestPrice(page, since, city),
      next: last ? `${last.uses}.${last.id}` : null,
    };
  }
}
