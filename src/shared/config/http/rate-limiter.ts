import type { RequestHandler } from 'express';

type Bucket = { count: number; resetAt: number };

/** Límite de peticiones en memoria por IP (ventana fija), con un máximo de IPs recordadas. */
export function rateLimit(limit: number, windowMs: number, maxKeys = 10_000): RequestHandler {
  // shortcut: vive en un solo proceso; con varias instancias hará falta un almacén compartido.
  const buckets = new Map<string, Bucket>();
  return (request, response, next) => {
    const now = Date.now();
    const key = request.ip ?? 'unknown';
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.delete(key);
      // El Map conserva el orden de entrada: el primero es el más viejo.
      if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value!);
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count <= limit) return next();
    response.setHeader('Retry-After', Math.ceil((bucket.resetAt - now) / 1000));
    response.status(429).json({
      error: {
        statusCode: 429,
        code: 'RATE_LIMITED',
        message: 'Demasiadas solicitudes. Intenta de nuevo en un momento.',
      },
    });
  };
}
