import { Prisma, type PrismaClient } from '@prisma/client';
import { storeLabel } from '../../domain/normalize.js';
import {
  CHANGE_DAYS,
  CHANGE_VOTES,
  FIRST_VOTES,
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
  city: string | null;
  cityKey: string | null;
  online: boolean;
  people: number;
}

/** Lo que se publica de un precio: la oferta y su condición solo si las hubo. */
export const published = ({
  store,
  price,
  date,
  offer,
  promo,
  city,
  online,
}: Omit<LatestPrice, 'people'>): StorePrice => ({
  store,
  price,
  date,
  ...(offer && { offer }),
  ...(offer && promo && { promo }),
  ...(city && { city }),
  ...(online && { online }),
});

/** Cada ciudad y la tienda en línea se comparan aparte. `t` es Ticket. */
export const place = Prisma.sql`(coalesce(t."cityKey", '') || CASE WHEN t.online THEN '@' ELSE '' END)`;

/** Renglones que sirven para comparar tiendas. `i` es TicketItem y `t` es Ticket. */
export const comparable = Prisma.sql`NOT i."needsReview" AND i."unitPrice" > 0
  AND t."storeKey" IS NOT NULL AND i."hiddenBy" IS NULL`;

/** Una persona es un voto aunque entre a su cuenta desde varios teléfonos. `d` es Device. */
const voter = Prisma.sql`coalesce(d."accountId", d.id)`;

/**
 * El precio conocido de cada grupo. `votes` trae las columnas `by`, `price`, `first_seen` (cuándo
 * votó por primera vez) y `arrived` (cuándo llegó el voto que cuenta), con la hora del servidor:
 * la del ticket se puede escribir. Da también `total`, `low` y `high` de los votos.
 */
const consensus = (votes: Prisma.Sql, by: Prisma.Sql, min: number, max: number) => {
  const near = Prisma.sql`n.price BETWEEN g.base * ${min}::numeric AND g.base * ${max}::numeric`;
  return Prisma.sql`
    WITH numbered AS (
      SELECT v.*, row_number() OVER (PARTITION BY ${by} ORDER BY first_seen, price) AS place
      FROM (${votes}) v
    ),
    known AS (
      SELECT ${by}, count(*) AS total, min(price) AS low, max(price) AS high,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY price) AS every,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY price)
          FILTER (WHERE place <= ${FIRST_VOTES}) AS base,
        max(price) FILTER (WHERE place <= ${FIRST_VOTES})
          <= min(price) FILTER (WHERE place <= ${FIRST_VOTES}) * ${max}::numeric AS agreed
      FROM numbered GROUP BY ${by}
    )
    SELECT ${by}, g.total, g.low, g.high, CASE
      WHEN g.total <= ${FIRST_VOTES} OR NOT g.agreed
        OR g.every BETWEEN g.base * ${min}::numeric AND g.base * ${max}::numeric
        OR (count(*) FILTER (WHERE NOT (${near})) >= ${CHANGE_VOTES} * count(*) FILTER (WHERE ${near})
          AND count(DISTINCT n.arrived::date) FILTER (WHERE NOT (${near})) >= ${CHANGE_DAYS})
        THEN g.every
      ELSE percentile_disc(0.5) WITHIN GROUP (ORDER BY n.price) FILTER (WHERE ${near})
    END AS median
    FROM numbered n JOIN known g USING (${by})
    GROUP BY ${by}, g.total, g.low, g.high, g.every, g.base, g.agreed`;
};

/**
 * Precio conocido por producto, con un voto (el más reciente) por persona y tienda: quien repite
 * tickets no lo mueve. Con pocos votos muy lejos entre sí no se sabe cuál está mal: vale 0,
 * que no deja pasar ninguno. El mismo ticket (tienda, día y total) subido desde varios teléfonos
 * también es un solo voto.
 */
