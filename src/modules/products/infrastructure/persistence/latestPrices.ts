import { Prisma, type PrismaClient } from '@prisma/client';
import { storeLabel } from '../../domain/normalize.js';
import {
  MAX_PRICE_RATIO,
  MIN_PRICE_RATIO,
  PRICE_VOTES,
  type Promo,
  type StorePrice,
} from '../../domain/product.js';

export interface LatestPrice {
  productId: string;
  storeKey: string;
  store: string;
  price: number;
  date: string;
  offer: boolean;
  promo: Promo | null;
}

/** Lo que se publica de un precio: la oferta y su condición solo si las hubo. */
export const published = ({ store, price, date, offer, promo }: LatestPrice): StorePrice => ({
  store,
  price,
  date,
  ...(offer && { offer }),
  ...(offer && promo && { promo }),
});

/** Renglones que sirven para comparar tiendas. `i` es TicketItem y `t` es Ticket. */
export const comparable = Prisma.sql`NOT i."needsReview" AND i."unitPrice" > 0 AND t."storeKey" IS NOT NULL`;

/**
 * Mediana por producto, con un voto (el más reciente) por teléfono y tienda: quien repite
 * tickets no la mueve. Con pocos votos muy lejos entre sí no se sabe cuál está mal: mediana 0,
 * que no deja pasar ninguno. El mismo ticket (tienda, día y total) subido desde varios teléfonos
 * también es un solo voto.
 */
export const medians = (productIds: Prisma.Sql, upTo = Prisma.empty) => Prisma.sql`
  SELECT "productId", CASE
    WHEN count(*) >= ${PRICE_VOTES} OR max(price) <= min(price) * ${MAX_PRICE_RATIO}::numeric
      THEN percentile_disc(0.5) WITHIN GROUP (ORDER BY price)
    ELSE 0 END AS median
  FROM (
    SELECT DISTINCT ON ("productId", copy) "productId", price
    FROM (
    SELECT DISTINCT ON (i."productId", t."deviceId", t."storeKey")
      i."productId", i."unitPrice" AS price,
      coalesce(t."storeKey" || t.day::text || ' ' || nullif(t.total, 0)::text, t.id) AS copy
    FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
    WHERE i."productId" IN (${productIds}) AND ${comparable} ${upTo}
    ORDER BY i."productId", t."deviceId", t."storeKey", t.day DESC, t."savedAt" DESC, i."unitPrice"
    ) own
    ORDER BY "productId", copy, price
  ) votes
  GROUP BY "productId"`;

/** El precio de `i` es creíble frente a `med` (un LEFT JOIN de `medians`). */
export const credible = Prisma.sql`(med.median IS NULL OR i."unitPrice"
  BETWEEN med.median * ${MIN_PRICE_RATIO}::numeric AND med.median * ${MAX_PRICE_RATIO}::numeric)`;

/** Último precio de cada producto en cada tienda, de barato a caro. */
export async function latestPrices(
  prisma: PrismaClient,
  productIds: string[],
  since?: string,
): Promise<LatestPrice[]> {
  if (!productIds.length) return [];
  const recent = since ? Prisma.sql`AND t.day >= ${since}::date` : Prisma.empty;
  const ids = Prisma.join(productIds);
  const rows = await prisma.$queryRaw<LatestPrice[]>`
    SELECT * FROM (
      SELECT DISTINCT ON (i."productId", t."storeKey")
        i."productId", t."storeKey", t."storeName" AS store,
        i."unitPrice"::float8 AS price, t.day::text AS date,
        coalesce(i."regularPrice" > i."unitPrice", false) AS offer, i.promo
      FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
      LEFT JOIN (${medians(ids)}) med ON med."productId" = i."productId"
      WHERE i."productId" IN (${ids}) AND ${comparable} AND ${credible} ${recent}
      ORDER BY i."productId", t."storeKey", t.day DESC, t."savedAt" DESC, i."unitPrice"
    ) latest
    ORDER BY price, date DESC, "storeKey"`;
  return rows.map((row) => ({ ...row, store: storeLabel(row.store) }));
}
