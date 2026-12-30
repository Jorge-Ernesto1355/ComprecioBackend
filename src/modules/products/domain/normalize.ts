/** Claves para saber si dos renglones son el mismo producto o la misma tienda. */
import {
  ABBREVIATIONS,
  BY_KILO,
  CHAINS,
  CONNECTORS,
  KEEP_PLURAL,
  KINDS,
  MILK_BRANDS,
  MILK_TYPES,
  NOT_PRODUCT,
  NOT_PRODUCT_LIKE,
  PACKAGING,
  PHRASES,
  REGIONAL_PHRASES,
  SODAS,
  SYNONYMS,
  VARIETIES,
} from './abbreviations.js';
import { tidy } from './tidy.js';

/** La medida que se agrega a lo que se vende a granel. */
const KILO = '1000G';

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

const UNITS: [RegExp, string, number][] = [
  [/^(KG|KGS|KILO|KILOS)$/, 'G', 1000],
  [/^(G|GR|GRS|GRAMOS)$/, 'G', 1],
  [/^(L|LT|LTS|LTO|LTOS|LITRO|LITROS)$/, 'ML', 1000],
  [/^ML$/, 'ML', 1],
];

// Cantidad (o fracción de una cifra, "1/2") seguida de su unidad.
const MEASURE =
  /(?<![\d./])(\d+(?:\.\d+)?)(?:\/([2-9])(?!\d))?\s*(KILOS|KILO|KGS|KG|GRAMOS|GRS|GR|G|LITROS|LITRO|LTOS|LTO|LTS|LT|L|ML)(?![A-Z0-9])/g;

const PACK =
  /(?<![\d./])(\d{1,2}) ?(?:(?:X|PK|PACK) ?(?=\d)|\/(?=\d\d))(?=\d+(?:\.\d+)? ?(?:KGS?|GRS?|G|LTS?|L|ML)(?![A-Z0-9]))/g;

/** "10 TABS": diez piezas, y en qué presentación. */
const PILLS =
  /(?<![\d.])(\d{1,3}) ?(TABLETAS?|TABS?|CAPSULAS?|CAPS?|GRAGEAS?|COMPRIMIDOS?|AMPOLLETAS?|SUPOSITORIOS?)(?![A-Z0-9])/g;

export const isMeasure = (word: string) => /\d(G|ML)$/.test(word);

/** Texto de relleno, cuentas del ticket y teléfonos: no identifican a ningún producto. */
const isNoise = (text: string) =>
  !/[A-Z]/.test(text) ||
  NOT_PRODUCT.has(text) ||
  NOT_PRODUCT_LIKE.some((pattern) => pattern.test(text));

