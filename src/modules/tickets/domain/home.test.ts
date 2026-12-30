import { cheapestIn, monthSummary, mostBought, type Purchase } from './home.js';

const item = (paid: number, average: number | null, regularPrice: number | null = null) => ({
  paid,
  quantity: 2,
  average,
  regularPrice,
});

describe('resumen del mes', () => {
  it('sin referencias el ahorro es null, nunca cero', () => {
    expect(
      monthSummary({ spent: 50, tickets: 1, items: [item(10, null), item(10, null, 0)] }),
    ).toEqual({
      spent: 50,
      tickets: 1,
      saved: null,
      comparedItems: 0,
    });
  });

  it('suma solo las diferencias a favor por cantidad', () => {
    const items = [item(10, 12.5), item(20, 15), item(8, null, 9.1), item(5, null)];
    // (12.5-10)*2 + 0 + (9.1-8)*2
    expect(monthSummary({ spent: 91, tickets: 2, items })).toEqual({
      spent: 91,
      tickets: 2,
      saved: 7.2,
      comparedItems: 3,
    });
  });
});

const buy = (ticketId: string, date: string, price: number, storeKey = 'A'): Purchase => ({
  productId: 'p',
  name: 'PAN',
  ticketId,
  storeKey,
  store: storeKey,
  price,
  date,
});

describe('lo que más compras', () => {
  it('el cambio solo compara contra la compra anterior en la misma tienda', () => {
    const [result] = mostBought([
      buy('3', '2026-03-03', 12),
      buy('2', '2026-03-02', 30, 'B'),
      buy('1', '2026-03-01', 10),
    ]);
    expect(result).toMatchObject({ times: 3, price: 12, change: { direction: 'up', amount: 2 } });
  });

  it('no hay cambio si el precio es igual, es otra tienda o es el mismo ticket', () => {
    const change = (list: Purchase[]) => mostBought(list)[0]!.change;
    expect(change([buy('2', '2026-03-02', 10), buy('1', '2026-03-01', 10)])).toBeNull();
    expect(change([buy('2', '2026-03-02', 10), buy('1', '2026-03-01', 8, 'B')])).toBeNull();
    expect(change([buy('1', '2026-03-02', 10), buy('1', '2026-03-02', 8)])).toBeNull();
  });
});

it('el cambio no se compara con una compra de hace más de un año', () => {
  const list = [buy('2', '2026-03-02', 18), buy('1', '2001-01-01', 6)];
  expect(mostBought(list)[0]!.change).toBeNull();
});

describe('más barato en', () => {
  const offer = (productId: string, store: string, price: number) => ({
    productId,
    name: productId,
    times: 1,
    store,
    price,
    date: '2026-03-01',
  });

  it('pide dos tiendas y descarta empates', () => {
    const offers = [
      offer('empate', 'A', 5),
      offer('empate', 'B', 5),
      offer('solo', 'A', 5),
      offer('ok', 'A', 8),
      offer('ok', 'B', 9.5),
    ];
    expect(cheapestIn(offers)).toEqual([
      expect.objectContaining({ productId: 'ok', store: 'A', difference: 1.5 }),
    ]);
  });
});
