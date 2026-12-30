/**
 * Datos sucios, como los mandaría la gente. Cada caso lleva la clave que usa docs/casos-seed.md.
 * `via: 'bd'` escribe directo en la base un dato que la API no deja pasar.
 */
import type { Envio, Renglon } from './comun.js';

export interface Caso extends Envio {
  caso: string;
  via: 'api' | 'bd';
}

type Linea = [nombre: string, precio: number, extra?: Partial<Renglon>];

const renglon = ([name, unitPrice, extra]: Linea): Renglon => {
  const quantity = extra?.quantity ?? 1;
  return {
    name,
    quantity,
    unitPrice,
    regularPrice: null,
    total: Math.round(quantity * unitPrice * 100) / 100,
    needsReview: false,
    ...extra,
  };
};

/** Junta lo que se ve en su inicio; los demás casos se reparten entre los usuarios 11 a 29. */
const SUCIO = 30;
const casos: Caso[] = [];

function agrega(
  caso: string,
  tienda: string | null,
  lineas: Linea[],
  extra: Partial<Omit<Caso, 'caso' | 'renglones' | 'tienda'>> = {},
) {
  const n = casos.length + 1;
  casos.push({
    caso,
    via: 'api',
    id: `seed-s-${caso.toLowerCase()}-${String(n).padStart(3, '0')}`,
    usuario: 11 + (n % 19),
    tienda,
    hace: 1 + ((n * 7) % 50),
    renglones: lineas.map(renglon),
    ...extra,
  });
}

// ─── A. El mismo producto con otro nombre ───────────────────────────────────
/** Cada nombre lo suben tres personas en tres tiendas, con un precio parecido. */
const OTROS_NOMBRES: Record<string, [precio: number, nombres: string[]]> = {
  A1: [21.5, ['Coca Cola 600ml', 'COCA-COLA 600 ML', 'coca de 600', 'CC REF 600']],
  A2: [34, ['LALA ENTERA 1L', 'LCHE LALA ENT 1LT', 'leche lala roja 1 litro']],
  A3: [54, ['ACTE NUTRIOLI 850ML', 'Nutrioli 850', 'ACEITE COMESTIBLE NUTRIOLI 850 ML']],
  A4: [47, ['PAN BCO BIMBO 680G', 'BIMBO BLANCO GDE 680G', 'pan bimbo grande']],
  A5: [56, ['HVO SAN JUAN 18PZ', 'HUEVO SAN JUAN C/18', 'Huevos San Juan 18 piezas']],
  A6: [36, ['PAP HIG PETALO 4R', 'PAPEL HIG PETALO 4 ROLLOS', 'papel de baño petalo 4']],
  A7: [42, ['DET FOCA 1KG', 'FOCA 1 KG', 'DETERGENTE EN POLVO FOCA 1KG']],
  A8: [21, ['ATUN DOL AGUA 140G', 'ATUN DOLORES EN AGUA 140GR', 'atun dolores']],
  A9: [44, ['JAM PAVO FUD 250G', 'JMON FUD PAVO 250 G', 'jamon de pavo fud 1/4']],
};
const SUPERS = ['Walmart', 'Bodega Aurrera', 'Soriana', 'Chedraui', 'Ley'];
for (const [caso, [precio, nombres]] of Object.entries(OTROS_NOMBRES)) {
  for (const [n, nombre] of nombres.entries()) {
    for (const vuelta of [0, 1, 2]) {
      const tienda = SUPERS[(n + vuelta) % SUPERS.length]!;
      agrega(caso, tienda, [[nombre, precio + vuelta * 0.5 - n * 0.5]]);
    }
  }
}

