import { addDays, businessDay } from '@/shared/time/business-day.js';
import { searchTerms } from '../../domain/normalize.js';
import { RECENT_DAYS } from '../../domain/product.js';
import type { ProductRepository } from '../ports/ProductRepository.js';

export class SearchProducts {
  constructor(private readonly repository: ProductRepository) {}

  async execute(query: string, now = new Date(), city?: string) {
    const terms = searchTerms(query);
    if (!terms) return [];
    const since = addDays(businessDay(now), -RECENT_DAYS);
    const found = await (city
      ? this.repository.search(terms, since, 8, false, city)
      : this.repository.search(terms, since, 8));
    // Solo si nada coincide se perdonan errores de dedo.
    return found.length ? found : this.repository.search(terms, since, 8, true, city);
  }
}
