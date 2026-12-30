import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Role } from '@/modules/accounts/domain/account.js';
import { storeLabel } from '@/modules/products/domain/normalize.js';
import {
  learnedWords,
  wordDetail,
} from '@/modules/products/infrastructure/persistence/learnedWords.js';
import { addDays, businessDay } from '@/shared/time/business-day.js';
import { BEFORE_DAYS, NOW_DAYS, type ReadingCount } from '../../domain/readings.js';
import { latestPrices } from '@/modules/products/infrastructure/persistence/latestPrices.js';
import type {
  LearnedWord,
  ModerationRepository,
  PastAction,
  PriceRef,
  ReportGroup,
} from '../../application/ports/ModerationRepository.js';
import type { ActionKind, Reason } from '../../domain/moderation.js';

export class PrismaModerationRepository implements ModerationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async publishedPrice(productId: string, store: string, price: number) {
    const found = (await latestPrices(this.prisma, [productId])).find(
      (row) => row.store === store && Math.abs(row.price - price) < 0.005,
    );
    return found ? { productId, storeKey: found.storeKey, price: found.price } : null;
  }

  async report(tokenHash: string, price: PriceRef, reason: Reason) {
    await this.prisma.device.createMany({ data: { tokenHash }, skipDuplicates: true });
    const { id: deviceId } = await this.prisma.device.findUniqueOrThrow({ where: { tokenHash } });
    // Repetirlo no suma: cada teléfono reporta una vez el mismo precio.
    await this.prisma.priceReport.createMany({
      data: { deviceId, ...price, reason },
      skipDuplicates: true,
    });
  }

  async reports(limit: number) {
    const rows = await this.prisma.$queryRaw<(Omit<ReportGroup, 'since'> & { since: Date })[]>`
      SELECT r.*, p.name AS product,
        coalesce((SELECT t."storeName" FROM "Ticket" t WHERE t."storeKey" = r."storeKey"
          ORDER BY t.day DESC LIMIT 1), r."storeKey") AS store,
        (SELECT count(DISTINCT coalesce(d."accountId", d.id))::int
          FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
          JOIN "Device" d ON d.id = t."deviceId"
          WHERE i."productId" = r."productId" AND t."storeKey" = r."storeKey"
            AND i."unitPrice" = r.price::numeric(12, 2)) AS uploads
      FROM (
        SELECT q."productId", q."storeKey", q.price::float8 AS price,
          array_agg(DISTINCT q.reason) AS reasons, min(q."createdAt") AS since,
          count(DISTINCT coalesce(d."accountId", d.id))::int AS people
        FROM "PriceReport" q JOIN "Device" d ON d.id = q."deviceId"
        WHERE q."resolvedBy" IS NULL
        GROUP BY q."productId", q."storeKey", q.price
      ) r JOIN "Product" p ON p.id = r."productId"
      ORDER BY r.people DESC, r.since
      LIMIT ${limit}`;
    return rows.map((row) => ({
      ...row,
      store: storeLabel(row.store),
      since: row.since.toISOString(),
    }));
  }

  apply(moderator: string, kind: ActionKind, { productId, storeKey, price }: PriceRef) {
    return this.prisma.$transaction(async (tx) => {
      const id = randomUUID();
      const label = await tx.ticket.findFirst({
        where: { storeKey },
        orderBy: { day: 'desc' },
        select: { storeName: true },
      });
      await tx.moderationAction.create({
        data: {
          id,
          moderator,
          kind,
          productId,
          storeKey,
          price,
          detail: storeLabel(label?.storeName ?? storeKey),
        },
      });
      const same = { productId, unitPrice: price, ticket: { storeKey } };
      if (kind === 'mute-source') {
        const sources = await tx.device.findMany({
          where: { tickets: { some: { storeKey, items: { some: same } } } },
          select: { id: true, accountId: true },
        });
        await this.mute(tx, id, sources);
      }
      if (kind === 'hide-price' || kind === 'mute-source') {
        await tx.ticketItem.updateMany({
          where: { ...same, hiddenBy: null },
          data: { hiddenBy: id },
        });
      }
      if (kind === 'hide-product') {
        await tx.product.updateMany({
          where: { id: productId, hiddenBy: null },
          data: { hiddenBy: id },
        });
      }
      await tx.priceReport.updateMany({
        where: {
          productId,
          resolvedBy: null,
          // Oculto el producto, ninguno de sus reportes tiene ya de qué tratar.
          ...(kind !== 'hide-product' && { storeKey, price }),
        },
        data: { resolvedBy: id },
      });
      return { id };
    }, SLOW);
  }

  async actions(limit: number): Promise<PastAction[]> {
    const rows = await this.prisma.moderationAction.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    const products = await this.prisma.product.findMany({
      where: { id: { in: rows.flatMap((row) => row.productId ?? []) } },
      select: { id: true, name: true },
    });
    const names = new Map(products.map((product) => [product.id, product.name]));
    return rows.map((row) => ({
      id: row.id,
      moderator: row.moderator,
      kind: row.kind,
      product: names.get(row.productId ?? '') ?? null,
      detail: row.detail,
      price: row.price?.toNumber() ?? null,
      createdAt: row.createdAt.toISOString(),
      undone: !!row.undoneAt,
    }));
  }

  undo(moderator: string, id: string, kinds: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.moderationAction.updateMany({
        where: {
          id,
          undoneAt: null,
          kind: { in: kinds },
        },
        data: { undoneAt: new Date(), undoneBy: moderator },
      });
      if (!count) return false;
      await this.restore(tx, id);
      // El reporte vuelve a la lista: hay que decidirlo otra vez.
      await tx.priceReport.updateMany({ where: { resolvedBy: id }, data: { resolvedBy: null } });
      return true;
    }, SLOW);
  }

  async readings(now: Date) {
    const today = businessDay(now);
    const [recent, old] = [addDays(today, -NOW_DAYS), addDays(today, -BEFORE_DAYS)];
    const rows = await this.prisma.$queryRaw<ReadingCount[]>`
      SELECT mode() WITHIN GROUP (ORDER BY t."storeName") AS store,
        count(*) FILTER (WHERE t."createdAt" >= ${recent}::date)::int AS now,
        count(*) FILTER (WHERE t."createdAt" >= ${recent}::date AND t."readMatched")::int
          AS "nowMatched",
        count(*) FILTER (WHERE t."createdAt" < ${recent}::date)::int AS before,
        count(*) FILTER (WHERE t."createdAt" < ${recent}::date AND t."readMatched")::int
          AS "beforeMatched"
      FROM "Ticket" t
      WHERE t."readMatched" IS NOT NULL AND t."storeKey" IS NOT NULL
        AND t."createdAt" >= ${old}::date
      GROUP BY t."storeKey" ORDER BY count(*) DESC LIMIT 100`;
    return rows.map((row) => ({ ...row, store: storeLabel(row.store) }));
  }

  words() {
    return learnedWords(this.prisma);
  }

  async dropWord(moderator: string, { storeKey, read, name }: Omit<LearnedWord, 'people'>) {
    const detail = wordDetail(read, name);
    const { id } = await this.prisma.moderationAction.create({
      data: { moderator, kind: 'drop-word', storeKey, detail },
    });
    return { id };
  }

  async accounts(query: string, limit: number) {
    const rows = await this.prisma.account.findMany({
      where: { username: { contains: query } },
      // Con la búsqueda vacía interesan primero quienes tienen permisos.
      orderBy: [{ role: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    });
    return rows.map(({ username, role, createdAt, blockedAt }) => ({
      username,
      role,
      createdAt: createdAt.toISOString(),
      blocked: !!blockedAt,
    }));
  }

  setRole(moderator: string, username: string, role: Role) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.account.updateMany({ where: { username }, data: { role } });
      if (!count) return false;
      await tx.moderationAction.create({
        data: { moderator, kind: 'role', detail: `${username}: ${role}` },
      });
      return true;
    });
  }

  setBlocked(moderator: string, username: string, blocked: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({ where: { username } });
      if (!account) return false;
      if (!!account.blockedAt === blocked) return true;
      const { id } = await tx.moderationAction.create({
        data: { moderator, kind: blocked ? 'block' : 'unblock', detail: username },
      });
      await tx.account.update({
        where: { username },
        data: { blockedAt: blocked ? new Date() : null },
      });
      if (blocked) {
        await this.mute(tx, id, [{ id: '', accountId: account.id }]);
      } else {
        // Solo lo de su bloqueo: si además se le silenció, eso sigue.
        const block = await this.openBlock(tx, username);
        if (block) {
          await tx.moderationAction.update({
            where: { id: block },
            data: { undoneAt: new Date(), undoneBy: moderator },
          });
          await this.restore(tx, block);
        }
      }
      return true;
    }, SLOW);
  }

  /** Nada de esos teléfonos, ni de los demás de su cuenta, se compara: ni lo de antes ni lo nuevo. */
  private async mute(
    tx: Prisma.TransactionClient,
    action: string,
    sources: { id: string; accountId: string | null }[],
  ) {
    const accounts = [...new Set(sources.flatMap((source) => source.accountId ?? []))];
    const device = {
      OR: [{ id: { in: sources.map(({ id }) => id) } }, { accountId: { in: accounts } }],
    };
    await tx.ticketItem.updateMany({
      where: { ticket: { device }, hiddenBy: null },
      data: { hiddenBy: action },
    });
    await tx.device.updateMany({ where: { ...device, mutedBy: null }, data: { mutedBy: action } });
    await tx.account.updateMany({
      where: { id: { in: accounts }, mutedBy: null },
      data: { mutedBy: action },
    });
  }

  /** El bloqueo vigente de una cuenta. */
  private async openBlock(tx: Prisma.TransactionClient, username: string) {
    const found = await tx.moderationAction.findFirst({
      where: { kind: 'block', detail: username, undoneAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return found?.id;
  }

  /** Cada cosa oculta recuerda qué acción la ocultó: solo vuelve lo de esta. */
  private async restore(tx: Prisma.TransactionClient, action: string) {
    const stillBlocked = await tx.account.findMany({
      where: { mutedBy: action, blockedAt: { not: null } },
      select: { id: true, username: true },
    });
    const [where, data] = [{ hiddenBy: action }, { hiddenBy: null }];
    await tx.ticketItem.updateMany({ where, data });
    await tx.product.updateMany({ where, data });
    await tx.device.updateMany({ where: { mutedBy: action }, data: { mutedBy: null } });
    await tx.account.updateMany({ where: { mutedBy: action }, data: { mutedBy: null } });
    // Lo que esta acción ya tenía oculto cuando se bloqueó la cuenta ahora lo oculta el bloqueo.
    for (const { id, username } of stillBlocked) {
      const block = await this.openBlock(tx, username);
      if (block) await this.mute(tx, block, [{ id: '', accountId: id }]);
    }
  }
}

const SLOW = { timeout: 30_000 };
