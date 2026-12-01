import { courseRepository } from '../repositories/courseRepository.js';
import { reviewRepository } from '../repositories/reviewRepository.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { tutorProfileRepository } from '../repositories/tutorProfileRepository.js';
import { AppError } from '../utils/AppError.js';
import { getCurrentWeekMondayIso } from '../utils/dateUtils.js';
import {
  computeReviewStats,
  computeWeeklySchedule,
  formatReview,
  hydrateDirectoryTutor,
  isPublishedTutor,
} from '../utils/formatters.js';
import {
  ACTIVE_BOOKING_STATUSES,
  MODALITIES,
  ULIMA_CAREERS,
  WEEK_DAYS,
  isValidIsoDate,
} from '../utils/validators.js';

/**
 * DirectoryService (HU-3 — Directorio público y búsqueda de tutores)
 */
export const directoryService = {
  async getFilterMetadata() {
    const courses = await courseRepository.findAll();
    return {
      courses,
      days: WEEK_DAYS,
      careers: ULIMA_CAREERS.filter((c) => c !== 'Dirección de Bienestar Universitario'),
      modalities: Object.values(MODALITIES),
    };
  },

  async getFeaturedTutors(limitParam = 4) {
    const limit = Math.min(20, Math.max(1, Number(limitParam) || 4));
    const [profiles, reviews, sessions] = await Promise.all([
      tutorProfileRepository.findAllWithDetails(),
      reviewRepository.findAll(),
      sessionRepository.findAllWithDetails(),
    ]);

    const published = profiles
      .filter((p) => isPublishedTutor(p, p.user))
      .map((p) => hydrateDirectoryTutor(p, reviews, sessions))
      .filter(Boolean);

    published.sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount);
    return published.slice(0, limit);
  },

  async searchTutors(filters = {}) {
    const {
      query = '',
      courseCode = '',
      career = '',
      modality = '',
      day = '',
      sortBy = 'promedio',
      page: pageParam = 1,
      pageSize: pageSizeParam = 8,
    } = filters;

    const page = Math.max(1, Number(pageParam) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(pageSizeParam) || 8));

    const [profiles, reviews, sessions] = await Promise.all([
      tutorProfileRepository.findAllWithDetails(),
      reviewRepository.findAll(),
      sessionRepository.findAllWithDetails(),
    ]);

    let list = profiles
      .filter((p) => isPublishedTutor(p, p.user))
      .map((p) => hydrateDirectoryTutor(p, reviews, sessions))
      .filter(Boolean);

 if (query.trim()) {
      const normalize = (str = '') =>
        str
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');

      const q = normalize(query.trim());
      list = list.filter(
        (t) =>
          normalize(t.fullName).includes(q) ||
          normalize(t.career).includes(q) ||
          normalize(t.bio).includes(q) ||
          t.courses.some(
            (c) =>
              normalize(c.courseCode).includes(q) || normalize(c.courseName).includes(q)
          )
      );
 }

    if (courseCode.trim()) {
      const code = courseCode.trim().toUpperCase();
      list = list.filter((t) => t.courses.some((c) => c.courseCode === code));
    }

    if (career.trim()) {
      const targetCareer = career.trim().toLowerCase();
      list = list.filter((t) => t.career.toLowerCase() === targetCareer);
    }

    if (modality.trim()) {
      const mod = modality.trim().toLowerCase();
      if (mod === MODALITIES.AMBAS) {
        list = list.filter((t) => t.modality === MODALITIES.AMBAS);
      } else {
        list = list.filter((t) => t.modality === mod || t.modality === MODALITIES.AMBAS);
      }
    }

    if (day.trim()) {
      const targetDay = day.trim().toLowerCase();
      list = list.filter((t) => t.weeklyAvailability.some((b) => b.day === targetDay));
    }

    if (sortBy === 'nombre') {
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
    } else if (sortBy === 'cursos') {
      list.sort((a, b) => b.courses.length - a.courses.length || b.averageRating - a.averageRating);
    } else if (sortBy === 'disponibilidad') {
      list.sort((a, b) => a.nextAvailableScore - b.nextAvailableScore);
    } else {
      list.sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount);
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    };
  },

  async getTutorDetail(tutorUserId, { weekStart = getCurrentWeekMondayIso(), viewer = null } = {}) {
    const cleanWeekStart = weekStart?.trim() || getCurrentWeekMondayIso();
    if (!isValidIsoDate(cleanWeekStart)) {
      throw new AppError('El parámetro weekStart debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }

    const profile = await tutorProfileRepository.findByUserId(tutorUserId);
    if (!profile || !profile.user) {
      throw new AppError('Tutor no encontrado.', 404, 'TUTOR_NOT_FOUND');
    }

    const [reviews, tutorSessions] = await Promise.all([
      reviewRepository.findByTutorId(tutorUserId),
      sessionRepository.findByTutorId(tutorUserId),
    ]);

    const visible = isPublishedTutor(profile, profile.user);
    const canPreviewUnpublished =
      viewer && (viewer.id === tutorUserId || viewer.role === 'coordinador');

    if (!visible && !canPreviewUnpublished) {
      throw new AppError(
        'Este tutor no se encuentra disponible actualmente en el directorio.',
        404,
        'TUTOR_UNAVAILABLE'
      );
    }

    const tutor = hydrateDirectoryTutor(profile, reviews, tutorSessions);
    const occupiedSessions = tutorSessions
      .filter((s) => ACTIVE_BOOKING_STATUSES.includes(s.status))
      .map((s) => ({
        id: s.id,
        date: s.date,
        startHour: s.startHour,
        endHour: s.endHour,
        status: s.status,
      }));

    const weeklySchedule = computeWeeklySchedule(tutor, occupiedSessions, cleanWeekStart);
    const ratingStats = computeReviewStats(reviews);

    return {
      tutor,
      isVisibleInDirectory: visible,
      weekStart: cleanWeekStart,
      weeklySchedule,
      occupiedSessions,
      ratingStats,
      reviews: reviews.map(formatReview),
    };
  },
};
