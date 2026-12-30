import { findSwaps } from './swaps.js';

const row = (total: number, usual: number | null, quantity = 1) => ({
  quantity,
  unitPrice: total / quantity,
  total,
  usual,
});

describe('precios cambiados de lugar', () => {
  it('señala los dos renglones si cambiados quedan en su precio', () => {
    expect(findSwaps([row(20, 20), row(40, 28), row(28, 40)])).toEqual([[1, 2]]);
    // También con varias piezas: el importe es lo que se cambió.
    expect(findSwaps([row(40, 28, 2), row(56, 40)])).toEqual([[0, 1]]);
  });

  it.each([
    ['los dos subieron', [row(40, 28), row(57, 40)]],
    ['los dos bajaron', [row(14, 28), row(20, 40)]],
    ['diferencia normal entre tiendas', [row(30, 28), row(38, 40)]],
    ['no se sabe cuánto cuesta uno', [row(40, 28), row(28, null)]],
    ['los dos valen lo mismo', [row(28, 40), row(28, 20)]],
    ['un importe en cero', [row(0, 28), row(28, 40)]],
    ['no están juntos', [row(40, 28), row(20, 20), row(28, 40)]],
  ])('no señala nada si %s', (_, items) => expect(findSwaps(items)).toEqual([]));

  it('un renglón no se cambia con dos vecinos', () => {
    expect(findSwaps([row(40, 28), row(28, 40), row(40, 28)])).toEqual([[0, 1]]);
  });
});
