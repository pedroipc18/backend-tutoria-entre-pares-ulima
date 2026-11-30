import { authService } from '../services/authService.js';

/**
 * AuthController (HU-1)
 * Maneja exclusivamente req/res y códigos HTTP. Sin consultas directas a BD.
 */
export const authController = {
  async registerStudent(req, res, next) {
    try {
      const result = await authService.registerStudent(req.body);
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async registerCoordinator(req, res, next) {
    try {
      const result = await authService.registerCoordinator(req.body);
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async verifyEmail(req, res, next) {
    try {
      const result = await authService.verifyEmail(req.body);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async resendVerification(req, res, next) {
    try {
      const result = await authService.resendVerificationCode(req.body);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async login(req, res, next) {
    try {
      const result = await authService.login(req.body);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getMe(req, res, next) {
    try {
      const user = await authService.getProfile(req.user.id);
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async updateMe(req, res, next) {
    try {
      const user = await authService.updateProfile(req.user.id, req.body);
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  },

  async changePassword(req, res, next) {
    try {
      const result = await authService.changePassword(req.user.id, req.body);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async forgotPassword(req, res, next) {
    try {
      const result = await authService.requestPasswordRecovery(req.body);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async resetPassword(req, res, next) {
    try {
      const result = await authService.resetPassword(req.body);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },
};
