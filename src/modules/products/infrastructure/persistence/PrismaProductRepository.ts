import { Prisma, type PrismaClient } from '@prisma/client';
import type { SearchTerms } from '../../domain/normalize.js';
import type {
  Cursor,
  PopularOnly,
  ProductRepository,
} from '../../application/ports/ProductRepository.js';
import { OTHER } from '../../domain/categories.js';
import { isByKilo, storeLabel } from '../../domain/normalize.js';
import type { PriceDetail, ProductSummary, StoreHistory } from '../../domain/product.js';
import { freshSince } from '../../domain/freshness.js';
import { cityKey } from '../../domain/place.js';
import { OWN } from '../../domain/size.js';
import { learnedWords } from './learnedWords.js';
import { comparable, credible, latestPrices, medians, place, published } from './latestPrices.js';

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

/** Sin categoría guardada cuenta como «otros». */
const inSlug = (slug: string) =>
  Prisma.sql`(p.category = ${slug} ${
    slug === OTHER ? Prisma.sql`OR p.category IS NULL` : Prisma.empty
  })`;

/** En cuántos tickets sale cada producto. Contar así es unas 5 veces más rápido que count(DISTINCT). */
const uses = (only = Prisma.empty) => Prisma.sql`
  SELECT "productId", count(*)::int AS n FROM (
    SELECT DISTINCT "productId", "ticketId" FROM "TicketItem"
    WHERE NOT "needsReview" AND "productId" IS NOT NULL ${only}
  ) once GROUP BY "productId"`;

