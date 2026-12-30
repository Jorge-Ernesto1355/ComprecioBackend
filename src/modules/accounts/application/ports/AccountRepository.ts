import type { Role, Session } from '../../domain/account.js';

export interface Credentials {
  id: string;
  passwordHash: string;
  recoveryHash: string;
  blocked: boolean;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  /** Con `null` tarda lo mismo: no se nota si el usuario existe. */
  verify(password: string, hash: string | null): Promise<boolean>;
}

export interface AccountRepository {
  /** La cuenta del teléfono, o null si no ha entrado a ninguna. */
  session(tokenHash: string): Promise<Session | null>;
  /** false si el nombre ya está ocupado. Deja al teléfono dentro de la cuenta. */
  create(
    tokenHash: string,
    account: { username: string; passwordHash: string; recoveryHash: string },
    now: Date,
  ): Promise<boolean>;
  credentials(username: string): Promise<Credentials | null>;
  /** false si el teléfono ya está en otra cuenta. */
  link(tokenHash: string, accountId: string, now: Date): Promise<boolean>;
  /** El teléfono deja de servir como llave; sus tickets se quedan en la cuenta. */
  unlink(tokenHash: string): Promise<void>;
  /** Cambia la contraseña y saca a los demás teléfonos. */
  changePassword(
    accountId: string,
    change: { passwordHash: string; recoveryHash?: string },
    keep: string,
  ): Promise<void>;
  /** Borra la cuenta con todos sus tickets. */
  remove(accountId: string): Promise<void>;
  totals(accountId: string): Promise<{ tickets: number; devices: number }>;
  setRole(username: string, role: Role): Promise<boolean>;
}
