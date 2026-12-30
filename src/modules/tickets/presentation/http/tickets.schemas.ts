import { z } from 'zod';
import { PROMOS } from '@/modules/products/domain/product.js';

export const monthQuerySchema = z
  .object({ month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/) })
  .strict();

const amount = z.number().finite().nonnegative().max(1_000_000);

/** Fecha real AAAA-MM-DD. */
const date = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  });

// PostgreSQL no admite el carácter nulo en textos.
const text = z
  .string()
  .max(120)
  .refine((value) => !value.includes('\0'));

export const clientIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const saveTicketSchema = z
  .object({
    clientId: clientIdSchema,
    store: text.nullable(),
    date: date.nullable(),
    savedAt: z
      .string()
      .datetime()
      .transform((value) => new Date(value)),
    total: amount.nullable(),
    items: z
      .array(
        z
          .object({
            name: text.refine((value) => value.trim() !== ''),
            quantity: amount.positive().max(100_000),
            unitPrice: amount,
            regularPrice: amount.nullable(),
            // Opcional: los teléfonos con la versión anterior no la mandan.
            promo: z.enum(PROMOS).optional(),
            total: amount,
            needsReview: z.boolean(),
          })
          .strict(),
      )
      .max(200),
  })
  .strict();
