/**
 * Integración contra PostgreSQL real, en la base aparte comprecio_test (`npm run db:start`).
 * Sin base se saltan con aviso.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '@/app.js';
import { regroupProducts } from '@/modules/products/infrastructure/persistence/regroupProducts.js';
import { createPrisma } from '@/libs/prisma.js';
import { localDatabaseUrl, parseEnv } from '@/shared/config/env.js';
import { addDays, businessDay } from '@/shared/time/business-day.js';

const url = process.env.DATABASE_URL_TEST ?? localDatabaseUrl('comprecio_test');
// Las pruebas borran las tablas: solo se permite una base de pruebas.
if (!new URL(url).pathname.endsWith('_test')) throw new Error('La base de pruebas debe ser *_test');

const prisma = createPrisma(url);
const available = await prisma.$queryRaw`SELECT 1`.then(
  () => true,
  () => false,
);
if (!available) {
  console.warn(`\nSIN BASE: se SALTAN las pruebas de integración (npm run db:start). ${url}\n`);
}

const today = businessDay(new Date());
const monthStart = `${today.slice(0, 7)}-01`;
const newToken = () => randomBytes(32).toString('base64url');

const item = (name: string, unitPrice: number, extra: object = {}) => ({
  name,
  quantity: 1,
  unitPrice,
  regularPrice: null,
  total: unitPrice,
  needsReview: false,
  ...extra,
});

let ids = 0;
const ticket = (store: string | null, items: object[], extra: object = {}) => ({
  clientId: `t${(ids += 1)}`,
  store,
  date: today,
  savedAt: new Date().toISOString(),
  total: null,
  items,
  ...extra,
});

describe.skipIf(!available)('API contra PostgreSQL', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    process.env.NODE_ENV = 'test';
    vi.spyOn(console, 'log').mockImplementation(() => {});
  }, 60_000);

  // Un servidor por prueba: el límite por IP de una no frena a la siguiente.
  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE "Device", "Product", "Account", "ModerationAction" CASCADE`;
    server = createApp(parseEnv({ DATABASE_URL: url }), prisma).listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  afterEach(() => void server.close());
  afterAll(() => prisma.$disconnect());

  const post = (token: string | null, body: unknown) =>
    fetch(`${base}/tickets`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { 'x-device-token': token } : {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  const get = async (path: string, token?: string) => {
    const response = await fetch(`${base}${path}`, {
      headers: token ? { 'x-device-token': token } : {},
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: response.status, body: (await response.json()) as any };
  };

  // El límite de POST es por IP: este bloque cuida no pasar de 30 envíos.
  it('guarda una sola vez aunque lleguen a la vez, y solo la huella del token', async () => {
    const token = newToken();
    const body = ticket('Súper', [item('Leche 1L', 25), item('LECHE 1000 ML', 25)]);
    const responses = await Promise.all([post(token, body), post(token, body), post(token, body)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    const found = await Promise.all(
      responses.map((r) => r.json() as Promise<{ data: { id: string } }>),
    );
    expect(new Set(found.map((r) => r.data.id)).size).toBe(1);
    expect(await prisma.ticket.count()).toBe(1);
    expect(await prisma.ticketItem.count()).toBe(2);
    expect(await prisma.product.count()).toBe(1);
    const device = await prisma.device.findFirstOrThrow();
    expect(device.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
  });

  it('rechaza sin token, datos de más y JSON roto', async () => {
    expect((await post(null, ticket('A', []))).status).toBe(401);
    expect((await post('corto', ticket('A', []))).status).toBe(401);
    expect((await get('/home')).status).toBe(401);
    const token = newToken();
    const bad = [
      { ...ticket('A', []), totalMatches: true },
      ticket('A', [item('x'.repeat(121), 1)]),
      ticket('A', [item('X', -1)]),
      ticket('A', Array(1001).fill(item('X', 1))),
      ticket('A', [], { date: '2026-02-30' }),
    ];
    for (const body of bad) {
      const response = await post(token, body);
      expect(await response.json()).toMatchObject({
        error: { statusCode: 400, code: 'INVALID_TICKET' },
      });
    }
    expect((await post(token, '{')).status).toBe(400);
    expect((await post(token, `"${'a'.repeat(600_000)}"`)).status).toBe(413);
    expect(await prisma.ticket.count()).toBe(0);
  });

  it('calcula el inicio con cifras hechas a mano y compara solo la misma clave', async () => {
    const me = newToken();
    const other = newToken();
    const old = addDays(today, -100);
    // Otro teléfono: leche a 30 en Ley, y fuera de todo promedio lo dudoso, sin tienda y lo viejo.
    await post(
      other,
      ticket('Ley', [
        item('LECHE 1 LT', 30),
        item('ATUN 140G', 20),
        item('LECHE 1L', 1, { needsReview: true }),
        item('LECHE 2L', 10),
      ]),
    );
    await post(other, ticket(null, [item('LECHE 1L', 2)]));
    await post(other, ticket('Ley', [item('LECHE 1L', 500)], { date: old }));
    // Yo: antes pagué la leche a 24 en Soriana.
    await post(me, ticket('Soriana', [item('Leche 1L', 24)], { date: addDays(today, -40) }));
    const month = await post(
      me,
      ticket(
        'SORIANA',
        [
          item('Leche 1L', 25, { quantity: 2, total: 50 }),
          item('JABON', 8, { regularPrice: 10 }),
          item('PAN', 15),
          item('ATUN 140G', 20),
        ],
        { total: 93 },
      ),
    );
    expect(month.status).toBe(201);

    const { body } = await get('/home', me);
    const thisMonth = addDays(today, -40).slice(0, 7) === today.slice(0, 7);
    // Leche: promedio de los otros tickets (30 y 24) = 27, menos 25, por 2 = 4. Jabón: 10-8 = 2.
    // Atún: 20 contra 20 = 0. Pan: sin referencia.
    expect(body.data.month).toEqual({
      start: monthStart,
      spent: thisMonth ? 117 : 93,
      tickets: thisMonth ? 2 : 1,
      saved: 6,
      comparedItems: 3 + (thisMonth ? 1 : 0),
    });
    expect(body.data.mostBought[0]).toMatchObject({
      name: 'LECHE 1 LT',
      price: 25,
      store: 'SORIANA',
      date: today,
      change: { direction: 'up', amount: 1 },
    });
    // El atún empata y el pan y el jabón solo están en una tienda.
    expect(body.data.cheapestIn).toEqual([
      expect.objectContaining({
        name: 'LECHE 1 LT',
        store: 'SORIANA',
        price: 25,
        next: { store: 'Ley', price: 30 },
        difference: 5,
      }),
    ]);
    expect(JSON.stringify(body)).not.toMatch(/token|device|ticketId/i);

    const stranger = await get('/home', newToken());
    expect(stranger.body.data).toEqual({
      month: { start: monthStart, spent: 0, tickets: 0, saved: null, comparedItems: 0 },
      firstMonth: null,
      lastMonth: null,
      mostBought: [],
      cheapestIn: [],
    });
  });

  it('populares, búsqueda y precios', async () => {
    const token = newToken();
    await post(token, ticket('Ley', [item('LECHE 1L', 30), item('CAFE CON LECHE', 40)]));
    await post(token, ticket('Soriana', [item('LECHE 1L', 25), item('LECHUGA', 12)]));
    await post(token, ticket(null, [item('CAFE CON LECHE', 1)]));
    await post(token, ticket('Ley', [item('LECHUGA', 12)]));
    await post(token, ticket('Ley', [item('LECHUGA', 12)]));

    const popular = (await get('/products/popular')).body.data;
    expect(popular.map((p: { name: string }) => p.name)).toEqual([
      'LECHUGA',
      'CAFE CON LECHE',
      'LECHE 1L',
    ]);
    expect(popular[2].best).toEqual({ store: 'Soriana', price: 25, date: today });

    const names = async (q: string) =>
      (await get(`/products/search?q=${encodeURIComponent(q)}`)).body.data.map(
        (p: { name: string }) => p.name,
      );
    expect(await names('leche')).toEqual(['LECHE 1L', 'CAFE CON LECHE']);
    expect(await names('leche café')).toEqual(['CAFE CON LECHE']);
    expect(await names('%%')).toEqual([]);
    expect(await names('__')).toEqual([]);
    expect(await names("' OR 1=1 --")).toEqual([]);
    expect((await get('/products/search?q=a')).status).toBe(400);

    const prices = await get(`/products/${popular[2].id}/prices`);
    expect(prices.body.data.prices).toEqual([
      { store: 'Soriana', price: 25, date: today, people: 1 },
      { store: 'Ley', price: 30, date: today, people: 1 },
    ]);
    expect((await get('/products/nada/prices')).status).toBe(404);
  });

  it('populares: 60 días desde que se subió, categoría, ciudad y conteo', async () => {
    const culiacan = { city: 'Culiacán, Sin.' };
    await post(newToken(), ticket('Ley', [item('LECHE 1L', 30), item('LECHE 1L', 30)], culiacan));
    await post(newToken(), ticket('Ley', [item('LECHE 1L', 30)]));
    await post(newToken(), ticket('Ley', [item('LECHUGA', 12)], { city: 'Mazatlán' }));
    // La fecha impresa no importa: cuenta cuándo se escaneó.
    await post(newToken(), ticket('Ley', [item('LECHUGA', 12)], { date: addDays(today, -200) }));
    const viejo = newToken();
    await post(viejo, ticket('Ley', [item('SANDIA', 20)]));
    await prisma.ticket.updateMany({
      where: { items: { some: { name: 'SANDIA' } } },
      data: { createdAt: new Date(Date.now() - 61 * 86_400_000) },
    });

    const popular = async (query = '') =>
      (await get(`/products/popular${query}`)).body.data.map(
        (p: { name: string; category: string; tickets: number }) => [p.name, p.category, p.tickets],
      );
    const leche = ['LECHE 1L', 'lacteos-huevo', 2];
    const lechuga = ['LECHUGA', 'frutas-verduras', 2];
    expect(await popular()).toEqual([leche, lechuga]);
    expect(await popular('?category=frutas-verduras')).toEqual([lechuga]);
    expect(await popular('?category=bebidas')).toEqual([]);
    // Sin `near`, la ciudad solo cambia el precio.
    expect(await popular('?city=Mazatlan')).toEqual([leche, lechuga]);
    expect(await popular('?near=1&city=culiacan%20sin')).toEqual([
      ['LECHE 1L', 'lacteos-huevo', 1],
    ]);
    expect(await popular('?near=1&city=Mazatlan&category=lacteos-huevo')).toEqual([]);
    expect((await get('/products/popular?category=nada')).status).toBe(400);
    for (const query of ['?near=1', '?near=1&city=', '?near=1&city=%3Cx%3E']) {
      expect((await get(`/products/popular${query}`)).status).toBe(400);
    }
  });

  it('el mes actual es siempre el actual y los pasados se piden aparte', async () => {
    const me = newToken();
    const old = addDays(monthStart, -40);
    const oldest = addDays(old, -60);
    const oldStart = `${old.slice(0, 7)}-01`;
    const sale = item('SANDIA', 18.9, { quantity: 2, regularPrice: 25.9, total: 37.8 });
    await post(me, ticket('Ley', [sale], { date: old }));
    await post(me, ticket('Ley', [item('PAN', 99)], { date: oldest }));
    await post(newToken(), ticket('Ley', [item('PAN', 5)], { date: addDays(monthStart, -1) }));

    // Mes actual vacío: $0 aunque haya meses con tickets.
    expect((await get('/home', me)).body.data).toMatchObject({
      month: { start: monthStart, spent: 0, tickets: 0, saved: null, comparedItems: 0 },
      firstMonth: `${oldest.slice(0, 7)}-01`,
      lastMonth: oldStart,
    });
    const past = await get(`/home/month?month=${old.slice(0, 7)}`, me);
    expect(past.body.data).toEqual({
      start: oldStart,
      spent: 37.8,
      tickets: 1,
      saved: 14,
      comparedItems: 1,
    });
    const other = await get(`/home/month?month=${old.slice(0, 7)}`, newToken());
    expect(other.body.data).toMatchObject({ spent: 0, tickets: 0 });

    const next = addDays(monthStart, 32).slice(0, 7);
    for (const query of [`month=${next}`, 'month=2026-13', 'month=2026-1', 'month=x', '']) {
      const response = await get(`/home/month?${query}`, me);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_MONTH');
    }
    expect((await get(`/home/month?month=${old.slice(0, 7)}`)).status).toBe(401);
  });

  it('un mes pasado no usa precios posteriores a ese mes', async () => {
    const me = newToken();
    const old = addDays(monthStart, -1);
    await post(me, ticket('Ley', [item('PAN', 20)], { date: old }));
    await post(newToken(), ticket('Ley', [item('PAN', 30)]));
    const past = await get(`/home/month?month=${old.slice(0, 7)}`, me);
    expect(past.body.data).toMatchObject({ saved: null, comparedItems: 0 });
  });

  it('un total 0 con productos cuenta como faltante', async () => {
    const me = newToken();
    await post(me, ticket('Ley', [item('PAN', 15), item('JABON', 8)], { total: 0 }));
    await post(me, ticket('Ley', [], { total: 0 }));
    expect((await get('/home', me)).body.data.month).toMatchObject({ spent: 23, tickets: 2 });
  });

  it('no publica ni cuenta renglones dudosos', async () => {
    const token = newToken();
    const doubtful = (name: string) => item(name, 10, { needsReview: true });
    const tickets = [
      [item('ARROZ BUENO', 20), doubtful('ARR0Z MAL'), doubtful('ARROZ X')],
      [doubtful('ARROZ X')],
      [doubtful('ARROZ X')],
      [item('ARROZ X', 20)],
      [item('ARROZ OTRO', 20)],
      [item('ARROZ OTRO', 20)],
    ];
    for (const items of tickets) await post(token, ticket('Ley', items));

    // ARROZ X sale en 4 tickets, pero solo 1 confiable.
    const expected = ['ARROZ OTRO', 'ARROZ BUENO', 'ARROZ X'];
    const names = (list: { name: string }[]) => list.map((product) => product.name);
    expect(names((await get('/products/popular')).body.data)).toEqual(expected);
    expect(names((await get('/products/search?q=arr')).body.data)).toEqual(expected);
    const bad = await prisma.product.findUniqueOrThrow({ where: { key: 'ARR0Z MAL' } });
    expect((await get(`/products/${bad.id}/prices`)).status).toBe(404);
  });

  const find = async (q: string) =>
    (await get(`/products/search?q=${encodeURIComponent(q)}`)).body.data as {
      id: string;
      name: string;
    }[];
  const detail = async (id: string) => (await get(`/products/${id}/prices`)).body.data;

  it('junta nombres distintos y a granel, sugiere parecidos y busca a medias', async () => {
    const token = newToken();
    await post(
      token,
      ticket('Ley', [
        item('GALL. CANELIT 120 GR', 18),
        item('PEPINO', 30, { quantity: 0.455, total: 13.65 }),
        item('LECHE LALA 1L', 28),
      ]),
    );
    await post(
      token,
      ticket('Avila', [
        item('GALLETAS CANELITAS BOLSA 120G', 16),
        item('PEPINO 1/1kg', 16.66),
        item('LALA ENTERA 1L', 27),
      ]),
    );

    const [cookie] = await find('galle');
    const cookies = await detail(cookie!.id);
    expect(cookies.prices.map((p: { store: string }) => p.store)).toEqual(['Avila', 'Ley']);
    expect(cookies.similar).toEqual([]);
    expect(cookies).not.toHaveProperty('key');

    const cucumbers = await find('pepino');
    expect(cucumbers).toHaveLength(1);
    expect((await detail(cucumbers[0]!.id)).prices).toHaveLength(2);

    const milk = await find('lech');
    expect(milk.map((p) => p.name)).toEqual(['LECHE LALA 1L', 'LALA ENTERA 1L']);
    const lala = await detail(milk[0]!.id);
    expect(lala.prices).toEqual([{ store: 'Ley', price: 28, date: today, people: 1 }]);
    expect(lala.similar).toEqual([
      { id: milk[1]!.id, name: 'LALA ENTERA 1L', store: 'Avila', price: 27, date: today },
    ]);

    for (const query of ['canelitas', 'gall canel', 'galletas de canelitas', 'lala ent 1 lt']) {
      expect(await find(query), query).toHaveLength(1);
    }
  });

  it('reagrupa lo guardado sin perder renglones ni nombres, y repetirlo no cambia nada', async () => {
    const device = await prisma.device.create({ data: { tokenHash: 'h' } });
    const { id: ticketId } = await prisma.ticket.create({
      data: {
        deviceId: device.id,
        clientId: 'viejo',
        storeName: 'Ley',
        storeKey: 'LEY',
        savedAt: new Date(),
        day: new Date(today),
      },
    });
    // Como quedaba antes: la clave era el nombre.
    const old = async (name: string, quantities: number[]) => {
      const product = await prisma.product.create({ data: { key: name, name } });
      await prisma.ticketItem.createMany({
        data: quantities.map((quantity) => ({
          ticketId,
          productId: product.id,
          name,
          quantity,
          unitPrice: 10,
          total: 10,
          needsReview: false,
        })),
      });
      return product.id;
    };
    const kept = await old('GALL CANELIT 120G', [1, 1]);
    const merged = await old('GALLETAS CANELITAS 120G', [1]);
    // Un mismo producto viejo con piezas y con kilos: se parte en dos.
    const cucumber = await old('PEPINO', [1, 0.5, 2]);
    const state = async () => ({
      products: await prisma.product.findMany({ orderBy: { id: 'asc' } }),
      items: await prisma.ticketItem.findMany({ orderBy: { id: 'asc' } }),
    });
    const names = async () => (await state()).items.map((row) => [row.id, row.name]);
    const before = await state();
    const beforeNames = await names();

    const dry = await regroupProducts(prisma, { dryRun: true });
    expect(dry).toMatchObject({ moved: 2, renamed: 1, created: 1 });
    expect(dry.merges).toEqual([
      { key: '120G CANELITA GALLETA', names: ['GALL CANELIT 120G', 'GALLETAS CANELITAS 120G'] },
    ]);
    expect(await state()).toEqual(before);

    expect(await regroupProducts(prisma)).toMatchObject({ moved: 2, renamed: 1, created: 1 });
    expect(await names()).toEqual(beforeNames);
    expect(await prisma.ticketItem.count({ where: { productId: kept } })).toBe(3);
    expect(await prisma.ticketItem.count({ where: { productId: merged } })).toBe(0);
    expect(await prisma.ticketItem.count({ where: { productId: cucumber } })).toBe(2);
    expect(await prisma.product.count()).toBe(4);
    expect(await regroupProducts(prisma)).toMatchObject({ moved: 0, renamed: 0, created: 0 });
  });

  it('total, IVA, cambio y teléfonos no salen como productos, pero siguen en el ticket', async () => {
    const me = newToken();
    const names = ['TOTAL', 'IVA', 'CAMBIO', '669 555 0123'];
    const items = (more: number) => names.map((name, i) => item(name, 10 + i + more));
    await post(me, ticket('Ley', items(0), { total: 46 }));
    await post(newToken(), ticket('Avila', items(1)));

    expect((await get('/products/popular')).body.data).toEqual([]);
    for (const query of ['total', 'iva', 'cambio', '669']) expect(await find(query)).toEqual([]);
    const { body } = await get('/home', me);
    expect(body.data).toMatchObject({ mostBought: [], cheapestIn: [], month: { spent: 46 } });
    const [mine] = (await get('/tickets', me)).body.data;
    expect(mine.items.map((i: { name: string }) => i.name)).toEqual(names);
  });

  it('reagrupar suelta lo que ya no cuenta como producto, sin borrarlo', async () => {
    const token = newToken();
    await post(token, ticket('Ley', [item('PAN', 20)]));
    await prisma.ticketItem.updateMany({ data: { name: 'IVA' } });
    expect(await regroupProducts(prisma, { dryRun: true })).toMatchObject({ released: 1 });
    expect(await find('pan')).toHaveLength(1);
    expect(await regroupProducts(prisma)).toMatchObject({ released: 1 });
    expect(await find('pan')).toEqual([]);
    expect(await prisma.ticketItem.findFirstOrThrow()).toMatchObject({ name: 'IVA' });
    expect(await prisma.product.count()).toBe(1);
    expect(await regroupProducts(prisma)).toMatchObject({ released: 0 });
  });

  it('el inicio no retrocede más de dos años por un ticket con la fecha mal leída', async () => {
    const me = newToken();
    const kept = addDays(today, -300);
    await post(me, ticket('Ley', [item('PAN', 10)], { date: '2001-01-01' }));
    await post(me, ticket('Ley', [item('PAN', 10)], { date: kept }));
    expect((await get('/home', me)).body.data.firstMonth).toBe(`${kept.slice(0, 7)}-01`);
  });

  it('el mismo ticket subido desde varios teléfonos es un solo voto', async () => {
    const bought = () => ticket('Ley', [item('ARROZ', 360)], { total: 360 });
    for (let i = 0; i < 3; i += 1) await post(newToken(), bought());
    await post(newToken(), ticket('Avila', [item('ARROZ', 36)]));
    // Con 2 votos muy distintos no se sabe cuál está mal; con 4 ganaría el equivocado.
    expect(await prices()).toEqual([]);
  });

  it('dice si el precio es por kilo o por pieza, y si es de oferta', async () => {
    const token = newToken();
    await post(
      token,
      ticket('Ley', [
        item('AGUACATE HASS', 14),
        item('AGUACATE HASS', 52, { quantity: 0.5, total: 26 }),
        item('YOGURT LALA', 10, { regularPrice: 13 }),
      ]),
    );
    const units = await Promise.all(
      (await find('aguacate')).map(async (p) => {
        const { unit, prices } = await detail(p.id);
        return [unit, prices[0].price];
      }),
    );
    expect(units.sort()).toEqual([
      ['kilo', 52],
      ['pieza', 14],
    ]);
    const [yogurt] = await find('yogurt');
    expect(await detail(yogurt!.id)).toMatchObject({
      unit: null,
      prices: [{ store: 'Ley', price: 10, date: today, offer: true }],
    });
  });

  it('muestra limpios los nombres sucios', async () => {
    const me = newToken();
    const dirty = ticket('<b>Mi Tienda</b>', [item('<i>GALLETA</i> &amp; NUEZ', 20)]);
    await post(me, dirty);
    const [found] = await find('galleta');
    expect(found).toMatchObject({ name: 'GALLETA & NUEZ' });
    expect((await detail(found!.id)).prices[0].store).toBe('Mi Tienda');
    // Lo ya guardado se limpia al reagrupar.
    await prisma.product.updateMany({ data: { name: '<i>GALLETA</i> &amp; NUEZ' } });
    await regroupProducts(prisma);
    expect(await find('galleta')).toMatchObject([{ name: 'GALLETA & NUEZ' }]);
  });

  it('rechaza nombre vacío y cantidad 0', async () => {
    const token = newToken();
    for (const bad of [item('', 10), item('  ', 10), item('PAN', 10, { quantity: 0, total: 0 })]) {
      expect((await post(token, ticket('Ley', [bad]))).status).toBe(400);
    }
    expect(await prisma.ticket.count()).toBe(0);
  });

  it('la búsqueda perdona una letra, sin inventar', async () => {
    await post(newToken(), ticket('Ley', [item('CHOCOLATE ABUELITA 540G', 90), item('PAN', 10)]));
    expect(await find('choclate')).toMatchObject([{ name: 'CHOCOLATE ABUELITA 540G' }]);
    expect(await find('refrigerador')).toEqual([]);
  });

  it('categorías con sus productos', async () => {
    const token = newToken();
    await post(token, ticket('Ley', [item('LECHE LALA 1L', 30), item('COCA COLA 600ML', 20)]));
    await post(token, ticket('Avila', [item('LECHE LALA 1L', 28)]));
    const list = (await get('/products/categories')).body.data;
    expect(list).toEqual([
      { slug: 'lacteos-huevo', label: 'Lácteos, huevo y salchichonería', products: 1 },
      { slug: 'bebidas', label: 'Bebidas', products: 1 },
    ]);
    const dairy = await get('/products/categories/lacteos-huevo');
    expect(dairy.body.data).toMatchObject({
      label: 'Lácteos, huevo y salchichonería',
      products: [{ name: 'LECHE LALA 1L', best: { store: 'Avila', price: 28 } }],
    });
    expect((await get('/products/categories/nada')).status).toBe(404);
    const [milk] = await find('lala');
    expect(await detail(milk!.id)).toMatchObject({
      category: { slug: 'lacteos-huevo', label: 'Lácteos, huevo y salchichonería' },
    });
  });

  it('al guardar un ticket cada producto entra a su categoría', async () => {
    const wanted = {
      'JITOMATE SALADET KG': 'frutas-verduras',
      'PASTEL TRES LECHES 1KG': 'pan-tortillas',
      'PARACETAMOL 500MG 10 TABS': 'farmacia',
      'CROQUETAS PEDIGREE 2KG': 'mascotas',
    };
    const names = Object.keys(wanted);
    await post(
      newToken(),
      ticket(
        'Ley',
        names.map((name) => item(name, 30)),
      ),
    );
    const list = (await get('/products/categories')).body.data as { slug: string }[];
    expect(list.map(({ slug }) => slug).sort()).toEqual(Object.values(wanted).sort());
  });

  it('una categoría se recorre por páginas sin repetir ni saltar', async () => {
    const token = newToken();
    const names = Array.from(
      { length: 25 },
      (_, i) => `LECHE MARCA${String.fromCharCode(65 + i)}X 1L`,
    );
    await post(
      token,
      ticket(
        'Ley',
        names.map((name) => item(name, 30)),
      ),
    );
    await post(newToken(), ticket('Avila', [item(names[7]!, 28), item(names[3]!, 28)]));
    const page = async (after = '') =>
      (await get(`/products/categories/lacteos-huevo?limit=10${after && `&after=${after}`}`)).body
        .data;
    const first = await page();
    expect(first.products).toHaveLength(10);
    expect(first.products.slice(0, 2).map((p: { name: string }) => p.name)).toEqual([
      names[3],
      names[7],
    ]);
    const second = await page(first.next);
    const third = await page(second.next);
    expect(third).toMatchObject({ next: null });
    const seen = [first, second, third].flatMap((one) =>
      one.products.map((p: { id: string }) => p.id),
    );
    expect(new Set(seen).size).toBe(25);
    expect((await get('/products/categories/lacteos-huevo?after=nada')).status).toBe(400);
    // La web anterior no manda límite: recibe todo hasta 60.
    expect((await get('/products/categories/lacteos-huevo')).body.data.products).toHaveLength(25);
  });

  it('solo lo público se puede guardar, y siempre se revalida', async () => {
    const token = newToken();
    const cache = async (path: string) =>
      (await fetch(`${base}${path}`, { headers: { 'x-device-token': token } })).headers.get(
        'cache-control',
      );
    for (const path of ['/products/popular', '/products/categories', '/products/search?q=leche'])
      expect(await cache(path)).toBe('public, no-cache');
    for (const path of ['/home', '/tickets', '/account', '/moderation/reports'])
      expect(await cache(path), path).toContain('no-store');
  });

  it('historial de precios por tienda, sin precios absurdos', async () => {
    const day = (days: number) => ({ date: addDays(today, -days) });
    const me = newToken();
    await post(me, ticket('Ley', [item('PAN', 40)], day(60)));
    await post(me, ticket('Casa Ley', [item('PAN', 44)], day(5)));
    await post(newToken(), ticket('Avila', [item('PAN', 39)], day(3)));
    await post(newToken(), ticket('Soriana', [item('PAN', 4200)], day(2)));
    const [bread] = await find('pan');
    expect((await detail(bread!.id)).history).toEqual([
      {
        store: 'Ley',
        points: [
          { date: addDays(today, -60), price: 40 },
          { date: addDays(today, -5), price: 44 },
        ],
      },
      { store: 'Avila', points: [{ date: addDays(today, -3), price: 39 }] },
    ]);
  });

  it('reagrupar también corrige la tienda de los tickets ya guardados', async () => {
    await post(newToken(), ticket('Casa Ley', [item('PAN', 20)]));
    await prisma.ticket.updateMany({ data: { storeKey: 'CASA LEY' } });
    expect(await regroupProducts(prisma, { dryRun: true })).toMatchObject({ stores: 1 });
    expect((await prisma.ticket.findFirstOrThrow()).storeKey).toBe('CASA LEY');
    expect(await regroupProducts(prisma)).toMatchObject({ stores: 1 });
    expect(await prisma.ticket.findFirstOrThrow()).toMatchObject({
      storeKey: 'LEY',
      storeName: 'Casa Ley',
    });
    expect(await regroupProducts(prisma)).toMatchObject({ stores: 0 });
  });

  const remove = (token: string, clientId: string) =>
    fetch(`${base}/tickets/${clientId}`, {
      method: 'DELETE',
      headers: { 'x-device-token': token },
    }).then((r) => r.json() as Promise<{ data: { deleted: boolean } }>);

  it('cada teléfono lee y borra solo sus tickets', async () => {
    const me = newToken();
    const other = newToken();
    const names = ['ZANAHORIA', 'AGUA', 'PAN', 'LECHE 1L', 'ARROZ'];
    const items = names.map((name, i) => item(name, 10 + i));
    const mine = ticket('Ley', items, { total: 60 });
    await post(me, mine);
    await post(other, ticket('Ley', [item('PAN', 1)]));

    const listed = (await get('/tickets', me)).body.data;
    expect(listed).toEqual([mine]);
    expect((await get('/tickets', newToken())).body.data).toEqual([]);
    expect((await get('/tickets')).status).toBe(401);

    expect((await remove(other, mine.clientId)).data).toEqual({ deleted: false });
    expect(await prisma.ticket.count()).toBe(2);
    expect((await remove(me, mine.clientId)).data).toEqual({ deleted: true });
    expect((await remove(me, mine.clientId)).data).toEqual({ deleted: false });
    expect(await prisma.ticket.count()).toBe(1);
    expect(await prisma.ticketItem.count()).toBe(1);
    // El producto se queda.
    expect(await prisma.product.count()).toBe(5);
  });

  it('un renglón cuya cuenta no da se guarda como dudoso', async () => {
    await post(newToken(), ticket('Ley', [item('PAN', 10, { quantity: 2, total: 50 })]));
    expect((await prisma.ticketItem.findFirstOrThrow()).needsReview).toBe(true);
  });

  const prices = async () => {
    const { id } = await prisma.product.findFirstOrThrow();
    return (await get(`/products/${id}/prices`)).body.data.prices.map(
      (p: { store: string; price: number }) => [p.store, p.price],
    );
  };

  it('con pocos votos, dos precios muy distintos ni se recomiendan ni dan ahorro', async () => {
    const me = newToken();
    await post(me, ticket('Walmart', [item('PALETA PAYASO', 18.5)]));
    await post(newToken(), ticket('Ley', [item('PALETA PAYASO', 1850)]));
    expect(await prices()).toEqual([]);
    expect((await get('/products/search?q=payaso')).body.data[0].best).toBeNull();
    const { body } = await get('/home', me);
    // Lo gastado no cambia.
    expect(body.data.month).toMatchObject({ spent: 18.5, saved: null, comparedItems: 0 });
    expect(body.data.cheapestIn).toEqual([]);
  });

  it('un precio absurdo ya corregido por el mismo teléfono tampoco presume ahorro', async () => {
    const me = newToken();
    await post(me, ticket('Ley', [item('PAN', 1850)], { date: addDays(today, -1) }));
    await post(me, ticket('Ley', [item('PAN', 18.5)]));
    expect((await get('/home', me)).body.data.month.saved).toBeNull();
  });

  it('con pocos votos, una diferencia normal entre tiendas sí se compara', async () => {
    await post(newToken(), ticket('Ley', [item('PAN', 20)]));
    await post(newToken(), ticket('Avila', [item('PAN', 50)]));
    expect(await prices()).toEqual([
      ['Ley', 20],
      ['Avila', 50],
    ]);
  });

  it('con 3 votos un precio absurdo no compite; con 2 no se sabe cuál es', async () => {
    const me = newToken();
    await post(me, ticket('Ley', [item('LECHE 1L', 30)]));
    await post(newToken(), ticket('Avila', [item('LECHE 1L', 3)]));
    expect(await prices()).toEqual([]);
    // Tercer voto: Avila queda con su último precio creíble.
    const before = { date: addDays(today, -1) };
    await post(newToken(), ticket('Avila', [item('LECHE 1L', 28)], before));
    await post(newToken(), ticket('Soriana', [item('LECHE 1L', 32)]));
    expect(await prices()).toEqual([
      ['Avila', 28],
      ['Ley', 30],
      ['Soriana', 32],
    ]);
    const { body } = await get('/home', me);
    // Promedio sin el 3: (28 + 32) / 2 = 30, igual a lo pagado.
    expect(body.data.month).toMatchObject({ saved: 0, comparedItems: 1 });
    expect(body.data.cheapestIn[0]).toMatchObject({ store: 'Avila', price: 28 });
  });

  it('una cadena mal escrita cuenta como una sola tienda', async () => {
    const me = newToken();
    await post(me, ticket('Walmart', [item('PAN', 24)], { date: addDays(today, -1) }));
    await post(newToken(), ticket('wlamart', [item('PAN', 25)]));
    await post(newToken(), ticket('Casa Ley', [item('PAN', 26)]));
    expect(await prices()).toEqual([
      ['Walmart', 25],
      ['Ley', 26],
    ]);
    // En su propio ticket queda lo que la persona escribió.
    await post(me, ticket('Wal-Mart', [item('PAN', 25)]));
    const { body } = await get('/tickets', me);
    expect(body.data.map((t: { store: string }) => t.store)).toEqual(['Walmart', 'Wal-Mart']);
    expect((await get('/home', me)).body.data.mostBought[0]).toMatchObject({
      store: 'Walmart',
      change: { direction: 'up', amount: 1 },
    });
  });

  it('un teléfono que repite tickets no mueve la mediana', async () => {
    const spammer = newToken();
    for (let i = 0; i < 5; i += 1) await post(spammer, ticket('Avila', [item('LECHE 1L', 3)]));
    await post(newToken(), ticket('Ley', [item('LECHE 1L', 30)]));
    await post(newToken(), ticket('Soriana', [item('LECHE 1L', 32)]));
    expect(await prices()).toEqual([
      ['Ley', 30],
      ['Soriana', 32],
    ]);
  });

  it('sin tamaño y con varias presentaciones no se une ni se publica, pero sigue siendo de quien lo compró', async () => {
    const me = newToken();
    const vague = 'MERMELADA MCCORMICK';
    // Llegó antes que las presentaciones: todavía no había duda.
    await post(newToken(), ticket('Ley', [item(vague, 40)]));
    await post(newToken(), ticket('Ley', [item(`${vague} 270G`, 42), item(`${vague} 350G`, 51)]));
    await post(me, ticket('Ley', [item(vague, 51)]));
    await post(me, ticket('Ley', [item(vague, 52)]));
    await post(me, ticket('Soriana', [item(vague, 41)]));

    expect((await find('mermelada')).map((p) => p.name).sort()).toEqual([
      vague,
      `${vague} 270G`,
      `${vague} 350G`,
    ]);
    const mine = (await get('/home', me)).body.data.mostBought;
    expect(mine.map((p: { store: string; price: number }) => [p.store, p.price])).toEqual([
      ['Ley', 52],
      ['Soriana', 41],
    ]);
    expect((await detail(mine[0].productId)).prices).toHaveLength(1);

    // Reagrupar también separa lo que se unió antes de saberlo.
    await regroupProducts(prisma);
    expect((await find('mermelada')).map((p) => p.name).sort()).toEqual([
      `${vague} 270G`,
      `${vague} 350G`,
    ]);
    expect(await prisma.ticketItem.count({ where: { name: vague, productId: null } })).toBe(0);
    expect(await regroupProducts(prisma)).toMatchObject({ moved: 0, renamed: 0, created: 0 });
  });

  it('un cargo o un dato personal se guarda en el ticket, pero no como producto', async () => {
    const me = newToken();
    const names = ['RECARGA TELCEL', 'BOLSA ECOLOGICA', 'CLIENTE MARIA FICTICIA'];
    await post(me, ticket('Ley', [...names.map((name) => item(name, 10)), item('PAN', 20)]));
    expect((await prisma.product.findMany()).map((p) => p.name)).toEqual(['PAN']);
    expect((await get('/tickets', me)).body.data[0].items).toHaveLength(4);
  });

  it('guarda la condición de la oferta y la enseña con el precio', async () => {
    const me = newToken();
    const offer = { quantity: 2, regularPrice: 36, total: 36 };
    await post(me, ticket('Ley', [item('ATUN TUNY 130G', 18, { ...offer, promo: '2x1' })]));
    await post(newToken(), ticket('Soriana', [item('ATUN TUNY 130G', 30, { promo: 'socio' })]));
    const tuna = (await get('/products/search?q=atun')).body.data[0];
    expect(tuna.best).toMatchObject({ store: 'Ley', offer: true, promo: '2x1' });
    const { prices, content } = await detail(tuna.id);
    expect(prices[0]).toEqual({
      store: 'Ley',
      price: 18,
      date: today,
      offer: true,
      promo: '2x1',
      people: 1,
    });
    // Sin precio normal más alto no es una oferta.
    expect(prices[1]).toEqual({ store: 'Soriana', price: 30, date: today, people: 1 });
    expect(content).toEqual({ amount: 0.13, unit: 'kilo' });
    expect((await get('/tickets', me)).body.data[0].items[0]).toMatchObject({
      regularPrice: 36,
      promo: '2x1',
    });
    const bad = await post(me, ticket('Ley', [item('ATUN', 18, { promo: 'gratis' })]));
    expect(bad.status).toBe(400);
  });

  it('la búsqueda perdona dos letras volteadas', async () => {
    await post(newToken(), ticket('Ley', [item('LECHE LALA 1L', 28), item('ARROZ SOS 900G', 36)]));
    expect((await find('lehce')).map((p) => p.name)).toEqual(['LECHE LALA 1L']);
    expect((await find('arorz')).map((p) => p.name)).toEqual(['ARROZ SOS 900G']);
  });

  it('un solo teléfono no cambia el precio que otros tres confirman en esa tienda', async () => {
    const say = (price: number, days = 0, extra = {}) =>
      post(
        newToken(),
        ticket('Ley', [item('ARROZ SOS 900G', price, extra)], {
          date: addDays(today, -days),
          total: price * 10,
        }),
      );
    const price = async () =>
      (await get('/products/search?q=arroz')).body.data[0].best as { price: number };
    for (const p of [20, 21, 20.5]) await say(p, 3);
    await say(38);
    expect((await price()).price).toBe(20.5);
    // Una oferta sí puede alejarse: trae su precio normal.
    await say(10.5, 0, { regularPrice: 21 });
    expect(await price()).toMatchObject({ price: 10.5, offer: true });
    // El mismo día no basta con ser más: podrían haberse puesto de acuerdo.
    for (let i = 0; i < 7; i += 1) await say(38.5);
    expect((await price()).price).not.toBeGreaterThan(21);
    // Si el doble de personas lo confirma en días distintos, el precio nuevo gana.
    await spread(38, 3);
    expect([38, 38.5]).toContain((await price()).price);
  });

  /** Reparte la llegada de los tickets con ese precio (o más) entre varios días. */
  const spread = async (from: number, days: number) => {
    const found = await prisma.ticket.findMany({
      where: { items: { some: { unitPrice: { gte: from } } } },
      select: { id: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    for (const [i, { id, createdAt }] of found.entries()) {
      await prisma.ticket.update({
        where: { id },
        data: { createdAt: new Date(createdAt.getTime() + (i % days) * 86_400_000) },
      });
    }
  };

  it('cinco cuentas de acuerdo no le ganan a tres honestas', async () => {
    const say = (price: number, days: number) =>
      post(
        newToken(),
        ticket('Ley', [item('ARROZ SOS 900G', price)], {
          date: addDays(today, -days),
          total: price * 10,
        }),
      );
    const best = async () => (await get('/products/search?q=arroz')).body.data[0].best?.price;
    for (const p of [20, 21, 20.5]) await say(p, 3);
    for (const p of [200, 201, 202, 203, 204]) await say(p, 0);
    expect(await best()).toBeLessThan(25);
    // Ni aunque repartan sus envíos en tres días: hace falta el doble de personas.
    await spread(200, 3);
    expect(await best()).toBeLessThan(25);
    for (const p of [205, 206]) await say(p, 0);
    await spread(200, 3);
    expect(await best()).toBeGreaterThan(200);
  });

  it('dos precios cambiados de lugar avisan y no se comparan', async () => {
    const [milk, rice] = ['LECHE LALA 1L', 'ARROZ SOS 900G'];
    for (const shift of [0, 1]) {
      await post(newToken(), ticket('Soriana', [item(milk, 28 + shift), item(rice, 40 + shift)]));
    }
    const swapped = [item('ATUN TUNY 130G', 20), item(milk, 40), item(rice, 28)];
    const check = (items: { name: string; quantity: number; unitPrice: number; total: number }[]) =>
      call('POST', '/tickets/check', newToken(), {
        items: items.map(({ name, quantity, unitPrice, total }) => ({
          name,
          quantity,
          unitPrice,
          total,
        })),
      });
    expect((await check(swapped)).body.data.swaps).toEqual([{ items: [1, 2], whole: true }]);
    expect((await check([item(milk, 29), item(rice, 38)])).body.data.swaps).toEqual([]);
    // Los dos caros: subieron, no se cambiaron.
    expect((await check([item(milk, 40), item(rice, 57)])).body.data.swaps).toEqual([]);
    expect((await call('POST', '/tickets/check', null, { items: [] })).status).toBe(401);
    const token = newToken();
    await post(token, ticket('Ley', swapped));
    const saved = (await get('/tickets', token)).body.data[0].items;
    expect(saved.map((i: { needsReview: boolean }) => i.needsReview)).toEqual([false, true, true]);
    expect(saved[1].unitPrice).toBe(40);
  });

  it('acepta un ticket de 1,000 renglones y rechaza uno mayor', async () => {
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) => item(`GALLETA MARCA${i} SABOR VAINILLA 170G`, 10));
    const token = newToken();
    expect((await post(token, ticket('Ley', items(1000)))).status).toBe(201);
    expect((await get('/tickets', token)).body.data[0].items).toHaveLength(1000);
    expect((await post(token, ticket('Ley', items(1001)))).status).toBe(400);
  }, 20_000);

  const call = async (method: string, path: string, token: string | null, body?: unknown) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(token && { 'x-device-token': token }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: response.status, body: (await response.json()) as any };
  };
  const password = 'clave-de-prueba';
  const signUp = async (username: string, role?: 'MODERATOR' | 'ADMIN') => {
    const token = newToken();
    const { status, body } = await call('POST', '/account', token, { username, password });
    expect(status).toBe(201);
    if (role) await prisma.account.update({ where: { username }, data: { role } });
    return { token, recoveryCode: body.data.recoveryCode as string };
  };

  it('una cuenta junta los tickets de varios teléfonos', async () => {
    const { token } = await signUp('ana_1');
    await post(token, ticket('Ley', [item('LECHE LALA 1L', 28)], { total: 28 }));
    const other = newToken();
    const mine = ticket('Ley', [item('ARROZ SOS 900G', 40)], { total: 40 });
    await post(other, mine);
    const signIn = (user: string, secret: string, phone = other) =>
      call('POST', '/account/session', phone, { username: user, password: secret });
    expect((await signIn('ana_1', 'otra-clave')).status).toBe(401);
    expect((await signIn('nadie', password)).body.error.code).toBe('WRONG_CREDENTIALS');
    expect((await signIn(' ANA_1 ', password)).status).toBe(200);
    for (const phone of [token, other]) {
      expect((await get('/tickets', phone)).body.data).toHaveLength(2);
      expect((await get('/home', phone)).body.data.month).toMatchObject({ spent: 68, tickets: 2 });
    }
    // El ticket que ya está en la cuenta no se duplica desde el otro teléfono.
    expect((await post(token, mine)).status).toBe(200);
    expect(await prisma.ticket.count()).toBe(2);
    const profile = (await get('/account', other)).body.data;
    expect(profile).toMatchObject({ username: 'ana_1', role: 'USER', tickets: 2, devices: 2 });
    expect(JSON.stringify(profile)).not.toMatch(/hash|token/i);
    const stored = await prisma.account.findFirstOrThrow();
    expect(stored.passwordHash).not.toContain(password);
    // Al salir, ese teléfono ya no ve nada, y la cuenta conserva todo.
    expect((await call('DELETE', '/account/session', other)).status).toBe(200);
    expect((await get('/tickets', other)).body.data).toEqual([]);
    expect((await get('/account', other)).body.data).toBeNull();
    expect((await get('/tickets', token)).body.data).toHaveLength(2);
  });

  it('una persona con dos teléfonos es un solo voto', async () => {
    const { token } = await signUp('ana_1');
    const other = newToken();
    await call('POST', '/account/session', other, { username: 'ana_1', password });
    await post(token, ticket('Ley', [item('ARROZ SOS 900G', 200)], { total: 1 }));
    await post(other, ticket('Ley', [item('ARROZ SOS 900G', 210)], { total: 2 }));
    await post(newToken(), ticket('Ley', [item('ARROZ SOS 900G', 40)], { total: 3 }));
    // Dos votos muy distintos: no se sabe cuál está mal.
    expect((await get('/products/search?q=arroz')).body.data[0].best).toBeNull();
  });

  it('el código recupera la cuenta una vez y saca a los demás teléfonos', async () => {
    const { token, recoveryCode } = await signUp('ana_1');
    await post(token, ticket('Ley', [item('LECHE LALA 1L', 28)]));
    const phone = newToken();
    const recover = (code: string, next = 'clave-nueva-1', from = phone) =>
      call('POST', '/account/recover', from, { username: 'ana_1', code, password: next });
    expect((await recover('AAAAA-AAAAA-AAAAA-AAAAA')).status).toBe(401);
    const done = await recover(recoveryCode.toLowerCase().replaceAll('-', ' '));
    expect(done.status).toBe(200);
    expect(done.body.data.recoveryCode).not.toBe(recoveryCode);
    expect((await get('/tickets', phone)).body.data).toHaveLength(1);
    expect((await get('/tickets', token)).body.data).toEqual([]);
    expect((await recover(recoveryCode, 'clave-nueva-2', newToken())).status).toBe(401);
    const old = { username: 'ana_1', password };
    expect((await call('POST', '/account/session', newToken(), old)).status).toBe(401);
  });

  it('cambiar la contraseña y borrar la cuenta piden la actual', async () => {
    const { token } = await signUp('ana_1');
    await post(token, ticket('Ley', [item('LECHE LALA 1L', 28)]));
    const change = (current: string) =>
      call('POST', '/account/password', token, { current, next: 'clave-nueva-1' });
    expect((await change('mala')).status).toBe(401);
    expect((await change(password)).status).toBe(200);
    expect((await call('POST', '/account/remove', token, { password })).status).toBe(401);
    expect(await prisma.account.count()).toBe(1);
    const right = { password: 'clave-nueva-1' };
    expect((await call('POST', '/account/remove', token, right)).status).toBe(200);
    expect(await prisma.account.count()).toBe(0);
    expect(await prisma.ticket.count()).toBe(0);
  });

  it('no deja nombres repetidos, claves débiles ni probar contraseñas sin fin', async () => {
    await signUp('ana_1');
    const create = (username: string, secret: string) =>
      call('POST', '/account', newToken(), { username, password: secret });
    expect((await create('Ana_1', password)).body.error.code).toBe('USERNAME_TAKEN');
    expect((await create('beto', 'corta')).status).toBe(400);
    expect((await create('beto_1234', 'BETO_1234')).status).toBe(400);
    expect((await create('<b>beto</b>', password)).status).toBe(400);
    const both = await Promise.all([create('caro', password), create('caro', password)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    const guess = () =>
      call('POST', '/account/session', newToken(), { username: 'ana_1', password: 'no-es-esta' });
    const tries = [];
    for (let i = 0; i < 11; i += 1) tries.push((await guess()).status);
    expect(tries).toEqual([...Array<number>(10).fill(401), 429]);
  });

  it('solo modera quien puede y con la sesión reciente', async () => {
    const user = await signUp('usuario');
    const moderator = await signUp('modera', 'MODERATOR');
    const admin = await signUp('jefa', 'ADMIN');
    const status = async (path: string, token: string | null) =>
      (await call('GET', path, token)).status;
    expect(await status('/moderation/reports', null)).toBe(401);
    expect(await status('/moderation/reports', newToken())).toBe(401);
    expect(await status('/moderation/reports', user.token)).toBe(403);
    expect(await status('/moderation/reports', moderator.token)).toBe(200);
    expect(await status('/moderation/accounts', moderator.token)).toBe(403);
    expect(await status('/moderation/accounts', admin.token)).toBe(200);
    const change = (token: string, username: string, body: object) =>
      call('PATCH', `/moderation/accounts/${username}`, token, body);
    expect((await change(user.token, 'usuario', { role: 'ADMIN' })).status).toBe(403);
    expect((await change(moderator.token, 'usuario', { role: 'ADMIN' })).status).toBe(403);
    expect((await change(admin.token, 'jefa', { role: 'USER' })).status).toBe(409);
    expect((await change(admin.token, 'usuario', { role: 'MODERATOR' })).status).toBe(200);
    expect(await status('/moderation/reports', user.token)).toBe(200);
    // Una cuenta bloqueada pierde el permiso al momento y no vuelve a entrar.
    expect((await change(admin.token, 'modera', { blocked: true })).status).toBe(200);
    expect(await status('/moderation/reports', moderator.token)).toBe(401);
    const again = { username: 'modera', password };
    expect((await call('POST', '/account/session', newToken(), again)).status).toBe(403);
    await prisma.device.updateMany({ data: { signedInAt: new Date(Date.now() - 13 * 3_600_000) } });
    const expired = await call('GET', '/moderation/reports', admin.token);
    expect([expired.status, expired.body.error.code]).toEqual([401, 'SESSION_EXPIRED']);
  });

  it('un reporte no quita nada; el moderador sí, y se puede deshacer', async () => {
    const moderator = await signUp('modera', 'MODERATOR');
    const admin = await signUp('jefa', 'ADMIN');
    const liar = newToken();
    await post(newToken(), ticket('Ley', [item('ARROZ SOS 900G', 40)], { total: 40 }));
    await post(liar, ticket('Soriana', [item('ARROZ SOS 900G', 20)], { total: 20 }));
    await post(liar, ticket('Soriana', [item('LECHE LALA 1L', 12)], { total: 12 }));
    const find = async (q: string) => (await get(`/products/search?q=${q}`)).body.data[0];
    const { id, best } = await find('arroz');
    expect(best).toMatchObject({ store: 'Soriana', price: 20 });
    const report = (token: string, price = 20) =>
      call('POST', '/reports', token, { productId: id, store: 'Soriana', price, reason: 'precio' });
    const reporter = newToken();
    expect((await report(reporter)).status).toBe(200);
    expect((await report(reporter)).status).toBe(200);
    expect((await report(newToken())).status).toBe(200);
    expect((await report(newToken(), 999)).status).toBe(404);
    expect((await find('arroz')).best.price).toBe(20);

    const reports = async () => (await get('/moderation/reports', moderator.token)).body.data;
    const [first, ...rest] = await reports();
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ store: 'Soriana', price: 20, people: 2, uploads: 1 });
    // Ni quien modera sabe quién fue.
    expect(JSON.stringify(first)).not.toMatch(/device|account|token/i);
    const act = async (kind: string, token = moderator.token) =>
      call('POST', '/moderation/actions', token, {
        kind,
        productId: first.productId,
        storeKey: first.storeKey,
        price: first.price,
      });
    const undo = (action: string, token = moderator.token) =>
      call('POST', `/moderation/actions/${action}/undo`, token);

    const hidden = (await act('hide-price')).body.data.id;
    expect((await find('arroz')).best.price).toBe(40);
    expect((await find('leche')).best.price).toBe(12);
    expect(await reports()).toEqual([]);
    expect((await undo(hidden)).status).toBe(200);
    expect((await undo(hidden)).status).toBe(404);
    expect((await find('arroz')).best.price).toBe(20);
    expect(await reports()).toHaveLength(1);

    // Silenciar alcanza lo de antes y lo que suba después, y sus tickets siguen siendo suyos.
    expect((await act('mute-source')).status).toBe(403);
    const muted = (await act('mute-source', admin.token)).body.data.id;
    expect((await find('leche')).best).toBeNull();
    await post(liar, ticket('Soriana', [item('ARROZ SOS 900G', 19)], { total: 19 }));
    expect((await find('arroz')).best.price).toBe(40);
    expect((await get('/tickets', liar)).body.data).toHaveLength(3);
    expect((await undo(muted)).status).toBe(404);
    expect((await undo(muted, admin.token)).status).toBe(200);
    expect((await find('leche')).best.price).toBe(12);

    const gone = (await act('hide-product')).body.data.id;
    expect(await find('arroz')).toBeUndefined();
    expect((await get(`/products/${id}/prices`)).status).toBe(404);
    await undo(gone);
    expect((await find('arroz')).id).toBe(id);
    const log = (await get('/moderation/actions', moderator.token)).body.data;
    expect(log.map((a: { kind: string; undone: boolean }) => [a.kind, a.undone])).toEqual([
      ['hide-product', true],
      ['mute-source', true],
      ['hide-price', true],
    ]);
  });

  it('silencio y bloqueo no se quitan uno al otro, y alcanzan al teléfono que entra después', async () => {
    const admin = await signUp('jefa', 'ADMIN');
    const { token } = await signUp('tramposo');
    await post(token, ticket('Ley', [item('ARROZ SOS 900G', 12)], { total: 1 }));
    const best = async () => (await get('/products/search?q=arroz')).body.data[0].best;
    const { storeKey } = await prisma.ticket.findFirstOrThrow();
    const { id: productId } = await prisma.product.findFirstOrThrow();
    const mute = { kind: 'mute-source', productId, storeKey, price: 12 };
    const { id } = (await call('POST', '/moderation/actions', admin.token, mute)).body.data;
    const block = (blocked: boolean) =>
      call('PATCH', '/moderation/accounts/tramposo', admin.token, { blocked });
    const undo = () => call('POST', `/moderation/actions/${id}/undo`, admin.token);
    await block(true);
    await block(false);
    expect(await best()).toBeNull();
    // Lo que ya traía otro teléfono tampoco cuenta desde que entra a esa cuenta.
    const other = newToken();
    await post(other, ticket('Ley', [item('ARROZ SOS 900G', 13)], { total: 2 }));
    expect((await best()).price).toBe(13);
    await call('POST', '/account/session', other, { username: 'tramposo', password });
    expect(await best()).toBeNull();
    // Deshacer el silencio no desbloquea.
    await block(true);
    await undo();
    expect(await best()).toBeNull();
    await block(false);
    expect((await best()).price).toBe(13);
  });

  it('bloquear una cuenta deja de contar sus precios y desbloquearla los regresa', async () => {
    const admin = await signUp('jefa', 'ADMIN');
    const { token } = await signUp('tramposo');
    await post(token, ticket('Ley', [item('ARROZ SOS 900G', 12)]));
    const best = async () => (await get('/products/search?q=arroz')).body.data[0].best;
    const block = (blocked: boolean) =>
      call('PATCH', '/moderation/accounts/tramposo', admin.token, { blocked });
    await block(true);
    expect(await best()).toBeNull();
    await block(false);
    expect((await best()).price).toBe(12);
  });

  it('una unión equivocada se puede deshacer y volver a permitir', async () => {
    const names = ['LECHE LALA 1L', 'LECHE LALA 1000ML'];
    const send = () =>
      post(
        newToken(),
        ticket(
          'Ley',
          names.map((name) => item(name, 28)),
        ),
      );
    await prisma.productSplit.deleteMany();
    await send();
    expect(await find('lala')).toHaveLength(1);
    await prisma.productSplit.create({ data: { name: 'LECHE LALA 1000ML' } });
    await regroupProducts(prisma);
    expect(await find('lala')).toHaveLength(2);
    // Lo que llega después respeta la separación, y reagrupar no la deshace.
    await send();
    expect(await regroupProducts(prisma)).toMatchObject({ moved: 0, created: 0 });
    expect(await find('lala')).toHaveLength(2);
    await prisma.productSplit.deleteMany();
    await regroupProducts(prisma);
    expect(await find('lala')).toHaveLength(1);
  });

  it('el precio de una ciudad no se presenta como si fuera de otra', async () => {
    const at = (city: string | null, price: number, extra = {}) =>
      post(
        newToken(),
        ticket('Ley', [item('ARROZ SOS 900G', price)], { city, total: ids, ...extra }),
      );
    await at('Culiacán, Sin.', 30);
    await at('CULIACAN SIN', 30, { date: addDays(today, -1) });
    await at('Los Mochis, Sin.', 20);
    await at(null, 25);
    await at('Culiacán, Sin.', 22, { online: true });
    const search = async (city?: string) =>
      (await get(`/products/search?q=arroz${city ? `&city=${encodeURIComponent(city)}` : ''}`)).body
        .data[0];
    const { id, best } = await search('Culiacan, Sin');
    expect(best).toMatchObject({ store: 'Ley', price: 22, online: true });
    expect((await search()).best).toMatchObject({ price: 20, city: 'Los Mochis, Sin.' });
    // Sin precios en su ciudad, lo de otra sale con su nombre.
    expect((await search('Tijuana, B.C.')).best.city).toBe('Los Mochis, Sin.');
    const { prices, freshDays } = (await get(`/products/${id}/prices`)).body.data;
    expect(prices).toHaveLength(4);
    expect(prices.find((p: { price: number }) => p.price === 30)).toMatchObject({ people: 2 });
    expect(prices.find((p: { price: number }) => p.price === 25)).not.toHaveProperty('city');
    expect(freshDays).toBe(60);
    expect((await get('/products/cities')).body.data[0]).toMatchObject({ tickets: 3 });
    const bad = ticket('Ley', [item('X Y Z', 1)], { city: '<script>' });
    expect((await post(newToken(), bad)).status).toBe(400);
  });

  it('la fruta caduca antes que lo empacado', async () => {
    const date = addDays(today, -20);
    const items = [item('JITOMATE SALADET', 30), item('ARROZ SOS 900G', 30)];
    await post(newToken(), ticket('Ley', items, { date }));
    const best = async (q: string) => (await get(`/products/search?q=${q}`)).body.data[0].best;
    expect(await best('jitomate')).toBeNull();
    expect((await best('arroz')).price).toBe(30);
  });

  it('el inicio no compara tiendas de dos ciudades', async () => {
    const token = newToken();
    const arroz = (price: number) => [item('ARROZ SOS 900G', price)];
    await post(token, ticket('Ley', arroz(30), { city: 'Culiacán, Sin.' }));
    await post(newToken(), ticket('Soriana', arroz(20), { city: 'Tijuana, B.C.' }));
    expect((await get('/home', token)).body.data.cheapestIn).toEqual([]);
    await post(newToken(), ticket('Chedraui', arroz(25), { city: 'Culiacán, Sin.' }));
    expect((await get('/home', token)).body.data.cheapestIn[0]).toMatchObject({
      store: 'Chedraui',
      price: 25,
      next: { store: 'Ley', price: 30 },
    });
  });

  it('revisa un ticket propio y arma lo que se compra seguido', async () => {
    const me = newToken();
    const city = { city: 'Culiacán, Sin.' };
    const basket = (rice: number, milk: number) => [
      item('ARROZ SOS 900G', rice),
      item('LECHE LALA 1L', milk),
    ];
    await post(newToken(), ticket('Soriana', basket(20, 40), city));
    await post(newToken(), ticket('Chedraui', basket(5, 5), { city: 'Tijuana, B.C.' }));
    await post(me, ticket('Ley', basket(30, 24), { ...city, date: addDays(today, -10) }));
    const now = ticket('Ley', basket(30, 30), city);
    await post(me, now);

    const { body } = await get(`/tickets/${now.clientId}/review`, me);
    expect(body.data).toEqual({
      products: 2,
      compared: 2,
      cheaper: {
        store: 'Soriana',
        saving: 10,
        items: [expect.objectContaining({ name: 'ARROZ SOS 900G', paid: 30, price: 20 })],
      },
      rises: [expect.objectContaining({ amount: 6, since: addDays(today, -10) })],
      // Arroz 20 - 30 y leche 40 - 30.
      average: { difference: 0, stores: 1 },
      elsewhere: [
        expect.objectContaining({
          name: 'ARROZ SOS 900G',
          store: 'Soriana',
          quantity: 1,
          saving: 10,
        }),
      ],
    });
    expect((await get(`/tickets/${now.clientId}/review`, newToken())).status).toBe(404);
    expect((await get('/tickets/a.b/review', me)).status).toBe(400);
    expect((await get(`/tickets/${now.clientId}/review`)).status).toBe(401);

    const usual = (await get('/usual', me)).body.data;
    expect(usual.map((one: { name: string; times: number }) => [one.name, one.times])).toEqual([
      ['ARROZ SOS 900G', 2],
      ['LECHE LALA 1L', 2],
    ]);
    await prisma.product.update({ where: { id: usual[0].productId }, data: { hiddenBy: 'x' } });
    expect((await get('/usual', me)).body.data).toHaveLength(1);
    expect((await get('/usual', newToken())).body.data).toEqual([]);
  });

  it('dos dosis de una medicina nunca se unen ni se sugieren', async () => {
    const items = [
      item('PARACETAMOL 500MG 10 TAB', 20),
      item('PARACETAMOL 500 MG C/10 TABLETAS', 20),
      item('PARACETAMOL 650MG 10 TAB', 30),
      item('PARACETAMOL', 25),
    ];
    await post(newToken(), ticket('Farmacias Guadalajara', items));
    const found = (await get('/products/search?q=paracetamol')).body.data;
    expect(found).toHaveLength(2);
    for (const { id } of found) {
      expect((await get(`/products/${id}/prices`)).body.data.similar).toEqual([]);
    }
  });

  it('compara la canasta y dice qué le falta a cada tienda', async () => {
    await post(newToken(), ticket('Ley', [item('ARROZ SOS 900G', 40), item('LECHE LALA 1L', 28)]));
    await post(newToken(), ticket('Oxxo', [item('ARROZ SOS 900G', 30)]));
    await post(
      newToken(),
      ticket('Soriana', [item('ARROZ SOS 900G', 41), item('LECHE LALA 1L', 29)]),
    );
    const id = async (q: string) => (await get(`/products/search?q=${q}`)).body.data[0].id;
    const items = [
      { productId: await id('arroz'), quantity: 1 },
      { productId: await id('leche'), quantity: 2 },
    ];
    const compare = (body: object) => call('POST', '/products/basket', newToken(), body);
    const { data } = (await compare({ city: null, items })).body;
    expect(data.stores.map((s: { store: string }) => s.store)).toEqual(['Ley', 'Soriana', 'Oxxo']);
    expect(data.cheapest).toBe(0);
    expect(data.stores[0].total).toBe(96);
    expect(data.stores[2]).toMatchObject({ complete: false, missing: [items[1]!.productId] });
    const gone = [...items, { productId: 'noexiste', quantity: 1 }];
    expect((await compare({ city: null, items: gone })).body.data.gone).toEqual(['noexiste']);
    expect((await compare({ city: null, items: [] })).status).toBe(400);
    expect((await compare({ city: null, items: [items[0], items[0]] })).status).toBe(400);
    expect((await compare({ city: null, items: gone.slice(2) })).status).toBe(404);
  });

  it('aprende un nombre solo si tres personas lo corrigen igual, y se puede quitar', async () => {
    const fixed = (name: string, readName: string) => [item(name, 20, { readName })];
    const send = (token: string, name = 'ARROZ SOS 900G', read = 'ARR0Z S0S 900G') =>
      post(token, ticket('Ley', fixed(name, read), { total: ids }));
    const words = async () => (await get('/products/names?store=ley')).body.data;
    const one = newToken();
    await send(one);
    await send(one);
    await send(one);
    await send(newToken());
    expect(await words()).toEqual([]);
    await send(newToken());
    expect(await words()).toEqual([{ read: 'ARR0Z S0S 900G', name: 'ARROZ SOS 900G' }]);
    // Cambiar el tamaño no es corregir una letra: es otro producto.
    for (let i = 0; i < 3; i += 1) await send(newToken(), 'LECHE LALA 1L', 'LECHE LALA 2L');
    expect(await words()).toHaveLength(1);
    const mod = await signUp('modera', 'MODERATOR');
    const [word] = (await get('/moderation/words', mod.token)).body.data;
    expect(word).toMatchObject({ storeKey: 'LEY', people: 3 });
    const drop = { storeKey: word.storeKey, read: word.read, name: word.name };
    expect((await call('POST', '/moderation/words/drop', newToken(), drop)).status).not.toBe(200);
    const { id } = (await call('POST', '/moderation/words/drop', mod.token, drop)).body.data;
    expect(await words()).toEqual([]);
    await call('POST', `/moderation/actions/${id}/undo`, mod.token);
    expect(await words()).toHaveLength(1);
  });

  it('avisa si los tickets de una cadena dejan de cuadrar', async () => {
    const mod = await signUp('modera', 'MODERATOR');
    await post(newToken(), ticket('Ley', [item('ARROZ SOS 900G', 1)], { readMatched: true }));
    const { deviceId } = await prisma.ticket.findFirstOrThrow();
    const old = new Date(Date.now() - 40 * 86_400_000);
    const row = (i: number, createdAt: Date, readMatched: boolean) => ({
      deviceId,
      clientId: `r${i}`,
      storeName: 'Ley',
      storeKey: 'LEY',
      savedAt: createdAt,
      day: createdAt,
      createdAt,
      readMatched,
    });
    await prisma.ticket.createMany({
      data: [
        ...Array.from({ length: 40 }, (_, i) => row(i, old, i % 10 !== 0)),
        ...Array.from({ length: 29 }, (_, i) => row(100 + i, new Date(), i % 2 === 0)),
      ],
    });
    const { body } = await get('/moderation/readings', mod.token);
    expect(body.data).toEqual([
      { store: 'Ley', tickets: 30, current: 53, usual: 90, dropped: true },
    ]);
    expect((await get('/moderation/readings', newToken())).status).not.toBe(200);
  });

  it('la ciudad y la compra en línea vuelven con el ticket', async () => {
    const token = newToken();
    await post(token, ticket('Ley', [], { city: 'Los Mochis, Sin.', online: true }));
    expect((await get('/tickets', token)).body.data[0]).toMatchObject({
      city: 'Los Mochis, Sin.',
      online: true,
    });
  });

  it('las insignias cuentan aportes correctos, no cuántos se suben', async () => {
    const me = newToken();
    const city = { city: 'Los Mochis, Sin.' };
    const good = (price: number, extra: object = {}) =>
      ticket('Ley', [item('ARROZ SOS 900G', price)], { total: price, ...city, ...extra });
    const mine = async () => (await get('/achievements', me)).body.data;
    const have = async () => (await mine()).badges.map((badge: { have: number }) => badge.have);

    expect(await mine()).toMatchObject({ weeks: 0 });
    // No cuadra, no dice tienda, o tiene un renglón dudoso: no suma.
    await post(me, good(30, { total: 99 }));
    await post(me, { ...good(30), store: null });
    await post(
      me,
      ticket('Ley', [item('ARROZ SOS 900G', 30, { needsReview: true })], { total: 30 }),
    );
    expect(await have()).toEqual([0, 0, 0, 0, 0]);

    await post(me, good(30));
    // El mismo ticket otra vez cuenta una, aunque le cambien un producto.
    await post(me, good(30));
    await post(me, { ...good(30), items: [item('FRIJOL VERDE VALLE 1KG', 30)] });
    expect(await have()).toEqual([1, 1, 1, 0, 1]);
    expect(await mine()).toMatchObject({ weeks: 1 });

    // Otro precio no confirma; el mismo precio de otra persona, sí.
    await post(newToken(), good(31));
    expect((await have())[3]).toBe(0);
    await post(newToken(), good(30));
    expect((await have())[3]).toBe(1);

    // Lo que moderación oculta deja de contar.
    await prisma.ticketItem.updateMany({
      where: { ticket: { device: { tokenHash: createHash('sha256').update(me).digest('hex') } } },
      data: { hiddenBy: 'prueba' },
    });
    expect(await have()).toEqual([0, 0, 0, 0, 0]);
    expect((await get('/achievements')).status).toBe(401);
  });

  it('frena demasiados envíos desde la misma IP', async () => {
    let status = 0;
    for (let i = 0; i < 31 && status !== 429; i += 1) status = (await post(null, {})).status;
    expect(status).toBe(429);
  });
});
