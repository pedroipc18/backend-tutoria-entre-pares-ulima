import { Router } from 'express';
import { testDatabaseConnection } from '../config/prisma.js';
import { getActiveEmailProvider } from '../utils/emailSender.js';
import authRoutes from './authRoutes.js';
import tutorProfileRoutes from './tutorProfileRoutes.js';
import directoryRoutes from './directoryRoutes.js';
import sessionRoutes from './sessionRoutes.js';
import reviewRoutes from './reviewRoutes.js';
import supervisionRoutes from './supervisionRoutes.js';

const router = Router();

// Verificación de salud del API y conexión a PostgreSQL
router.get('/health', async (_req, res) => {
  const startedAt = Date.now();
  try {
    await testDatabaseConnection();
    return res.status(200).json({
      status: 'ok',
      service: 'tutorias-entre-pares-ulima-api',
      database: 'connected',
      emailDelivery: getActiveEmailProvider(),
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    // El detalle técnico solo se registra en los logs del servidor, no se expone al público
    console.error('[Health] Error de conexión a la base de datos:', err.message);
    return res.status(503).json({
      status: 'degraded',
      service: 'tutorias-entre-pares-ulima-api',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// HU-1: Cuenta y acceso
router.use('/auth', authRoutes);

// HU-2: Ficha y disponibilidad del tutor
router.use('/tutors', tutorProfileRoutes);

// HU-3: Directorio de tutores
router.use('/directory', directoryRoutes);

// HU-4 y HU-5: Agenda, desarrollo, cierre, materiales e historial de sesiones
router.use('/sessions', sessionRoutes);

// HU-6: Valoraciones y ranking
router.use('/reviews', reviewRoutes);

// HU-7: Supervisión y métricas (solo Coordinador)
router.use('/supervision', supervisionRoutes);

export default router;
