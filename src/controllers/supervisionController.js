import { supervisionService } from '../services/supervisionService.js';
import { ACCOUNT_STATUS } from '../utils/validators.js';

/**
 * SupervisionController (HU-7 — Panel del Coordinador)
 */
export const supervisionController = {
  async getTutorsList(req, res, next) {
    try {
      const result = await supervisionService.getTutorsList({
        search: req.query.search || req.query.q || '',
        courseCode: req.query.courseCode || '',
        status: req.query.status || '',
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getTutorDetail(req, res, next) {
    try {
      const result = await supervisionService.getTutorDetail(req.params.tutorId);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async suspendTutor(req, res, next) {
    try {
      const profile = await supervisionService.suspendTutor(req.params.tutorId, req.body);
      return res.status(200).json({ profile, message: 'Tutor suspendido correctamente.' });
    } catch (err) {
      return next(err);
    }
  },

  async reactivateTutor(req, res, next) {
    try {
      const profile = await supervisionService.reactivateTutor(req.params.tutorId);
      return res.status(200).json({ profile, message: 'Tutor reactivado correctamente.' });
    } catch (err) {
      return next(err);
    }
  },

  async getUsersList(req, res, next) {
    try {
      const result = await supervisionService.getUsersList({
        search: req.query.search || req.query.q || '',
        role: req.query.role || '',
        status: req.query.status || '',
        page: req.query.page,
        pageSize: req.query.pageSize,
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async blockUser(req, res, next) {
    try {
      const user = await supervisionService.setUserAccountStatus(
        req.params.userId,
        ACCOUNT_STATUS.BLOQUEADO
      );
      return res.status(200).json({ user, message: 'Cuenta de usuario bloqueada.' });
    } catch (err) {
      return next(err);
    }
  },

  async unblockUser(req, res, next) {
    try {
      const user = await supervisionService.setUserAccountStatus(
        req.params.userId,
        ACCOUNT_STATUS.ACTIVO
      );
      return res.status(200).json({ user, message: 'Cuenta de usuario desbloqueada.' });
    } catch (err) {
      return next(err);
    }
  },

  async toggleUserBlock(req, res, next) {
    try {
      const user = await supervisionService.toggleUserBlock(req.params.userId);
      return res.status(200).json({
        user,
        accountStatus: user.accountStatus,
        message:
          user.accountStatus === ACCOUNT_STATUS.BLOQUEADO
            ? 'Cuenta de usuario bloqueada.'
            : 'Cuenta de usuario desbloqueada.',
      });
    } catch (err) {
      return next(err);
    }
  },

  async getMetrics(req, res, next) {
    try {
      const metrics = await supervisionService.getMetrics({
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo,
      });
      return res.status(200).json(metrics);
    } catch (err) {
      return next(err);
    }
  },
};
