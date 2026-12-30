import { productKey, searchTerms } from './normalize.js';
import { similar } from './similar.js';

type Line = string | [name: string, quantity: number];
const key = (line: Line) =>
  typeof line === 'string' ? productKey(line) : productKey(line[0], line[1]);

/** Nombres leídos de los tickets de prueba del frontend (tests/tickets/expected.json). */
const REAL: Line[] = [
  'TANA KIUBO RE-MIX EXTREMO 1/38GR',
  'URRITOS DE MAIZ BLANCAS 1/40gr',
  ['ZUCAR LA YARDITA 1/900gr', 6],
  ['LATANO 1/1kg', 0.74],
  'RROZ PAISA BOLSA 1/1000gr',
  ['ANELA ENTERA GRANEL TUBO 1/1kg', 0.01],
  ['EPINO 1/1kg', 6.07],
  'CAFE LATA NESCA',
  'GALLETA CANELIT',
  ['KIWI', 0.455],
  ['SANDIA RAYADA', 13.54],
  'YERBABUENA',
  ['VASO PLASTICO NO. 32 EU REYMA 20/25PZ', 12],
  ['TAPA RAN PARA VASO 32EU POLIPRO 20/25S', 11],
  'TUBO TWISTERS QUESO CH TOTIS 40/100GR',
  ['CAMISETA ECO COLOR JUMBO 6 ANGUI 25/1KG', 0.07],
  'CHIPS AHOY REG 128.8GR 1/30P',
  'HILE EN POLVO TAJIN 1/142gr',
  'HURRITOS DE MAIZ BLANCAS 1/40gr',
  'GUA PURIFICADA CIEL 1/1000ml',
  ['LECHUGA ROMANA', 5],
  ['QUESO COTIJA ST', 0.398],
  'TOSTITOS ELOTE',
  ['APA RUSSET 1/1kg', 18.62],
  'ALL PRINCIPES MARINELA 1/105gr',
];

