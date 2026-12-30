/** Cómo escriben las tiendas. Solo datos, y solo lo que no tiene dos lecturas. */

const EXPANSIONS: [string, string][] = [
  ['GALL GALLET', 'GALLETA'],
  ['LECH LCHE', 'LECHE'],
  ['DESLAC DESLACT DESLACTOSA', 'DESLACTOSADA'],
  ['DESCREM', 'DESCREMADA'],
  ['SEMIDESC', 'SEMIDESCREMADA'],
  ['ENT', 'ENTERA'],
  ['AZUC', 'AZUCAR'],
  ['ACEIT ACTE', 'ACEITE'],
  ['JAB', 'JABON'],
  ['DETERG DET', 'DETERGENTE'],
  ['SHAMP SHPOO', 'SHAMPOO'],
  ['SUAV', 'SUAVIZANTE'],
  ['SALCH', 'SALCHICHA'],
  ['JAM JMON', 'JAMON'],
  ['YOG YOGUR YOGHURT', 'YOGURT'],
  ['MANTEQ', 'MANTEQUILLA'],
  ['MAYO', 'MAYONESA'],
  ['CERV', 'CERVEZA'],
  ['REFR', 'REFRESCO'],
  ['SERV', 'SERVILLETA'],
  ['CHOC', 'CHOCOLATE'],
  ['BCO BLCO', 'BLANCO'],
  ['BCA BLCA', 'BLANCA'],
  ['NEG', 'NEGRO'],
  ['GDE', 'GRANDE'],
  ['NESCA', 'NESCAFE'],
  ['CANELIT', 'CANELITAS'],
  ['DESOD', 'DESODORANTE'],
  ['CRMA', 'CREMA'],
  ['PZA PZAS PZS', 'PZ'],
  ['HVO HVOS', 'HUEVO'],
  ['HIG', 'HIGIENICO'],
  ['LIQ', 'LIQUIDO'],
  ['PVO POLV', 'POLVO'],
  ['ACOND', 'ACONDICIONADOR'],
  ['CZA', 'CERVEZA'],
  ['LIMP', 'LIMPIADOR'],
  ['MZNA MANZ', 'MANZANA'],
  ['NJA', 'NARANJA'],
  ['NAT', 'NATURAL'],
  ['VEG', 'VEGETAL'],
  ['DENT', 'DENTAL'],
  ['FRIJ', 'FRIJOL'],
  ['HNA', 'HARINA'],
  ['JBN', 'JABON'],
  ['DESL', 'DESLACTOSADA'],
  ['TAB TABS TABLETAS COMPRIMIDO COMPRIMIDOS', 'TABLETA'],
  ['CAP CAPS CAPSULAS', 'CAPSULA'],
  ['JBE', 'JARABE'],
  ['SUSP', 'SUSPENSION'],
];

export const ABBREVIATIONS = new Map(
  EXPANSIONS.flatMap(([short, full]) => short.split(' ').map((word) => [word, full] as const)),
);

/** Abreviaturas que solo se entienden junto a otra palabra. En mayúsculas y sin acentos. */
export const PHRASES: [RegExp, string][] = [
  [/\bPAP HIG\b/, 'PAPEL HIGIENICO'],
  // Al principio dicen la clase; en medio, REF también es "refritos".
  [/^REF(?= )/, 'REFRESCO'],
  [/^SH(?= )/, 'SHAMPOO'],
  [/\bCAFE SOL\b/, 'CAFE SOLUBLE'],
  [/\bPAPEL (?:DE )?BANO\b/, 'PAPEL HIGIENICO'],
  [/(\bPAPEL HIG.*\s\d+) ?R\b/, '$1 ROLLOS'],
  [/\bATUN DOL\b/, 'ATUN DOLORES'],
  [/\b(?:ACEITE|ACEIT|ACTE) COMESTIBLE\b/, 'ACEITE'],
  // En un refresco es "sin azúcar"; en una cerveza, "sin alcohol".
  [/\b(COCA|PEPSI|REFRESCO|REFR)\b(.*)\bS\/A\b/, '$1$2SIN AZUCAR'],
  [/\bC\/(\d{1,3})(?![\d.,/A-Z])/, ' $1PZ'],
  // "JAMON 1/4": la fracción sola es de kilo.
  [/(\b(?:JAMON|JMON|JAM|QUESO)\b.*\s1\/[2-4])$/, '$1 KG'],
];

