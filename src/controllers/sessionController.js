import { sessionService } from '../services/sessionService.js';

/**
 * SessionController (HU-4 Agenda de sesiones + HU-5 Desarrollo y cierre)
 */
export const sessionController = {
  // --- HU-4 ---
  async checkOverlap(req, res, next) {
    try {
      const result = await sessionService.checkOverlap({
        studentId: req.query.studentId || req.user.id,
        tutorId: req.query.tutorId,
        date: req.query.date,
        startHour: req.query.startHour,
        durationMinutes: req.query.durationMinutes,
        excludeSessionId: req.query.excludeSessionId || null,
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async createSessionRequest(req, res, next) {
    try {
      const session = await sessionService.createSessionRequest(req.user.id, req.body);
      return res.status(201).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async getMySessions(req, res, next) {
    try {
      const result = await sessionService.getMySessions(req.user.id, {
        viewMode: req.query.viewMode || req.query.role || 'estudiante',
        status: req.query.status || '',
        courseCode: req.query.courseCode || '',
        dateFrom: req.query.dateFrom || '',
        dateTo: req.query.dateTo || '',
        page: req.query.page,
        pageSize: req.query.pageSize,
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getTutorRequests(req, res, next) {
    try {
      const result = await sessionService.getTutorRequests(req.user.id);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getSessionDetail(req, res, next) {
    try {
      const session = await sessionService.getSessionDetail(
        req.params.id,
        req.user.id,
        req.user.role
      );
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async acceptRequest(req, res, next) {
    try {
      const session = await sessionService.acceptRequest(req.params.id, req.user.id);
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async rejectRequest(req, res, next) {
    try {
      const session = await sessionService.rejectRequest(req.params.id, req.user.id, req.body);
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async proposeAlternative(req, res, next) {
    try {
      const session = await sessionService.proposeAlternative(
        req.params.id,
        req.user.id,
        req.body
      );
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async respondToProposedSlot(req, res, next) {
    try {
      const session = await sessionService.respondToProposedSlot(
        req.params.id,
        req.user.id,
        req.body
      );
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async cancelSession(req, res, next) {
    try {
      const session = await sessionService.cancelSession(
        req.params.id,
        req.user.id,
        req.user.role,
        req.body
      );
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  // --- HU-5 ---
  async saveClosureDraft(req, res, next) {
    try {
      const session = await sessionService.saveClosureDraft(req.params.id, req.user.id, req.body);
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async closeSession(req, res, next) {
    try {
      const session = await sessionService.closeSession(req.params.id, req.user.id, req.body);
      return res.status(200).json({ session });
    } catch (err) {
      return next(err);
    }
  },

  async listMaterials(req, res, next) {
    try {
      const materials = await sessionService.listMaterials(
        req.params.id,
        req.user.id,
        req.user.role
      );
      return res.status(200).json({ materials });
    } catch (err) {
      return next(err);
    }
  },

  async addMaterial(req, res, next) {
    try {
      const result = await sessionService.addMaterial(req.params.id, req.user.id, req.body);
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async updateMaterial(req, res, next) {
    try {
      const result = await sessionService.updateMaterial(
        req.params.id,
        req.params.materialId,
        req.user.id,
        req.body
      );
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async deleteMaterial(req, res, next) {
    try {
      const result = await sessionService.deleteMaterial(
        req.params.id,
        req.params.materialId,
        req.user.id
      );
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getSessionHistory(req, res, next) {
    try {
      const result = await sessionService.getSessionHistory(req.user.id, {
        viewMode: req.query.viewMode || req.query.role || 'estudiante',
        status: req.query.status || '',
        courseCode: req.query.courseCode || '',
        dateFrom: req.query.dateFrom || '',
        dateTo: req.query.dateTo || '',
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getTutorHoursSummary(req, res, next) {
    try {
      const summary = await sessionService.getTutorHoursSummary(req.user.id, {
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo,
      });
      return res.status(200).json(summary);
    } catch (err) {
      return next(err);
    }
  },
};