describe('el mismo producto escrito distinto', () => {
  it.each<[Line, Line]>([
    ['GALL CANELIT 120GR', 'GALLETAS CANELITAS 120 G'],
    ['LECH DESLAC ALPURA 1L', 'LECHE DESLACTOSADA ALPURA 1000 ML'],
    ['ACEIT NUTRIOLI 850ML', 'ACEITE NUTRIOLI 850 ml'],
    ['JAB ZOTE BCO 400G', 'JABON ZOTE BLANCO 400GR'],
    ['DETERG FOCA 1KG', 'DETERGENTE FOCA BOLSA 1000G'],
    ['SHPOO PANTENE 400ML', 'SHAMPOO PANTENE BOTELLA 400ML'],
    ['SALCH DE PAVO FUD 500G', 'SALCHICHA PAVO FUD PAQ 500 GR'],
    ['JAM FUD 250G', 'JAMON FUD 250G'],
    ['CHOC DE LECHE LARIN 40G', 'LARIN CHOCOLATE LECHE 40 GR'],
    ['YOG LALA FRESA 220G', 'YOGHURT DE FRESA LALA 220G'],
    ['CHOC ABUELITA', 'CHOCOLATE ABUELITA'],
    ['CAFE NESCA 120G', 'NESCAFE CAFE 120 G'],
    ['SERV PETALO 500PZAS', 'SERVILLETAS PETALO 500 PZ'],
    ['LALA ENTERA 1L', 'LECHE LALA ENT 1 LT'],
    ['SANTA CLARA DESLACTOSADA 1L', 'LECHE SANTA CLARA DESLACT 1L'],
    ['CERV CORONA 355ML', 'CERVEZAS CORONA BOTELLA 355 ML'],
    ['REFR COCA SIN AZUC 600ML', 'REFRESCO COCA SIN AZUCAR 600ML'],
    ['MAYO HELLMANNS 390G', 'MAYONESA HELLMANNS 390G'],
    [
      ['PEPINO', 0.455],
      ['PEPINO 1/1kg', 2],
    ],
    [['PLATANO', 0.74], 'PLATANOS 1 KG'],
    [['KIWI', 0.455], 'KIWI 1000G'],
    [['QUESO 500G', 0.5], 'QUESO 1/2 KG'],
    // Casos A, B1 y F1 del seed.
    ['LCHE LALA ENT 1LT', 'LECHE LALA ENTERA 1L'],
    ['ACTE NUTRIOLI 850ML', 'ACEITE NUTRIOLI 850ML'],
    ['ACEITE COMESTIBLE NUTRIOLI 850 ML', 'ACEITE NUTRIOLI 850ML'],
    ['BIMBO BLANCO GDE 680G', 'PAN BIMBO BLANCO 680G'],
    ['HVO SAN JUAN 18PZ', 'HUEVO SAN JUAN 18PZ'],
    ['HUEVO SAN JUAN C/18', 'HUEVO SAN JUAN 18PZ'],
    ['Huevos San Juan 18 piezas', 'HUEVO SAN JUAN 18PZ'],
    ['PAP HIG PETALO 4R', 'PAPEL HIGIENICO PETALO 4 ROLLOS'],
    ['PAPEL HIG PETALO 4 ROLLOS', 'PAPEL HIGIENICO PETALO 4 ROLLOS'],
    ['DET FOCA 1KG', 'DETERGENTE FOCA 1KG'],
    ['FOCA 1 KG', 'DETERGENTE FOCA 1KG'],
    ['ATUN DOL AGUA 140G', 'ATUN DOLORES AGUA 140G'],
    ['JMON FUD PAVO 250 G', 'JAMON PAVO FUD 250G'],
    ['jamon de pavo fud 1/4', 'JAMON PAVO FUD 250G'],
    ['COCA COLA S/A 600ML', 'COCA COLA SIN AZUCAR 600ML'],
    ['LECHE SELLO ROJO 1 LTO', 'LECHE SELLO ROJO 1L'],
    ['LECHE LALA DESLACTOSA 1L', 'LECHE LALA DESLACTOSADA 1L'],
    // Garrafón: "1/6L" es empaque, no un sexto de litro.
    ['AGUA BONAFONT 1/6L', 'AGUA BONAFONT 6L'],
    ['AGUA 1/2L', 'AGUA 500ML'],
    // Fruta que solo se vende por kilo: un kilo exacto no es una pieza.
    [
      ['GUAYABA', 1],
      ['GUAYABA', 0.855],
    ],
    [
      ['JITOMATE SALADET', 2],
      ['JITOMATE SALADET', 0.5],
    ],
  ])('junta %s con %s', (a, b) => expect(key(a)).toBe(key(b)));

  it.each<[Line, Line]>([
    ['LECHE LALA ENTERA 1L', 'LECHE LALA DESLACTOSADA 1L'],
    ['LECHE LALA ENTERA 1L', 'LECHE LALA LIGHT 1L'],
    ['LECHE LALA DESCREMADA 1L', 'LECHE LALA SEMIDESC 1L'],
    ['LECHE LALA 1L', 'LECHE LALA ENTERA 1L'],
    ['LECHE LALA 1L', 'LECHE LALA 2L'],
    ['LECHE LALA 1L', 'LECHE ALPURA 1L'],
    ['LECHE LALA 1L', 'YOGURT LALA 1L'],
    ['LALA ENTERA 1L', 'YOGURT LALA ENTERA 1L'],
    ['LALA LIGHT 220G', 'LECHE LALA LIGHT 220G'],
    ['LALA CREMA ENTERA', 'LECHE LALA ENTERA'],
    ['COCA COLA 600ML', 'COCA COLA ZERO 600ML'],
    ['COCA COLA 600ML', 'COCA COLA LIGHT 600ML'],
    ['COCA COLA 600ML', 'COCA COLA SIN AZUCAR 600ML'],
    ['COCA COLA 600ML', 'COCA COLA 2L'],
    ['YOGURT FRESA 1L', 'YOGURT DURAZNO 1L'],
    ['JUGO DE MANZANA', 'JUGO DE MANGO'],
    ['CERVEZA CORONA 6 PACK', 'CERVEZA CORONA 1 PIEZA'],
    ['CERVEZA CORONA 6PZ', 'CERVEZA CORONA 12PZ'],
    ['CERVEZA 6/355ML', 'CERVEZA 355ML'],
    ['SERVILLETA 500PZ', 'SERVILLETA'],
    ['LECHE CON CHOCOLATE', 'CHOCOLATE CON LECHE'],
    ['LECHE CON AZUCAR SIN SAL', 'LECHE SIN AZUCAR CON SAL'],
    ['AVENA CON LECHE', 'AVENA SIN LECHE'],
    ['BOLSA BASURA', 'BASURA'],
    ['CHOCOLATE DE LECHE', 'LECHE DE CHOCOLATE'],
    ['DULCE DE LECHE', 'LECHE DULCE'],
    ['PAN DE QUESO', 'QUESO PAN'],
    ['PAPAS SABRITAS', 'PAPA SABRITAS'],
    ['MANZANA', 'MANZANITA'],
    ['PAN BLANCO', 'PAN NEGRO'],
    ['TORTILLA MAIZ', 'TORTILLA HARINA'],
    ['LECHUGA', ['LECHUGA', 0.5]],
    [
      ['PEPINO', 1],
      ['PEPINO 1/1kg', 2],
    ],
    [['JAMON 500G', 0.5], 'JAMON'],
    // Un nombre incompleto no se adivina.
    ['coca de 600', 'COCA COLA 600ML'],
    ['Nutrioli 850', 'ACEITE NUTRIOLI 850ML'],
    ['atun dolores', 'ATUN DOLORES AGUA 140G'],
    ['pan bimbo grande', 'PAN BIMBO BLANCO 680G'],
    ['papel de baño petalo 4', 'PAPEL HIGIENICO PETALO 4 ROLLOS'],
    ['DETERGENTE LIQUIDO FOCA 1KG', 'FOCA 1KG'],
    // En una cerveza, S/A es sin alcohol.
    ['CERVEZA CORONA S/A 355ML', 'CERVEZA CORONA SIN AZUCAR 355ML'],
    ['HUEVO GRANDE 18PZ', 'HUEVO 18PZ'],
    ['COCA COLA 600', 'COCA COLA 6PZ'],
    ['HUEVO SAN JUAN C/18', 'HUEVO SAN JUAN C/12'],
    ['NUTRIOLI 850', 'NUTRIOLI 400'],
    ['PAN TOSTADO BIMBO 210G', 'PAN BIMBO BLANCO 210G'],
    [
      ['AGUACATE HASS', 1],
      ['AGUACATE HASS', 0.7],
    ],
    [['LIMON SALVO', 1], 'LIMON SALVO 1KG'],
  ])('no junta %s con %s', (a, b) => expect(key(a)).not.toBe(key(b)));

  it('ningún nombre real se junta con otro distinto', () => {
    expect(new Set(REAL.map(key)).size).toBe(REAL.length);
  });

  it('sigue dando algo cuando todo lo escrito es relleno', () => {
    expect(productKey('DE LA')).toBe('DE LA');
    expect(searchTerms('de la')?.words).toEqual([['DE'], ['LA']]);
    expect(searchTerms('%%')).toBeNull();
  });

  it('«refresco» también encuentra las marcas', () => {
    const [forms] = searchTerms('refresco')!.words;
    expect(forms).toEqual(expect.arrayContaining(['REFRESCO', 'COCA', 'PEPSI']));
  });

  it('al buscar conserva lo escrito a medias junto a su forma completa', () => {
    expect(searchTerms('lech de')).toEqual({ words: [['LECH', 'LECHE']], prefix: 'LECH DE' });
  });
});

