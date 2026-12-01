import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { AppError } from './utils/AppError.js';

export function createApp() {
  const app = express();

  app.use(helmet());

  const normalizeOrigin = (value) => {
    const trimmed = value.trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === '*') return trimmed;
    try {
      return new URL(trimmed).origin;
    } catch {
      return trimmed;
    }
  };

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        const normalizedReqOrigin = normalizeOrigin(origin);
        if (allowedOrigins.includes(normalizedReqOrigin)) {
          return callback(null, true);
        }
        return callback(new AppError('Origen no permitido por CORS.', 403, 'CORS_FORBIDDEN'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Ruta raíz: mensaje de bienvenida en lugar de un 404
  app.get('/', (_req, res) => {
    res.status(200).json({
      service: 'API Tutorías entre Pares · Universidad de Lima',
      status: 'ok',
      health: '/api/health',
    });
  });

  app.use('/api', apiRoutes);

  // Ruta no encontrada (404)
  app.use((req, _res, next) => {
    next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
  });

  // Manejo centralizado de errores
  app.use(errorHandler);

  return app;
}
