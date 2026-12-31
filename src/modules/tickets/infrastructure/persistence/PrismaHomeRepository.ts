import { Prisma, type PrismaClient } from '@prisma/client';
import { freshSince } from '@/modules/products/domain/freshness.js';
import { storeLabel } from '@/modules/products/domain/normalize.js';
import { RECENT_DAYS } from '@/modules/products/domain/product.js';
import {
  comparable,
  credible,
  latestPrices,
  medians,
} from '@/modules/products/infrastructure/persistence/latestPrices.js';
import { addDays, TIMEZONE } from '@/shared/time/business-day.js';
import type { HomeQuery, HomeRepository } from '../../application/ports/HomeRepository.js';
import type { Contributions } from '../../domain/achievements.js';
import type { MonthData, Purchase, StoreOffer } from '../../domain/home.js';
import type { PastLine, ReviewData, ReviewLine } from '../../domain/review.js';

/** Los teléfonos de la misma persona: el suyo y los demás de su cuenta. `d` es Device. */
const mine = (tokenHash: string) => Prisma.sql`d.id IN (
  SELECT other.id FROM "Device" me
  JOIN "Device" other ON other.id = me.id OR other."accountId" = me."accountId"
  WHERE me."tokenHash" = ${tokenHash})`;

export class PrismaHomeRepository implements HomeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async month(tokenHash: string, query: HomeQuery): Promise<MonthData> {
    // Un mes pasado no se juzga con precios posteriores.
    const median = medians(
      Prisma.sql`SELECT "productId" FROM mine`,
      Prisma.sql`AND t.day < ${query.end}::date`,
    );
    const [totals, items] = await Promise.all([
      this.prisma.$queryRaw<{ spent: number; tickets: number }[]>`
        SELECT coalesce(sum(coalesce(
          nullif(t.total, 0),
          (SELECT sum(i.total) FROM "TicketItem" i WHERE i."ticketId" = t.id),
          0)), 0)::float8 AS spent, count(*)::int AS tickets
        FROM "Ticket" t JOIN "Device" d ON d.id = t."deviceId"
        WHERE ${mine(tokenHash)}
          AND t.day >= ${query.start}::date AND t.day < ${query.end}::date`,
      this.prisma.$queryRaw<MonthData['items']>`
        WITH mine AS (
          SELECT i."ticketId", i."productId", i.quantity, i."unitPrice", i."regularPrice",
            t."storeKey"
          FROM "TicketItem" i
          JOIN "Ticket" t ON t.id = i."ticketId"
          JOIN "Device" d ON d.id = t."deviceId"
          WHERE ${mine(tokenHash)}
            AND t.day >= ${query.start}::date AND t.day < ${query.end}::date
            AND NOT i."needsReview" AND i."unitPrice" > 0
        ),
        med AS (${median}),
        -- Suma y conteo por producto y ticket, una sola vez para todo el mes.
        seen AS (
          SELECT i."productId", i."ticketId", sum(i."unitPrice") AS total, count(*) AS n
          FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
          LEFT JOIN med ON med."productId" = i."productId"
          WHERE i."productId" IN (SELECT "productId" FROM mine)
            AND ${comparable} AND ${credible} AND t.day >= ${query.averagesSince}::date AND t.day < ${query.end}::date
          GROUP BY i."productId", i."ticketId"
        ),
        product AS (
          SELECT "productId", sum(total) AS total, sum(n) AS n FROM seen GROUP BY "productId"
        )
        SELECT i."unitPrice"::float8 AS paid, i.quantity::float8 AS quantity,
          i."regularPrice"::float8 AS "regularPrice",
          -- El promedio excluye el ticket del propio renglón.
          CASE WHEN i."storeKey" IS NOT NULL THEN
            ((p.total - coalesce(s.total, 0)) / nullif(p.n - coalesce(s.n, 0), 0))::float8
          END AS average
        FROM mine i
        LEFT JOIN med ON med."productId" = i."productId"
        LEFT JOIN product p ON p."productId" = i."productId"
        LEFT JOIN seen s ON s."productId" = i."productId" AND s."ticketId" = i."ticketId"
        -- Un precio propio absurdo (mal leído) no presume ahorro; lo gastado no cambia.
        WHERE ${credible}`,
    ]);
    return { spent: totals[0]?.spent ?? 0, tickets: totals[0]?.tickets ?? 0, items };
  }

  async monthBounds(tokenHash: string, currentStart: string, today: string) {
    const [bounds] = await this.prisma.$queryRaw<
      { firstMonth: string | null; lastMonth: string | null }[]
    >`
      SELECT to_char(min(t.day), 'YYYY-MM-01') AS "firstMonth",
        to_char(max(t.day) FILTER (WHERE t.day < ${currentStart}::date), 'YYYY-MM-01')
          AS "lastMonth"
      FROM "Ticket" t JOIN "Device" d ON d.id = t."deviceId"
      WHERE ${mine(tokenHash)} AND t.day <= ${today}::date
        -- Un año mal leído ("2001") no abre décadas de meses vacíos.
        AND t.day > ${today}::date - interval '2 years'`;
    return bounds!;
  }

  async purchases(tokenHash: string, limit: number) {
    const rows = await this.prisma.$queryRaw<Purchase[]>`
      WITH mine AS (
        SELECT i.id, i."productId", i."ticketId", i."unitPrice", t."storeKey", t."storeName",
          t.day, t."savedAt"
        FROM "TicketItem" i
        JOIN "Ticket" t ON t.id = i."ticketId"
        JOIN "Device" d ON d.id = t."deviceId"
        WHERE ${mine(tokenHash)} AND i."productId" IS NOT NULL
          AND NOT i."needsReview" AND i."unitPrice" > 0
      ),
      top AS (
        SELECT m."productId", p.name FROM mine m JOIN "Product" p ON p.id = m."productId"
        GROUP BY m."productId", p.name
        ORDER BY count(DISTINCT m."ticketId") DESC, max(m.day) DESC, p.name
        LIMIT ${limit}
      )
      SELECT m."productId", top.name, m."ticketId", m."storeKey", m."storeName" AS store,
        m."unitPrice"::float8 AS price, m.day::text AS date
      FROM mine m JOIN top ON top."productId" = m."productId"
      ORDER BY m.day DESC, m."savedAt" DESC, m.id`;
    return rows.map((row) => ({ ...row, store: row.store && storeLabel(row.store) }));
  }

  async offers(tokenHash: string, since: string): Promise<StoreOffer[]> {
    const bought = await this.prisma.$queryRaw<
      { productId: string; name: string; times: number }[]
    >`
      SELECT p.id AS "productId", p.name, count(DISTINCT t.id)::int AS times
      FROM "TicketItem" i
      JOIN "Ticket" t ON t.id = i."ticketId"
      JOIN "Device" d ON d.id = t."deviceId"
      JOIN "Product" p ON p.id = i."productId"
      WHERE ${mine(tokenHash)}
      GROUP BY p.id`;
    const byId = new Map(bought.map((product) => [product.productId, product]));
    const prices = await latestPrices(this.prisma, [...byId.keys()], since);
    // Donde esta persona compra; lo de otra ciudad no le sirve.
    const mineAt = await this.prisma.$queryRaw<{ cityKey: string | null }[]>`
      SELECT DISTINCT t."cityKey" FROM "Ticket" t JOIN "Device" d ON d.id = t."deviceId"
      WHERE ${mine(tokenHash)}`;
    const cities = new Set(mineAt.map((row) => row.cityKey));
    return prices.flatMap(({ productId, store, price, date, city, cityKey, online }) => {
      const product = byId.get(productId)!;
      if (online || (cityKey && !cities.has(cityKey))) return [];
      if (date < freshSince(product.name, since)) return [];
      return [{ ...product, store, price, date, cityKey, ...(city && { city }) }];
    });
  }

  async review(tokenHash: string, clientId: string): Promise<ReviewData | null> {
    const [ticket] = await this.prisma.$queryRaw<
      (Pick<ReviewData, 'day' | 'storeKey' | 'cityKey' | 'online'> & { id: string })[]
    >`
      SELECT t.id, t.day::text AS day, t."storeKey", t."cityKey", t.online
      FROM "Ticket" t JOIN "Device" d ON d.id = t."deviceId"
      WHERE ${mine(tokenHash)} AND t."clientId" = ${clientId}
      LIMIT 1`;
    if (!ticket) return null;
    const { id, ...where } = ticket;
    const offer = Prisma.sql`(coalesce(i."regularPrice" > i."unitPrice", false) OR i.promo IS NOT NULL)`;
    const usable = Prisma.sql`NOT i."needsReview" AND i."unitPrice" > 0`;
    const lines = await this.prisma.$queryRaw<ReviewLine[]>`
      SELECT i."productId", p.name, i.quantity::float8 AS quantity,
        i."unitPrice"::float8 AS price, ${offer} AS offer
      FROM "TicketItem" i JOIN "Product" p ON p.id = i."productId"
      WHERE i."ticketId" = ${id} AND ${usable}
      ORDER BY i.id`;
    const ids = [...new Set(lines.map((line) => line.productId))];
    if (!ids.length) return { ...where, lines, prices: [], past: [] };
    const [prices, past] = await Promise.all([
      // Nada más viejo que la vigencia más larga se compara.
      latestPrices(this.prisma, ids, addDays(where.day, -RECENT_DAYS)),
      this.prisma.$queryRaw<PastLine[]>`
        SELECT i."productId", i."ticketId", i.quantity::float8 AS quantity,
          i."unitPrice"::float8 AS price, ${offer} AS offer, t.day::text AS date,
          t."storeKey", t."cityKey", t.online
        FROM "TicketItem" i
        JOIN "Ticket" t ON t.id = i."ticketId"
        JOIN "Device" d ON d.id = t."deviceId"
        WHERE ${mine(tokenHash)} AND i."productId" IN (${Prisma.join(ids)}) AND ${usable}
          AND t.day < ${where.day}::date AND t.day >= ${addDays(where.day, -365)}::date
        ORDER BY t.day DESC, t."savedAt" DESC, i.id`,
    ]);
    return { ...where, lines, prices, past };
  }

  usual(tokenHash: string) {
    return this.prisma.$queryRaw<{ productId: string; name: string; times: number }[]>`
      SELECT p.id AS "productId", p.name, count(DISTINCT t.id)::int AS times
      FROM "TicketItem" i
      JOIN "Ticket" t ON t.id = i."ticketId"
      JOIN "Device" d ON d.id = t."deviceId"
      JOIN "Product" p ON p.id = i."productId"
      WHERE ${mine(tokenHash)} AND NOT i."needsReview" AND i."unitPrice" > 0
        AND p."hiddenBy" IS NULL
      GROUP BY p.id
      HAVING count(DISTINCT t.id) >= 2
      ORDER BY times DESC, max(t.day) DESC, p.name, p.id
      LIMIT 30`;
  }

  async contributions(tokenHash: string): Promise<Contributions> {
    const [row] = await this.prisma.$queryRaw<Contributions[]>`
      WITH mine AS (
        SELECT t.id, t."storeKey", t.day, t.total, t."cityKey", t."createdAt"
        FROM "Ticket" t JOIN "Device" d ON d.id = t."deviceId"
        WHERE ${mine(tokenHash)} AND t."storeKey" IS NOT NULL
      ),
      -- Cuadra con lo impreso y moderación no le ocultó nada. El mismo ticket subido dos veces es uno.
      verified AS (
        SELECT DISTINCT ON (m."storeKey", m.day, m.total) m.* FROM mine m JOIN "TicketItem" i ON i."ticketId" = m.id
        WHERE m.total > 0
        GROUP BY m.id, m."storeKey", m.day, m.total, m."cityKey", m."createdAt"
        HAVING abs(sum(i.total) - m.total) <= 0.01
          AND bool_and(i."hiddenBy" IS NULL AND NOT i."needsReview")
        ORDER BY m."storeKey", m.day, m.total, m."createdAt"
      ),
      prices AS (
        SELECT DISTINCT i."productId", t."storeKey", t."cityKey", i."unitPrice", t.day
        FROM verified t JOIN "TicketItem" i ON i."ticketId" = t.id
        WHERE i."productId" IS NOT NULL AND i."unitPrice" > 0
      )
      SELECT
        (SELECT count(*)::int FROM verified) AS verified,
        (SELECT count(DISTINCT (p."productId", p."storeKey"))::int FROM prices p
          WHERE EXISTS (
            SELECT 1 FROM "TicketItem" i
            JOIN "Ticket" t ON t.id = i."ticketId"
            JOIN "Device" d ON d.id = t."deviceId"
            WHERE i."productId" = p."productId" AND i."unitPrice" = p."unitPrice"
              AND t."storeKey" = p."storeKey" AND t."cityKey" IS NOT DISTINCT FROM p."cityKey"
              AND t.day BETWEEN p.day - 14 AND p.day + 14
              AND ${comparable} AND NOT (${mine(tokenHash)})
          )) AS confirmed,
        (SELECT count(DISTINCT "productId")::int FROM prices WHERE "cityKey" IS NOT NULL)
          AS "cityProducts",
        -- La hora del servidor: la fecha del ticket se puede escribir.
        (SELECT coalesce(array_agg(week ORDER BY week DESC), '{}') FROM (
          SELECT DISTINCT date_trunc('week',
            "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${TIMEZONE})::date::text AS week
          FROM verified) w) AS weeks`;
    return row!;
  }
}
