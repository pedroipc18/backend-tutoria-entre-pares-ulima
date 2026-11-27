import crypto from 'crypto';
import { sequelize } from '../models/index.js';
import { courseRepository } from '../repositories/courseRepository.js';
import { reviewRepository } from '../repositories/reviewRepository.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { tutorProfileRepository } from '../repositories/tutorProfileRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { AppError } from '../utils/AppError.js';
import { isHourWithinException } from '../utils/dateUtils.js';
import {
  computeReviewStats,
  formatReview,
  formatSession,
  formatTutorProfile,
  isPublishedTutor,
  sanitizeUser,
} from '../utils/formatters.js';
import {
  ACTIVE_BOOKING_STATUSES,
  MODALITIES,
  SESSION_STATUS,
  TUTOR_STATUS,
  ULIMA_CAMPUSES,
  USER_ROLES,
  WEEK_DAY_KEYS,
  isValidExceptionRange,
  isValidHour,
  isValidIsoDate,
} from '../utils/validators.js';

function buildId(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

async function requireTutorProfile(userId, options = {}) {
  const profile = await tutorProfileRepository.findByUserId(userId, options);
  if (!profile) {
    throw new AppError(
      'Primero debes activar tu perfil de tutor para realizar esta acción.',
      404,
      'TUTOR_PROFILE_NOT_FOUND'
    );
  }
  return profile;
}

/**
 * TutorProfileService (HU-2 — Ficha y disponibilidad del tutor)
 */
export const tutorProfileService = {
  async getCoursesCatalog() {
    const courses = await courseRepository.findAll();
    return courses.map((c) => c.toJSON());
  },

  async getMyProfile(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }

    const [profile, mySessions, myReviews] = await Promise.all([
      tutorProfileRepository.findByUserId(userId),
      sessionRepository.findByTutorId(userId),
      reviewRepository.findByTutorId(userId),
    ]);

    const ratingStats = computeReviewStats(myReviews);
    const pendingRequestsCount = mySessions.filter(
      (s) => s.status === SESSION_STATUS.PENDIENTE
    ).length;

    const scheduledSessions = mySessions
      .filter((s) => ACTIVE_BOOKING_STATUSES.includes(s.status))
      .map((s) => formatSession(s, myReviews));

    const formattedProfile = formatTutorProfile(profile);

    return {
      user: sanitizeUser(user),
      profile: formattedProfile,
      stats: {
        coursesCount: formattedProfile?.courses?.length || 0,
        weeklyHours: formattedProfile?.weeklyAvailability?.length || 0,
        averageRating: ratingStats.averageRating,
        reviewCount: ratingStats.totalReviews,
        pendingRequestsCount,
      },
      scheduledSessions,
    };
  },

  async activateTutor(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }
    if (user.role !== USER_ROLES.ESTUDIANTE) {
      throw new AppError(
        'Solo las cuentas de estudiante pueden activar el rol de tutor.',
        403,
        'FORBIDDEN_ROLE'
      );
    }

    await sequelize.transaction(async (transaction) => {
      if (!user.isTutor) {
        await userRepository.updateById(userId, { isTutor: true }, { transaction });
      }

      const existing = await tutorProfileRepository.findByUserId(userId, { transaction });
      if (!existing) {
        await tutorProfileRepository.create(
          {
            id: buildId('tut'),
            userId,
            bio: '',
            modality: MODALITIES.REMOTA,
            campus: ULIMA_CAMPUSES[4],
            isActive: true,
            status: TUTOR_STATUS.ACTIVO,
            publishedAt: new Date().toISOString().slice(0, 10),
          },
          { transaction }
        );
      } else {
        await tutorProfileRepository.update(
          existing,
          {
            isActive: true,
            publishedAt: existing.publishedAt || new Date().toISOString().slice(0, 10),
          },
          { transaction }
        );
      }
    });

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  async deactivateTutor(userId) {
    const profile = await requireTutorProfile(userId);
    await tutorProfileRepository.update(profile, { isActive: false });
    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  async updateProfile(userId, { bio, modality, campus }) {
    const profile = await requireTutorProfile(userId);

    const nextModality = modality !== undefined ? String(modality).trim() : profile.modality;
    if (!Object.values(MODALITIES).includes(nextModality)) {
      throw new AppError(
        'La modalidad debe ser presencial, remota o ambas.',
        400,
        'INVALID_MODALITY'
      );
    }

    const nextBio = bio !== undefined ? String(bio).trim() : profile.bio;
    let nextCampus;
    if (nextModality === MODALITIES.REMOTA) {
      nextCampus = 'Solo atención remota';
    } else {
      nextCampus = campus !== undefined ? String(campus).trim() : profile.campus;
      if (!nextCampus || nextCampus === 'Solo atención remota') {
        throw new AppError(
          'Debes indicar una sede o punto de encuentro para modalidad presencial o ambas.',
          400,
          'CAMPUS_REQUIRED'
        );
      }
    }

    await tutorProfileRepository.update(profile, {
      bio: nextBio,
      modality: nextModality,
      campus: nextCampus,
    });

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  // --- Cursos del tutor ---
  async listMyCourses(userId) {
    const profile = await requireTutorProfile(userId);
    const courses = await tutorProfileRepository.findCoursesByProfileId(profile.id);
    return courses.map((c) => c.toJSON());
  },

  async addCourse(userId, { courseCode, level, experience = '' }) {
    const profile = await requireTutorProfile(userId);
    const normalizedCode = courseCode?.trim().toUpperCase();
    const normalizedLevel = level?.trim();

    if (!normalizedCode) {
      throw new AppError('El código del curso es obligatorio.', 400, 'VALIDATION_ERROR');
    }
    if (!normalizedLevel) {
      throw new AppError('El nivel de dominio del curso es obligatorio.', 400, 'VALIDATION_ERROR');
    }

    const catalogCourse = await courseRepository.findByCode(normalizedCode);
    if (!catalogCourse) {
      throw new AppError('Selecciona un curso válido del catálogo ULima.', 404, 'COURSE_NOT_FOUND');
    }

    const duplicate = await tutorProfileRepository.findTutorCourse(profile.id, catalogCourse.code);
    if (duplicate) {
      throw new AppError(
        `Ya declaraste el curso ${catalogCourse.code} en tu ficha de tutor.`,
        409,
        'COURSE_ALREADY_ADDED'
      );
    }

    await tutorProfileRepository.createTutorCourse({
      id: buildId('tc'),
      tutorProfileId: profile.id,
      courseCode: catalogCourse.code,
      courseName: catalogCourse.name,
      level: normalizedLevel,
      experience: String(experience || '').trim(),
    });

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  async updateCourse(userId, courseCodeParam, { level, experience }) {
    const profile = await requireTutorProfile(userId);
    const normalizedCode = courseCodeParam?.trim().toUpperCase();
    const tutorCourse = await tutorProfileRepository.findTutorCourse(profile.id, normalizedCode);

    if (!tutorCourse) {
      throw new AppError('Curso no encontrado en tu ficha de tutor.', 404, 'TUTOR_COURSE_NOT_FOUND');
    }

    const nextLevel = level !== undefined ? String(level).trim() : tutorCourse.level;
    if (!nextLevel) {
      throw new AppError('El nivel de dominio del curso no puede quedar vacío.', 400, 'VALIDATION_ERROR');
    }

    await tutorProfileRepository.updateTutorCourse(tutorCourse, {
      level: nextLevel,
      experience:
        experience !== undefined ? String(experience).trim() : tutorCourse.experience,
    });

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  async removeCourse(userId, courseCodeParam) {
    const profile = await requireTutorProfile(userId);
    const normalizedCode = courseCodeParam?.trim().toUpperCase();
    const deleted = await tutorProfileRepository.deleteTutorCourse(profile.id, normalizedCode);
    if (!deleted) {
      throw new AppError('Curso no encontrado en tu ficha de tutor.', 404, 'TUTOR_COURSE_NOT_FOUND');
    }

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  // --- Disponibilidad semanal recurrente ---
  async getWeeklyAvailability(userId) {
    const profile = await requireTutorProfile(userId);
    const blocks = await tutorProfileRepository.findAvailabilityByProfileId(profile.id);
    return blocks.map((b) => ({ id: b.id, day: b.day, hour: b.hour }));
  },

  async saveWeeklyAvailability(userId, blocks) {
    const profile = await requireTutorProfile(userId);

    if (!Array.isArray(blocks)) {
      throw new AppError(
        'Debes enviar un arreglo de bloques de disponibilidad semanal.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const seen = new Set();
    const normalizedBlocks = [];

    for (const block of blocks) {
      const day = block?.day?.trim().toLowerCase();
      const hour = block?.hour?.trim();

      if (!WEEK_DAY_KEYS.includes(day)) {
        throw new AppError(
          `Día de semana inválido: "${block?.day}". Usa: ${WEEK_DAY_KEYS.join(', ')}.`,
          400,
          'INVALID_WEEKDAY'
        );
      }
      if (!isValidHour(hour)) {
        throw new AppError(
          `Formato de hora inválido: "${block?.hour}". Usa HH:MM (ej. 14:00).`,
          400,
          'INVALID_HOUR'
        );
      }

      const key = `${day}|${hour}`;
      if (!seen.has(key)) {
        seen.add(key);
        normalizedBlocks.push({
          id: buildId('blk'),
          tutorProfileId: profile.id,
          day,
          hour,
        });
      }
    }

    await sequelize.transaction(async (transaction) => {
      await tutorProfileRepository.replaceWeeklyAvailability(profile.id, normalizedBlocks, {
        transaction,
      });
    });

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  // --- Excepciones por fecha ---
  async listExceptions(userId) {
    const profile = await requireTutorProfile(userId);
    const exceptions = await tutorProfileRepository.findExceptionsByProfileId(profile.id);
    return exceptions.map((ex) => ({
      id: ex.id,
      date: ex.date,
      range: ex.range,
      reason: ex.reason || '',
    }));
  },

  async addException(userId, { date, range = 'todo_el_dia', reason = '' }) {
    const profile = await requireTutorProfile(userId);
    const cleanDate = date?.trim();
    const cleanRange = range?.trim() || 'todo_el_dia';
    const cleanReason = String(reason || '').trim();

    if (!cleanDate || !isValidIsoDate(cleanDate)) {
      throw new AppError('Ingresa una fecha válida en formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }
    if (!isValidExceptionRange(cleanRange)) {
      throw new AppError(
        'Rango inválido. Usa "todo_el_dia" o un rango "HH:MM-HH:MM" válido.',
        400,
        'INVALID_EXCEPTION_RANGE'
      );
    }

    const duplicate = await tutorProfileRepository.findDuplicateException(
      profile.id,
      cleanDate,
      cleanRange
    );
    if (duplicate) {
      throw new AppError(
        'Ya registraste una excepción igual para esa fecha y rango.',
        409,
        'DUPLICATE_EXCEPTION'
      );
    }

    const result = await sequelize.transaction(async (transaction) => {
      const createdException = await tutorProfileRepository.createException(
        {
          id: buildId('exc'),
          tutorProfileId: profile.id,
          date: cleanDate,
          range: cleanRange,
          reason: cleanReason,
        },
        { transaction }
      );

      // Cancelar sesiones programadas afectadas por la excepción
      const scheduledSessions = await sessionRepository.findScheduledByTutorAndDate(
        userId,
        cleanDate,
        { transaction }
      );

      let cancelledCount = 0;
      const now = new Date();
      for (const ses of scheduledSessions) {
        if (isHourWithinException(ses.startHour, cleanRange)) {
          const cancelReason = `Excepción registrada por el tutor: ${cleanReason || 'No disponible'}`;
          await sessionRepository.update(
            ses,
            {
              status: SESSION_STATUS.CANCELADA,
              cancellationReason: cancelReason,
            },
            { transaction }
          );
          await sessionRepository.addHistory(
            {
              id: buildId('hist'),
              sessionId: ses.id,
              action: 'Sesión cancelada por excepción del tutor',
              timestamp: now,
              actorName: 'Sistema',
              note: cancelReason,
            },
            { transaction }
          );
          cancelledCount += 1;
        }
      }

      return { createdException, cancelledCount };
    });

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return {
      exception: {
        id: result.createdException.id,
        date: result.createdException.date,
        range: result.createdException.range,
        reason: result.createdException.reason || '',
      },
      cancelledCount: result.cancelledCount,
      profile: formatTutorProfile(freshProfile),
    };
  },

  async removeException(userId, exceptionId) {
    const profile = await requireTutorProfile(userId);
    const deleted = await tutorProfileRepository.deleteException(exceptionId, profile.id);
    if (!deleted) {
      throw new AppError('Excepción no encontrada.', 404, 'EXCEPTION_NOT_FOUND');
    }

    const freshProfile = await tutorProfileRepository.findByUserId(userId);
    return formatTutorProfile(freshProfile);
  },

  // --- Ficha pública del tutor (HU-2) ---
  async getPublicProfile(tutorUserId) {
    const profile = await tutorProfileRepository.findByUserId(tutorUserId);
    if (!profile || !profile.user) {
      throw new AppError('Ficha de tutor no encontrada.', 404, 'TUTOR_NOT_FOUND');
    }

    if (!isPublishedTutor(profile, profile.user)) {
      throw new AppError(
        'Esta ficha de tutor no se encuentra disponible públicamente.',
        404,
        'TUTOR_NOT_PUBLIC'
      );
    }

    const [reviews, sessions] = await Promise.all([
      reviewRepository.findByTutorId(tutorUserId),
      sessionRepository.findByTutorId(tutorUserId, { status: SESSION_STATUS.REALIZADA }),
    ]);

    const ratingStats = computeReviewStats(reviews);
    const formattedProfile = formatTutorProfile(profile);

    return {
      tutor: {
        id: formattedProfile.id,
        userId: profile.user.id,
        firstName: profile.user.firstName,
        lastName: profile.user.lastName,
        fullName: `${profile.user.firstName} ${profile.user.lastName}`,
        career: profile.user.career,
        cycle: profile.user.cycle,
        photoUrl: profile.user.photoUrl || '',
        bio: formattedProfile.bio,
        modality: formattedProfile.modality,
        campus: formattedProfile.campus,
        publishedAt: formattedProfile.publishedAt,
        courses: formattedProfile.courses,
        weeklyAvailability: formattedProfile.weeklyAvailability,
        exceptions: formattedProfile.exceptions,
        completedSessionsCount: sessions.length,
        averageRating: ratingStats.averageRating,
        reviewCount: ratingStats.totalReviews,
      },
      ratingStats,
      reviews: reviews.map(formatReview),
    };
  },
};
