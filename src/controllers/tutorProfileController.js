import { tutorProfileService } from '../services/tutorProfileService.js';

/**
 * TutorProfileController (HU-2 — Ficha y disponibilidad del tutor)
 * Solo gestiona req/res y códigos HTTP. Sin consultas directas a BD.
 */
export const tutorProfileController = {
  async getCoursesCatalog(_req, res, next) {
    try {
      const courses = await tutorProfileService.getCoursesCatalog();
      return res.status(200).json({ courses });
    } catch (err) {
      return next(err);
    }
  },

  async getMyProfile(req, res, next) {
    try {
      const data = await tutorProfileService.getMyProfile(req.user.id);
      return res.status(200).json(data);
    } catch (err) {
      return next(err);
    }
  },

  async activateTutor(req, res, next) {
    try {
      const profile = await tutorProfileService.activateTutor(req.user.id);
      return res.status(200).json({ profile, message: 'Rol de tutor activado correctamente.' });
    } catch (err) {
      return next(err);
    }
  },

  async deactivateTutor(req, res, next) {
    try {
      const profile = await tutorProfileService.deactivateTutor(req.user.id);
      return res.status(200).json({ profile, message: 'Rol de tutor desactivado correctamente.' });
    } catch (err) {
      return next(err);
    }
  },

  async updateProfile(req, res, next) {
    try {
      const profile = await tutorProfileService.updateProfile(req.user.id, req.body);
      return res.status(200).json({ profile });
    } catch (err) {
      return next(err);
    }
  },

  async listMyCourses(req, res, next) {
    try {
      const courses = await tutorProfileService.listMyCourses(req.user.id);
      return res.status(200).json({ courses });
    } catch (err) {
      return next(err);
    }
  },

  async addCourse(req, res, next) {
    try {
      const profile = await tutorProfileService.addCourse(req.user.id, req.body);
      return res.status(201).json({ profile, courses: profile.courses });
    } catch (err) {
      return next(err);
    }
  },

  async updateCourse(req, res, next) {
    try {
      const profile = await tutorProfileService.updateCourse(
        req.user.id,
        req.params.courseCode,
        req.body
      );
      return res.status(200).json({ profile, courses: profile.courses });
    } catch (err) {
      return next(err);
    }
  },

  async removeCourse(req, res, next) {
    try {
      const profile = await tutorProfileService.removeCourse(req.user.id, req.params.courseCode);
      return res.status(200).json({ profile, courses: profile.courses });
    } catch (err) {
      return next(err);
    }
  },

  async getWeeklyAvailability(req, res, next) {
    try {
      const weeklyAvailability = await tutorProfileService.getWeeklyAvailability(req.user.id);
      return res.status(200).json({ weeklyAvailability });
    } catch (err) {
      return next(err);
    }
  },

  async saveWeeklyAvailability(req, res, next) {
    try {
      const blocks = Array.isArray(req.body) ? req.body : req.body.blocks || req.body.weeklyAvailability;
      const profile = await tutorProfileService.saveWeeklyAvailability(req.user.id, blocks);
      return res.status(200).json({
        profile,
        weeklyAvailability: profile.weeklyAvailability,
      });
    } catch (err) {
      return next(err);
    }
  },

  async listExceptions(req, res, next) {
    try {
      const exceptions = await tutorProfileService.listExceptions(req.user.id);
      return res.status(200).json({ exceptions });
    } catch (err) {
      return next(err);
    }
  },

  async addException(req, res, next) {
    try {
      const result = await tutorProfileService.addException(req.user.id, req.body);
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async removeException(req, res, next) {
    try {
      const profile = await tutorProfileService.removeException(
        req.user.id,
        req.params.exceptionId
      );
      return res.status(200).json({ profile, exceptions: profile.exceptions });
    } catch (err) {
      return next(err);
    }
  },

  async getPublicProfile(req, res, next) {
    try {
      const data = await tutorProfileService.getPublicProfile(req.params.tutorId);
      return res.status(200).json(data);
    } catch (err) {
      return next(err);
    }
  },
};
