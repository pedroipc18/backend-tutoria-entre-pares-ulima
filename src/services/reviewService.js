import crypto from 'crypto';
import { courseRepository } from '../repositories/courseRepository.js';
import { reviewRepository } from '../repositories/reviewRepository.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { tutorProfileRepository } from '../repositories/tutorProfileRepository.js';
import { AppError } from '../utils/AppError.js';
import { daysSince } from '../utils/dateUtils.js';
import { computeReviewStats, formatReview } from '../utils/formatters.js';
import {
  ACCOUNT_STATUS,
  SESSION_STATUS,
  TUTOR_STATUS,
  isValidRating,
} from '../utils/validators.js';

const REVIEW_EDIT_WINDOW_DAYS = 7;

function buildId(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

function extractAndValidateReviewInput(payload) {
  const overallRating = Number(payload.overallRating);
  const clarity = Number(payload.aspects?.clarity ?? payload.clarity ?? overallRating);
  const punctuality = Number(payload.aspects?.punctuality ?? payload.punctuality ?? overallRating);
  const mastery = Number(payload.aspects?.mastery ?? payload.mastery ?? overallRating);
  const comment = String(payload.comment || '').trim();

  if (!isValidRating(overallRating)) {
    throw new AppError(
      'La calificación general debe ser un número entero entre 1 y 5.',
      400,
      'INVALID_RATING'
    );
  }
  if (!isValidRating(clarity) || !isValidRating(punctuality) || !isValidRating(mastery)) {
    throw new AppError(
      'Las calificaciones por criterio (claridad, puntualidad, dominio) deben estar entre 1 y 5.',
      400,
      'INVALID_ASPECT_RATING'
    );
  }
  if (comment.length < 10) {
    throw new AppError(
      'Escribe un comentario sobre la sesión de al menos 10 caracteres.',
      400,
      'COMMENT_TOO_SHORT'
    );
  }

  return { overallRating, clarity, punctuality, mastery, comment };
}

/**
 * ReviewService (HU-6 — Valoraciones y ranking de tutores)
 */
export const reviewService = {
  async createReview(studentId, payload) {
    const { sessionId } = payload;
    if (!sessionId) {
      throw new AppError('Debes indicar el sessionId de la sesión a calificar.', 400, 'VALIDATION_ERROR');
    }

    const validated = extractAndValidateReviewInput(payload);

    const session = await sessionRepository.findPlainById(sessionId);
    if (!session) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (session.studentId !== studentId) {
      throw new AppError(
        'Solo el estudiante que asistió a la sesión puede calificarla.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (session.status !== SESSION_STATUS.REALIZADA) {
      throw new AppError(
        'Solo puedes calificar sesiones cerradas en estado "realizada".',
        400,
        'SESSION_NOT_COMPLETED'
      );
    }

    const existing = await reviewRepository.findBySessionId(sessionId);
    if (existing) {
      throw new AppError(
        'Esta sesión ya cuenta con una calificación registrada (máximo 1 por sesión).',
        409,
        'REVIEW_ALREADY_EXISTS'
      );
    }

    const created = await reviewRepository.create({
      id: buildId('rev'),
      sessionId: session.id,
      tutorId: session.tutorId,
      studentId,
      courseCode: session.courseCode,
      courseName: session.courseName,
      overallRating: validated.overallRating,
      clarity: validated.clarity,
      punctuality: validated.punctuality,
      mastery: validated.mastery,
      comment: validated.comment,
    });

    const hydrated = await reviewRepository.findById(created.id);
    return formatReview(hydrated);
  },

  async updateReview(studentId, reviewId, payload) {
    const validated = extractAndValidateReviewInput(payload);

    const review = await reviewRepository.findById(reviewId);
    if (!review) {
      throw new AppError('Calificación no encontrada.', 404, 'REVIEW_NOT_FOUND');
    }
    if (review.studentId !== studentId) {
      throw new AppError(
        'No tienes permisos para editar esta calificación.',
        403,
        'FORBIDDEN_ACTION'
      );
    }

    const referenceDate = review.session?.closedAt || review.createdAt;
    if (referenceDate && daysSince(referenceDate) > REVIEW_EDIT_WINDOW_DAYS) {
      throw new AppError(
        `El plazo de ${REVIEW_EDIT_WINDOW_DAYS} días para editar esta calificación ha vencido.`,
        400,
        'REVIEW_EDIT_WINDOW_EXCEEDED'
      );
    }

    await reviewRepository.update(review, {
      overallRating: validated.overallRating,
      clarity: validated.clarity,
      punctuality: validated.punctuality,
      mastery: validated.mastery,
      comment: validated.comment,
    });

    const hydrated = await reviewRepository.findById(reviewId);
    return formatReview(hydrated);
  },

  async deleteReview(studentId, reviewId) {
    const review = await reviewRepository.findById(reviewId);
    if (!review) {
      throw new AppError('Calificación no encontrada.', 404, 'REVIEW_NOT_FOUND');
    }
    if (review.studentId !== studentId) {
      throw new AppError(
        'No tienes permisos para eliminar esta calificación.',
        403,
        'FORBIDDEN_ACTION'
      );
    }

    const referenceDate = review.session?.closedAt || review.createdAt;
    if (referenceDate && daysSince(referenceDate) > REVIEW_EDIT_WINDOW_DAYS) {
      throw new AppError(
        `El plazo de ${REVIEW_EDIT_WINDOW_DAYS} días para eliminar esta calificación ha vencido.`,
        400,
        'REVIEW_DELETE_WINDOW_EXCEEDED'
      );
    }

    await reviewRepository.delete(review);
    return { deletedId: reviewId, message: 'Calificación eliminada correctamente.' };
  },

  async getMyReviews(studentId, { courseCode = '' } = {}) {
    const extraWhere = {};
    if (courseCode.trim()) {
      extraWhere.courseCode = courseCode.trim().toUpperCase();
    }

    const reviews = await reviewRepository.findByStudentId(studentId, extraWhere);
    const items = reviews.map(formatReview);
    return { items, total: items.length };
  },

  async getTutorReviewsAndStats(tutorId) {
    const profile = await tutorProfileRepository.findByUserId(tutorId);
    if (!profile) {
      throw new AppError('Tutor no encontrado.', 404, 'TUTOR_NOT_FOUND');
    }

    const reviews = await reviewRepository.findByTutorId(tutorId);
    const stats = computeReviewStats(reviews);

    return {
      tutorId,
      stats,
      reviews: reviews.map(formatReview),
    };
  },

  async getTutorRanking({ courseCode = '', career = '', minReviews = 5 } = {}) {
    const minRev = Math.max(0, Number(minReviews ?? 5));
    const [profiles, allReviews, allSessions, catalogCourses] = await Promise.all([
      tutorProfileRepository.findAllWithDetails(),
      reviewRepository.findAll(),
      sessionRepository.findAllWithDetails({ status: SESSION_STATUS.REALIZADA }),
      courseRepository.findAll(),
    ]);

    const published = profiles.filter(
      (p) =>
        p.user &&
        p.user.accountStatus === ACCOUNT_STATUS.ACTIVO &&
        p.isActive &&
        p.status !== TUTOR_STATUS.SUSPENDIDO
    );

    const normalizedCourse = courseCode.trim().toUpperCase();
    const normalizedCareer = career.trim().toLowerCase();

    let ranked = published
      .map((p) => {
        const u = p.user;
        const tutorReviews = allReviews.filter((r) => r.tutorId === p.userId);
        const stats = computeReviewStats(tutorReviews);
        const completedCount = allSessions.filter((s) => s.tutorId === p.userId).length;

        return {
          userId: p.userId,
          fullName: `${u.firstName} ${u.lastName}`,
          firstName: u.firstName,
          lastName: u.lastName,
          photoUrl: u.photoUrl || '',
          career: u.career,
          cycle: u.cycle,
          modality: p.modality,
          courses: (p.courses || []).map((c) => ({
            courseCode: c.courseCode,
            courseName: c.courseName,
            level: c.level,
            experience: c.experience || '',
          })),
          reviewCount: stats.totalReviews,
          completedSessions: Math.max(completedCount, tutorReviews.length),
          averageRating: stats.averageRating,
          aspectsAverage: stats.aspectsAverage,
        };
      })
      .filter((t) => t.reviewCount >= minRev);

    if (normalizedCourse) {
      ranked = ranked.filter((t) => t.courses.some((c) => c.courseCode === normalizedCourse));
    }
    if (normalizedCareer) {
      ranked = ranked.filter((t) => t.career.toLowerCase() === normalizedCareer);
    }

    ranked.sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount);

    return {
      items: ranked,
      total: ranked.length,
      courses: catalogCourses.map((c) => c.toJSON()),
    };
  },
};
