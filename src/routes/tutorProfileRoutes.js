import { Router } from 'express';
import { tutorProfileController } from '../controllers/tutorProfileController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { authorizeRoles } from '../middlewares/roleMiddleware.js';
import { USER_ROLES } from '../utils/validators.js';

const router = Router();

// Rutas públicas (HU-2)
router.get('/courses-catalog', tutorProfileController.getCoursesCatalog);

// Rutas autenticadas del tutor (solo rol estudiante)
const studentOnly = [authMiddleware, authorizeRoles(USER_ROLES.ESTUDIANTE)];

router.get('/me', ...studentOnly, tutorProfileController.getMyProfile);
router.post('/me/activate', ...studentOnly, tutorProfileController.activateTutor);
router.post('/me/deactivate', ...studentOnly, tutorProfileController.deactivateTutor);
router.patch('/me', ...studentOnly, tutorProfileController.updateProfile);

// CRUD de cursos del tutor
router.get('/me/courses', ...studentOnly, tutorProfileController.listMyCourses);
router.post('/me/courses', ...studentOnly, tutorProfileController.addCourse);
router.put('/me/courses/:courseCode', ...studentOnly, tutorProfileController.updateCourse);
router.delete('/me/courses/:courseCode', ...studentOnly, tutorProfileController.removeCourse);

// Disponibilidad semanal recurrente
router.get('/me/availability', ...studentOnly, tutorProfileController.getWeeklyAvailability);
router.put('/me/availability', ...studentOnly, tutorProfileController.saveWeeklyAvailability);

// Excepciones por fecha
router.get('/me/exceptions', ...studentOnly, tutorProfileController.listExceptions);
router.post('/me/exceptions', ...studentOnly, tutorProfileController.addException);
router.delete('/me/exceptions/:exceptionId', ...studentOnly, tutorProfileController.removeException);

// Ficha pública de tutor por ID
router.get('/:tutorId/public', tutorProfileController.getPublicProfile);

export default router;
