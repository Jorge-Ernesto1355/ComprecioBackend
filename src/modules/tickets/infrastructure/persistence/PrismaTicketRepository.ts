import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { ambiguous, lacksSize, longestWords, ownKey } from '@/modules/products/domain/size.js';
import type { Promo } from '@/modules/products/domain/product.js';
import { splitKey, splitName } from '@/modules/products/domain/split.js';
import { tidy } from '@/modules/products/domain/tidy.js';
import type { TicketRepository } from '../../application/ports/TicketRepository.js';
import type { NewTicket } from '../../domain/ticket.js';

export class PrismaTicketRepository implements TicketRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async remove(tokenHash: string, clientId: string) {
    // Los renglones se borran en cascada; los productos se quedan.
    const { count } = await this.prisma.ticket.deleteMany({
      where: { clientId, device: { tokenHash } },
    });
    return count > 0;
  }

  async list(tokenHash: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: { device: { tokenHash } },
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

  /** Sin tamaño escrito y con varias presentaciones conocidas, no se sabe cuál es. */
  private async isAmbiguous(tx: Prisma.TransactionClient, name: string, key: string) {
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
    return this.prisma.$transaction(async (tx) => {
      // skipDuplicates es ON CONFLICT DO NOTHING: dos envíos a la vez no fallan ni duplican.
      await tx.device.createMany({ data: { tokenHash }, skipDuplicates: true });
      const { id: deviceId } = await tx.device.findUniqueOrThrow({
        where: { tokenHash },
        select: { id: true },
      });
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
      for (const item of read) {
        if (item.key && apart.has(splitName(item.name))) {
          items.push({ ...item, key: splitKey(item.key, item.name) });
          continue;
        }
        const doubt = item.key && (await this.isAmbiguous(tx, item.name, item.key));
        items.push(doubt ? { ...item, key: ownKey(item.key!, tokenHash, ticket.storeKey) } : item);
      }
      const names = new Map<string, string>();
      for (const item of items) {
        if (item.key && !names.has(item.key)) names.set(item.key, tidy(item.name));
      }
      // En orden, para que dos tickets con los mismos productos no se bloqueen entre sí.
      const keys = [...names.keys()].sort();
      await tx.product.createMany({
        data: keys.map((key) => ({ key, name: names.get(key)! })),
        skipDuplicates: true,
      });
      const products = await tx.product.findMany({
        where: { key: { in: keys } },
        select: { id: true, key: true },
      });
      const ids = new Map(products.map((product) => [product.key, product.id]));
      await tx.ticketItem.createMany({
        data: items.map((item) => ({
          ticketId: id,
          productId: item.key ? ids.get(item.key) : null,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          regularPrice: item.regularPrice,
          promo: item.promo,
          total: item.total,
          needsReview: item.needsReview,
        })),
      });
      return { id, created: true };
    });
  }
}
