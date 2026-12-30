import { Prisma, type PrismaClient } from '@prisma/client';
import { LEARN_SHARE, LEARN_VOTES } from '../../domain/learned.js';

/** Cómo se guarda en el historial de moderación el quitar una palabra. */
export const wordDetail = (read: string, name: string) => `${read} → ${name}`;

/**
 * Nombres que varias personas corrigieron igual. Un voto por persona: hace falta que casi todos
 * hayan escrito lo mismo y que nadie que modere lo haya quitado. No se guarda: si las
 * correcciones se ocultan, lo aprendido se va con ellas.
 */
export const learnedWords = (prisma: PrismaClient, store?: string) => prisma.$queryRaw<
  { storeKey: string; read: string; name: string; people: number }[]
>`
  WITH votes AS (
    SELECT DISTINCT t."storeKey", i."readName" AS read, i.name,
      coalesce(d."accountId", d.id) AS voter
    FROM "TicketItem" i JOIN "Ticket" t ON t.id = i."ticketId"
    JOIN "Device" d ON d.id = t."deviceId"
    WHERE i."readName" IS NOT NULL AND i.name IS NOT NULL AND t."storeKey" IS NOT NULL
      AND i."hiddenBy" IS NULL AND d."mutedBy" IS NULL AND NOT i."needsReview"
      ${store ? Prisma.sql`AND t."storeKey" = ${store}` : Prisma.empty}
  ),
  counted AS (
    SELECT "storeKey", read, name, count(DISTINCT voter)::int AS people,
      sum(count(DISTINCT voter)) OVER (PARTITION BY "storeKey", read) AS everyone
    FROM votes GROUP BY "storeKey", read, name
  )
  SELECT "storeKey", read, name, people FROM counted c
  WHERE people >= ${LEARN_VOTES}::int AND people >= everyone * ${LEARN_SHARE}::numeric
    AND NOT EXISTS (SELECT 1 FROM "ModerationAction" a WHERE a.kind = 'drop-word'
      AND a."undoneAt" IS NULL AND a."storeKey" = c."storeKey"
      AND a.detail = c.read || ' → ' || c.name)
  ORDER BY people DESC, read LIMIT 500`;
