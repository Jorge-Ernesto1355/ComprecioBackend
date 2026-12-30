/** Fallos encontrados con los datos de las rondas (docs/casos.md). */
import { contentOf } from './content.js';
import { productKey, storeKey } from './normalize.js';
import { similar } from './similar.js';
import { ambiguous, lacksSize, ownKey } from './size.js';
import { tidy } from './tidy.js';

const words = (key: string) => key.split(' ');

describe('cargos y datos personales no son productos', () => {
  it.each([
    'RECARGA TELCEL',
    'TIEMPO AIRE AT&T',
    'BOLSA ECOLOGICA',
    'BOLSA REUTILIZABLE',
    'BOLSA CAMISETA',
    'PAGO CFE',
    'PAGO DE SERVICIO',
    'COMISION POR SERVICIO',
    'CARGO POR SERVICIO',
    'REDONDEO',
    'DONATIVO CRUZ ROJA',
    'DEPOSITO ENVASE',
    'ENVASE RETORNABLE',
    'CUPON DESCUENTO',
    'CANCELADO LECHE LALA',
    'PUNTOS SOCIO 4455667788',
    'CLIENTE MARIA FICTICIA',
    'TEL RECIBO',
    'TARJETA 4111111111111111',
    'LECHE PEPJ800101AB1',
    'VARIOS',
    'ARTICULO VARIOS',
    'DEPTO 14',
    'XXXX',
    'PINCHE PRODUCTO CULERO',
  ])('%s no se publica', (name) => expect(productKey(name)).toBeNull());

  it.each([
    'BOLSA PARA BASURA GRANDE 10PZ',
    'COLGATE TOTAL 75ML',
    'PAN DE PUNTOS 100G',
    'CARGADOR USB',
    'ENVASE PLASTICO 1L',
    'TARJETA NAVIDENA',
    'BOLSA DE HIELO 5KG',
  ])('%s sí', (name) => expect(productKey(name)).not.toBeNull());

  it('un número largo pegado al nombre no se enseña ni cambia el producto', () => {
    expect(tidy('LECHE LALA 1L 6671234567')).toBe('LECHE LALA 1L');
    expect(tidy('7501055300075 COCA 600ML')).toBe('COCA 600ML');
    expect(productKey('7501055300075 COCA COLA 600ML')).toBe(productKey('COCA COLA 600ML'));
  });
});

describe('el mismo producto como lo escribe cada caja', () => {
  it.each([
    ['REFRESCO SPRITE 2 LT', 'SPRITE 2L'],
    ['REF COCA COLA LIGHT 355ML', 'COCA COLA LIGHT 355 ML'],
    ['BOTANA RUFFLES QUESO 50G', 'RUFFLES QUESO 50 GR'],
    ['DET PVO FOCA 500G', 'DETERGENTE EN POLVO FOCA 500 GR'],
    ['DET LIQ PERSIL 3L', 'DETERGENTE LIQUIDO PERSIL 3 LT'],
    ['SH PANTENE LISO 400ML', 'SHAMPOO PANTENE LISO 400ML'],
    ['CERV CORONA EXTRA 6X355ML', 'CERVEZA CORONA EXTRA 6PK 355ML'],
    ['CERV CORONA EXTRA 6X355ML', 'CERVEZA CORONA EXTRA 6/355ML'],
    ['BROCOLI KG', 'BROCOLI 1 KG'],
    ['SHAMPOOO SAVILE BIOTINA 700ML', 'SHAMPOO SAVILE BIOTINA 700ML'],
  ])('junta %s con %s', (a, b) => expect(productKey(a)).toBe(productKey(b)));

  it.each([
    ['CERVEZA CORONA 6X355ML', 'CERVEZA CORONA 12X355ML'],
    ['CERVEZA CORONA 6X355ML', 'CERVEZA CORONA 355ML'],
    ['JABON DOVE 4X120G', 'JABON DOVE 120G'],
    ['FRIJOLES REF NEGROS 430G', 'REFRESCO NEGROS 430G'],
  ])('no junta %s con %s', (a, b) => {
    expect(productKey(a)).not.toBe(productKey(b));
    expect(similar(productKey(a)!, productKey(b)!)).toBe(false);
  });
});

