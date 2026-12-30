import { Prisma, type PrismaClient } from '@prisma/client';
import type { SearchTerms } from '../../domain/normalize.js';
import type { ProductRepository } from '../../application/ports/ProductRepository.js';
import { isByKilo, storeLabel } from '../../domain/normalize.js';
import type { ProductSummary, StoreHistory, StorePrice } from '../../domain/product.js';
import { OWN } from '../../domain/size.js';
import { comparable, credible, latestPrices, medians, published } from './latestPrices.js';

type Row = { id: string; name: string; key: string };

/** Qué tanto debe parecerse una palabra mal escrita (de 0 a 1, por trigramas). */
const TYPO = 0.5;

const resembles = (word: string) =>
  /^[A-Z]{4,}$/.test(word)
    ? Prisma.sql`(word_similarity(${word}, p.key) >= ${TYPO}::real OR ${Prisma.join(
        swapped(word).map(contains),
        ' OR ',
      )})`
    : contains(word);

/** "LEHCE" por "LECHE": dos letras volteadas casi no comparten trigramas con la correcta. */
const swapped = (word: string) =>
  Array.from(
    { length: word.length - 1 },
    (_, i) => word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2),
  );

const contains = (word: string) => Prisma.sql`p.key LIKE ${`%${escapeLike(word)}%`}`;

/** Los nombres con duda solo los ve quien los compró, desde su inicio. */
const shared = Prisma.sql`(p.key NOT LIKE ${`%${OWN}%`} AND p."hiddenBy" IS NULL)`;

const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async popular(since: string, limit: number) {
    // shortcut: cuenta toda la tabla en cada consulta; con millones de renglones, guardar el conteo.
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT p.id, p.name, p.key FROM "Product" p
      JOIN "TicketItem" i ON i."productId" = p.id
      WHERE NOT i."needsReview" AND ${shared}
      GROUP BY p.id
      ORDER BY count(DISTINCT i."ticketId") DESC, p.name, p.key
      LIMIT ${limit}`;
    return this.withBestPrice(rows, since);
  }

  async search(terms: SearchTerms, since: string, limit: number, typos = false) {
    const matches = typos ? resembles : contains;
    const words = Prisma.join(
      terms.words.map((forms) => Prisma.sql`(${Prisma.join(forms.map(matches), ' OR ')})`),
      ' AND ',
    );
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT p.id, p.name, p.key FROM "Product" p
      WHERE ${words} AND ${shared} AND EXISTS (
        SELECT 1 FROM "TicketItem" i WHERE i."productId" = p.id AND NOT i."needsReview")
      ORDER BY (translate(upper(p.name), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNAEIOUUN')
          LIKE ${`${escapeLike(terms.prefix)}%`}) DESC,
        (SELECT count(DISTINCT i."ticketId") FROM "TicketItem" i WHERE i."productId" = p.id AND NOT i."needsReview") DESC,
        p.name, p.key
      LIMIT ${limit}`;
    return this.withBestPrice(rows, since);
  }

  find(id: string) {
    // Un nombre que solo se leyó con dudas no se publica.
    return this.prisma.product.findFirst({
      where: { id, hiddenBy: null, items: { some: { needsReview: false } } },
      select: { id: true, name: true, key: true },
    });
  }

  async prices(id: string): Promise<StorePrice[]> {
    const rows = await latestPrices(this.prisma, [id]);
    return rows.map(published);
  }

  async history(id: string, since: string, until: string): Promise<StoreHistory[]> {
    const rows = await this.prisma.$queryRaw<
      { storeKey: string; store: string; date: string; price: number }[]
    >`
      SELECT DISTINCT ON (t.day, t."storeKey") t."storeKey", t."storeName" AS store,
        t.day::text AS date, i."unitPrice"::float8 AS price
      FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
      LEFT JOIN (${medians(Prisma.sql`${id}`)}) med ON med."productId" = i."productId"
      WHERE i."productId" = ${id} AND ${comparable} AND ${credible}
        AND t.day BETWEEN ${since}::date AND ${until}::date
      ORDER BY t.day, t."storeKey", t."savedAt" DESC, i."unitPrice"`;
    return [...Map.groupBy(rows, (row) => row.storeKey).values()]
      .map((list) => ({
        store: storeLabel(list.at(-1)!.store),
        points: list.map(({ date, price }) => ({ date, price })),
      }))
      .sort((a, b) => b.points.length - a.points.length || a.store.localeCompare(b.store));
  }

  async hasKey(key: string) {
    return (await this.prisma.product.count({ where: { key } })) > 0;
  }

  listed() {
    // shortcut: todos los productos en memoria; con cientos de miles, guardar la categoría.
    return this.prisma.$queryRaw<Row[]>`
      SELECT p.id, p.name, p.key FROM "Product" p
      JOIN "TicketItem" i ON i."productId" = p.id
      WHERE NOT i."needsReview" AND ${shared}
      GROUP BY p.id
      ORDER BY count(DISTINCT i."ticketId") DESC, p.name, p.key`;
  }

  candidates(id: string, stems: string[], limit: number) {
    const found = stems.map(contains);
    const score = Prisma.join(
      found.map((condition) => Prisma.sql`(${condition})::int`),
      ' + ',
    );
    // El OR usa el índice de trigramas; la suma exige dos coincidencias.
    return this.prisma.$queryRaw<Row[]>`
      SELECT p.id, p.name, p.key FROM "Product" p
      WHERE p.id <> ${id} AND ${shared} AND (${Prisma.join(found, ' OR ')}) AND ${score} >= 2 AND EXISTS (
        SELECT 1 FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
        WHERE i."productId" = p.id AND ${comparable})
      ORDER BY ${score} DESC, length(p.key), p.key
      LIMIT ${limit}`;
  }

  latest(ids: string[]) {
    return latestPrices(this.prisma, ids);
  }

  async withBestPrice(rows: Row[], since: string): Promise<ProductSummary[]> {
    const prices = await latestPrices(
      this.prisma,
      rows.map((row) => row.id),
      since,
    );
    return rows.map(({ id, name, key }) => {
      // Vienen de barato a caro: el primero de cada producto es el mejor.
      const best = prices.find((price) => price.productId === id);
      return {
        id,
        name,
        ...(isByKilo(key, name) && { unit: 'kilo' as const }),
        best: best ? published(best) : null,
      };
    });
  }
}
