import type { RequestHandler } from 'express';

/** Nunca registra encabezados, cuerpos ni la consulta: ahí van el token y los tickets. */
export const requestLogger: RequestHandler = (request, response, next) => {
  const startedAt = Date.now();
  const path = request.path;
  response.once('finish', () => {
    console.log(
      JSON.stringify({
        type: 'http',
        method: request.method,
        path,
        statusCode: response.statusCode,
        durationMs: Date.now() - startedAt,
      }),
    );
  });
  next();
};