describe('parecidos', () => {
  const alike = (a: string, b: string) => similar(productKey(a)!, productKey(b)!);

  it.each([
    ['LECHE LALA 1L', 'LALA ENTERA 1L'],
    ['LECHE LALA', 'LECHE LALA 1L'],
    ['GALLETA CANELITAS', 'GALLETA CANELITAS VAINILLA 120G'],
    ['QUESO COTIJA LEY', 'QUESO LEY COTI RALLADO'],
    ['coca de 600', 'COCA COLA 600ML'],
    ['Nutrioli 850', 'ACEITE NUTRIOLI 850ML'],
  ])('%s se parece a %s', (a, b) => {
    expect(alike(a, b)).toBe(true);
    expect(alike(b, a)).toBe(true);
  });

  it.each([
    ['LECHE LALA ENTERA 1L', 'LECHE LALA DESLACTOSADA 1L'],
    ['LECHE LALA 1L', 'LECHE LALA 2L'],
    ['LECHE 1L', 'LECHE LALA 1L'],
    ['TOSTITOS ELOTE', 'TOSTITOS SALSA VERDE'],
    ['COCA CON', 'PEPSI CON'],
    ['COCA COLA 600ML', 'COCA COLA LIGHT 600ML'],
    ['COCA COLA 600ML', 'COCA COLA SIN AZUCAR 600ML'],
    ['LECHE LALA DESLACTOSADA 1L', 'LECHE LALA DESLACTOSADA LIGHT 1L'],
    ['coca de 600', 'COCA COLA 2.5L'],
    ['Nutrioli 850', 'ACEITE NUTRIOLI 400ML'],
    ['CAFE SOLUBLE', 'CAFETERA SOLUBLE'],
    ['CERVEZA CORONA 355ML', 'CERVEZA CORONA 6/355ML'],
  ])('%s no se parece a %s', (a, b) => {
    expect(alike(a, b)).toBe(false);
    expect(alike(b, a)).toBe(false);
  });
});
