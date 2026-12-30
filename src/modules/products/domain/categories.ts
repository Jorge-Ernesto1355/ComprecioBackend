/**
 * La categoría sale del nombre: no se guarda. Manda la primera palabra conocida, que en un ticket
 * dice qué se vende: «JABON DE LECHE» es jabón y «ATUN EN AGUA» es atún.
 */
import { nameWords } from './normalize.js';

const CATEGORIES: [slug: string, label: string, words: string][] = [
  [
    'frutas-verduras',
    'Frutas y verduras',
    'JITOMATE TOMATE CEBOLLA LIMON AGUACATE PLATANO PAPA ZANAHORIA CHILE MANZANA NARANJA PAPAYA PEPINO MANGO ' +
      'CALABACITA CALABAZA LECHUGA KIWI SANDIA MELON PIÑA PINA GUAYABA UVA FRESA PERA DURAZNO BROCOLI CILANTRO ' +
      'YERBABUENA HIERBABUENA NOPAL EJOTE ESPINACA APIO AJO REPOLLO CHAYOTE BETABEL TORONJA MANDARINA',
  ],
  [
    'carnes-pescados',
    'Carnes y pescados',
    'PECHUGA PIERNA MOLIDA BISTEC CHULETA CHORIZO CARNE POLLO RES CERDO PESCADO CAMARON FILETE COSTILLA ARRACHERA ' +
      'MOJARRA TILAPIA MILANESA',
  ],
  [
    'lacteos-huevo',
    'Lácteos, huevo y salchichonería',
    'LECHE LALA ALPURA YOGURT DANONE YOPLAIT OIKOS QUESO CREMA MANTEQUILLA MARGARINA HUEVO JAMON SALCHICHA ' +
      'TOCINO MORTADELA',
  ],
  [
    'pan-tortillas',
    'Pan y tortillas',
    'PAN BIMBO TORTILLA TORTILLINA TOSTADA BOLILLO BOLLO DONA MANTECADA',
  ],
  [
    'bebidas',
    'Bebidas',
    'COCA PEPSI REFRESCO SPRITE FANTA SIDRAL SQUIRT MIRINDA JARRITO PEÑAFIEL PENAFIEL AGUA JUGO GATORADE ' +
      'ELECTROLIT POWERADE CERVEZA VINO TEQUILA BOING NECTAR',
  ],
  [
    'despensa',
    'Despensa',
    'ACEITE NUTRIOLI ARROZ FRIJOL AZUCAR HARINA MASECA SAL ATUN SARDINA NESCAFE CAFE TE MAYONESA MOSTAZA CATSUP ' +
      'SALSA PURE SOPA PASTA CALDO AVENA CEREAL ELOTE MOLE GELATINA LENTEJA GARBANZO MIEL MERMELADA CACAHUATE ' +
      'VINAGRE CANELA CHOCOMILK MAIZ',
  ],
  [
    'botanas-dulces',
    'Botanas y dulces',
    'GALLETA SABRITAS DORITOS RUFFLES CHEETOS TAKIS TOSTITOS TOTIS TWISTERS CHIPS CHURRITO GANSITO PINGUINO ' +
      'MAZAPAN CHOCOLATE DULCE PALETA CHICLE HELADO CHOKIS OREO PALOMITA',
  ],
  [
    'limpieza-hogar',
    'Limpieza y hogar',
    'DETERGENTE FOCA ARIEL SUAVITEL SUAVIZANTE CLORO CLORALEX FABULOSO PINOL SALVO SERVILLETA VELADORA ESCOBA ' +
      'TRAPEADOR FOCO VASO PLATO BOLSA MOLDE CAMISETA ZOTE',
  ],
  [
    'higiene-bebe',
    'Higiene y bebé',
    'SHAMPOO JABON PAPEL COLGATE DESODORANTE RASTRILLO TOALLA PAÑAL PANAL HUGGIE CEPILLO ACONDICIONADOR KLEENEX ' +
      'PANUELO',
  ],
];

/** Cuando la primera palabra engaña. Se busca en el nombre ya normalizado. */
const EXCEPTIONS: [RegExp, string][] = [
  [/^(PASTA (DENTAL|COLGATE|CREST)|CREMA (NIVEA|CORPORAL|DENTAL|PONDS))\b/, 'higiene-bebe'],
  [/^CREMA DE CACAHUATE\b/, 'despensa'],
  [/^(JABON|BARRA) (ZOTE|ROMA|FOCA)\b/, 'limpieza-hogar'],
  [/^CHILE (JALAPENO|CHIPOTLE|EN POLVO|EN VINAGRE)\b/, 'despensa'],
  [/^LECHE (CONDENSADA|EVAPORADA)\b/, 'despensa'],
  [/^PAPA SABRITA/, 'botanas-dulces'],
];

const byWord = new Map(
  CATEGORIES.flatMap(([slug, , words]) => words.split(' ').map((word) => [word, slug] as const)),
);
// Los plurales de la lista se comparan como quedan al normalizar.
for (const [word, slug] of [...byWord]) for (const form of nameWords(word)) byWord.set(form, slug);

export const OTHER = 'otros';

export const CATEGORY_LABELS = new Map<string, string>([
  ...CATEGORIES.map(([slug, label]) => [slug, label] as const),
  [OTHER, 'Otros'],
]);

export function categoryOf(name: string): string {
  const words = nameWords(name);
  const text = words.join(' ');
  return (
    EXCEPTIONS.find(([pattern]) => pattern.test(text))?.[1] ??
    byWord.get(words.find((word) => byWord.has(word)) ?? '') ??
    OTHER
  );
}
