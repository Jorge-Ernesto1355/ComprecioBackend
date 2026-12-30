/** La ciudad como clave: «Culiacán, Sin.» y «CULIACAN SIN» son la misma. */
export const cityKey = (city: string | null | undefined): string | null =>
  (city ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim() || null;
