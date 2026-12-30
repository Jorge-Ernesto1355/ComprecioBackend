import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { medians } from '@/modules/products/infrastructure/persistence/latestPrices.js';
import { categoryOf } from '@/modules/products/domain/categories.js';
import { productKey } from '@/modules/products/domain/normalize.js';
import { lacksLabel } from '@/modules/products/domain/medicines.js';
import { ambiguous, lacksSize, longestWords, ownKey } from '@/modules/products/domain/size.js';
import type { Promo } from '@/modules/products/domain/product.js';
import { splitKey, splitName } from '@/modules/products/domain/split.js';
import { tidy } from '@/modules/products/domain/tidy.js';
import type { TicketRepository } from '../../application/ports/TicketRepository.js';
import { findSwaps } from '../../domain/swaps.js';
import type { NewTicket } from '../../domain/ticket.js';

/** Los teléfonos de la misma persona: el suyo y los demás de su cuenta. */
const mine = (tokenHash: string) => ({
  OR: [{ tokenHash }, { account: { devices: { some: { tokenHash } } } }],
});

export class PrismaTicketRepository implements TicketRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async remove(tokenHash: string, clientId: string) {
    // Los renglones se borran en cascada; los productos se quedan.
    const { count } = await this.prisma.ticket.deleteMany({
      where: { clientId, device: mine(tokenHash) },
    });
    return count > 0;
  }

  async list(tokenHash: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: { device: mine(tokenHash) },
      orderBy: [{ savedAt: 'asc' }, { id: 'asc' }],
      include: {
        // No hay columna de posición: los cuid salen crecientes en el orden en que se insertan.
        items: { orderBy: { id: 'asc' }, include: { product: { select: { name: true } } } },
      },
    });
    return tickets.map((ticket) => ({
      clientId: ticket.clientId,
      store: ticket.storeName,
      date: ticket.purchasedAt?.toISOString().slice(0, 10) ?? null,
      savedAt: ticket.savedAt.toISOString(),
      total: ticket.total?.toNumber() ?? null,
      ...(ticket.city && { city: ticket.city }),
      ...(ticket.online && { online: true }),
      items: ticket.items.map((item) => ({
        name: item.name ?? item.product?.name ?? 'Producto sin nombre',
        quantity: item.quantity.toNumber(),
        unitPrice: item.unitPrice.toNumber(),
        regularPrice: item.regularPrice?.toNumber() ?? null,
        ...(item.promo && { promo: item.promo as Promo }),
        total: item.total.toNumber(),
        needsReview: item.needsReview,
      })),
    }));
  }

  /** Lo que se paga por cada producto según los demás, por su clave. */
  private async usualPrices(tx: Prisma.TransactionClient, keys: string[]) {
    if (!keys.length) return new Map<string, number>();
    const rows = await tx.$queryRaw<{ key: string; median: number }[]>`
      SELECT p.key, m.median::float8 AS median
      FROM (${medians(Prisma.sql`SELECT id FROM "Product" WHERE key IN (${Prisma.join(keys)})`)}) m
      JOIN "Product" p ON p.id = m."productId"
      WHERE m.median > 0`;
    return new Map(rows.map((row) => [row.key, row.median]));
  }

  async swaps(items: { name: string; quantity: number; unitPrice: number; total: number }[]) {
    const keyed = items.map((item) => ({ ...item, key: productKey(item.name, item.quantity) }));
    const keys = [...new Set(keyed.flatMap((item) => item.key ?? []))];
    const usual = await this.usualPrices(this.prisma, keys);
    return findSwaps(keyed.map((item) => ({ ...item, usual: usual.get(item.key ?? '') ?? null })));
  }

  /** Sin tamaño escrito y con varias presentaciones conocidas, no se sabe cuál es. */
  private async isAmbiguous(tx: Prisma.TransactionClient, name: string, key: string) {
    if (lacksLabel(key)) return true;
    if (!lacksSize(key)) return false;
    const known = await tx.product.findMany({
      where: { OR: longestWords(key).map((word) => ({ key: { contains: word } })) },
      select: { key: true },
      take: 500,
    });
    const sized = known.filter((product) => !lacksSize(product.key));
    return ambiguous(
      name,
      key,
      sized.map((product) => product.key.split(' ')),
    );
  }

  save(tokenHash: string, ticket: NewTicket) {
    const { items: read, purchasedAt, day, ...data } = ticket;
    return this.prisma.$transaction(
      async (tx) => {
        // skipDuplicates es ON CONFLICT DO NOTHING: dos envíos a la vez no fallan ni duplican.
        await tx.device.createMany({ data: { tokenHash }, skipDuplicates: true });
        const { id: deviceId, mutedBy } = await tx.device.findUniqueOrThrow({
          where: { tokenHash },
          select: { id: true, mutedBy: true },
        });
        // Pudo subirlo otro teléfono de la misma cuenta.
        const already = await tx.ticket.findFirst({
          where: { clientId: ticket.clientId, device: mine(tokenHash) },
          select: { id: true },
        });
        if (already) return { id: already.id, created: false };
        const id = randomUUID();
        const { count } = await tx.ticket.createMany({
          data: {
            ...data,
            id,
            deviceId,
            purchasedAt: purchasedAt ? new Date(purchasedAt) : null,
            day: new Date(day),
          },
          skipDuplicates: true,
        });
        if (!count) {
          const existing = await tx.ticket.findUniqueOrThrow({
            where: { deviceId_clientId: { deviceId, clientId: ticket.clientId } },
            select: { id: true },
          });
          return { id: existing.id, created: false };
        }

        const splits = await tx.productSplit.findMany({
          where: { name: { in: read.map((item) => splitName(item.name)) } },
        });
        const apart = new Set(splits.map((split) => split.name));
        const items: typeof read = [];
        const doubtful = new Map<string, boolean>();
        const isAmbiguous = async (name: string, key: string) => {
          const known = `${key}|${name}`;
          if (!doubtful.has(known)) doubtful.set(known, await this.isAmbiguous(tx, name, key));
          return doubtful.get(known);
        };
        for (const item of read) {
          if (item.key && apart.has(splitName(item.name))) {
            items.push({ ...item, key: splitKey(item.key, item.name) });
            continue;
          }
          const doubt = item.key && (await isAmbiguous(item.name, item.key));
          items.push(
            doubt ? { ...item, key: ownKey(item.key!, tokenHash, ticket.storeKey) } : item,
          );
        }
        const names = new Map<string, string>();
        for (const item of items) {
          if (item.key && !names.has(item.key)) names.set(item.key, tidy(item.name));
        }
        // En orden, para que dos tickets con los mismos productos no se bloqueen entre sí.
        const keys = [...names.keys()].sort();
        await tx.product.createMany({
          data: keys.map((key) => {
            const name = names.get(key)!;
            return { key, name, category: categoryOf(name) };
          }),
          skipDuplicates: true,
        });
        const products = await tx.product.findMany({
          where: { key: { in: keys } },
          select: { id: true, key: true },
        });
        const ids = new Map(products.map((product) => [product.key, product.id]));
        const usual = await this.usualPrices(tx, keys);
        const swapped = new Set(
          findSwaps(
            items.map((item) => ({ ...item, usual: usual.get(item.key ?? '') ?? null })),
          ).flatMap((swap) => swap.items),
        );
        await tx.ticketItem.createMany({
          data: items.map((item, index) => ({
            ticketId: id,
            productId: item.key ? ids.get(item.key) : null,
            name: item.name,
            readName: item.readName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            regularPrice: item.regularPrice,
            promo: item.promo,
            total: item.total,
            // Con el precio del vecino no se compara; en el ticket de la persona sigue igual.
            needsReview: item.needsReview || swapped.has(index),
            hiddenBy: mutedBy,
          })),
        });
        return { id, created: true };
      },
      { timeout: 30_000 },
    );
  }
}
