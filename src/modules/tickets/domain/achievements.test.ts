import { achievements, monday, weekStreak } from './achievements.js';

describe('insignias', () => {
  it('la semana empieza en lunes', () => {
    expect(monday('2026-12-28')).toBe('2026-12-28');
    expect(monday('2027-01-03')).toBe('2026-12-28');
  });

  it('la racha sigue viva en la semana que corre y se corta con un hueco', () => {
    const today = '2026-12-30';
    expect(weekStreak([], today)).toBe(0);
    expect(weekStreak(['2026-12-28', '2026-12-21'], today)).toBe(2);
    expect(weekStreak(['2026-12-21', '2026-12-14'], today)).toBe(2);
    expect(weekStreak(['2026-12-28', '2026-12-14'], today)).toBe(1);
    expect(weekStreak(['2026-12-14'], today)).toBe(0);
  });

  it('el avance no pasa de lo que pide', () => {
    const { badges } = achievements(
      { verified: 7, confirmed: 0, cityProducts: 24, weeks: [] },
      '2026-12-30',
    );
    expect(badges.map(({ have, need, earned }) => [have, need, earned])).toEqual([
      [1, 1, true],
      [5, 5, true],
      [7, 25, false],
      [0, 5, false],
      [24, 25, false],
    ]);
  });
});
