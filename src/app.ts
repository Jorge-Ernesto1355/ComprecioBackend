import type { PrismaClient } from '@prisma/client';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { ManageAccount } from './modules/accounts/application/useCases/ManageAccount.js';
import { PrismaAccountRepository } from './modules/accounts/infrastructure/PrismaAccountRepository.js';
import { ScryptHasher } from './modules/accounts/infrastructure/ScryptHasher.js';
import { accountsRouter } from './modules/accounts/presentation/http/accounts.routes.js';
import { Moderate } from './modules/moderation/application/useCases/Moderate.js';
import { PrismaModerationRepository } from './modules/moderation/infrastructure/persistence/PrismaModerationRepository.js';
import { moderationRouter } from './modules/moderation/presentation/http/moderation.routes.js';
import { productsRouter } from './modules/products/presentation/http/products.routes.js';
import { ticketsRouter } from './modules/tickets/presentation/http/tickets.routes.js';
import type { Env } from './shared/config/env.js';
import { rateLimit } from './shared/config/http/rate-limiter.js';
import { requestLogger } from './shared/config/http/request-logger.js';
import { trustedOriginGuard } from './shared/config/security/origin-guard.js';
import { errorAlarm, notifier } from './shared/errors/alert.js';
import { AppError } from './shared/errors/app-error.js';
import { errorHandler } from './shared/errors/error-handler.js';

export const CORS_PREFLIGHT_MAX_AGE_SECONDS = 600;

export function createApp(env: Env, prisma: PrismaClient) {
  const app = express();
  // Fuera de local hay un balanceador delante: se confía solo en ese salto para request.ip.
  app.set('trust proxy', env.environment === 'local' ? false : 1);

  app.use(requestLogger);
  app.use(compression());
  // Nada se guarda en cachés compartidas, salvo las rutas públicas que digan lo contrario.
  app.use('/api/v1', (_request, response, next) => {
    response.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  app.use(cors({ origin: env.trustedOrigins, maxAge: CORS_PREFLIGHT_MAX_AGE_SECONDS }));
  app.use(helmet());
  app.use(trustedOriginGuard(env.trustedOrigins));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  // Aparte: un balanceador no debe reiniciar la API porque la base tardó.
  app.get('/health/db', rateLimit(30, 60_000), (_req, res, next) => {
    prisma.$queryRaw`SELECT 1`
      .then(() => res.json({ status: 'ok' }))
      .catch(() => next(new AppError('La base no responde', 503, 'DATABASE_DOWN')));
  });
  app.use('/api/v1', productsRouter(prisma));
  app.use('/api/v1', ticketsRouter(prisma));
  const accounts = new ManageAccount(new PrismaAccountRepository(prisma), new ScryptHasher());
  app.use('/api/v1', accountsRouter(accounts));
  app.use(
    '/api/v1',
    moderationRouter(new Moderate(new PrismaModerationRepository(prisma), accounts)),
  );

  app.use((_request, _response, next) => next(new AppError('No existe', 404, 'NOT_FOUND')));
  app.use(errorHandler(errorAlarm(notifier(env.alertUrl))));

  return app;
}