// ─── B. Parecidos que NO son el mismo ───────────────────────────────────────
for (const [i, tienda] of ['Walmart', 'Soriana', 'Ley'].entries()) {
  agrega('B1', tienda, [
    ['COCA COLA 600ML', 21.5 + i],
    ['COCA COLA SIN AZUCAR 600ML', 20 + i],
    ['COCA COLA S/A 600ML', 20 + i],
    ['COCA COLA LIGHT 600ML', 20.5 + i],
  ]);
  agrega('B2', tienda, [
    ['LECHE LALA ENTERA 1L', 34 + i],
    ['LECHE LALA DESLACTOSADA 1L', 36 + i],
    ['LECHE LALA DESLACTOSADA LIGHT 1L', 37 + i],
  ]);
  // Un garrafón de 6 L: aquí «1/» es el empaque del mayoreo, no una fracción.
  agrega('B3', tienda, [
    ['AGUA BONAFONT 1/6L', 45 + i],
    ['CERVEZA PACIFICO 6/355ML', 119 + i],
  ]);
  // El mismo nombre dos veces en un ticket: uno normal y otro en oferta.
  agrega('B4', tienda, [
    ['YOGURT LALA FRESA 220G', 13 + i],
    ['YOGURT LALA FRESA 220G', 10 + i, { regularPrice: 13 + i }],
  ]);
}

// ─── C. Nombres que no van ──────────────────────────────────────────────────
/** Justo 120 letras, el máximo de la API. */
export const LARGO =
  'compre esto en la tienda de la esquina pero no me acuerdo como se llama creo que era un jabon para la ropa o algo asi'
    .padEnd(120, ' x')
    .slice(0, 120);
const BASURA: [caso: string, nombre: string, precio: number][] = [
  ['C1', 'asdf', 10],
  ['C2', 'producto', 25],
  ['C3', 'TOTAL', 356.5],
  ['C4', 'IVA', 48.2],
  ['C5', 'CAMBIO', 143.5],
  ['C6', '669 555 0123', 15],
  ['C7', '🍅🥑🔥', 32],
  ['C8', LARGO, 27],
];
for (const [caso, nombre, precio] of BASURA) {
  for (const vuelta of [0, 1, 2]) {
    agrega(caso, SUPERS[vuelta]!, [[nombre, precio + vuelta]], {
      usuario: SUCIO,
      hace: 3 + vuelta,
    });
  }
}

// ─── D. Errores de lectura (OCR) ────────────────────────────────────────────
const LECTURAS: [caso: string, nombre: string, precio: number][] = [
  ['D1', 'LECHE LA1A 1L', 34],
  ['D1', 'LECH3 LALA ENTERA 1L', 34],
  ['D2', 'C0CA COLA 600ML', 21.5],
  ['D2', 'ACElTE NUTRI0LI 850ML', 54],
  // Acentos rotos: UTF-8 leído como Windows-1252 y el carácter de reemplazo.
  ['D3', 'JAM\u00c3\u201cN PAVO FUD 250G', 44],
  ['D3', 'AZ\u00c3\u0161CAR ESTANDAR 1KG', 29],
  ['D3', 'PI\ufffdA MIEL', 28],
  ['D4', 'ALLETAS MARIAS GAMESA 432G', 38],
  ['D4', 'LECHE LALA DESLACTOSA', 36],
  ['D4', 'DETERGENTE FOC', 42],
];
for (const [i, [caso, nombre, precio]] of LECTURAS.entries()) {
  for (const vuelta of [0, 1]) {
    agrega(caso, SUPERS[(i + vuelta) % SUPERS.length]!, [[nombre, precio + vuelta]]);
  }
}

