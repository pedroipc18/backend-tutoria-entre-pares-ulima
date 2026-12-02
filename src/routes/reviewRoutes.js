import { Router } from 'express';
import { reviewController } from '../controllers/reviewController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { authorizeRoles } from '../middlewares/roleMiddleware.js';
import { USER_ROLES } from '../utils/validators.js';

const router = Router();

router.get('/ranking', reviewController.getTutorRanking);
router.get('/tutor/:tutorId', reviewController.getTutorReviewsAndStats);

const studentOnly = [authMiddleware, authorizeRoles(USER_ROLES.ESTUDIANTE)];

router.get('/me', ...studentOnly, reviewController.getMyReviews);
router.post('/', ...studentOnly, reviewController.createReview);
router.put('/:id', ...studentOnly, reviewController.updateReview);
router.delete('/:id', ...studentOnly, reviewController.deleteReview);

export default router;
