import { readingHealth } from './readings.js';

const one = (now: number, nowMatched: number, before: number, beforeMatched: number) =>
  readingHealth([{ store: 'Ley', now, nowMatched, before, beforeMatched }])[0]!;

describe('cambio de formato de una cadena', () => {
  it('avisa si baja 20 puntos con tickets suficientes', () => {
    expect(one(30, 15, 100, 90)).toMatchObject({ current: 50, usual: 90, dropped: true });
    expect(one(20, 14, 20, 18)).toMatchObject({ current: 70, usual: 90, dropped: true });
  });

  it('no avisa con pocos tickets, si baja poco o si sube', () => {
    expect(one(19, 0, 100, 90).dropped).toBe(false);
    expect(one(30, 0, 19, 19).dropped).toBe(false);
    expect(one(100, 75, 100, 90).dropped).toBe(false);
    expect(one(100, 95, 100, 60).dropped).toBe(false);
    expect(one(0, 0, 0, 0)).toMatchObject({ current: null, usual: null, dropped: false });
  });
});
