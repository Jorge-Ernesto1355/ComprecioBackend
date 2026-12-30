/** `npm run seed`, `seed:normales` o `seed:sucios`. Solo base local; repetirlo no duplica. */
import 'dotenv/config';
import { createPrisma } from '../../src/libs/prisma.js';
import { categoryOf } from '../../src/modules/products/domain/categories.js';
import { hashDeviceToken } from '../../src/modules/tickets/domain/deviceToken.js';
import { toNewTicket } from '../../src/modules/tickets/domain/ticket.js';
import { PrismaTicketRepository } from '../../src/modules/tickets/infrastructure/persistence/PrismaTicketRepository.js';
import { saveTicketSchema } from '../../src/modules/tickets/presentation/http/tickets.schemas.js';
import { localDatabaseUrl } from '../../src/shared/config/env.js';
import { addDays } from '../../src/shared/time/business-day.js';
import { AHORA, HOY, idDe, tokenDe, type Envio } from './comun.js';
import { enviosNormales, PRODUCTOS, TIENDAS } from './normales.js';
import { CASOS, PRUEBAS } from './sucios.js';

/** Se detiene si la base no está en esta máquina. */
function urlLocal() {
  const url = process.env.DATABASE_URL ?? localDatabaseUrl('comprecio');
  const { hostname, searchParams } = new URL(url);
  // `?host=` manda sobre el servidor escrito en la URL.
  if (!['localhost', '127.0.0.1'].includes(hostname) || searchParams.has('host')) {
    throw new Error('El seed solo corre en una base local (localhost o 127.0.0.1). No hice nada.');
  }
  return url;
}

const grupo = process.argv[2] ?? 'todo';
if (!['todo', 'normales', 'sucios'].includes(grupo)) {
  throw new Error('Uso: tsx scripts/seed/cargar.ts [todo|normales|sucios]');
}
const prisma = createPrisma(urlLocal());
const repositorio = new PrismaTicketRepository(prisma);

/** El cuerpo que mandaría el teléfono. */
function cuerpo({ id, tienda, hace, fecha, renglones }: Envio) {
  const dia = addDays(HOY, -hace);
  return {
    clientId: id,
    store: tienda,
    date: fecha === undefined ? dia : fecha,
    savedAt: `${dia}T19:30:00.000Z`,
    total: Math.round(renglones.reduce((suma, r) => suma + r.total, 0) * 100) / 100,
    items: renglones,
  };
}

const pasaLaApi = (envio: Envio) => saveTicketSchema.safeParse(cuerpo(envio)).success;

/** Guarda por el mismo camino que la API. Devuelve false si ya estaba. */
async function guardar(envio: Envio) {
  const tokenHash = hashDeviceToken(tokenDe(envio.usuario));
  const ya = await prisma.ticket.count({ where: { clientId: envio.id, device: { tokenHash } } });
  if (ya) return false;
  const datos = cuerpo(envio);
  const ticket = toNewTicket({ ...datos, savedAt: new Date(datos.savedAt) }, AHORA);
  // El id se pone antes de guardar: así cada producto del seed tiene siempre la misma ruta.
  const nombres = new Map<string, string>();
  for (const { key, name } of ticket.items) {
    if (key && !nombres.has(key)) nombres.set(key, name);
  }
  await prisma.product.createMany({
    data: [...nombres].map(([key, name]) => ({
      id: idDe(key),
      key,
      name,
      category: categoryOf(name),
    })),
    skipDuplicates: true,
  });
  return (await repositorio.save(tokenHash, ticket)).created;
}

const contar = (envios: Envio[]) => envios.reduce((suma, e) => suma + e.renglones.length, 0);

async function cargarNormales() {
  const envios = enviosNormales();
  const malo = envios.find((envio) => !pasaLaApi(envio));
  if (malo) throw new Error(`${malo.id}: la API no aceptaría este ticket normal.`);
  let nuevos = 0;
  for (const envio of envios) if (await guardar(envio)) nuevos += 1;
  const usuarios = new Set(envios.map((envio) => envio.usuario)).size;
  console.log(
    `Normales: ${TIENDAS.length} tiendas, ${usuarios} usuarios, ${PRODUCTOS.length} productos, ` +
      `${contar(envios)} precios en ${envios.length} tickets (${nuevos} nuevos).`,
  );
}

async function cargarSucios() {
  // Si la API empieza a rechazar un caso, el seed no lo mete por la puerta de atrás.
  const vigentes = CASOS.filter((caso) => caso.via === 'bd' || pasaLaApi(caso));
  for (const caso of CASOS) {
    if (!vigentes.includes(caso)) console.log(`  ${caso.id}: bloqueado por la API, no se guarda`);
  }
  let nuevos = 0;
  for (const caso of vigentes) {
    try {
      if (await guardar(caso)) nuevos += 1;
    } catch (error) {
      console.log(`  ${caso.id}: bloqueado por la BD (${codigo(error)})`);
    }
  }
  console.log(
    `Sucios: ${contar(vigentes)} precios en ${vigentes.length} envíos (${nuevos} nuevos).`,
  );
  for (const caso of PRUEBAS) {
    const api = pasaLaApi(caso) ? 'lo acepta' : 'lo bloquea';
    console.log(`  Prueba ${caso.caso}: la API ${api}; la BD ${await probarEnLaBase(caso)}`);
  }
}

const codigo = (error: unknown) =>
  /[Cc]ode: `(\w+)`/.exec((error as Error).message)?.[1] ??
  (error as { code?: string }).code ??
  (error as Error).name;

class Deshacer extends Error {}

/** Escribe sin pasar por la API y siempre deshace: solo interesa si PostgreSQL lo rechaza. */
async function probarEnLaBase({ id, fecha, renglones: [renglon] }: Envio) {
  const { name, quantity, unitPrice, total } = renglon!;
  try {
    await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({ data: { tokenHash: id } });
      // Números y fecha como texto: que decida PostgreSQL y no el cliente.
      await tx.$executeRaw`
        INSERT INTO "Ticket" (id, "deviceId", "clientId", "purchasedAt", "savedAt", day)
        VALUES (${id}, ${device.id}, ${id}, ${fecha ?? HOY}::text::date, now(),
          ${HOY}::text::date)`;
      await tx.$executeRaw`
        INSERT INTO "TicketItem" (id, "ticketId", name, quantity, "unitPrice", total, "needsReview")
        VALUES (${id}, ${id}, ${name}, ${String(quantity)}::text::numeric,
          ${String(unitPrice)}::text::numeric, ${String(total)}::text::numeric, false)`;
      throw new Deshacer();
    });
  } catch (error) {
    if (!(error instanceof Deshacer)) return `lo bloquea (${codigo(error)})`;
  }
  return 'lo acepta';
}

try {
  if (grupo !== 'sucios') await cargarNormales();
  if (grupo !== 'normales') await cargarSucios();
} finally {
  await prisma.$disconnect();
}
