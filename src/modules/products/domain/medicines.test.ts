import { productKey, searchTerms } from './normalize.js';
import { isMedicine, lacksLabel, sameMedicine } from './medicines.js';
import { similar } from './similar.js';
import { ambiguous } from './size.js';

const key = (name: string) => productKey(name)!;

describe('medicinas', () => {
  it('une la misma escrita distinto', () => {
    expect(key('PARACETAMOL 500 MG 10 TABS')).toBe(key('PARACETAMOL TAB 500MG C/10'));
    expect(key('PARACETAMOL 500MG 10 TABLETAS')).toBe(key('PARACETAMOL 500MG 10 TAB'));
  });

  it.each([
    ['otra dosis', 'PARACETAMOL 500MG 10 TAB', 'PARACETAMOL 650MG 10 TAB'],
    ['otras piezas', 'PARACETAMOL 500MG 10 TAB', 'PARACETAMOL 500MG 20 TAB'],
    ['otra presentación', 'IBUPROFENO 400MG 10 TAB', 'IBUPROFENO 400MG 10 CAPS'],
    ['microgramos', 'LEVOTIROXINA 100MCG 50 TAB', 'LEVOTIROXINA 100MG 50 TAB'],
    ['otra sustancia', 'LOSARTAN 50MG 30 TAB', 'TELMISARTAN 50MG 30 TAB'],
  ])('no une ni sugiere %s', (_, a, b) => {
    expect(key(a)).not.toBe(key(b));
    expect(similar(key(a), key(b))).toBe(false);
  });

  it('sin dosis o sin piezas no une con nadie ni sugiere', () => {
    for (const name of ['PARACETAMOL', 'PARACETAMOL 500MG', 'PARACETAMOL 10 TAB']) {
      expect(lacksLabel(key(name))).toBe(true);
      expect(ambiguous(name, key(name), [])).toBe(true);
      expect(similar(key(name), key('PARACETAMOL 500MG 10 TAB'))).toBe(false);
    }
    expect(ambiguous('x', key('PARACETAMOL 500MG 10 TAB'), [])).toBe(false);
  });

  it('sí sugiere la misma con el laboratorio escrito', () => {
    expect(similar(key('PARACETAMOL 500MG 10 TAB'), key('PARACETAMOL GENFAR 500MG 10 TAB'))).toBe(
      true,
    );
    expect(sameMedicine(key('PARACETAMOL 500MG'), key('PARACETAMOL 500MG'))).toBe(false);
  });

  it('un alimento no es medicina', () => {
    expect(isMedicine(key('LECHE LALA 1L'))).toBe(false);
  });
});

describe('nombres regionales', () => {
  const forms = (query: string) => searchTerms(query)!.words[0];

  it('la búsqueda encuentra los dos nombres', () => {
    expect(forms('birote')).toContain('BOLILLO');
    expect(forms('pan francés')).toEqual(expect.arrayContaining(['BOLILLO', 'BIROTE']));
    expect(forms('arvejas')).toContain('CHICHARO');
    expect(forms('jitomate')).toContain('TOMATE');
    expect(forms('blanquillos')).toContain('HUEVO');
  });

  it('pero no los une', () => {
    expect(key('BIROTE')).not.toBe(key('BOLILLO'));
    expect(key('JITOMATE')).not.toBe(key('TOMATE'));
    expect(key('CHICHARO 1KG')).not.toBe(key('ARVEJA 1KG'));
  });
});
