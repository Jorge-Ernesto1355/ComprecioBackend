import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { PasswordHasher } from '../application/ports/AccountRepository.js';

// 32 MB y unas decenas de milisegundos por intento.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SIZE = 32;

const derive = (password: string, salt: Buffer, { N, r, p }: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    // La misma contraseña con acentos puede llegar escrita de dos formas.
    scrypt(password.normalize('NFKC'), salt, SIZE, { ...COST, N, r, p }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

export class ScryptHasher implements PasswordHasher {
  async hash(password: string) {
    const salt = randomBytes(16);
    const key = await derive(password, salt, COST);
    // El costo va escrito: se puede subir sin invalidar las contraseñas de antes.
    return ['scrypt', COST.N, COST.r, COST.p, salt.toString('hex'), key.toString('hex')].join('$');
  }

  async verify(password: string, hash: string | null) {
    const [, N, r, p, salt, key] = hash?.split('$') ?? [];
    if (!key) {
      await derive(password, Buffer.alloc(16), COST);
      return false;
    }
    const cost = { N: Number(N), r: Number(r), p: Number(p) };
    return timingSafeEqual(
      await derive(password, Buffer.from(salt!, 'hex'), cost),
      Buffer.from(key, 'hex'),
    );
  }
}
