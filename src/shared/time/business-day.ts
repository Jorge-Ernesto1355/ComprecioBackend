export const TIMEZONE = 'America/Mazatlan';

const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** El día (AAAA-MM-DD) que es en Mazatlán en ese instante. */
export const businessDay = (instant: Date) => format.format(instant);

const easternmost = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Cancun',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** El día más adelantado de México en ese instante: Cancún va dos horas antes que Mazatlán. */
export const latestDay = (instant: Date) => easternmost.format(instant);

/** Suma días a una fecha sin hora; se calcula en UTC para que nunca se corra. */
export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Intervalo [start, end) del mes calendario de ese día. */
export function monthRange(day: string) {
  const start = `${day.slice(0, 7)}-01`;
  return { start, end: `${addDays(start, 31).slice(0, 7)}-01` };
}
