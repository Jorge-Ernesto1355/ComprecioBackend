import { productKey, storeKey } from '@/modules/products/domain/normalize.js';
import type { Promo } from '@/modules/products/domain/product.js';
import { learnable } from '@/modules/products/domain/learned.js';
import { cityKey } from '@/modules/products/domain/place.js';
import { businessDay, latestDay } from '@/shared/time/business-day.js';

/** Solo lo que se lee en el ticket. */
export interface ScannedTicket {
  clientId: string;
  store: string | null;
  /** AAAA-MM-DD */
  date: string | null;
  savedAt: Date;
  total: number | null;
  city?: string | null | undefined;
  online?: boolean | undefined;
  /** Si la primera lectura cuadró sin ayuda. */
  readMatched?: boolean | undefined;
  items: ScannedItem[];
}

export interface ScannedItem {
  name: string;
  quantity: number;
  unitPrice: number;
  regularPrice: number | null;
  promo?: Promo;
  total: number;
  needsReview: boolean;
  /** Lo que leyó la cámara, solo si la persona lo corrigió. */
  readName?: string | undefined;
}

export type NewTicket = ReturnType<typeof toNewTicket>;

/** Un ticket como se le devuelve a su teléfono. */
export type StoredTicket = Omit<ScannedTicket, 'savedAt' | 'readMatched'> & { savedAt: string };

/** Cantidad x precio = importe; misma tolerancia que `fitsArithmetic` en la app. */
export function fitsArithmetic(quantity: number, unitPrice: number, total: number) {
  // El precio impreso viene redondeado, así que el error crece con la cantidad.
  const tolerance = quantity === 1 ? 0.001 : quantity * 0.005 + 0.011;
  return Math.abs(quantity * unitPrice - total) <= tolerance;
}

export function toNewTicket(scanned: ScannedTicket, now: Date) {
  // Un reloj adelantado no puede poner el ticket en el futuro.
  const savedAt = scanned.savedAt > now ? now : scanned.savedAt;
  const savedDay = businessDay(savedAt);
  // Una fecha posterior al escaneo se leyó mal: se conserva, pero cuenta el día en que se guardó.
  // En Cancún ya puede ser mañana cuando en Mazatlán todavía es hoy.
  const day = scanned.date && scanned.date <= latestDay(savedAt) ? scanned.date : savedDay;
  const key = storeKey(scanned.store);
  return {
    clientId: scanned.clientId,
    storeName: key ? scanned.store!.trim() : null,
    storeKey: key,
    purchasedAt: scanned.date,
    savedAt,
    day,
    total: scanned.total,
    city: cityKey(scanned.city) && scanned.city!.trim(),
    cityKey: cityKey(scanned.city),
    online: scanned.online ?? false,
    readMatched: scanned.readMatched ?? null,
    items: scanned.items.map((item) => ({
      ...item,
      name: item.name.trim(),
      readName: learnable(item.readName, item.name),
      // Sin un precio normal más alto no hubo oferta de qué hablar.
      promo: (item.regularPrice ?? 0) > item.unitPrice ? (item.promo ?? null) : null,
      key: productKey(item.name, item.quantity),
      needsReview: item.needsReview || !fitsArithmetic(item.quantity, item.unitPrice, item.total),
    })),
  };
}
