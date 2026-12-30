/** Lejanía mínima (en logaritmo) para sospechar cuando se conoce el precio de los dos. */
const FAR = 0.3;
/** Con uno solo conocido se pide más: muy lejos de lo suyo (60 %)… */
const VERY_FAR = 0.47;
/** …y que el del vecino le quede casi exacto (10 %). */
const EXACT = 0.1;

export interface PricedItem {
  quantity: number;
  unitPrice: number;
  total: number;
  /** Lo que otros pagan por lo mismo; null si nadie lo ha comprado. */
  usual: number | null;
}

export interface Swap {
  /** Dónde están los dos renglones. */
  items: [number, number];
  /** Se cambió el renglón entero (cantidad, precio e importe) y no solo el importe. */
  whole: boolean;
}

/** Qué tan lejos queda un precio de lo que se paga; sin referencia no suma ni resta. */
const distance = (price: number, usual: number | null) =>
  usual === null ? 0 : Math.abs(Math.log(price / usual));

/**
 * Dos renglones seguidos con el precio cambiado de lugar. La suma cuadra igual, así que solo lo
 * delata lo que cuesta cada producto: no quedan en su precio y al cambiarlos sí.
 */
export function findSwaps(items: PricedItem[]): Swap[] {
  const swaps: Swap[] = [];
  for (let i = 0; i + 1 < items.length; i += 1) {
    const [a, b] = [items[i]!, items[i + 1]!];
    if ([a, b].some((item) => item.unitPrice <= 0 || item.total <= 0)) continue;
    const far = (priceA: number, priceB: number) =>
      distance(priceA, a.usual) + distance(priceB, b.usual);
    const both = a.usual !== null && b.usual !== null;
    const now = far(a.unitPrice, b.unitPrice);
    if (now < (both ? FAR : VERY_FAR)) continue;
    const [asRow, asTotal] = [
      far(b.unitPrice, a.unitPrice),
      far(b.total / a.quantity, a.total / b.quantity),
    ];
    if (Math.min(asRow, asTotal) > (both ? now / 3 : EXACT)) continue;
    swaps.push({ items: [i, i + 1], whole: asRow <= asTotal });
    // Un renglón no puede haberse cambiado con el de arriba y con el de abajo.
    i += 1;
  }
  return swaps;
}
