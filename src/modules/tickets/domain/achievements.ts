/** Insignias y racha: premian aportes correctos, no cuántos se suben. Nada se guarda. */
import { addDays } from '@/shared/time/business-day.js';

export interface Contributions {
  /** Tickets distintos cuya suma cuadra, sin renglones ocultos por moderación. */
  verified: number;
  /** Precios propios que otra persona subió igual por esas fechas. */
  confirmed: number;
  /** Productos distintos con precio y ciudad conocida. */
  cityProducts: number;
  /** Lunes de cada semana con un ticket verificado, del más nuevo al más viejo. */
  weeks: string[];
}

const BADGES = [
  { id: 'primer-ticket', by: 'verified', need: 1 },
  { id: 'cinco-tickets', by: 'verified', need: 5 },
  { id: 'veinticinco-tickets', by: 'verified', need: 25 },
  { id: 'precios-confirmados', by: 'confirmed', need: 5 },
  { id: 'ayuda-a-tu-ciudad', by: 'cityProducts', need: 25 },
] as const;

/** Lunes de la semana de ese día. */
export function monday(day: string) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** Semanas seguidas. La que corre no la rompe: todavía puede llegar un ticket. */
export function weekStreak(weeks: string[], today: string) {
  const current = monday(today);
  let expected = weeks[0] === current ? current : addDays(current, -7);
  let streak = 0;
  for (const week of weeks) {
    if (week !== expected) break;
    streak += 1;
    expected = addDays(expected, -7);
  }
  return streak;
}

export function achievements(data: Contributions, today: string) {
  return {
    weeks: weekStreak(data.weeks, today),
    badges: BADGES.map(({ id, by, need }) => ({
      id,
      have: Math.min(data[by], need),
      need,
      earned: data[by] >= need,
    })),
  };
}
