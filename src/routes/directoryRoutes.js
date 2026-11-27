import { Router } from 'express';
import { directoryController } from '../controllers/directoryController.js';
import { optionalAuthMiddleware } from '../middlewares/authMiddleware.js';

const router = Router();

// Rutas públicas del directorio de tutores (HU-3)
router.get('/metadata', directoryController.getFilterMetadata);
router.get('/featured', directoryController.getFeaturedTutors);
router.get('/tutors', directoryController.searchTutors);
router.get('/tutors/:tutorId', optionalAuthMiddleware, directoryController.getTutorDetail);

export default router;
