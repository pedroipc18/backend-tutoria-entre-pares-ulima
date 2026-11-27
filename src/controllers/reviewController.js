import { reviewService } from '../services/reviewService.js';

/**
 * ReviewController (HU-6 — Valoraciones y ranking de tutores)
 */
export const reviewController = {
  async createReview(req, res, next) {
    try {
      const review = await reviewService.createReview(req.user.id, req.body);
      return res.status(201).json({ review });
    } catch (err) {
      return next(err);
    }
  },

  async updateReview(req, res, next) {
    try {
      const review = await reviewService.updateReview(req.user.id, req.params.id, req.body);
      return res.status(200).json({ review });
    } catch (err) {
      return next(err);
    }
  },

  async deleteReview(req, res, next) {
    try {
      const result = await reviewService.deleteReview(req.user.id, req.params.id);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getMyReviews(req, res, next) {
    try {
      const result = await reviewService.getMyReviews(req.user.id, {
        courseCode: req.query.courseCode || '',
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getTutorReviewsAndStats(req, res, next) {
    try {
      const result = await reviewService.getTutorReviewsAndStats(req.params.tutorId);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async getTutorRanking(req, res, next) {
    try {
      const result = await reviewService.getTutorRanking({
        courseCode: req.query.courseCode || '',
        career: req.query.career || '',
        minReviews: req.query.minReviews !== undefined ? Number(req.query.minReviews) : 5,
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },
};
