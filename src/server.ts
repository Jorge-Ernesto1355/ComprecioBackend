import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { createPrisma } from './libs/prisma.js';
import { parseEnv } from './shared/config/env.js';

const env = parseEnv(process.env);
const prisma = createPrisma(env.databaseUrl);
const server = createServer(createApp(env, prisma));

server.listen(env.port, () => {
  console.log(`Servidor escuchando en http://localhost:${env.port}`);
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Recibida señal ${signal}; cerrando conexiones HTTP.`);
  server.close(async (error) => {
    if (error) console.error('Error al cerrar el servidor HTTP:', error);
    await prisma.$disconnect();
    process.exit(error ? 1 : 0);
  });
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
