import { addDays, businessDay, monthRange } from './business-day.js';

describe('días en Mazatlán', () => {
  it('la madrugada UTC todavía es el día anterior', () => {
    expect(businessDay(new Date('2026-03-01T05:00:00Z'))).toBe('2026-02-28');
    expect(businessDay(new Date('2026-03-01T08:00:00Z'))).toBe('2026-03-01');
  });

  it('calcula meses y restas sin correr fechas', () => {
    expect(monthRange('2026-12-29')).toEqual({ start: '2026-12-01', end: '2027-01-01' });
    expect(monthRange('2026-02-01')).toEqual({ start: '2026-02-01', end: '2026-03-01' });
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
