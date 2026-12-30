import { productKey, storeKey, storeLabel } from './normalize.js';
import { tidy } from './tidy.js';

describe('limpiar nombres', () => {
  it.each([
    ['<b>Galleta</b> &amp; leche', 'Galleta & leche'],
    ['<img src=x onerror="alert(1)"> CHOCOLATE', 'CHOCOLATE'],
    ['CHO\u200bCO\u200bMILK 350G', 'CHOCOMILK 350G'],
    ['AGUA \u202eOCOC ED 1L', 'AGUA OCOC ED 1L'],
    ['JAM\u00c3\u201cN PAVO', 'JAMÓN PAVO'],
    ['AZ\u00c3\u0161CAR 1KG', 'AZÚCAR 1KG'],
  ])('%s queda como %s', (dirty, expected) => expect(tidy(dirty)).toBe(expected));

  it.each(['"Queso \'Oaxaca\' del rancho"', 'PIÑA MIEL', '2 < 3 KG', 'SÃO PAULO CAFE', '<b></b>'])(
    'no toca %s',
    (text) => expect(tidy(text)).toBe(text),
  );

  it('con letras perdidas no se compara', () => {
    expect(productKey('LIM\ufffdN COLIMA')).toBeNull();
  });

  it('lo limpio y lo sucio son el mismo producto y la misma tienda', () => {
    expect(productKey('JAM\u00c3\u201cN PAVO FUD 250G')).toBe(productKey('JAMON PAVO FUD 250G'));
    expect(productKey('CHO\u200bCO\u200bMILK 350G')).toBe(productKey('CHOCOMILK 350G'));
    expect(storeKey('<b>Ley</b>')).toBe('LEY');
    expect(storeLabel('<b>Tienda</b> La Güera')).toBe('Tienda La Güera');
  });
});
