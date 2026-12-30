/** Lejanía mínima (en logaritmo) para sospechar: dos precios 16 % fuera de lo suyo. */
const MIN_DISTANCE = 0.3;

export interface PricedItem {
  quantity: number;
  unitPrice: number;
  total: number;
  /** Lo que otros pagan por lo mismo; null si nadie lo ha comprado. */
  usual: number | null;
}

const distance = (price: number, usual: number) => Math.abs(Math.log(price / usual));

/**
 * Dos renglones seguidos con el precio cambiado de lugar. La suma cuadra igual, así que solo lo
 * delata lo que cuesta cada producto: ninguno queda en su precio y al cambiarlos quedan los dos.
 */
export function findSwaps(items: PricedItem[]): [number, number][] {
  const swaps: [number, number][] = [];
  for (let i = 0; i + 1 < items.length; i += 1) {
    const [a, b] = [items[i]!, items[i + 1]!];
    if (!a.usual || !b.usual || a.unitPrice <= 0 || b.unitPrice <= 0) continue;
    if (a.total <= 0 || b.total <= 0 || a.total === b.total) continue;
    const now = distance(a.unitPrice, a.usual) + distance(b.unitPrice, b.usual);
    const swapped =
      distance(b.total / a.quantity, a.usual) + distance(a.total / b.quantity, b.usual);
    if (now < MIN_DISTANCE || swapped > now / 3) continue;
    swaps.push([i, i + 1]);
    // Un renglón no puede haberse cambiado con el de arriba y con el de abajo.
    i += 1;
  }
  return swaps;
}
