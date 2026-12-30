import { describe, expect, it } from 'vitest';
import { searchTerms } from './normalize.js';

const words = (query: string) => searchTerms(query)?.words.map(([written]) => written);

describe('buscar algo que se vende por kilo', () => {
  it('«kg» suelto no exige que el nombre lo diga: se guarda aparte', () => {
    expect(words('jitomate saladet kg')).toEqual(words('jitomate saladet'));
    expect(words('tortilla por kilo')).toEqual(words('tortilla'));
  });
  it('con número sí es el tamaño, y sola se busca', () => {
    expect(words('arroz 1 kg')).not.toEqual(words('arroz'));
    expect(words('arroz 1kg')).not.toEqual(words('arroz'));
    expect(words('kg')).toHaveLength(1);
  });
});
