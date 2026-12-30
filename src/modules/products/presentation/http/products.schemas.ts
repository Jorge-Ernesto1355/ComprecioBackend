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

/** `after` es el `next` de la página anterior: «usos.id». */
export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(60).optional(),
  after: z
    .string()
    .regex(/^\d{1,9}\.[\w-]{1,40}$/)
    .transform((text) => {
      const dot = text.indexOf('.');
      return { uses: Number(text.slice(0, dot)), id: text.slice(dot + 1) };
    })
    .optional(),
});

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
