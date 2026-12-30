/**
 * Quita solo lo que cargaron las rondas de prueba: sus 200 teléfonos ficticios, sus tickets y los
 * productos que ya nadie más usa. No toca nada de otros teléfonos.
 *   npm run rondas:quitar [-- --aplicar]     (sin --aplicar solo cuenta)
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { createPrisma } from '../../src/libs/prisma.js';
import { hashDeviceToken } from '../../src/modules/tickets/domain/deviceToken.js';
import { localDatabaseUrl } from '../../src/shared/config/env.js';

const url = process.env.DATABASE_URL ?? localDatabaseUrl('comprecio');
const { hostname, searchParams } = new URL(url);
if (!['localhost', '127.0.0.1'].includes(hostname) || searchParams.has('host')) {
  throw new Error('Solo corre en una base local (localhost o 127.0.0.1). No hice nada.');
}

/** El mismo token ficticio que usa scripts/rondas/correr.ts en la web. */
const hashes = Array.from({ length: 201 }, (_, i) =>
  hashDeviceToken(createHash('sha256').update(`comprecio-rondas:usuario-${i}`).digest('base64url')),
);
const prisma = createPrisma(url);
const aplicar = process.argv.includes('--aplicar');

try {
  await prisma.$transaction(
    async (tx) => {
      const mios = { device: { tokenHash: { in: hashes } } };
      const tickets = await tx.ticket.count({ where: mios });
      // Solo productos usados por las rondas y por nadie más.
      const solos = await tx.product.findMany({
        where: { items: { some: { ticket: mios }, none: { ticket: { NOT: mios } } } },
        select: { id: true },
      });
      console.log(
        `${aplicar ? 'Se quitaron' : 'Se quitarían'} ${tickets} tickets y ${solos.length} productos de prueba.`,
      );
      if (!aplicar) return;
      await tx.device.deleteMany({ where: { tokenHash: { in: hashes } } });
      // Los renglones se fueron en cascada; `none` cuida lo que alguien guardó mientras tanto.
      await tx.product.deleteMany({
        where: { id: { in: solos.map(({ id }) => id) }, items: { none: {} } },
      });
    },
    { timeout: 120_000 },
  );
} finally {
  await prisma.$disconnect();
}
