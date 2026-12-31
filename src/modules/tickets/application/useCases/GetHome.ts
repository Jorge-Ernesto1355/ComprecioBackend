import { RECENT_DAYS } from '@/modules/products/domain/product.js';
import { AppError } from '@/shared/errors/app-error.js';
import { addDays, businessDay, monthRange } from '@/shared/time/business-day.js';
import { hashDeviceToken } from '../../domain/deviceToken.js';
import { achievements } from '../../domain/achievements.js';
import { cheapestIn, monthSummary, mostBought } from '../../domain/home.js';
import { reviewTicket } from '../../domain/review.js';
import type { HomeRepository } from '../ports/HomeRepository.js';

const AVERAGE_DAYS = 90;

export class GetHome {
  constructor(private readonly repository: HomeRepository) {}

  async execute(token: string | undefined, now = new Date()) {
    const device = hashDeviceToken(token);
    const today = businessDay(now);
    const [month, bounds, purchases, offers] = await Promise.all([
      this.summary(device, today),
      this.repository.monthBounds(device, monthRange(today).start, today),
      this.repository.purchases(device, 5),
      this.repository.offers(device, addDays(today, -RECENT_DAYS)),
    ]);
    return {
      month,
      ...bounds,
      mostBought: mostBought(purchases),
      cheapestIn: cheapestIn(offers),
    };
  }

  /** El resumen de un mes (AAAA-MM) que no sea futuro. */
  async month(token: string | undefined, month: string, now = new Date()) {
    const device = hashDeviceToken(token);
    const today = businessDay(now);
    const current = today.slice(0, 7);
    if (month > current) throw new AppError('El mes no es válido', 400, 'INVALID_MONTH');
    return this.summary(device, month === current ? today : `${month}-01`);
  }

  async achievements(token: string | undefined, now = new Date()) {
    const data = await this.repository.contributions(hashDeviceToken(token));
    return achievements(data, businessDay(now));
  }

  async review(token: string | undefined, clientId: string) {
    const data = await this.repository.review(hashDeviceToken(token), clientId);
    if (!data) throw new AppError('No existe ese ticket', 404, 'NOT_FOUND');
    return reviewTicket(data);
  }

  async usual(token: string | undefined) {
    return this.repository.usual(hashDeviceToken(token));
  }

  /** `day` es hoy para el mes en curso y el día 1 para uno pasado. */
  private async summary(device: string, day: string) {
    const range = monthRange(day);
    const data = await this.repository.month(device, {
      ...range,
      averagesSince: addDays(day, -AVERAGE_DAYS),
    });
    return { start: range.start, ...monthSummary(data) };
  }
}
