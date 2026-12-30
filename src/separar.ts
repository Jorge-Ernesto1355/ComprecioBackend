/**
 * Deshace una unión equivocada, o la vuelve a permitir:
 *   npm run products:separar -- "NOMBRE COMO SALE EN EL TICKET" [--volver]
 */
import 'dotenv/config';
import { createPrisma } from './libs/prisma.js';
import { splitName } from './modules/products/domain/split.js';
import { regroupProducts } from './modules/products/infrastructure/persistence/regroupProducts.js';
import { parseEnv } from './shared/config/env.js';

const written = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
const back = process.argv.includes('--volver');
const name = splitName(written ?? '');
if (!name) throw new Error('Uso: npm run products:separar -- "NOMBRE DEL TICKET" [--volver]');
const prisma = createPrisma(parseEnv(process.env).databaseUrl);

try {
  if (back) await prisma.productSplit.deleteMany({ where: { name } });
  else await prisma.productSplit.createMany({ data: { name }, skipDuplicates: true });
  const { moved } = await regroupProducts(prisma);
  console.log(`${back ? 'Se volvió a permitir' : 'Se separó'} «${name}»: ${moved} renglones.`);
} finally {
  await prisma.$disconnect();
}
