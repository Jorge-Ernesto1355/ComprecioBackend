import type { PrismaClient } from '@prisma/client';
import { categoryOf } from '../../domain/categories.js';
import { productKey, storeKey } from '../../domain/normalize.js';
import { ambiguous, lacksSize, ownKey } from '../../domain/size.js';
import { splitKey, splitName } from '../../domain/split.js';
import { tidy } from '../../domain/tidy.js';

/**
 * Vuelve a repartir los renglones entre productos, y los tickets entre tiendas, con las reglas
 * de clave de hoy.
 * No borra productos ni renglones y repetirlo no cambia nada.
 */
export function regroupProducts(prisma: PrismaClient, { dryRun = false } = {}) {
  // shortcut: todo en memoria y en una transacción; con cientos de miles de renglones, por lotes.
  return prisma.$transaction(
    async (tx) => {
      // Un ticket que se guarde a la vez espera: podría crear la misma clave a medio camino.
      if (!dryRun) await tx.$executeRaw`LOCK TABLE "Product" IN SHARE ROW EXCLUSIVE MODE`;
      const items = await tx.ticketItem.findMany({
        where: { name: { not: null } },
        select: {
          id: true,
          name: true,
          quantity: true,
          productId: true,
          needsReview: true,
          ticket: { select: { storeName: true, device: { select: { tokenHash: true } } } },
        },
        orderBy: [{ needsReview: 'asc' }, { id: 'asc' }],
      });
      const products = await tx.product.findMany({
        select: { id: true, key: true, name: true, category: true },
      });

      const apart = new Set((await tx.productSplit.findMany()).map((split) => split.name));

      const groups = new Map<string, typeof items>();
      const noise: string[] = [];
      for (const item of items) {
        const written = productKey(item.name!, Number(item.quantity));
        const key =
          written && apart.has(splitName(item.name!)) ? splitKey(written, item.name!) : written;
        if (!key) {
          if (item.productId) noise.push(item.id);
          continue;
        }
        const group = groups.get(key);
        if (group) group.push(item);
        else groups.set(key, [item]);
      }

      splitAmbiguous(
        groups,
        (item) => [item.ticket.device.tokenHash, storeKey(item.ticket.storeName)] as const,
      );

      const byKey = new Map(products.map((product) => [product.key, product]));
      const byId = new Map(products.map((product) => [product.id, product]));
      const claimed = new Set<string>();
      for (const key of groups.keys()) {
        const exact = byKey.get(key);
        if (exact) claimed.add(exact.id);
      }

      const result = {
        moved: 0,
        renamed: 0,
        created: 0,
        stores: 0,
        cleaned: 0,
        released: noise.length,
        merges: [] as Merge[],
      };
      // Dejan de compararse, pero siguen en su ticket con su nombre.
      if (!dryRun && noise.length) {
        await tx.ticketItem.updateMany({ where: { id: { in: noise } }, data: { productId: null } });
      }
      // Los grupos grandes primero: se quedan con el producto (y su id) que ya usaban.
      for (const [key, group] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
        let target = byKey.get(key)?.id;
        if (!target) {
          const uses = new Map<string, number>();
          for (const { productId } of group) {
            if (productId && !claimed.has(productId))
              uses.set(productId, (uses.get(productId) ?? 0) + 1);
          }
          target = [...uses].sort((a, b) => b[1] - a[1])[0]?.[0];
          if (target) {
            claimed.add(target);
            result.renamed += 1;
            if (!dryRun) await tx.product.update({ where: { id: target }, data: { key } });
          } else {
            result.created += 1;
            if (!dryRun) {
              ({ id: target } = await tx.product.create({
                data: {
                  key,
                  name: tidy(group[0]!.name!),
                  category: categoryOf(tidy(group[0]!.name!)),
                },
              }));
            }
          }
        }

        const moving = group.filter((item) => item.productId !== target || !target);
        if (!moving.length) continue;
        result.moved += moving.length;
        const names = new Set([
          ...(target && byId.has(target) ? [byId.get(target)!.name] : []),
          ...group.map((item) => item.name!),
        ]);
        if (names.size > 1) result.merges.push({ key, names: [...names].sort() });
        if (!dryRun) {
          await tx.ticketItem.updateMany({
            where: { id: { in: moving.map((item) => item.id) } },
            data: { productId: target },
          });
        }
      }

      const sorted = new Map<string, string[]>();
      for (const { id, name, category } of products) {
        const clean = tidy(name);
        const slug = categoryOf(clean);
        if (slug !== category) sorted.set(slug, [...(sorted.get(slug) ?? []), id]);
        if (clean === name) continue;
        result.cleaned += 1;
        if (!dryRun) await tx.product.update({ where: { id }, data: { name: clean } });
      }
      // También al cambiar las reglas de categoría.
      for (const [category, ids] of dryRun ? [] : sorted) {
        await tx.product.updateMany({ where: { id: { in: ids } }, data: { category } });
      }

      const tickets = await tx.ticket.findMany({
        where: { storeName: { not: null } },
        select: { storeName: true, storeKey: true },
        distinct: ['storeName', 'storeKey'],
      });
      for (const { storeName, storeKey: old } of tickets) {
        const key = storeKey(storeName);
        if (key === old) continue;
        const where = { storeName, storeKey: old };
        result.stores += dryRun
          ? await tx.ticket.count({ where })
          : (await tx.ticket.updateMany({ where, data: { storeKey: key } })).count;
      }
      return result;
    },
    { timeout: 600_000, maxWait: 10_000 },
  );
}

/** Los nombres sin tamaño que pueden ser varias presentaciones pasan a claves propias. */
function splitAmbiguous<Item extends { name: string | null }>(
  groups: Map<string, Item[]>,
  ownerOf: (item: Item) => readonly [tokenHash: string, storeKey: string | null],
) {
  // Por el principio de cada palabra: así también se encuentra la que venía cortada.
  const byStart = new Map<string, Set<string[]>>();
  for (const key of groups.keys()) {
    if (lacksSize(key)) continue;
    const words = key.split(' ');
    for (const word of words) {
      const start = word.slice(0, 3);
      if (!byStart.has(start)) byStart.set(start, new Set());
      byStart.get(start)!.add(words);
    }
  }
  for (const [key, items] of [...groups]) {
    const lists = key
      .split(' ')
      .map((word) => byStart.get(word.slice(0, 3)) ?? new Set<string[]>());
    const fewest = lists.sort((a, b) => a.size - b.size).find((list) => list.size > 0) ?? [];
    // Lo separado a mano ya tiene su propia ficha.
    if (key.includes('#') || !ambiguous(items[0]!.name!, key, fewest)) continue;
    groups.delete(key);
    for (const item of items) {
      const own = ownKey(key, ...ownerOf(item));
      const group = groups.get(own);
      if (group) group.push(item);
      else groups.set(own, [item]);
    }
  }
}

interface Merge {
  key: string;
  names: string[];
}
