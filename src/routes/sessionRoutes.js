import { Router } from 'express';
import { sessionController } from '../controllers/sessionController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { authorizeRoles } from '../middlewares/roleMiddleware.js';
import { USER_ROLES } from '../utils/validators.js';

const router = Router();

// Todas las rutas de sesiones requieren autenticación
router.use(authMiddleware);

// Rutas estáticas (antes de /:id)
router.get('/check-overlap', sessionController.checkOverlap);
router.get('/requests', authorizeRoles(USER_ROLES.ESTUDIANTE), sessionController.getTutorRequests);
router.get('/history', sessionController.getSessionHistory);
router.get(
  '/hours-summary',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.getTutorHoursSummary
);

// Listado y creación de solicitudes (HU-4)
router.get('/', sessionController.getMySessions);
router.post('/', authorizeRoles(USER_ROLES.ESTUDIANTE), sessionController.createSessionRequest);

// Detalle y acciones sobre sesión específica (HU-4)
router.get('/:id', sessionController.getSessionDetail);
router.patch('/:id/accept', authorizeRoles(USER_ROLES.ESTUDIANTE), sessionController.acceptRequest);
router.patch('/:id/reject', authorizeRoles(USER_ROLES.ESTUDIANTE), sessionController.rejectRequest);
router.patch(
  '/:id/propose',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.proposeAlternative
);
router.patch(
  '/:id/respond-proposal',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.respondToProposedSlot
);
router.patch('/:id/cancel', sessionController.cancelSession);

// Desarrollo, cierre y materiales compartidos (HU-5)
router.put(
  '/:id/closure-draft',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.saveClosureDraft
);
router.post('/:id/close', authorizeRoles(USER_ROLES.ESTUDIANTE), sessionController.closeSession);

router.get('/:id/materials', sessionController.listMaterials);
router.post(
  '/:id/materials',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.addMaterial
);
router.put(
  '/:id/materials/:materialId',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.updateMaterial
);
router.delete(
  '/:id/materials/:materialId',
  authorizeRoles(USER_ROLES.ESTUDIANTE),
  sessionController.deleteMaterial
);

export default router;
