import { Review, Session, User } from '../models/index.js';

const REVIEW_INCLUDES = [
  {
    model: User,
    as: 'student',
    attributes: ['id', 'firstName', 'lastName', 'career', 'cycle', 'photoUrl'],
  },
  {
    model: User,
    as: 'tutor',
    attributes: ['id', 'firstName', 'lastName', 'career', 'cycle', 'photoUrl'],
  },
  {
    model: Session,
    as: 'session',
    attributes: ['id', 'code', 'date', 'startHour', 'endHour', 'closedAt', 'status'],
    required: false,
  },
];

/**
 * ReviewRepository — Única capa autorizada a consultar el modelo Review.
 */
export const reviewRepository = {
  async findById(id, options = {}) {
    return Review.findByPk(id, {
      include: REVIEW_INCLUDES,
      ...options,
    });
  },

  async findBySessionId(sessionId, options = {}) {
    return Review.findOne({
      where: { sessionId },
      ...options,
    });
  },

  async findByTutorId(tutorId, options = {}) {
    return Review.findAll({
      where: { tutorId },
      include: REVIEW_INCLUDES,
      order: [['createdAt', 'DESC']],
      ...options,
    });
  },

  async findByStudentId(studentId, extraWhere = {}, options = {}) {
    return Review.findAll({
      where: { studentId, ...extraWhere },
      include: REVIEW_INCLUDES,
      order: [['createdAt', 'DESC']],
      ...options,
    });
  },

  async findAll(where = {}, options = {}) {
    return Review.findAll({
      where,
      include: REVIEW_INCLUDES,
      order: [['createdAt', 'DESC']],
      ...options,
    });
  },

  async create(reviewData, options = {}) {
    return Review.create(reviewData, options);
  },

  async update(review, updates, options = {}) {
    return review.update(updates, options);
  },

  async delete(review, options = {}) {
    return review.destroy(options);
  },
};