// ─── E. Precios raros ───────────────────────────────────────────────────────
agrega('E1', 'Soriana', [['SALSA HUICHOL 190ML', 0]]);
agrega('E1', 'Ley', [['DULCE PULPARINDO 14G', 0]], { usuario: SUCIO, hace: 6 });
// En el 29: un negativo impide recuperar todos los tickets de ese usuario.
agrega('E2', 'Soriana', [['SALSA HUICHOL 190ML', -21]], { via: 'bd', usuario: 29 });
agrega('E2', 'Ley', [['DESCUENTO CLUB', -35]], { via: 'bd', usuario: 29, hace: 7 });
// $1,850 en vez de $18.50: un producto con muchos precios y otro con solo dos.
agrega('E3', 'Chedraui', [['COCA COLA 600ML', 1850]], { usuario: SUCIO, hace: 1 });
agrega('E3', 'Walmart', [['PALETA PAYASO 45G', 18.5]], { usuario: SUCIO, hace: 4 });
agrega('E3', 'Ley', [['PALETA PAYASO 45G', 1850]], { usuario: SUCIO, hace: 4 });
// El punto corrido al otro lado: $7.20 en vez de $72.
agrega('E4', 'Walmart', [['CREMA DE CACAHUATE ALADINO 425G', 72]], { usuario: SUCIO, hace: 5 });
agrega('E4', 'Oxxo', [['CREMA DE CACAHUATE ALADINO 425G', 7.2]], { usuario: SUCIO, hace: 5 });
// Por pieza contra por kilo; y un kilo exacto contra uno con decimales.
agrega('E5', 'Frutería El Güero', [['AGUACATE HASS', 14, { quantity: 3 }]]);
agrega('E5', 'Ley', [['AGUACATE HASS', 52, { quantity: 0.745 }]]);
agrega('E6', 'Walmart', [['GUAYABA', 39, { quantity: 1 }]], { usuario: SUCIO, hace: 8 });
agrega('E6', 'Ley', [['GUAYABA', 42, { quantity: 0.855 }]], { usuario: SUCIO, hace: 8 });
// 3x2: tres piezas marcadas, pagó dos.
agrega('E7', 'Soriana', [['JUGO JUMEX MANZANA 335ML', 14, { quantity: 3, total: 28 }]], {
  usuario: SUCIO,
  hace: 9,
});
agrega('E7', 'Chedraui', [['PASTA COLGATE TRIPLE ACCION 75ML', 29, { quantity: 3, total: 58 }]]);
// El total del renglón como unitario: 4 yogures de $17 capturados como 1 de $68.
agrega('E8', 'Walmart', [['YOGURT GRIEGO OIKOS 150G', 17]], { usuario: SUCIO, hace: 10 });
agrega('E8', 'Soriana', [['YOGURT GRIEGO OIKOS 150G', 68]], { usuario: SUCIO, hace: 10 });
agrega('E9', 'Walmart', [['SALSA HUICHOL 190ML', 21, { quantity: 0 }]]);

// ─── F. Unidades mezcladas ──────────────────────────────────────────────────
const UNIDADES = [
  'LECHE SELLO ROJO 1L',
  'LECHE SELLO ROJO 1000 ml',
  'LECHE SELLO ROJO 1 lt',
  'LECHE SELLO ROJO 1 LTO',
  'LECHE SELLO ROJO',
  'LECHE SELLO ROJO 33.8 OZ',
];
for (const [i, nombre] of UNIDADES.entries()) {
  for (const vuelta of [0, 1]) {
    agrega('F1', SUPERS[(i + vuelta) % SUPERS.length]!, [[nombre, 28 + vuelta]]);
  }
}

// ─── G. Tiendas duplicadas o mal escritas ───────────────────────────────────
const TIENDAS_MAL: [caso: string, tienda: string | null][] = [
  ['G1', 'WALMART'],
  ['G1', 'Wal-Mart'],
  ['G1', 'Wal Mart Supercenter'],
  ['G1', 'wlamart'],
  ['G2', 'BODEGA AURRERÁ'],
  ['G2', 'Aurrera'],
  ['G2', 'Bodega Aurera'],
  ['G3', 'Casa Ley'],
  ['G3', 'LEY'],
  ['G3', 'Oxxo.'],
  ['G3', 'Abarrotes la eskina'],
  ['G4', '***'],
  ['G4', null],
];
for (const [i, [caso, tienda]] of TIENDAS_MAL.entries()) {
  agrega(caso, tienda, [['GALLETAS OREO 114G', 24 + (i % 4) * 0.5]], { hace: 2 + i });
}

// ─── H. Categoría y foto: no existen en la base; lo más parecido es el dibujo ─
agrega('H1', 'Walmart', [
  ['JABON DE LECHE GRISI 125G', 27],
  ['CHOCOLATE HUEVO KINDER 20G', 29],
  ['MOLDE PARA PAN 1PZ', 85],
  ['SHAMPOO MANZANA SAVILE 750ML', 49],
]);

