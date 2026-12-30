import express, { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { rateLimit } from '@/shared/config/http/rate-limiter.js';
import { AppError } from '@/shared/errors/app-error.js';
import type { ManageAccount } from '../../application/useCases/ManageAccount.js';

const username = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{3,20}$/, 'El usuario lleva de 3 a 20 letras, números o guion bajo');
const password = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(128, 'La contraseña es demasiado larga');
/** Una contraseña que ya existe se compara tal cual: no se juzga su forma. */
const existing = z.string().min(1, 'Escribe tu contraseña').max(128);

const signUp = z
  .object({ username, password })
  .strict()
  .refine((body) => body.password.toLowerCase() !== body.username.toLowerCase(), {
    message: 'La contraseña no puede ser tu usuario',
  });
const signIn = z.object({ username, password: existing }).strict();
const recover = z.object({ username, code: z.string().min(1).max(60), password }).strict();
const change = z.object({ current: existing, next: password }).strict();
const remove = z.object({ password: existing }).strict();

export function accountsRouter(accounts: ManageAccount) {
  const router = Router();
  const json = express.json({ limit: '4kb' });

  /** Valida, ejecuta y responde. Nada de esto se guarda en caché. */
  const handle =
    <T extends z.ZodTypeAny>(
      schema: T,
      status: number,
      run: (token: string | undefined, body: z.infer<T>, request: Request) => Promise<unknown>,
    ): RequestHandler =>
    (request, response, next) => {
      response.setHeader('Cache-Control', 'no-store');
      const body = schema.safeParse(request.body);
      if (!body.success) {
        const message = body.error.issues[0]?.message ?? 'Los datos no son válidos';
        return next(new AppError(message, 400, 'INVALID_ACCOUNT'));
      }
      run(request.get('x-device-token'), body.data, request)
        .then((data) => response.status(status).json({ data: data ?? {} }))
        .catch(next);
    };

  // Un solo límite para todo lo que prueba contraseñas o códigos.
  const secret = rateLimit(20, 15 * 60_000);
  router.post(
    '/account',
    rateLimit(10, 60 * 60_000),
    json,
    handle(signUp, 201, (token, body) => accounts.signUp(token, body.username, body.password)),
  );
  router.post(
    '/account/session',
    secret,
    json,
    handle(signIn, 200, (token, body) => accounts.signIn(token, body.username, body.password)),
  );
  router.post(
    '/account/recover',
    secret,
    json,
    handle(recover, 200, (token, body) => accounts.recover(token, body)),
  );
  router.post(
    '/account/password',
    secret,
    json,
    handle(change, 200, (token, body) => accounts.changePassword(token, body.current, body.next)),
  );
  router.post(
    '/account/remove',
    secret,
    json,
    handle(remove, 200, (token, body) => accounts.remove(token, body.password)),
  );

  const any = z.unknown();
  const usual = rateLimit(120, 60_000);
  router.delete(
    '/account/session',
    usual,
    handle(any, 200, (token) => accounts.signOut(token)),
  );
  router.get('/account', usual, (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    accounts
      .profile(request.get('x-device-token'))
      .then((data) => response.json({ data }))
      .catch(next);
  });
  return router;
}
