import { findSwaps } from './swaps.js';

const row = (total: number, usual: number | null, quantity = 1) => ({
  quantity,
  unitPrice: total / quantity,
  total,
  usual,
});
const pairs = (items: ReturnType<typeof row>[]) => findSwaps(items).map((swap) => swap.items);

describe('precios cambiados de lugar', () => {
  it('señala los dos renglones si cambiados quedan en su precio', () => {
    expect(pairs([row(20, 20), row(40, 28), row(28, 40)])).toEqual([[1, 2]]);
  });

  it('distingue si cambió solo el importe o el renglón entero', () => {
    // 2 leches de $28 y 1 arroz de $40.
    expect(findSwaps([row(40, 28, 2), row(56, 40)])).toEqual([{ items: [0, 1], whole: false }]);
    // 4 refrescos de $40.50 y 1 paquete de $98.50, con todo y cantidad en el otro renglón.
    expect(findSwaps([row(98.5, 42), row(162, 100, 4)])).toEqual([{ items: [0, 1], whole: true }]);
  });

  it('con uno solo conocido, si el precio del vecino es casi exactamente el suyo', () => {
    expect(pairs([row(9, 31), row(30, null)])).toEqual([[0, 1]]);
    expect(pairs([row(30, null), row(9, 31)])).toEqual([[0, 1]]);
  });

  it.each([
    ['los dos subieron', [row(40, 28), row(57, 40)]],
    ['los dos bajaron', [row(14, 28), row(20, 40)]],
    ['diferencia normal entre tiendas', [row(30, 28), row(38, 40)]],
    ['no se conoce ninguno', [row(40, null), row(28, null)]],
    ['uno conocido, no tan lejos', [row(40, 28), row(28, null)]],
    ['uno conocido y el del vecino no le queda', [row(9, 31), row(20, null)]],
    ['los dos valen lo mismo', [row(28, 40), row(28, 20)]],
    ['un importe en cero', [row(0, 28), row(28, 40)]],
    ['no están juntos', [row(40, 28), row(20, 20), row(28, 40)]],
  ])('no señala nada si %s', (_, items) => expect(findSwaps(items)).toEqual([]));

  it('un renglón no se cambia con dos vecinos', () => {
    expect(pairs([row(40, 28), row(28, 40), row(40, 28)])).toEqual([[0, 1]]);
  });
});
