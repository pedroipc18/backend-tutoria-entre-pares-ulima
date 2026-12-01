import { env } from '../config/env.js';

/**
 * errorHandler — Middleware global de errores de Express.
 * Traduce AppError, errores de Prisma y errores JWT a respuestas HTTP consistentes en español.
 */
export function errorHandler(err, _req, res, _next) {
  // JSON mal formado en el cuerpo de la petición (error de express.json)
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'El cuerpo de la petición no es un JSON válido.',
      },
    });
  }

  if (err.isOperational) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  // Errores conocidos de Prisma (PrismaClientKnownRequestError)
  if (err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target)
      ? err.meta.target.join(', ')
      : err.meta?.target || 'campo único';
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: `Ya existe un registro con el mismo valor en: ${target}.`,
      },
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'El recurso solicitado no fue encontrado.',
      },
    });
  }

  if (err.code === 'P2003') {
    return res.status(400).json({
      error: {
        code: 'INVALID_REFERENCE',
        message: 'Referencia inválida a un recurso relacionado.',
      },
    });
  }

  if (err.name === 'PrismaClientValidationError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no cumplen las validaciones requeridas.',
      },
    });
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: {
        code: 'INVALID_TOKEN',
        message: 'Token inválido o expirado.',
      },
    });
  }

  console.error('[Error no controlado]:', err);

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno en el servidor.',
      ...(env.nodeEnv === 'development' ? { debug: err.message } : {}),
    },
  });
}
