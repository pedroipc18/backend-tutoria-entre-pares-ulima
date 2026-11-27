import { env } from '../config/env.js';

/**
 * errorHandler — Middleware global de errores de Express.
 * Traduce AppError, errores de Sequelize y errores JWT a respuestas HTTP consistentes en español.
 */
export function errorHandler(err, _req, res, _next) {
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  if (err.name === 'SequelizeValidationError') {
    const details = err.errors?.map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no cumplen las validaciones requeridas.',
        details,
      },
    });
  }

  if (err.name === 'SequelizeUniqueConstraintError') {
    const fields = err.errors?.map((e) => e.path).join(', ');
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: `Ya existe un registro con el mismo valor en: ${fields || 'campo único'}.`,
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