// ─── I. Fechas ──────────────────────────────────────────────────────────────
const CHICLE = 'CHICLE TRIDENT MENTA 30G';
agrega('I1', 'Ley', [[CHICLE, 18]], { usuario: SUCIO, hace: 2, fecha: '2027-03-15' });
agrega('I2', 'Ley', [[CHICLE, 6]], { usuario: SUCIO, hace: 2, fecha: '2001-01-01' });
agrega('I3', 'Walmart', [['CHICLE TRIDENT CANELA 30G', 3]], { hace: 2, fecha: '2008-06-10' });
agrega('I4', 'Soriana', [[CHICLE, 17]], { via: 'bd', usuario: 29, fecha: '1899-12-31' });
agrega('I5', 'Chedraui', [[CHICLE, 18.5]], { fecha: null });

// ─── J. El mismo ticket dos veces ───────────────────────────────────────────
const COMPRA: Linea[] = [
  ['ARROZ VERDE VALLE 900G', 36],
  ['CREMA LALA 426ML', 42],
  ['VELADORA SAN JUDAS 1PZ', 32],
];
const mismo = { usuario: SUCIO, hace: 11, id: 'seed-s-j1-mismo' };
agrega('J1', 'Soriana', COMPRA, mismo);
// Reintento de la red: llega con el mismo clientId.
agrega('J1', 'Soriana', COMPRA, mismo);
// Lo volvió a escanear al día siguiente: otro clientId.
agrega('J2', 'Soriana', COMPRA, { usuario: SUCIO, hace: 10, fecha: '2026-12-19' });
// También lo subieron dos familiares, cada quien desde su teléfono.
agrega('J3', 'Soriana', COMPRA, { usuario: 28, hace: 11 });
agrega('J3', 'Soriana', COMPRA, { usuario: 27, hace: 11 });

// ─── K. HTML, comillas y caracteres invisibles ──────────────────────────────
const TEXTOS: [caso: string, nombre: string][] = [
  ['K1', "<script>console.log('XSS-SEED')</script>"],
  ['K1', '<img src=x onerror="console.log(\'XSS-SEED\')"> CHOCOLATE'],
  ['K2', '<b>Galleta</b> &amp; leche'],
  ['K3', '"Queso \'Oaxaca\' del rancho"'],
  ['K3', 'PAN\'); DROP TABLE "Product";--'],
  ['K4', '100% NATURAL_50% {{7*7}}'],
  // Invertir el sentido del texto, y espacios de ancho cero.
  ['K5', 'AGUA \u202eOCOC ED 1L'],
  ['K5', 'CHO\u200bCO\u200bMILK 350G'],
];
for (const [i, [caso, nombre]] of TEXTOS.entries()) {
  agrega(caso, SUPERS[i % SUPERS.length]!, [[nombre, 30 + i]], { usuario: SUCIO, hace: 12 });
  agrega(caso, SUPERS[(i + 1) % SUPERS.length]!, [[nombre, 31 + i]]);
}
agrega('K6', '<b>Tienda</b> "La \'Güera\'" & Hijos', [['GALLETAS OREO 114G', 23]], {
  usuario: SUCIO,
  hace: 1,
});

export const CASOS = casos;

// ─── Lo que alguna capa no deja entrar: se intenta, se informa y se deshace ─
const prueba = (
  caso: string,
  linea: Linea,
  extra: Partial<Envio> = {},
): Envio & { caso: string } => ({
  caso,
  id: `seed-x-${caso.toLowerCase()}`,
  usuario: SUCIO,
  tienda: 'Walmart',
  hace: 1,
  renglones: [renglon(linea)],
  ...extra,
});
export const PRUEBAS = [
  prueba('X1', ['PANTALLA 55 PULGADAS', 99_999_999_999]),
  prueba('X2', ['LECHE\0 LALA 1L', 34]),
  prueba('X3', ['ARROZ 1KG', 30], { fecha: '2026-02-30' }),
  prueba('X4', [`${LARGO} y ya no supe mas`, 27]),
  prueba('X5', ['ARROZ 1KG', -30]),
  prueba('X6', ['', 30]),
];
