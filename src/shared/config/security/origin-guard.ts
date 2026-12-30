import type { RequestHandler } from 'express';

const stateChangingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Rejects browser state-changing requests from origins outside the configured allow-list. */
export function trustedOriginGuard(trustedOrigins: string[]): RequestHandler {
  return (request, response, next) => {
    const origin = request.get('origin');
    if (!origin || !stateChangingMethods.has(request.method)) return next();

    const normalizedOrigin = origin.trim().replace(/\/$/, '');
    if (trustedOrigins.includes(normalizedOrigin)) return next();

    response.status(403).json({
      error: { statusCode: 403, code: 'ORIGIN_NOT_ALLOWED', message: 'Origen no permitido' },
    });
  };
}
