import { createHash } from 'node:crypto';
import { AppError } from '@/shared/errors/app-error.js';

// 32 bytes en base64url sin relleno: 43 caracteres.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export class InvalidDeviceTokenError extends AppError {
  constructor() {
    super('Falta el token del teléfono o no es válido', 401, 'INVALID_DEVICE_TOKEN');
  }
}

/** La huella que se guarda; el token en claro no sale de aquí. */
export function hashDeviceToken(token: string | undefined): string {
  if (!token || !TOKEN.test(token)) throw new InvalidDeviceTokenError();
  return createHash('sha256').update(token).digest('hex');
}
