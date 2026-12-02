import { Router } from 'express';
import { tutorProfileController } from '../controllers/tutorProfileController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { authorizeRoles } from '../middlewares/roleMiddleware.js';
import { USER_ROLES } from '../utils/validators.js';

const router = Router();

router.get('/courses-catalog', tutorProfileController.getCoursesCatalog);

const studentOnly = [authMiddleware, authorizeRoles(USER_ROLES.ESTUDIANTE)];

router.get('/me', ...studentOnly, tutorProfileController.getMyProfile);
router.post('/me/activate', ...studentOnly, tutorProfileController.activateTutor);
router.post('/me/deactivate', ...studentOnly, tutorProfileController.deactivateTutor);
router.patch('/me', ...studentOnly, tutorProfileController.updateProfile);

router.get('/me/courses', ...studentOnly, tutorProfileController.listMyCourses);
router.post('/me/courses', ...studentOnly, tutorProfileController.addCourse);
router.put('/me/courses/:courseCode', ...studentOnly, tutorProfileController.updateCourse);
router.delete('/me/courses/:courseCode', ...studentOnly, tutorProfileController.removeCourse);

router.get('/me/availability', ...studentOnly, tutorProfileController.getWeeklyAvailability);
router.put('/me/availability', ...studentOnly, tutorProfileController.saveWeeklyAvailability);

router.get('/me/exceptions', ...studentOnly, tutorProfileController.listExceptions);
router.post('/me/exceptions', ...studentOnly, tutorProfileController.addException);
router.delete('/me/exceptions/:exceptionId', ...studentOnly, tutorProfileController.removeException);

router.get('/:tutorId/public', tutorProfileController.getPublicProfile);

export default router;
