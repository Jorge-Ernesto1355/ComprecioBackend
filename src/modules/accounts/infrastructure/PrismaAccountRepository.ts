import { randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { AccountRepository } from '../application/ports/AccountRepository.js';
import type { Role } from '../domain/account.js';

/** Ningún token da esta huella: el teléfono conserva sus tickets y pierde la llave. */
const revoked = () => `revocado:${randomBytes(16).toString('hex')}`;

export class PrismaAccountRepository implements AccountRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async session(tokenHash: string) {
    const device = await this.prisma.device.findUnique({
      where: { tokenHash },
      select: { signedInAt: true, account: true },
    });
    if (!device?.account) return null;
    const { id, username, role, createdAt, blockedAt } = device.account;
    return {
      accountId: id,
      username,
      role,
      createdAt,
      blocked: !!blockedAt,
      signedInAt: device.signedInAt,
    };
  }

  create(
    tokenHash: string,
    account: { username: string; passwordHash: string; recoveryHash: string },
    now: Date,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.account.createMany({ data: account, skipDuplicates: true });
      if (!count) return false;
      const { id } = await tx.account.findUniqueOrThrow({
        where: { username: account.username },
        select: { id: true },
      });
      await this.enter(tx, tokenHash, id, now);
      return true;
    });
  }

  async credentials(username: string) {
    const found = await this.prisma.account.findUnique({ where: { username } });
    if (!found) return null;
    const { id, passwordHash, recoveryHash, blockedAt } = found;
    return { id, passwordHash, recoveryHash, blocked: !!blockedAt };
  }

  link(tokenHash: string, accountId: string, now: Date) {
    return this.prisma.$transaction((tx) => this.enter(tx, tokenHash, accountId, now));
  }

  async unlink(tokenHash: string) {
    await this.prisma.device.updateMany({
      where: { tokenHash, accountId: { not: null } },
      data: { tokenHash: revoked(), signedInAt: null },
    });
  }

  async changePassword(
    accountId: string,
    change: { passwordHash: string; recoveryHash?: string },
    keep: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.account.update({ where: { id: accountId }, data: change });
      const others = await tx.device.findMany({
        where: { accountId, tokenHash: { not: keep } },
        select: { id: true },
      });
      for (const { id } of others) {
        await tx.device.update({
          where: { id },
          data: { tokenHash: revoked(), signedInAt: null },
        });
      }
    });
  }

  async remove(accountId: string) {
    // Teléfonos, tickets y renglones se van en cascada.
    await this.prisma.account.deleteMany({ where: { id: accountId } });
  }

  async totals(accountId: string) {
    const [tickets, devices] = await Promise.all([
      this.prisma.ticket.count({ where: { device: { accountId } } }),
      this.prisma.device.count({
        where: { accountId, NOT: { tokenHash: { startsWith: 'revocado:' } } },
      }),
    ]);
    return { tickets, devices };
  }

  async setRole(username: string, role: Role) {
    const { count } = await this.prisma.account.updateMany({ where: { username }, data: { role } });
    return count > 0;
  }

  private async enter(
    tx: Prisma.TransactionClient,
    tokenHash: string,
    accountId: string,
    now: Date,
  ) {
    await tx.device.createMany({ data: { tokenHash }, skipDuplicates: true });
    const { mutedBy } = await tx.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { mutedBy: true },
    });
    // En una sola escritura: dos entradas a la vez no dejan el teléfono en dos cuentas.
    const { count } = await tx.device.updateMany({
      where: { tokenHash, OR: [{ accountId: null }, { accountId }] },
      data: { accountId, signedInAt: now, ...(mutedBy && { mutedBy }) },
    });
    // Lo que este teléfono ya había subido corre la misma suerte que la cuenta.
    if (count && mutedBy) {
      await tx.ticketItem.updateMany({
        where: { ticket: { device: { tokenHash } }, hiddenBy: null },
        data: { hiddenBy: mutedBy },
      });
    }
    return count > 0;
  }
}
