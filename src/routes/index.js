import { Router } from 'express';
import { testDatabaseConnection } from '../config/prisma.js';
import { getActiveEmailProvider } from '../utils/emailSender.js';
import authRoutes from './authRoutes.js';
import tutorProfileRoutes from './tutorProfileRoutes.js';
import directoryRoutes from './directoryRoutes.js';
import sessionRoutes from './sessionRoutes.js';
import reviewRoutes from './reviewRoutes.js';
import supervisionRoutes from './supervisionRoutes.js';
import videoRoutes from './videoRoutes.js';

const router = Router();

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
    console.error('[Health] Error de conexión a la base de datos:', err.message);
    return res.status(503).json({
      status: 'degraded',
      service: 'tutorias-entre-pares-ulima-api',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

router.use('/auth', authRoutes);

router.use('/tutors', tutorProfileRoutes);

router.use('/directory', directoryRoutes);

router.use('/sessions', sessionRoutes);

router.use('/reviews', reviewRoutes);

router.use('/supervision', supervisionRoutes);

router.use('/video', videoRoutes);

export default router;
