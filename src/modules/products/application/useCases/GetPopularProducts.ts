import { addDays, businessDay } from '@/shared/time/business-day.js';
import { RECENT_DAYS } from '../../domain/product.js';
import type { PopularOnly, ProductRepository } from '../ports/ProductRepository.js';

export class GetPopularProducts {
  constructor(private readonly repository: ProductRepository) {}

  execute(now = new Date(), city?: string, only: Omit<PopularOnly, 'scanned'> = {}) {
    const scanned = new Date(now.getTime() - RECENT_DAYS * 86_400_000);
    return this.repository.popular(addDays(businessDay(now), -RECENT_DAYS), 5, city, {
      ...only,
      scanned,
    });
  }
}
