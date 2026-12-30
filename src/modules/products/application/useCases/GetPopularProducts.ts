import { addDays, businessDay } from '@/shared/time/business-day.js';
import { RECENT_DAYS } from '../../domain/product.js';
import type { ProductRepository } from '../ports/ProductRepository.js';

export class GetPopularProducts {
  constructor(private readonly repository: ProductRepository) {}

  execute(now = new Date(), city?: string) {
    return this.repository.popular(addDays(businessDay(now), -RECENT_DAYS), 5, city);
  }
}
