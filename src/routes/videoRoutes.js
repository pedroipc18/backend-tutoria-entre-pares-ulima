import { Router } from 'express';
import { videoController } from '../controllers/videoController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

// Estado de la sala + servidores ICE (STUN/TURN) con credenciales temporales
router.get('/:sessionId/access', videoController.getRoomAccess);

// Presencia para el lobby (quién ya entró), sin generar credenciales
router.get('/:sessionId/presence', videoController.getPresence);

export default router;
