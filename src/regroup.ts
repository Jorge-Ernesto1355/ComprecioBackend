/** `npm run products:regroup [-- --dry-run]` */
import 'dotenv/config';
import { createPrisma } from './libs/prisma.js';
import { regroupProducts } from './modules/products/infrastructure/persistence/regroupProducts.js';
import { parseEnv } from './shared/config/env.js';

const dryRun = process.argv.includes('--dry-run');
const prisma = createPrisma(parseEnv(process.env).databaseUrl);

try {
  const { merges, moved, renamed, created, stores, cleaned, released } = await regroupProducts(
    prisma,
    {
      dryRun,
    },
  );
  for (const { key, names } of merges) console.log(`${key}  <-  ${names.join(' | ')}`);
  console.log(
    `${dryRun ? 'Se moverían' : 'Se movieron'} ${moved} renglones ` +
      `(${renamed} claves actualizadas, ${created} productos nuevos) y ${stores} tickets de tienda; ${cleaned} nombres limpiados; ${released} renglones no son productos.`,
  );
} finally {
  await prisma.$disconnect();
}
