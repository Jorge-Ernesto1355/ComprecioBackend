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
  ALERT_URL: z.string().url().startsWith('https://').optional(),
});

/** Bases de pruebas, de las rondas o de esta computadora. */
const isTestDatabase = (url: string) => {
  const { hostname, pathname } = new URL(url);
  return /(_test|rondas|seed|_dev)$/.test(pathname) || /^(localhost|127\.|\[::1\])/.test(hostname);
};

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
  // Los datos ficticios nunca se publican: en producción no se acepta una base de pruebas.
  if (values.COMPRECIO_ENV === 'production' && isTestDatabase(databaseUrl)) {
    throw new Error('DATABASE_URL es una base local o de pruebas: no se usa en producción');
  }
  const origin = frontendUrl.replace(/\/$/, '');
  return {
    environment: values.COMPRECIO_ENV,
    port: values.PORT,
    databaseUrl,
    /** A dónde avisar si hay muchos errores; sin ella solo queda en el registro. */
    alertUrl: values.ALERT_URL,
    // En local también el puerto 3005, para probar cuando 3000 está ocupado.
    trustedOrigins: local ? [...new Set([origin, 'http://localhost:3005'])] : [origin],
  };
}

export type Env = ReturnType<typeof parseEnv>;
