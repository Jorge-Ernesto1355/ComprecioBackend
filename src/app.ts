import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { productsRouter } from './modules/products/presentation/http/products.routes.js';
import { ticketsRouter } from './modules/tickets/presentation/http/tickets.routes.js';
import type { Env } from './shared/config/env.js';
import { requestLogger } from './shared/config/http/request-logger.js';
import { trustedOriginGuard } from './shared/config/security/origin-guard.js';
import { AppError } from './shared/errors/app-error.js';
import { errorHandler } from './shared/errors/error-handler.js';

export const CORS_PREFLIGHT_MAX_AGE_SECONDS = 600;

export function createApp(env: Env, prisma: PrismaClient) {
  const app = express();
  // Fuera de local hay un balanceador delante: se confía solo en ese salto para request.ip.
  app.set('trust proxy', env.environment === 'local' ? false : 1);

  app.use(requestLogger);
  app.use(cors({ origin: env.trustedOrigins, maxAge: CORS_PREFLIGHT_MAX_AGE_SECONDS }));
  app.use(helmet());
  app.use(trustedOriginGuard(env.trustedOrigins));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/v1', productsRouter(prisma));
  app.use('/api/v1', ticketsRouter(prisma));

  app.use((_request, _response, next) => next(new AppError('No existe', 404, 'NOT_FOUND')));
  app.use(errorHandler);

  return app;
}
