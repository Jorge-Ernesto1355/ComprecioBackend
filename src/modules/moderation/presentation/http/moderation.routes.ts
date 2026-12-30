import express, { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { ROLES } from '@/modules/accounts/domain/account.js';
import { rateLimit } from '@/shared/config/http/rate-limiter.js';
import { AppError } from '@/shared/errors/app-error.js';
import type { Moderate } from '../../application/useCases/Moderate.js';
import { ACTIONS, REASONS } from '../../domain/moderation.js';

// PostgreSQL no admite el carácter nulo en textos.
const text = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((value) => !value.includes('\0'));
const price = z.number().finite().positive().max(1_000_000);

const reportSchema = z
  .object({ productId: text(40), store: text(120), price, reason: z.enum(REASONS) })
  .strict();
const actionSchema = z
  .object({ kind: z.enum(ACTIONS), productId: text(40), storeKey: text(200), price })
  .strict();
const wordSchema = z.object({ storeKey: text(200), read: text(120), name: text(120) }).strict();
const accountSchema = z.union([
  z.object({ role: z.enum(ROLES) }).strict(),
  z.object({ blocked: z.boolean() }).strict(),
]);
const idSchema = text(40);
const usernameSchema = z.string().regex(/^[a-z0-9_]{3,20}$/);
const querySchema = z.object({
  q: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{0,20}$/)
    .default(''),
});

function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new AppError('Los datos no son válidos', 400, 'INVALID_REQUEST');
  return parsed.data;
}

export function moderationRouter(moderate: Moderate) {
  const router = Router();
  const json = express.json({ limit: '4kb' });
  const usual = rateLimit(120, 60_000);

  const handle =
    (run: (token: string | undefined, request: Request) => Promise<unknown>): RequestHandler =>
    (request, response, next) => {
      response.setHeader('Cache-Control', 'no-store');
      run(request.get('x-device-token'), request)
        .then((data) => response.json({ data: data ?? {} }))
        .catch(next);
    };

  router.post(
    '/reports',
    rateLimit(10, 60_000),
    json,
    handle(async (token, { body }) => moderate.report(token, parse(reportSchema, body))),
  );
  router.get(
    '/moderation/reports',
    usual,
    handle((token) => moderate.reports(token)),
  );
  router.get(
    '/moderation/readings',
    usual,
    handle((token) => moderate.readings(token)),
  );
  router.get(
    '/moderation/words',
    usual,
    handle((token) => moderate.words(token)),
  );
  router.post(
    '/moderation/words/drop',
    usual,
    json,
    handle(async (token, { body }) => moderate.dropWord(token, parse(wordSchema, body))),
  );
  router.get(
    '/moderation/actions',
    usual,
    handle((token) => moderate.actions(token)),
  );
  router.post(
    '/moderation/actions',
    usual,
    json,
    handle(async (token, { body }) => {
      const { kind, ...target } = parse(actionSchema, body);
      return moderate.act(token, kind, target);
    }),
  );
  router.post(
    '/moderation/actions/:id/undo',
    usual,
    handle(async (token, { params }) => moderate.undo(token, parse(idSchema, params.id))),
  );
  router.get(
    '/moderation/accounts',
    usual,
    handle(async (token, { query }) => moderate.accounts(token, parse(querySchema, query).q)),
  );
  router.patch(
    '/moderation/accounts/:username',
    usual,
    json,
    handle(async (token, { params, body }) =>
      moderate.changeAccount(
        token,
        parse(usernameSchema, params.username),
        parse(accountSchema, body),
      ),
    ),
  );
  return router;
}
