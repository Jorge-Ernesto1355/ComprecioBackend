// Prisma con la misma base local por defecto que usa el servidor, sin archivo de variables.
import { spawnSync } from 'node:child_process';
import { userInfo } from 'node:os';
import process from 'node:process';
import 'dotenv/config';

if ((process.env.COMPRECIO_ENV ?? 'local') === 'local') {
  const user = encodeURIComponent(userInfo().username);
  process.env.DATABASE_URL ??= `postgresql://${user}@localhost:5440/comprecio`;
}

const { status } = spawnSync('prisma', process.argv.slice(2), { stdio: 'inherit' });
process.exit(status ?? 1);
