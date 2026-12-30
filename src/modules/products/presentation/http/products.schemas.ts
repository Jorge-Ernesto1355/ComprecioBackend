import { z } from 'zod';

/** Letras, espacios, punto y coma: «Culiacán, Sin.». */
export const citySchema = z
  .string()
  .trim()
  .regex(/^[\p{L}][\p{L}\d .,'-]{1,59}$/u);

export const searchQuerySchema = z
  .object({ q: z.string().trim().min(2).max(60), city: citySchema.optional() })
  .strict();

export const cityQuerySchema = z.object({ city: citySchema.optional() });

export const storeQuerySchema = z.object({ store: z.string().trim().min(1).max(120) });

export const basketSchema = z
  .object({
    city: citySchema.nullable(),
    items: z
      .array(
        z
          .object({
            productId: z
              .string()
              .min(1)
              .max(40)
              .regex(/^[\w-]+$/),
            quantity: z.number().finite().positive().max(1000),
          })
          .strict(),
      )
      .min(1)
      .max(60)
      .refine((items) => new Set(items.map((item) => item.productId)).size === items.length),
  })
  .strict();

export const categorySchema = z.object({ slug: z.string().trim().min(1).max(40) });

export const productIdSchema = z.object({ id: z.string().trim().min(1).max(40) });
