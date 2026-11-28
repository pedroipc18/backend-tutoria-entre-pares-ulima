import { prisma } from '../config/prisma.js';

function getClient(options = {}) {
  return options.tx || options.transaction || prisma;
}

const REVIEW_INCLUDE = {
  student: {
    select: { id: true, firstName: true, lastName: true, career: true, cycle: true, photoUrl: true },
  },
  tutor: {
    select: { id: true, firstName: true, lastName: true, career: true, cycle: true, photoUrl: true },
  },
  session: {
    select: { id: true, code: true, date: true, startHour: true, endHour: true, closedAt: true, status: true },
  },
};

/**
 * ReviewRepository — Única capa autorizada a consultar el modelo Review vía Prisma.
 */
export const reviewRepository = {
  async findById(id, options = {}) {
    const db = getClient(options);
    return db.review.findUnique({
      where: { id },
      include: REVIEW_INCLUDE,
    });
  },

  async findBySessionId(sessionId, options = {}) {
    const db = getClient(options);
    return db.review.findUnique({
      where: { sessionId },
    });
  },

  async findByTutorId(tutorId, options = {}) {
    const db = getClient(options);
    return db.review.findMany({
      where: { tutorId },
      include: REVIEW_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  },

  async findByStudentId(studentId, extraWhere = {}, options = {}) {
    const db = getClient(options);
    return db.review.findMany({
      where: { studentId, ...extraWhere },
      include: REVIEW_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  },

  async findAll(where = {}, options = {}) {
    const db = getClient(options);
    return db.review.findMany({
      where,
      include: REVIEW_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  },

  async create(reviewData, options = {}) {
    const db = getClient(options);
    return db.review.create({
      data: {
        ...reviewData,
        sessionRecordId: reviewData.sessionRecordId ?? reviewData.sessionId,
      },
    });
  },

  async update(review, updates, options = {}) {
    const db = getClient(options);
    return db.review.update({
      where: { id: review.id },
      data: updates,
    });
  },

  async delete(review, options = {}) {
    const db = getClient(options);
    return db.review.delete({
      where: { id: review.id },
    });
  },
};