/** En plural nombran otra cosa: papas fritas no es papa, y "dona" choca con la marca Doña. */
export const KEEP_PLURAL = new Set(['PAPAS', 'DONAS']);

export const CONNECTORS = new Set(['DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'EN']);

/** Empaque que no cambia el producto, salvo que sea lo que se vende (primera palabra). */
export const PACKAGING = new Set(['BOLSA', 'PAQUETE', 'PAQ', 'PQT', 'BOTELLA']);

/** Dicen qué es el producto. Con dos, el orden importa: chocolate de leche no es leche de chocolate. */
export const KINDS = new Set(
  (
    'ACEITE AGUA ARROZ AVENA CACAHUATE CAFE CEREAL CHILE CHOCOLATE COCO CREMA DULCE GALLETA GELATINA ' +
    'HARINA HELADO HUEVO JABON JUGO LECHE MAIZ MANTEQUILLA PALETA PAN PAPA PAPEL PASTA PASTEL PURE ' +
    'QUESO SALSA SHAMPOO SOPA TE TOMATE TORTILLA TOSTADA TRIGO YOGURT'
  ).split(' '),
);

export const MILK_BRANDS = [['LALA'], ['ALPURA'], ['SANTA', 'CLARA'], ['SELLO', 'ROJO']];

export const MILK_TYPES = new Set([
  'ENTERA',
  'DESLACTOSADA',
  'DESCREMADA',
  'SEMIDESCREMADA',
  'LIGHT',
]);

/**
 * Cadenas y cómo aparecen escritas (en mayúsculas y sin símbolos). El nombre completo debe
 * coincidir: «Abarrotes Ley» no es Ley.
 */
export const CHAINS: [RegExp, string][] = [
  [/^(WAL ?MART|WLAMART|WALMRT)( SUPER ?CENTER| EXPRESS)?$/, 'Walmart'],
  [/^(MI )?(BODEGA )?AURR?ERR?A( EXPRESS)?$/, 'Bodega Aurrera'],
  [/^NUEVA WAL ?MART( DE MEXICO)?$/, 'Walmart'],
  [/^(HIPER |MERCADO |TIENDAS )?SORIANA( HIPER| SUPER| MERCADO| EXPRESS)?$/, 'Soriana'],
  [/^(CASA |SUPER )?LEY( EXPRESS)?$/, 'Ley'],
  [/^(SUPER |TIENDAS )?CHEDRAUI( SELECTO)?$/, 'Chedraui'],
  [/^(CADENA COMERCIAL )?OXXO$/, 'Oxxo'],
  [/^(SUPER )?FARMACIAS? GUADALAJARA$/, 'Farmacias Guadalajara'],
  [/^FARMACIAS? DEL AHORRO$/, 'Farmacias del Ahorro'],
  [/^FARMACIAS? (DE )?SIMILARES$/, 'Farmacias Similares'],
  [/^FARMACIAS? BENAVIDES$/, 'Farmacias Benavides'],
];

/** Renglones del ticket que no son productos. Solo el nombre completo: «Colgate Total» sí lo es. */
export const NOT_PRODUCT = new Set([
  'TOTAL',
  'TOTAL A PAGAR',
  'TOTAL MXN',
  'SUBTOTAL',
  'SUB TOTAL',
  'IVA',
  'I V A',
  'IVA 16%',
  'IVA 8%',
  'IVA 0%',
  'IEPS',
  'CAMBIO',
  'EFECTIVO',
  'TARJETA',
  'PAGO',
  'DESCUENTO',
  'AHORRO',
  'PRODUCTO',
  'PRODUCTO SIN NOMBRE',
  'ARTICULO',
  'ASDF',
]);

/** Cargos, pagos, datos de la compra y de la persona. Se comparan con el nombre ya limpio. */
export const NOT_PRODUCT_LIKE = [
  /^(RECARGA|TIEMPO AIRE|COMISION|CARGO (POR|DE)|DONATIVO|REDONDEO|PROPINA|DEPOSITO|PAGO|CUPON)\b/,
  /^(CANCELAD[OA]|CANCELACION|DEVOLUCION|SUB ?TOTAL|ABONO|FOLIO|SALDO|MONEDERO|PUNTOS|VALES)\b/,
  /^((IMPORTE|DEPOSITO) (POR |DE )?ENVASE|ENVASE( RETORNABLE)?$)/,
  /^BOLSA (DE )?(ECOLOGICA|REUTILIZABLE|CAMISETA|MANDADO|BIODEGRADABLE|COMPOSTABLE)$/,
  /^(CLIENTE|SOCIO|MEMBRESIA|CAJER[OA]|(LE )?ATENDIO|RFC|TEL|CEL|TELEFONO)\b/,
  /^(VARIOS|ARTICULOS? VARIOS?|(DEPTO|DEPARTAMENTO)( \d+)?|X{3,})$/,
  // RFC de una persona o de la tienda, donde sea que venga, y la razón social.
  /(?<![A-Z])[A-Z]{3,4}\d{6}[A-Z0-9]{3}(?![A-Z0-9])/,
  /(?<=[A-Z] )(S ?A( ?B)?( ?P ?I)?|S DE R ?L) DE C ?V?$/,
  /\b(PINCHE|CULER[OA]|PENDEJ[OA]|PUT[OA]|CHINGAD[OA]|VERGA|MIERDA)S?\b/,
];

/** Lo que en México se vende por kilo aunque el ticket diga «1». Aguacate o lechuga no: van por pieza. */
export const BY_KILO = new Set(
  (
    'JITOMATE TOMATE CEBOLLA LIMON GUAYABA PLATANO PAPA ZANAHORIA MANZANA NARANJA MANGO PAPAYA UVA PERA DURAZNO ' +
    'MANDARINA CALABACITA BISTEC MOLIDA PECHUGA CHULETA'
  ).split(' '),
);
export const VARIETIES = new Set(
  (
    'SALADET BOLA BLANCA MORADA ROJA VERDE COLIMA PERSA SIN SEMILLA CHIAPAS TABASCO MACHO GALA GOLDEN FUJI ' +
    'VALENCIA ATAULFO MANILA MARADOL ITALIANA RES CERDO POLLO AHUMADA'
  ).split(' '),
);

/** Cambian el producto: si uno la trae y el otro no, no se sugieren como iguales. */
export const VARIANTS = ['LIGHT', 'ZERO', 'DIET', 'SIN', 'DESCAFEINADO'];

/** Al buscar una clase de producto también valen sus marcas: el ticket casi nunca dice «refresco». */
export const SODAS = ['COCA', 'PEPSI', 'SPRITE', 'FANTA', 'SQUIRT', 'SIDRAL', 'MIRINDA', 'JARRITO'];
const regional = (...groups: string[]): [string, string[]][] =>
  groups.flatMap((group) => {
    const names = group.split(' ');
    return names.map((name): [string, string[]] => [name, names.filter((other) => other !== name)]);
  });
export const SYNONYMS = new Map<string, string[]>([
  ['REFRESCO', SODAS],
  ['SODA', SODAS],
  ['BOTANA', ['SABRITA', 'DORITO', 'CHEETO', 'RUFFLE', 'TAKI', 'CHIPS']],
  ['BLANQUEADOR', ['CLORO', 'CLORALEX']],
  ['LAVATRASTES', ['SALVO']],
  // Nombres regionales: se busca con los dos, pero no se unen por eso.
  ...regional(
    'BOLILLO BIROTE',
    'JITOMATE TOMATE',
    'CHICHARO ARVEJA',
    'HUEVO BLANQUILLO',
    'BETABEL REMOLACHA',
    'DURAZNO MELOCOTON',
    'PLATANO BANANA',
    'EJOTE JUDIA',
    'POPOTE PAJILLA',
    'CALABACITA CALABACIN',
  ),
]);

/** Dos palabras que nombran una sola cosa; solo al buscar. */
export const REGIONAL_PHRASES: [RegExp, string][] = [[/\bPAN FRANCES\b/, 'BOLILLO']];
