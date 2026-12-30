import type { Role, Session } from '@/modules/accounts/domain/account.js';
import { hashDeviceToken } from '@/modules/tickets/domain/deviceToken.js';
import { AppError } from '@/shared/errors/app-error.js';
import { ACTIONS, roleFor, type ActionKind, type Reason } from '../../domain/moderation.js';
import { readingHealth } from '../../domain/readings.js';
import type { ModerationRepository, PriceRef } from '../ports/ModerationRepository.js';

type Token = string | undefined;

interface Guard {
  require(token: Token, role: Role): Promise<Session>;
}

/** Un reporte no quita nada por sí solo: siempre decide una persona, y se puede deshacer. */
export class Moderate {
  constructor(
    private readonly repository: ModerationRepository,
    private readonly guard: Guard,
  ) {}

  async report(
    token: Token,
    {
      productId,
      store,
      price,
      reason,
    }: Omit<PriceRef, 'storeKey'> & {
      store: string;
      reason: Reason;
    },
  ) {
    const device = hashDeviceToken(token);
    const found = await this.repository.publishedPrice(productId, store, price);
    if (!found) throw new AppError('Ese precio ya cambió', 404, 'PRICE_NOT_FOUND');
    await this.repository.report(device, found, reason);
  }

  async reports(token: Token) {
    await this.guard.require(token, 'MODERATOR');
    return this.repository.reports(100);
  }

  async act(token: Token, kind: ActionKind, target: PriceRef) {
    const { username } = await this.guard.require(token, roleFor(kind));
    return this.repository.apply(username, kind, target);
  }

  /** Cómo se leen los tickets de cada tienda, y cuál parece haber cambiado su formato. */
  async readings(token: Token, now = new Date()) {
    await this.guard.require(token, 'MODERATOR');
    return readingHealth(await this.repository.readings(now));
  }

  async words(token: Token) {
    await this.guard.require(token, 'MODERATOR');
    return this.repository.words();
  }

  async dropWord(token: Token, word: { storeKey: string; read: string; name: string }) {
    const { username } = await this.guard.require(token, 'MODERATOR');
    return this.repository.dropWord(username, word);
  }

  async actions(token: Token) {
    await this.guard.require(token, 'MODERATOR');
    return this.repository.actions(50);
  }

  async undo(token: Token, id: string) {
    const { username, role } = await this.guard.require(token, 'MODERATOR');
    const kinds = [
      ...ACTIONS.filter((kind) => role === 'ADMIN' || roleFor(kind) === 'MODERATOR'),
      'drop-word',
    ];
    if (!(await this.repository.undo(username, id, kinds))) {
      throw new AppError(
        'Esa acción ya se deshizo o no puedes deshacerla',
        404,
        'ACTION_NOT_FOUND',
      );
    }
  }

  async accounts(token: Token, query: string) {
    await this.guard.require(token, 'ADMIN');
    return this.repository.accounts(query.toLowerCase(), 50);
  }

  async changeAccount(
    token: Token,
    username: string,
    { role, blocked }: { role?: Role | undefined; blocked?: boolean | undefined },
  ) {
    const admin = await this.guard.require(token, 'ADMIN');
    // Así siempre queda al menos quien hizo el cambio.
    if (username === admin.username) {
      throw new AppError('No puedes cambiar tu propia cuenta', 409, 'OWN_ACCOUNT');
    }
    const done =
      role !== undefined
        ? await this.repository.setRole(admin.username, username, role)
        : await this.repository.setBlocked(admin.username, username, blocked!);
    if (!done) throw new AppError('No se encontró la cuenta', 404, 'ACCOUNT_NOT_FOUND');
  }
}
