import { directoryService } from '../services/directoryService.js';

/**
 * DirectoryController (HU-3 — Directorio público y búsqueda de tutores)
 */
export const directoryController = {
  async getFilterMetadata(_req, res, next) {
    try {
      const data = await directoryService.getFilterMetadata();
      return res.status(200).json(data);
    } catch (err) {
      return next(err);
    }
  },

  async getFeaturedTutors(req, res, next) {
    try {
      const items = await directoryService.getFeaturedTutors(req.query.limit);
      return res.status(200).json({ items });
    } catch (err) {
      return next(err);
    }
  },

  async searchTutors(req, res, next) {
    try {
      const result = await directoryService.searchTutors({
        query: req.query.query || req.query.q || '',
        courseCode: req.query.courseCode || req.query.course || '',
        career: req.query.career || '',
        modality: req.query.modality || '',
        day: req.query.day || '',
        sortBy: req.query.sortBy || 'promedio',
        page: req.query.page,
        pageSize: req.query.pageSize,
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getTutorDetail(req, res, next) {
    try {
      const data = await directoryService.getTutorDetail(req.params.tutorId, {
        weekStart: req.query.weekStart,
        viewer: req.user || null,
      });
      return res.status(200).json(data);
    } catch (err) {
      return next(err);
    }
  },
};
