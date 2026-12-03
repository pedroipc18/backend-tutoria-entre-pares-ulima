import { videoService } from '../services/videoService.js';

export const videoController = {
  async getPresence(req, res, next) {
    try {
      const result = await videoService.getPresence(req.params.sessionId, req.user.id);
      res.set('Cache-Control', 'no-store');
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getRoomAccess(req, res, next) {
    try {
      const result = await videoService.getRoomAccess(req.params.sessionId, req.user.id);
      // La respuesta incluye credenciales TURN temporales: no debe quedar en ninguna caché
      res.set('Cache-Control', 'no-store');
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },
};