/** Mayúsculas, sin acentos ni símbolos, y con las medidas en una sola unidad. */
function clean(name: string): string {
  return (
    PHRASES.reduce((text, [short, full]) => text.replace(short, full), plain(tidy(name)))
      // "SHAMPOOO": ninguna palabra lleva tres vocales iguales seguidas.
      .replace(/([AEIOU])\1{2,}/g, '$1$1')
      // Prefijo de empaque "1/40GR"; "1/2 KG" es una fracción y se conserva.
      .replace(/(^|\s)1\/(?=\d{2}|\d+[.,]\d|1(?!\d)|[5-9] ?(?:LITROS?|LTS?|L)\b)/g, '$1')
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d),(?=\d)/g, '$1.')
      // "6X355ML", "6PK 355ML" y "6/355ML": seis piezas de 355 ml.
      .replace(PACK, '$1PZ ')
      .replace(MEASURE, (_, amount: string, divisor: string | undefined, unit: string) => {
        const [, base, factor] = UNITS.find(([pattern]) => pattern.test(unit))!;
        const value = (Number(amount) / Number(divisor ?? 1)) * factor;
        return `${Math.round(value * 1000) / 1000}${base}`;
      })
      .replace(/[^A-Z0-9%./]|(?<!\d)[./]|[./](?!\d)/g, ' ')
      // La dosis de una medicina no es su presentación.
      .replace(/(\d) ?(MG|MCG|UI)(?![A-Z0-9])/g, '$1$2')
      .replace(PILLS, (_, amount: string, form: string) => `${amount}PZ ${form}`)
      .replace(/(\d)\s*(?:PIEZAS|PIEZA|PZAS|PZA|PZS|PZ)(?![A-Z0-9])/g, '$1PZ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** La abreviatura completa y en singular. */
function canonicalWord(word: string): string {
  const full = ABBREVIATIONS.get(word) ?? word;
  return /^[A-Z]{3,}[AEIOU]S$/.test(full) && !KEEP_PLURAL.has(full) ? full.slice(0, -1) : full;
}

/** Ni conector ni empaque. La primera palabra dice qué se vende: su empaque se queda. */
const useful = (word: string, index: number) =>
  !CONNECTORS.has(word) && !(index > 0 && PACKAGING.has(word));

/** "LALA ENTERA" es leche; con cualquier otra palabra (yogurt, crema, gramos) no se supone. */
function isMilk(words: string[]): boolean {
  const brand = MILK_BRANDS.filter((names) => names.every((name) => words.includes(name))).flat();
  return (
    brand.length > 0 &&
    words.some((word) => MILK_TYPES.has(word)) &&
    words.every(
      (word) => brand.includes(word) || MILK_TYPES.has(word) || /^([\d.]+ML|\d+PZ|UHT)$/.test(word),
    )
  );
}

const isSize = (word: string) => isMeasure(word) || /^\d+(PZ)?$/.test(word);

/** Marcas que dicen qué es el producto aunque el ticket lo omita, si no dice nada más. */
function complete(words: string[]): string[] {
  const has = (word: string) => words.includes(word);
  const only = (...allowed: string[]) =>
    words.every((word) => allowed.includes(word) || isSize(word));
  const measured = words.some(isMeasure);
  // Unas cajas escriben la clase y otras no: con la marca y algo más, no agrega nada.
  if (has('REFRESCO') && words.some((word) => SODAS.includes(word)))
    return complete(words.filter((word) => word !== 'REFRESCO'));
  if (has('BOTANA') && words.length > 2) return words.filter((word) => word !== 'BOTANA');

  if (has('COCA') && only('COCA', 'COLA')) return [...words, 'COLA'];
  if (has('NUTRIOLI') && only('NUTRIOLI', 'ACEITE')) return [...words, 'ACEITE'];
  if (measured && has('FOCA') && only('FOCA')) return [...words, 'DETERGENTE'];
  // Con el peso escrito, "grande" no agrega nada.
  if (measured && has('BIMBO') && has('BLANCO') && only('BIMBO', 'BLANCO', 'PAN', 'GRANDE')) {
    return [...words.filter((word) => word !== 'GRANDE'), 'PAN'];
  }
  return words;
}

/** Un precio sin medida escrita que en realidad es por kilo. */
const soldByKilo = (words: string[], quantity: number) =>
  !words.some(isMeasure) &&
  (!Number.isInteger(quantity) ||
    (BY_KILO.has(words[0]!) && words.slice(1).every((word) => VARIETIES.has(word))));

/** Las palabras del nombre en orden y sin abreviaturas. */
export const nameWords = (name: string) => clean(name).split(' ').map(canonicalWord);

/**
 * null si el nombre no sirve para comparar. Los tamaños y variantes dan claves distintas.
 * `quantity` con decimales es a granel: sin medida, el precio es por kilo.
 */
export function productKey(name: string, quantity?: number): string | null {
  const text = clean(name);
  // Con letras perdidas («LIM\ufffdN») no se sabe qué es: ni se compara ni se publica.
  if (isNoise(text) || name.includes('\ufffd')) return null;
  const all = complete(text.split(' ').map(canonicalWord).filter(useful));
  // "BROCOLI KG": el precio es por kilo.
  const words = all.length > 1 ? all.filter((word) => !/^(KG|KILO)$/.test(word)) : all;
  const perKilo = words.length < all.length && !words.some(isMeasure);
  if (!words.some((word) => /[A-Z0-9]/.test(word))) return text;

  // "SIN AZUCAR" y "CON LECHE" viajan juntas: al ordenar no pueden cambiar de dueño.
  const units: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const binds = (words[i] === 'SIN' || words[i] === 'CON') && i + 1 < words.length;
    units.push(binds ? `${words[i]} ${words[(i += 1)]}` : words[i]!);
  }
  if (isMilk(words)) units.push('LECHE');
  if (perKilo || (quantity !== undefined && soldByKilo(words, quantity))) units.push(KILO);
  const unique = [...new Set(units)];
  const kinds = unique.filter((unit) => KINDS.has(unit)).join(' ');
  const rest = unique.filter((unit) => !KINDS.has(unit));
  return [...rest, ...(kinds ? [kinds] : [])].sort().join(' ');
}

/** El precio es por kilo aunque el nombre no lo diga. */
export const isByKilo = (key: string, name: string) =>
  key.split(' ').includes(KILO) && !nameWords(name).some(isMeasure);

/** La clave del mismo producto vendido por kilo, para saber que esta es la de por pieza. */
export const kiloKey = (key: string) => [...key.split(' '), KILO].sort().join(' ');

export interface SearchTerms {
  /** Cada palabra escrita, con sus formas posibles: basta que una aparezca. */
  words: string[][];
  /** Lo escrito, para poner primero los nombres que empiezan así. */
  prefix: string;
}

/** Como la clave, pero sin ordenar ni exigir la palabra completa: se busca mientras se escribe. */
export function searchTerms(query: string): SearchTerms | null {
  const text = REGIONAL_PHRASES.reduce(
    (all, [phrase, word]) => all.replace(phrase, word),
    clean(query),
    // "KG" suelto no viene en el nombre: el producto ya se guarda como "por kilo".
  ).replace(/(?<=[A-Z]) (POR )?(KILOS?|KGS?)(?![A-Z0-9])/g, '');
  if (!/[A-Z0-9]/.test(text)) return null;
  const all = text.split(' ');
  const kept = all.filter((word, i) => useful(word, i) && useful(canonicalWord(word), i));
  return {
    words: (kept.length ? kept : all).map((word) => {
      const full = canonicalWord(word);
      return [...new Set([word, full, ...(SYNONYMS.get(full) ?? [])])];
    }),
    prefix: plain(query).replace(/\s+/g, ' ').trim(),
  };
}

const plainStore = (name: string) =>
  plain(tidy(name))
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    // La razón social, aunque venga cortada: "SA DE CV", "SAPI DE", "S DE RL DE CV".
    .replace(/(?<=\S) (S ?A( ?B)?( ?P ?I)?|S DE R ?L) DE( C ?V?)?$/, '');

const chainOf = (name: string) => {
  const written = plainStore(name);
  return CHAINS.find(([pattern]) => pattern.test(written))?.[1];
};

export function storeKey(name: string | null): string | null {
  if (!name) return null;
  return plainStore(chainOf(name) ?? name) || null;
}

/** Cómo se muestra al comparar: una cadena mal escrita sale con su nombre. */
export function storeLabel(written: string): string {
  const name = tidy(written);
  const chain = chainOf(name);
  return chain && chain.toUpperCase() !== name.toUpperCase() ? chain : name;
}
