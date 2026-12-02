import { Router } from 'express';
import { supervisionController } from '../controllers/supervisionController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { authorizeRoles } from '../middlewares/roleMiddleware.js';
import { USER_ROLES } from '../utils/validators.js';

const router = Router();

router.use(authMiddleware, authorizeRoles(USER_ROLES.COORDINADOR));

router.get('/tutors', supervisionController.getTutorsList);
router.get('/tutors/:tutorId', supervisionController.getTutorDetail);
router.patch('/tutors/:tutorId/suspend', supervisionController.suspendTutor);
router.patch('/tutors/:tutorId/reactivate', supervisionController.reactivateTutor);

router.get('/users', supervisionController.getUsersList);
router.patch('/users/:userId/block', supervisionController.blockUser);
router.patch('/users/:userId/unblock', supervisionController.unblockUser);
router.patch('/users/:userId/toggle-block', supervisionController.toggleUserBlock);

router.get('/metrics', supervisionController.getMetrics);

export default router;