describe('un nombre sin tamaño no se une si hay varias presentaciones', () => {
  const key = (name: string) => productKey(name)!;

  it.each(['CREMA LUBRIDERM', 'TORTILLAS TIA ROSA 2', 'SUAVITEL 45', 'ATUN 340M'])(
    '«%s» no dice el tamaño',
    (name) => expect(lacksSize(key(name))).toBe(true),
  );
  it.each(['CREMA LUBRIDERM 400ML', 'HUEVO C/18', 'COCA 600', 'KIWI KG'])('«%s» sí', (name) =>
    expect(lacksSize(key(name))).toBe(false),
  );

  const doubt = (name: string, sized: string[][]) => ambiguous(name, key(name), sized);
  const sizes = ['MERMELADA MCCORMICK FRESA 270G', 'MERMELADA MCCORMICK FRESA 350G'].map(key);
  it('dos tamaños conocidos: hay duda', () => {
    expect(doubt('MERMELADA MCCORMICK FRESA', sizes.map(words))).toBe(true);
    // El nombre venía cortado.
    expect(doubt('MERMELADA MCCORMICK FR', sizes.map(words))).toBe(true);
  });
  it('sin otra presentación, o con una sola, no hay de qué dudar', () => {
    const two = ['AGUA CIEL 1L', 'AGUA CIEL 600ML'].map((name) => words(key(name)));
    expect(doubt('AGUA CIEL', two)).toBe(true);
    expect(doubt('AGUA CIEL', [])).toBe(false);
    expect(doubt('AGUA CIEL', two.slice(1))).toBe(false);
    expect(doubt('AGUA BONAFONT', two)).toBe(false);
  });
  it.each([
    'ENJUAGUE BUCAL LISTERINE CUIDADO TOTAL',
    'PARACETAMOL TEMPRA 500 MG',
    'GALLETAS GAMESA EMPERADOR VA',
  ])('«%s» es tan concreto que le falta la presentación', (name) =>
    expect(doubt(name, [])).toBe(true),
  );
  it('lo fresco se vende sin tamaño', () => {
    const lettuce = ['LECHUGA ROMANA 500G', 'LECHUGA OREJONA 300G'].map((n) => words(key(n)));
    expect(doubt('LECHUGA', lettuce)).toBe(false);
  });
  it('la clave propia separa por teléfono y tienda, sin decir cuál', () => {
    const own = ownKey('CREMA LUBRIDERM', 'telefono-1', 'OXXO');
    expect(own).toBe(ownKey('CREMA LUBRIDERM', 'telefono-1', 'OXXO'));
    expect(own).not.toBe(ownKey('CREMA LUBRIDERM', 'telefono-2', 'OXXO'));
    expect(own).not.toBe(ownKey('CREMA LUBRIDERM', 'telefono-1', 'LEY'));
    expect(own).not.toContain('telefono');
  });
});

describe('cuánto trae, para comparar por unidad', () => {
  it.each([
    ['COCA COLA 600ML', 0.6, 'litro'],
    ['COCA COLA 2.5 L', 2.5, 'litro'],
    ['CERVEZA CORONA 6X355ML', 2.13, 'litro'],
    ['CERVEZA CORONA 3 PACK 355ML', 1.065, 'litro'],
    ['ARROZ SOS 900 GR', 0.9, 'kilo'],
    ['ACEITE 1/2 L', 0.5, 'litro'],
    ['HUEVO SAN JUAN 18 PZ', 18, 'pieza'],
    ['JABON DOVE 4X120G', 0.48, 'kilo'],
    ['PARACETAMOL 500 MG 20 PZ', 20, 'pieza'],
  ])('%s: %d %s', (name, amount, unit) =>
    expect(contentOf(productKey(name)!)).toEqual({ amount, unit }),
  );
  it.each(['AGUACATE HASS', 'LECHE LALA 1L', 'COCA 600', 'CREMA 200G 240ML'])(
    '%s: sin comparación por unidad',
    (name) => expect(contentOf(productKey(name)!)).toBeNull(),
  );
});

describe('la razón social y el RFC de la tienda no son productos', () => {
  it.each(['NUEVA WAL MART DE MEXICO S DE RL DE CV', 'TIENDAS SORIANA SA DE CV', 'TSO991022PB6'])(
    '%s',
    (name) => expect(productKey(name)).toBeNull(),
  );
});

describe('tiendas mexicanas', () => {
  it.each([
    ['FARMACIAS GUADALAJARA', 'FARMACIAS GUADALAJARA'],
    ['Super Farmacia Guadalajara', 'FARMACIAS GUADALAJARA'],
    ['FARMACIA GUADALAJARA SA DE CV', 'FARMACIAS GUADALAJARA'],
    ['Farmacia del Ahorro', 'FARMACIAS DEL AHORRO'],
    ['MERCADO SORIANA', 'SORIANA'],
    ['TIENDAS SORIANA SA DE CV', 'SORIANA'],
    ['CASA LEY SAPI DE CV', 'LEY'],
    ['CADENA COMERCIAL OXXO SA DE CV', 'OXXO'],
    ['Super Chedraui', 'CHEDRAUI'],
    ['NUEVA WAL MART DE MEXICO S DE RL DE CV', 'WALMART'],
  ])('%s es %s', (written, key) => expect(storeKey(written)).toBe(key));

  it('una razón social sin cadena conserva su nombre', () => {
    expect(storeKey('Abarrotes Lupita SA de CV')).toBe('ABARROTES LUPITA');
    expect(storeKey('Mercado Las Flores')).toBe('MERCADO LAS FLORES');
  });
});
