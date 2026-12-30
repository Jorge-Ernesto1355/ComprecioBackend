import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '@/shared/errors/app-error.js';

export const ROLES = ['USER', 'MODERATOR', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

/** Para moderar, la contraseña se vuelve a pedir pasado este tiempo. */
export const FRESH_HOURS = 12;

/** Con estos intentos fallidos seguidos, un usuario espera aunque cambie de red. */
export const MAX_FAILURES = 10;
export const FAILURE_WINDOW_MS = 15 * 60_000;

export interface Session {
  accountId: string;
  username: string;
  role: Role;
  createdAt: Date;
  blocked: boolean;
  signedInAt: Date | null;
}

/** Los nombres no distinguen mayúsculas: "Ana" y "ana" serían la misma persona a la vista. */
export const normalUsername = (text: string) => text.trim().toLowerCase();

export const isFresh = (session: Session, now: Date) =>
  !!session.signedInAt && now.getTime() - session.signedInAt.getTime() < FRESH_HOURS * 3_600_000;

const atLeast = (role: Role, needed: Role) => ROLES.indexOf(role) >= ROLES.indexOf(needed);

/** Deja pasar solo a quien puede; dice si falta entrar, volver a entrar o permiso. */
export function authorize(session: Session | null, needed: Role, now: Date): Session {
  if (!session || session.blocked) {
    throw new AppError('Entra a tu cuenta', 401, 'SIGN_IN_REQUIRED');
  }
  if (!atLeast(session.role, needed)) {
    throw new AppError('Tu cuenta no tiene permiso para esto', 403, 'FORBIDDEN');
  }
  if (!isFresh(session, now)) {
    throw new AppError('Tu sesión venció: entra otra vez', 401, 'SESSION_EXPIRED');
  }
  return session;
}

// Sin 0, O, 1, I ni L: el código se copia a mano.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Cuatro grupos de cinco: 20 letras al azar. Se enseña una sola vez. */
export function newRecoveryCode() {
  const letters: string[] = [];
  while (letters.length < 20) {
    for (const byte of randomBytes(32)) {
      // Se descartan los del final para que todas las letras salgan igual de seguido.
      if (byte < 248 && letters.length < 20) letters.push(LETTERS[byte % LETTERS.length]!);
    }
  }
  return letters.join('').match(/.{5}/g)!.join('-');
}

/** Tiene 99 bits al azar: basta una huella simple, y se acepta escrito de cualquier forma. */
export const hashRecoveryCode = (code: string) =>
  createHash('sha256')
    .update(code.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .digest('hex');
