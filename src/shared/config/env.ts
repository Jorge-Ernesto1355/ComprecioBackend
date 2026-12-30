import { userInfo } from 'node:os';
import { z } from 'zod';

// Prisma no toma el usuario del sistema por su cuenta: hay que ponerlo en la URL.
export const localDatabaseUrl = (database: string) =>
  `postgresql://${encodeURIComponent(userInfo().username)}@localhost:5440/${database}`;

const schema = z.object({
  COMPRECIO_ENV: z.enum(['local', 'development', 'production']).default('local'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).optional(),
  FRONTEND_URL: z.string().url().optional(),
});

/** En local todo tiene un valor por defecto; fuera de local, base y frontend son obligatorios. */
export function parseEnv(source: Record<string, string | undefined>) {
  const values = schema.parse(source);
  const local = values.COMPRECIO_ENV === 'local';
  const databaseUrl = values.DATABASE_URL ?? (local ? localDatabaseUrl('comprecio') : undefined);
  const frontendUrl = values.FRONTEND_URL ?? (local ? 'http://localhost:3000' : undefined);
  if (!databaseUrl || !frontendUrl) {
    const missing = [!databaseUrl && 'DATABASE_URL', !frontendUrl && 'FRONTEND_URL'];
    throw new Error(
      `Faltan variables de entorno para COMPRECIO_ENV=${values.COMPRECIO_ENV}: ${missing.filter(Boolean).join(', ')}`,
    );
  }
  const origin = frontendUrl.replace(/\/$/, '');
  return {
    environment: values.COMPRECIO_ENV,
    port: values.PORT,
    databaseUrl,
    // En local también el puerto 3005, para probar cuando 3000 está ocupado.
    trustedOrigins: local ? [...new Set([origin, 'http://localhost:3005'])] : [origin],
  };
}

export type Env = ReturnType<typeof parseEnv>;
