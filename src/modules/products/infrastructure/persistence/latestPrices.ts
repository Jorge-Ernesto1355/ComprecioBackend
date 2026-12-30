import { Prisma, type PrismaClient } from '@prisma/client';
import { storeLabel } from '../../domain/normalize.js';
import {
  MAX_PRICE_RATIO,
  MIN_PRICE_RATIO,
  PRICE_VOTES,
  STORE_DAYS,
  STORE_MAX_RATIO,
  STORE_MIN_RATIO,
  STORE_VOTES,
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
    WITH seen AS (
      SELECT i."productId", t."storeKey", t."storeName" AS store, t."deviceId", t.day, t."savedAt",
        i."unitPrice" AS price, i.promo,
        coalesce(i."regularPrice" > i."unitPrice", false) AS offer,
        max(t.day) OVER (PARTITION BY i."productId", t."storeKey") AS newest
      FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
      LEFT JOIN (${medians(ids)}) med ON med."productId" = i."productId"
      WHERE i."productId" IN (${ids}) AND ${comparable} AND ${credible} ${recent}
    ),
    -- Lo que dicen los demás en esa tienda, con un voto por teléfono.
    around AS (
      SELECT "productId", "storeKey", count(*) AS votes,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY price) AS median
      FROM (
        SELECT DISTINCT ON ("productId", "storeKey", "deviceId") * FROM seen
        WHERE day >= newest - ${STORE_DAYS}::int AND NOT offer
        ORDER BY "productId", "storeKey", "deviceId", day DESC, "savedAt" DESC, price
      ) votes
      GROUP BY "productId", "storeKey"
    )
    SELECT * FROM (
      SELECT DISTINCT ON (s."productId", s."storeKey")
        s."productId", s."storeKey", s.store, s.price::float8 AS price, s.day::text AS date,
        s.offer, s.promo
      FROM seen s
      LEFT JOIN around a ON a."productId" = s."productId" AND a."storeKey" = s."storeKey"
        AND a.votes >= ${STORE_VOTES}
      WHERE s.offer OR a.median IS NULL OR s.price
        BETWEEN a.median * ${STORE_MIN_RATIO}::numeric AND a.median * ${STORE_MAX_RATIO}::numeric
      ORDER BY s."productId", s."storeKey", s.day DESC, s."savedAt" DESC, s.price
    ) latest
    ORDER BY price, date DESC, "storeKey"`;
  return rows.map((row) => ({ ...row, store: storeLabel(row.store) }));
}
