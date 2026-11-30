import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';

const router = Router();

// Rutas públicas de autenticación (HU-1)
router.post('/register', authController.registerStudent);
router.post('/register/student', authController.registerStudent);
router.post('/register-coordinator', authController.registerCoordinator);
router.post('/register/coordinator', authController.registerCoordinator);
router.post('/verify-email', authController.verifyEmail);
router.post('/resend-verification', authController.resendVerification);
router.post('/login', authController.login);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

// Rutas protegidas de cuenta (HU-1)
router.get('/me', authMiddleware, authController.getMe);
router.put('/me', authMiddleware, authController.updateMe);
router.patch('/me', authMiddleware, authController.updateMe);
router.put('/change-password', authMiddleware, authController.changePassword);
router.patch('/change-password', authMiddleware, authController.changePassword);

export default router;
