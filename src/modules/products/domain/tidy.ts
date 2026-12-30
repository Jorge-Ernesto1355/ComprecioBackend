/** Limpia un nombre para mostrarlo y compararlo. El ticket de cada quien conserva lo escrito. */

// Espacios de ancho cero y marcas que invierten el sentido del texto.
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: ' ',
};

/** Los bytes 0x80–0x9F de Windows-1252, que es como se rompen los acentos. */
const WINDOWS_1252 =
  '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f' +
  '\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

/** «JAMÃ“N» es «JAMÓN» en UTF-8 leído como Windows-1252. Si no cuadra, se queda igual. */
function repairAccents(text: string): string {
  if (!/[ÃÂ]/.test(text)) return text;
  const bytes: number[] = [];
  for (const letter of text) {
    const special = WINDOWS_1252.indexOf(letter);
    const code = special >= 0 ? 0x80 + special : letter.codePointAt(0)!;
    if (code > 0xff) return text;
    bytes.push(code);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return text;
  }
}

export function tidy(text: string): string {
  const clean = repairAccents(text)
    .replace(INVISIBLE, '')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]!)
    // Códigos de barras, tarjetas y teléfonos: nadie más tiene que verlos.
    .replace(
      /(?<![\p{L}\d.,/])(\d{8,}|\d{4}([ -]\d{4}){3}|\d{3}[ -]\d{3}[ -]\d{4})(?![\p{L}\d])/gu,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  // Si solo había etiquetas, es mejor mostrar lo escrito que nada.
  return clean || text.trim();
}
