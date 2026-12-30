import { productKey, storeKey, storeLabel } from './normalize.js';

describe('claves de producto', () => {
  it('ignora mayúsculas, acentos, espacios y símbolos', () => {
    expect(productKey('  Jamón   de-pavo* ')).toBe(productKey('JAMON DE PAVO.'));
    expect(productKey('JAMON DE PAVO')).toBe('JAMON PAVO');
  });

  it.each([
    ['ARROZ 1000GR', 'ARROZ 1 KG'],
    ['LECHE 1000 ml', 'LECHE 1L'],
    ['LECHE 1,000ML', 'LECHE 1 LT'],
    ['REFRESCO 1,5 L', 'REFRESCO 1500ML'],
    ['SALCHICHA 1/500GR', 'SALCHICHA 500 g'],
    ['QUESO 1/2 KG', 'QUESO 500G'],
    ['AGUA 1/1L', 'AGUA 1000ML'],
  ])('%s es lo mismo que %s', (a, b) => expect(productKey(a)).toBe(productKey(b)));

  it.each([
    ['PAN 1/40GR', 'PAN 1/90GR'],
    ['LECHE 1L', 'LECHE 2L'],
    ['CERVEZA 6/355ML', 'CERVEZA 355ML'],
    ['LECHE 2%', 'LECHE 2'],
    ['COCA 600ML', 'COCA 600'],
  ])('no junta %s con %s', (a, b) => expect(productKey(a)).not.toBe(productKey(b)));

  it('no compara nombres vacíos ni de relleno', () => {
    expect(productKey(' ** ')).toBeNull();
    expect(productKey('Producto sin nombre')).toBeNull();
  });

  it('normaliza la tienda', () => {
    expect(storeKey('Súper  Ávila, S.A.')).toBe('SUPER AVILA S A');
    expect(storeKey('***')).toBeNull();
    expect(storeKey(null)).toBeNull();
  });
});

describe('cadenas conocidas', () => {
  it.each([
    ['WALMART', ['Walmart', 'Wal-Mart', 'Wal Mart Supercenter', 'wlamart']],
    ['BODEGA AURRERA', ['BODEGA AURRERÁ', 'Aurrera', 'Bodega Aurera', 'Mi Bodega Aurrera']],
    ['LEY', ['LEY', 'Casa Ley', 'Super Ley', 'Ley Express']],
    ['SORIANA', ['Soriana', 'Soriana Híper']],
  ])('%s se junta aunque se escriba distinto', (key, names) => {
    for (const name of names) expect(storeKey(name), name).toBe(key);
  });

  it.each(['Abarrotes Ley', 'Farmacia Walmart', 'Abarrotes Soriano', 'La Bodega'])(
    '%s no es la cadena',
    (name) => expect(['WALMART', 'BODEGA AURRERA', 'LEY', 'SORIANA']).not.toContain(storeKey(name)),
  );

  it('muestra el nombre de la cadena, y respeta lo escrito en las demás', () => {
    expect(storeLabel('wlamart')).toBe('Walmart');
    expect(storeLabel('Oxxo.')).toBe('Oxxo');
    expect(storeLabel('SORIANA')).toBe('SORIANA');
    expect(storeLabel('Abarrotes la eskina')).toBe('Abarrotes la eskina');
  });
});

describe('lo que no es un producto', () => {
  it.each([
    'TOTAL',
    'Total:',
    'TOTAL A PAGAR',
    'SUBTOTAL',
    'SUB-TOTAL',
    'IVA',
    'IVA 16%',
    'I.V.A.',
    'CAMBIO',
    'EFECTIVO',
    'producto',
    'asdf',
    '669 555 0123',
    'TEL. 669 555 0123',
    '🍅🥑🔥',
  ])('%s no tiene clave', (name) => expect(productKey(name)).toBeNull());

  it.each([
    'COLGATE TOTAL 75ML',
    'CEREAL TOTAL',
    'ACEITE 1-2-3 1L',
    '7 UP 600ML',
    'CAMBIO DE ACEITE',
    'TARJETA NAVIDENA',
    'PRODUCTO DE LIMPIEZA',
  ])('%s sí', (name) => expect(productKey(name)).not.toBeNull());
});