const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async popular(since: string, limit: number, city?: string, only: PopularOnly = {}) {
    const { scanned, category, near } = only;
    const nearKey = near ? cityKey(city) : null;
    const tickets =
      scanned || nearKey
        ? Prisma.sql`AND "ticketId" IN (SELECT t.id FROM "Ticket" t WHERE TRUE
            ${scanned ? Prisma.sql`AND t."createdAt" >= ${scanned}` : Prisma.empty}
            ${nearKey ? Prisma.sql`AND t."cityKey" = ${nearKey}` : Prisma.empty})`
        : Prisma.empty;
    // shortcut: cuenta toda la tabla en cada consulta; con millones de renglones, guardar el conteo.
    const rows = await this.prisma.$queryRaw<(Row & { category: string; tickets: number })[]>`
      SELECT p.id, p.name, p.key, coalesce(p.category, ${OTHER}) AS category, c.n AS tickets
      FROM (${uses(tickets)}) c
      JOIN "Product" p ON p.id = c."productId"
      WHERE ${shared} ${category ? Prisma.sql`AND ${inSlug(category)}` : Prisma.empty}
      ORDER BY c.n DESC, p.name, p.key
      LIMIT ${limit}`;
    const priced = await this.withBestPrice(rows, since, city);
    return priced.map((product, i) => ({
      ...product,
      category: rows[i]!.category,
      tickets: rows[i]!.tickets,
    }));
  }

  async search(terms: SearchTerms, since: string, limit: number, typos = false, city?: string) {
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
    return this.withBestPrice(rows, since, city);
  }

  find(id: string) {
    // Un nombre que solo se leyó con dudas no se publica.
    return this.prisma.product.findFirst({
      where: { id, hiddenBy: null, items: { some: { needsReview: false } } },
      select: { id: true, name: true, key: true },
    });
  }

  many(ids: string[]) {
    return this.prisma.product.findMany({
      where: {
        id: { in: ids },
        hiddenBy: null,
        NOT: { key: { contains: OWN } },
        items: { some: { needsReview: false } },
      },
      select: { id: true, name: true, key: true },
    });
  }

  async prices(id: string): Promise<PriceDetail[]> {
    const rows = await latestPrices(this.prisma, [id]);
    return rows.map((row) => ({ ...published(row), people: row.people }));
  }

  cities() {
    return this.prisma.$queryRaw<{ city: string; tickets: number }[]>`
      SELECT mode() WITHIN GROUP (ORDER BY t.city) AS city, count(*)::int AS tickets
      FROM "Ticket" t
      WHERE t."cityKey" IS NOT NULL AND EXISTS (
        SELECT 1 FROM "TicketItem" i WHERE i."ticketId" = t.id AND i."productId" IS NOT NULL
          AND ${comparable})
      GROUP BY t."cityKey" ORDER BY tickets DESC, city LIMIT 200`;
  }

  async corrections(store: string) {
    return (await learnedWords(this.prisma, store)).map(({ read, name }) => ({ read, name }));
  }

  async history(id: string, since: string, until: string): Promise<StoreHistory[]> {
    const rows = await this.prisma.$queryRaw<
      {
        storeKey: string;
        store: string;
        place: string;
        city: string | null;
        online: boolean;
        date: string;
        price: number;
      }[]
    >`
      SELECT DISTINCT ON (t.day, t."storeKey", ${place}) t."storeKey", t."storeName" AS store,
        ${place} AS place, t.city, t.online,
        t.day::text AS date, i."unitPrice"::float8 AS price
      FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
      LEFT JOIN (${medians(Prisma.sql`${id}`)}) med ON med."productId" = i."productId"
      WHERE i."productId" = ${id} AND ${comparable} AND ${credible}
        AND t.day BETWEEN ${since}::date AND ${until}::date
      ORDER BY t.day, t."storeKey", ${place}, t."savedAt" DESC, i."unitPrice"`;
    return [...Map.groupBy(rows, (row) => `${row.storeKey}|${row.place}`).values()]
      .map((list) => ({
        store: storeLabel(list.at(-1)!.store),
        ...(list[0]!.city && { city: list[0]!.city }),
        ...(list[0]!.online && { online: true as const }),
        points: list.map(({ date, price }) => ({ date, price })),
      }))
      .sort((a, b) => b.points.length - a.points.length || a.store.localeCompare(b.store));
  }

  async hasKey(key: string) {
    return (await this.prisma.product.count({ where: { key } })) > 0;
  }

  categories() {
    return this.prisma.$queryRaw<{ slug: string; products: number }[]>`
      SELECT coalesce(p.category, ${OTHER}) AS slug, count(*)::int AS products FROM "Product" p
      WHERE ${shared} AND EXISTS (
        SELECT 1 FROM "TicketItem" i WHERE i."productId" = p.id AND NOT i."needsReview")
      GROUP BY 1`;
  }

  inCategory(slug: string, limit: number, after?: Cursor) {
    const own = Prisma.sql`${inSlug(slug)} AND ${shared}`;
    return this.prisma.$queryRaw<(Row & { uses: number })[]>`
      SELECT p.id, p.name, p.key, c.n AS uses
      FROM (${uses(Prisma.sql`AND "productId" IN (SELECT p.id FROM "Product" p WHERE ${own})`)}) c
      JOIN "Product" p ON p.id = c."productId"
      ${
        after
          ? Prisma.sql`WHERE (-c.n, p.name, p.key) > (
              SELECT -(${after.uses}::int), last.name, last.key FROM "Product" last WHERE last.id = ${after.id})`
          : Prisma.empty
      }
      ORDER BY c.n DESC, p.name, p.key
      LIMIT ${limit}`;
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

  async latest(ids: string[]) {
    return (await latestPrices(this.prisma, ids)).map((row) => ({
      ...published(row),
      productId: row.productId,
      storeKey: row.storeKey,
    }));
  }

  async withBestPrice(rows: Row[], since: string, city?: string): Promise<ProductSummary[]> {
    const wanted = cityKey(city);
    const prices = await latestPrices(
      this.prisma,
      rows.map((row) => row.id),
      since,
    );
    return rows.map(({ id, name, key }) => {
      // Vienen de barato a caro: el primero de cada producto es el mejor.
      const from = freshSince(name, since);
      const own = prices.filter((price) => price.productId === id && price.date >= from);
      // Primero lo de su ciudad; si ahí no hay, lo de otra se enseña con su nombre.
      const best = (wanted && own.find((price) => price.cityKey === wanted)) || own[0];
      return {
        id,
        name,
        ...(isByKilo(key, name) && { unit: 'kilo' as const }),
        best: best ? published(best) : null,
      };
    });
  }
}