export const medians = (productIds: Prisma.Sql, upTo = Prisma.empty) => Prisma.sql`
  SELECT "productId", CASE
    WHEN total >= ${PRICE_VOTES} OR high <= low * ${MAX_PRICE_RATIO}::numeric THEN median
    ELSE 0 END AS median
  FROM (${consensus(
    Prisma.sql`
    SELECT DISTINCT ON ("productId", copy) "productId", price, first_seen, arrived
    FROM (
    SELECT DISTINCT ON (i."productId", ${voter}, t."storeKey")
      i."productId", i."unitPrice" AS price, t."createdAt" AS arrived,
      min(t."createdAt") OVER (PARTITION BY i."productId", ${voter}, t."storeKey") AS first_seen,
      coalesce(t."storeKey" || t.day::text || ' ' || nullif(t.total, 0)::text, t.id) AS copy
    FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
    JOIN "Device" d ON d.id = t."deviceId"
    WHERE i."productId" IN (${productIds}) AND ${comparable} ${upTo}
    ORDER BY i."productId", ${voter}, t."storeKey", t.day DESC, t."savedAt" DESC, i."unitPrice"
    ) own
    ORDER BY "productId", copy, first_seen, price`,
    Prisma.sql`"productId"`,
    MIN_PRICE_RATIO,
    MAX_PRICE_RATIO,
  )}) known`;

/** El precio de `i` es creíble frente a `med` (un LEFT JOIN de `medians`). */
export const credible = Prisma.sql`(med.median IS NULL OR i."unitPrice"
  BETWEEN med.median * ${MIN_PRICE_RATIO}::numeric AND med.median * ${MAX_PRICE_RATIO}::numeric)`;

/** Último precio de cada producto en cada tienda y ciudad, de barato a caro. */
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
      SELECT i."productId", t."storeKey", t."storeName" AS store, ${voter} AS voter,
        ${place} AS place, t.city, t."cityKey", t.online, t.day, t."savedAt", t."createdAt" AS arrived,
        i."unitPrice" AS price, i.promo,
        coalesce(i."regularPrice" > i."unitPrice", false) AS offer,
        max(t.day) OVER (PARTITION BY i."productId", t."storeKey", ${place}) AS newest
      FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
      JOIN "Device" d ON d.id = t."deviceId"
      LEFT JOIN (${medians(ids)}) med ON med."productId" = i."productId"
      WHERE i."productId" IN (${ids}) AND ${comparable} AND ${credible} ${recent}
    ),
    -- Lo que dicen los demás en esa tienda, con un voto por persona.
    around AS (${consensus(
      Prisma.sql`
        SELECT DISTINCT ON ("productId", "storeKey", place, voter)
          "productId", "storeKey", place AS at, price, arrived,
          min(arrived) OVER (PARTITION BY "productId", "storeKey", place, voter) AS first_seen
        FROM seen
        WHERE day >= newest - ${STORE_DAYS}::int AND NOT offer
        ORDER BY "productId", "storeKey", place, voter, day DESC, "savedAt" DESC, price`,
      Prisma.sql`"productId", "storeKey", at`,
      STORE_MIN_RATIO,
      STORE_MAX_RATIO,
    )})
    SELECT * FROM (
      SELECT DISTINCT ON (s."productId", s."storeKey", s.place)
        s."productId", s."storeKey", s.store, s.price::float8 AS price, s.day::text AS date,
        s.offer, s.promo, s.city, s."cityKey", s.online,
        (SELECT count(DISTINCT v.voter)::int FROM seen v WHERE v."productId" = s."productId"
          AND v."storeKey" = s."storeKey" AND v.place = s.place AND v.price = s.price) AS people
      FROM seen s
      LEFT JOIN around a ON a."productId" = s."productId" AND a."storeKey" = s."storeKey"
        AND a.at = s.place AND a.total >= ${STORE_VOTES}
      WHERE s.offer OR a.median IS NULL OR s.price
        BETWEEN a.median * ${STORE_MIN_RATIO}::numeric AND a.median * ${STORE_MAX_RATIO}::numeric
      ORDER BY s."productId", s."storeKey", s.place, s.day DESC, s."savedAt" DESC, s.price
    ) latest
    ORDER BY price, date DESC, "storeKey", "cityKey"`;
  return rows.map((row) => ({ ...row, store: storeLabel(row.store) }));
}
