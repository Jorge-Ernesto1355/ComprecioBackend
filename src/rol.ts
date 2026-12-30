/**
 * Da o quita permisos. Sirve para la primera cuenta ADMIN; después se hace desde la app.
 *   npm run accounts:rol -- <usuario> USER|MODERATOR|ADMIN
 */
import 'dotenv/config';
import { createPrisma } from './libs/prisma.js';
import { normalUsername, ROLES, type Role } from './modules/accounts/domain/account.js';
import { PrismaAccountRepository } from './modules/accounts/infrastructure/PrismaAccountRepository.js';
import { parseEnv } from './shared/config/env.js';

const [username = '', role = ''] = process.argv.slice(2);
if (!username || !ROLES.includes(role as Role)) {
  throw new Error(`Uso: npm run accounts:rol -- <usuario> ${ROLES.join('|')}`);
}
const prisma = createPrisma(parseEnv(process.env).databaseUrl);

try {
  const name = normalUsername(username);
  const done = await new PrismaAccountRepository(prisma).setRole(name, role as Role);
  console.log(done ? `«${name}» ahora es ${role}.` : `No existe la cuenta «${name}».`);
  if (!done) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
