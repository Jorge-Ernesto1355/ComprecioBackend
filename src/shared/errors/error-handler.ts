import type { ErrorRequestHandler } from 'express';
import { AppError } from './app-error.js';

/** `failed` cuenta los errores del servidor, para avisar si se juntan. */
export const errorHandler =
  (failed: () => void = () => {}): ErrorRequestHandler =>
  (error, _request, response, _next) => {
    const publicError = toPublicError(error);
    if (publicError.statusCode >= 500) failed();

    if (publicError.statusCode === 500 && error instanceof Error) {
      // Sin el mensaje: puede traer datos del ticket. Solo el tipo y dónde ocurrió.
      const where = error.stack?.split('\n').filter((line) => line.startsWith('    at ')) ?? [];
      console.error(
        [`${error.name} ${(error as { code?: string }).code ?? ''}`, ...where].join('\n'),
      );
    }

    response.status(publicError.statusCode).json({ error: publicError });
  };

function toPublicError(error: unknown): { statusCode: number; code: string; message: string } {
  if (error instanceof AppError) {
    return { statusCode: error.statusCode, code: error.code, message: error.message };
  }

  // Errores de express.json().
  const type = (error as { type?: unknown } | null)?.type;
  if (type === 'entity.too.large') {
    return { statusCode: 413, code: 'PAYLOAD_TOO_LARGE', message: 'La petición es muy grande' };
  }
  if (type === 'entity.parse.failed') {
    return { statusCode: 400, code: 'INVALID_JSON', message: 'El JSON no es válido' };
  }

  return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
}
