import { z } from 'zod';

export const searchQuerySchema = z.object({ q: z.string().trim().min(2).max(60) }).strict();

export const categorySchema = z.object({ slug: z.string().trim().min(1).max(40) });

export const productIdSchema = z.object({ id: z.string().trim().min(1).max(40) });
