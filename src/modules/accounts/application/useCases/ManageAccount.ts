import { hashDeviceToken } from '@/modules/tickets/domain/deviceToken.js';
import { AppError } from '@/shared/errors/app-error.js';
import {
  authorize,
  FAILURE_WINDOW_MS,
  hashRecoveryCode,
  isFresh,
  MAX_FAILURES,
  newRecoveryCode,
  normalUsername,
  type Role,
  type Session,
} from '../../domain/account.js';
import type { AccountRepository, PasswordHasher } from '../ports/AccountRepository.js';

const wrong = () =>
  new AppError('El usuario o la contraseña no son correctos', 401, 'WRONG_CREDENTIALS');

/** Crear la cuenta, entrar, salir y cuidarla. */
export class ManageAccount {
  // shortcut: en memoria, como los límites por IP; con varias instancias, un almacén compartido.
  private readonly failures = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
  ) {}

  async signUp(token: string | undefined, username: string, password: string, now = new Date()) {
    const device = hashDeviceToken(token);
    if (await this.accounts.session(device)) throw this.alreadyIn();
    const recoveryCode = newRecoveryCode();
    const created = await this.accounts.create(
      device,
      {
        username: normalUsername(username),
        passwordHash: await this.passwords.hash(password),
        recoveryHash: hashRecoveryCode(recoveryCode),
      },
      now,
    );
    if (!created) throw new AppError('Ese usuario ya existe. Prueba otro', 409, 'USERNAME_TAKEN');
    return { recoveryCode };
  }

  async signIn(token: string | undefined, username: string, password: string, now = new Date()) {
    const device = hashDeviceToken(token);
    const name = normalUsername(username);
    const account = await this.guarded(name, now, async () => {
      const found = await this.accounts.credentials(name);
      const right = await this.passwords.verify(password, found?.passwordHash ?? null);
      return right ? found : null;
    });
    if (account.blocked) throw new AppError('Esta cuenta está bloqueada', 403, 'BLOCKED');
    if (!(await this.accounts.link(device, account.id, now))) throw this.alreadyIn();
  }

  /** Con el código en vez de la contraseña. Da un código nuevo: el usado ya no sirve. */
  async recover(
    token: string | undefined,
    { username, code, password }: { username: string; code: string; password: string },
    now = new Date(),
  ) {
    const device = hashDeviceToken(token);
    const name = normalUsername(username);
    const account = await this.guarded(name, now, async () => {
      const found = await this.accounts.credentials(name);
      return found?.recoveryHash === hashRecoveryCode(code) ? found : null;
    });
    if (account.blocked) throw new AppError('Esta cuenta está bloqueada', 403, 'BLOCKED');
    if (!(await this.accounts.link(device, account.id, now))) throw this.alreadyIn();
    const recoveryCode = newRecoveryCode();
    await this.accounts.changePassword(
      account.id,
      {
        passwordHash: await this.passwords.hash(password),
        recoveryHash: hashRecoveryCode(recoveryCode),
      },
      device,
    );
    return { recoveryCode };
  }

  async signOut(token: string | undefined) {
    await this.accounts.unlink(hashDeviceToken(token));
  }

  /** null si el teléfono no ha entrado a una cuenta. */
  async profile(token: string | undefined, now = new Date()) {
    const session = await this.accounts.session(hashDeviceToken(token));
    if (!session || session.blocked) return null;
    return {
      username: session.username,
      role: session.role,
      createdAt: session.createdAt.toISOString(),
      /** Si no, para moderar hay que volver a escribir la contraseña. */
      fresh: isFresh(session, now),
      ...(await this.accounts.totals(session.accountId)),
    };
  }

  async changePassword(token: string | undefined, current: string, next: string, now = new Date()) {
    const session = await this.confirmed(token, current, now);
    await this.accounts.changePassword(
      session.accountId,
      { passwordHash: await this.passwords.hash(next) },
      hashDeviceToken(token),
    );
  }

  async remove(token: string | undefined, password: string, now = new Date()) {
    const session = await this.confirmed(token, password, now);
    await this.accounts.remove(session.accountId);
  }

  /** Para otros módulos: quién es y si puede. */
  async require(token: string | undefined, role: Role, now = new Date()): Promise<Session> {
    return authorize(await this.accounts.session(hashDeviceToken(token)), role, now);
  }

  private async confirmed(token: string | undefined, password: string, now: Date) {
    const session = await this.accounts.session(hashDeviceToken(token));
    if (!session) throw new AppError('Entra a tu cuenta', 401, 'SIGN_IN_REQUIRED');
    await this.guarded(session.username, now, async () => {
      const found = await this.accounts.credentials(session.username);
      const right = await this.passwords.verify(password, found?.passwordHash ?? null);
      return right ? found : null;
    });
    return session;
  }

  /** Cuenta los intentos fallidos por usuario: probar contraseñas desde muchas redes no sirve. */
  private async guarded<T>(username: string, now: Date, check: () => Promise<T | null>) {
    const time = now.getTime();
    const past = this.failures.get(username);
    const failed = past && past.until > time ? past : { count: 0, until: time + FAILURE_WINDOW_MS };
    if (failed.count >= MAX_FAILURES) {
      throw new AppError('Demasiados intentos. Espera 15 minutos', 429, 'TOO_MANY_ATTEMPTS');
    }
    // Se cuenta antes de comprobar: varios intentos a la vez no se cuelan.
    this.failures.delete(username);
    if (this.failures.size >= 10_000) this.failures.delete(this.failures.keys().next().value!);
    this.failures.set(username, { ...failed, count: failed.count + 1 });
    const found = await check();
    if (!found) throw wrong();
    this.failures.delete(username);
    return found;
  }

  private alreadyIn() {
    return new AppError('Primero sal de la cuenta actual', 409, 'ALREADY_SIGNED_IN');
  }
}
