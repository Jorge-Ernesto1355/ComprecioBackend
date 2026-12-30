import { compareBasket, type BasketPrice } from './basket.js';

const items = [
  { productId: 'leche', name: 'Leche', quantity: 2 },
  { productId: 'arroz', name: 'Arroz', quantity: 1 },
];
const price = (store: string, productId: string, value: number, extra = {}): BasketPrice => ({
  productId,
  storeKey: store.toUpperCase(),
  store,
  price: value,
  date: '2026-12-01',
  old: false,
  ...extra,
});

describe('canasta', () => {
  it('la incompleta no gana aunque sume menos', () => {
    const result = compareBasket(items, [
      price('Oxxo', 'arroz', 5),
      price('Ley', 'leche', 28),
      price('Ley', 'arroz', 40),
      price('Soriana', 'leche', 30),
      price('Soriana', 'arroz', 41),
    ]);
    expect(result.stores.map((s) => [s.store, s.total, s.complete])).toEqual([
      ['Ley', 96, true],
      ['Soriana', 101, true],
      ['Oxxo', 5, false],
    ]);
    expect(result.cheapest).toBe(0);
    expect(result.stores[2]!.missing).toEqual(['leche']);
  });

  it('sin dos completas y vigentes no hay más barata', () => {
    const one = [price('Ley', 'leche', 28), price('Ley', 'arroz', 40)];
    expect(compareBasket(items, one).cheapest).toBeNull();
    const old = [...one, price('Soriana', 'leche', 1, { old: true }), price('Soriana', 'arroz', 1)];
    const result = compareBasket(items, old);
    expect(result.cheapest).toBeNull();
    expect(result.stores.find((s) => s.store === 'Soriana')!.old).toEqual(['leche']);
  });

  it('solo dice cuál es la más barata dentro de un mismo lugar', () => {
    const at = (store: string, value: number, extra: object) => [
      price(store, 'leche', value, extra),
      price(store, 'arroz', value, extra),
    ];
    const tijuana = at('Soriana', 10, { city: 'Tijuana, B.C.' });
    const culiacan = [
      ...at('Ley', 20, { city: 'Culiacán, Sin.' }),
      ...at('Chedraui', 30, { city: 'CULIACAN SIN' }),
    ];
    expect(compareBasket(items, [...tijuana, ...culiacan]).cheapest).toBeNull();
    // Sin ciudad en el ticket o en línea aparece, pero no gana.
    const doubtful = [...at('Oxxo', 1, {}), ...at('Walmart', 2, { online: true }), ...culiacan];
    const result = compareBasket(items, doubtful, 'culiacan sin');
    expect(result.stores[result.cheapest!]!.store).toBe('Ley');
  });

  it('junta la misma ciudad escrita de dos formas', () => {
    const result = compareBasket(items, [
      price('Ley', 'leche', 20, { city: 'Culiacán, Sin.' }),
      price('Ley', 'arroz', 30, { city: 'CULIACAN SIN' }),
    ]);
    expect(result.stores).toHaveLength(1);
  });

  it('avisa del precio con membresía y no mezcla ciudades ni la tienda en línea', () => {
    const result = compareBasket(items, [
      price('Sams', 'leche', 20, { promo: 'socio', city: 'Culiacán' }),
      price('Sams', 'arroz', 30, { city: 'Mazatlán' }),
      price('Sams', 'arroz', 31, { online: true }),
    ]);
    expect(result.stores).toHaveLength(3);
    expect(result.stores.every((s) => !s.complete)).toBe(true);
    expect(result.stores.flatMap((s) => s.conditions)).toEqual([
      { productId: 'leche', promo: 'socio' },
    ]);
  });
});
