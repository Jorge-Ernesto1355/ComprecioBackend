import { describe, expect, it } from 'vitest';
import { reviewTicket, type ReviewData, type ReviewPrice } from './review.js';

const line = (productId: string, price: number, extra = {}) => ({
  productId,
  name: `ARROZ ${productId}`,
  quantity: 1,
  price,
  offer: false,
  ...extra,
});
const at = (productId: string, store: string, price: number, extra = {}): ReviewPrice => ({
  productId,
  storeKey: store.toUpperCase(),
  store,
  price,
  date: '2026-10-10',
  promo: null,
  cityKey: 'LOS MOCHIS',
  online: false,
  ...extra,
});
const before = (productId: string, price: number, extra = {}) => ({
  productId,
  ticketId: 'old',
  quantity: 1,
  price,
  offer: false,
  date: '2026-09-01',
  storeKey: 'LEY',
  cityKey: 'LOS MOCHIS',
  online: false,
  ...extra,
});
const data = (extra: Partial<ReviewData>): ReviewData => ({
  day: '2026-10-12',
  storeKey: 'LEY',
  cityKey: 'LOS MOCHIS',
  online: false,
  lines: [],
  prices: [],
  past: [],
  ...extra,
});

describe('revisión del ticket', () => {
  it('suma una sola tienda, la que más ahorra, sin contar doble los renglones repetidos', () => {
    const result = reviewTicket(
      data({
        lines: [line('a', 30), line('a', 34, { quantity: 3 }), line('b', 50)],
        prices: [at('a', 'Soriana', 28), at('b', 'Merza', 46), at('b', 'Soriana', 55)],
      }),
    );
    expect(result).toEqual({
      products: 2,
      compared: 2,
      cheaper: {
        store: 'Soriana',
        // (33 - 28) por 4 piezas.
        saving: 20,
        items: [{ productId: 'a', name: 'ARROZ a', paid: 33, price: 28, date: '2026-10-10' }],
      },
      rises: [],
      // a: (28 - 33) × 4 = -20; b: (50.5 - 50) = 0.5.
      average: { difference: -19.5, stores: 2 },
      elsewhere: [
        {
          productId: 'a',
          name: 'ARROZ a',
          store: 'Soriana',
          quantity: 4,
          paid: 33,
          price: 28,
          saving: 20,
          date: '2026-10-10',
        },
        expect.objectContaining({ productId: 'b', store: 'Merza', saving: 4 }),
      ],
    });
  });

  it('promedia una vez por tienda y resta lo pagado de más', () => {
    const prices = [at('a', 'Soriana', 40), at('a', 'Merza', 44), at('b', 'Soriana', 20)];
    const saved = reviewTicket(data({ lines: [line('a', 30, { quantity: 2 })], prices }));
    expect(saved.average).toEqual({ difference: 24, stores: 2 });
    expect(saved.elsewhere).toEqual([]);
    const more = reviewTicket(data({ lines: [line('b', 25, { quantity: 3 })], prices }));
    expect(more.average).toEqual({ difference: -15, stores: 1 });
    const mixed = reviewTicket(data({ lines: [line('a', 30), line('b', 25)], prices }));
    expect(mixed.average).toEqual({ difference: 7, stores: 2 });
    // Se redondea al final: tres veces un tercio de centavo es un centavo.
    const thirds = ['a', 'b', 'c'].flatMap((id) =>
      [10, 10, 10.01].map((price, i) => at(id, `T${i}`, price)),
    );
    const lines = ['a', 'b', 'c'].map((id) => line(id, 10));
    expect(reviewTicket(data({ lines, prices: thirds })).average?.difference).toBe(0.01);
  });

  it('dice dónde estaba más barato cada producto, desde $1, sin tope', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const prices = ids.map((id, i) => at(id, `Tienda ${id}`, 30 - (i + 1)));
    prices.push(at('a', 'Otra', 29.5), at('h', 'Otra', 29.1));
    const lines = [...ids, 'h'].map((id) => line(id, 30));
    const { elsewhere } = reviewTicket(data({ lines, prices }));
    expect(elsewhere.map((one) => [one.productId, one.store, one.saving])).toEqual(
      [...ids].reverse().map((id) => [id, `Tienda ${id}`, ids.indexOf(id) + 1]),
    );
  });

  it('sin precios con qué comparar no hay promedio ni lista', () => {
    const result = reviewTicket(data({ lines: [line('a', 30)] }));
    expect(result).toMatchObject({ compared: 0, average: null, elsewhere: [] });
  });

  it.each([
    ['la misma tienda', { storeKey: 'LEY' }],
    ['otra ciudad', { cityKey: 'CULIACAN' }],
    ['en línea', { online: true }],
    ['de socio', { promo: 'socio' }],
    ['un precio de mucho antes', { date: '2026-08-12' }],
    ['un precio de mucho después', { date: '2026-12-12' }],
  ])('no compara con %s', (_, extra) => {
    const prices = [at('a', 'Soriana', 10, extra)];
    const result = reviewTicket(data({ lines: [line('a', 30)], prices }));
    expect(result).toMatchObject({ compared: 0, cheaper: null });
  });

  it('sin ciudad, sin tienda o en línea no compara; menos de un peso no es ahorro', () => {
    const base = { lines: [line('a', 30)], prices: [at('a', 'Soriana', 10)] };
    for (const extra of [{ cityKey: null }, { storeKey: null }, { online: true }]) {
      expect(reviewTicket(data({ ...base, ...extra }))).toMatchObject({
        products: 1,
        compared: 0,
        cheaper: null,
      });
    }
    const prices = [at('a', 'Soriana', 29.5)];
    expect(reviewTicket(data({ ...base, prices }))).toMatchObject({ compared: 1, cheaper: null });
  });

  it('dice qué subió en la misma tienda desde la compra anterior, de más a menos', () => {
    const lines = ['a', 'b', 'c', 'd', 'e'].map((id) => line(id, 50));
    lines.push(line('f', 50, { offer: true }));
    const past = [
      before('a', 44),
      before('b', 40),
      // Menos del 5 % o menos de $2.
      before('c', 48.5),
      // La anterior fue oferta.
      before('d', 30, { offer: true }),
      // Solo en otra tienda.
      before('e', 30, { storeKey: 'SORIANA' }),
      before('f', 30),
    ];
    expect(reviewTicket(data({ lines, past })).rises).toEqual([
      { productId: 'b', name: 'ARROZ b', amount: 10, since: '2026-09-01' },
      { productId: 'a', name: 'ARROZ a', amount: 6, since: '2026-09-01' },
    ]);
    const old = [before('a', 30, { date: '2025-10-11' })];
    expect(reviewTicket(data({ lines, past: old })).rises).toEqual([]);
  });
});
