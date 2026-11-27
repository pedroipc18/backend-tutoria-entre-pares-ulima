import { courseRepository } from '../repositories/courseRepository.js';
import { reviewRepository } from '../repositories/reviewRepository.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { tutorProfileRepository } from '../repositories/tutorProfileRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { AppError } from '../utils/AppError.js';
import {
  computeReviewStats,
  formatReview,
  formatSession,
  formatTutorProfile,
  sanitizeUser,
} from '../utils/formatters.js';
import {
  ACCOUNT_STATUS,
  SESSION_STATUS,
  TUTOR_STATUS,
  USER_ROLES,
  isValidIsoDate,
} from '../utils/validators.js';

/**
 * SupervisionService (HU-7 — Panel del Coordinador: supervisión, cuentas y métricas)
 */
export const supervisionService = {
  async getTutorsList({ search = '', courseCode = '', status = '' } = {}) {
    const [profiles, sessions, reviews, courses] = await Promise.all([
      tutorProfileRepository.findAllWithDetails(),
      sessionRepository.findAllWithDetails(),
      reviewRepository.findAll(),
      courseRepository.findAll(),
    ]);

    const allTutors = profiles
      .map((profile) => {
        const user = profile.user;
        if (!user) return null;

        const tutorSessions = sessions.filter((s) => s.tutorId === profile.userId);
        const closedSessions = tutorSessions.filter((s) =>
          [SESSION_STATUS.REALIZADA, SESSION_STATUS.NO_ASISTIO].includes(s.status)
        );
        const noShowSessions = tutorSessions.filter(
          (s) => s.status === SESSION_STATUS.NO_ASISTIO
        );
        const noShowRate =
          closedSessions.length > 0
            ? Math.round((noShowSessions.length / closedSessions.length) * 100)
            : 0;

        const tutorReviews = reviews.filter((r) => r.tutorId === profile.userId);
        const stats = computeReviewStats(tutorReviews);
        const formattedProfile = formatTutorProfile(profile);

        return {
          id: formattedProfile.id,
          userId: formattedProfile.userId,
          fullName: `${user.firstName} ${user.lastName}`,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          career: user.career,
          cycle: user.cycle,
          photoUrl: user.photoUrl || '',
          courses: formattedProfile.courses,
          modality: formattedProfile.modality,
          isActive: formattedProfile.isActive,
          status: formattedProfile.status,
          suspensionReason: formattedProfile.suspensionReason,
          suspensionNote: formattedProfile.suspensionNote,
          suspendedAt: formattedProfile.suspendedAt,
          sessionsCount: tutorSessions.length,
          completedCount: tutorSessions.filter((s) => s.status === SESSION_STATUS.REALIZADA).length,
          noShowRate,
          averageRating: stats.averageRating,
          reviewCount: stats.totalReviews,
        };
      })
      .filter(Boolean);

    const summary = {
      activos: allTutors.filter((t) => t.status === TUTOR_STATUS.ACTIVO).length,
      enRevision: allTutors.filter((t) => t.status === TUTOR_STATUS.EN_REVISION).length,
      suspendidos: allTutors.filter((t) => t.status === TUTOR_STATUS.SUSPENDIDO).length,
    };

    let filtered = allTutors;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.fullName.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          t.courses.some((c) => c.courseCode.toLowerCase().includes(q))
      );
    }
    if (courseCode.trim()) {
      const code = courseCode.trim().toUpperCase();
      filtered = filtered.filter((t) => t.courses.some((c) => c.courseCode === code));
    }
    if (status.trim()) {
      filtered = filtered.filter((t) => t.status === status.trim());
    }

    filtered.sort((a, b) => b.sessionsCount - a.sessionsCount);

    return {
      items: filtered,
      total: filtered.length,
      summary,
      courses: courses.map((c) => c.toJSON()),
    };
  },

  async getTutorDetail(tutorUserId) {
    const profile = await tutorProfileRepository.findByUserId(tutorUserId);
    if (!profile || !profile.user) {
      throw new AppError('Tutor no encontrado.', 404, 'TUTOR_NOT_FOUND');
    }

    const [sessions, reviews] = await Promise.all([
      sessionRepository.findByTutorId(tutorUserId),
      reviewRepository.findByTutorId(tutorUserId),
    ]);

    const ratingStats = computeReviewStats(reviews);

    return {
      user: sanitizeUser(profile.user),
      profile: formatTutorProfile(profile),
      sessions: sessions.map((s) => formatSession(s, reviews)),
      reviews: reviews.map(formatReview),
      averageRating: ratingStats.averageRating,
      reviewCount: ratingStats.totalReviews,
      ratingStats,
    };
  },

  async suspendTutor(tutorUserId, { reason, note = '' }) {
    const cleanReason = String(reason || '').trim();
    if (!cleanReason || cleanReason.length < 5) {
      throw new AppError(
        'Debes indicar un motivo obligatorio para suspender al tutor (mínimo 5 caracteres).',
        400,
        'SUSPENSION_REASON_REQUIRED'
      );
    }

    const profile = await tutorProfileRepository.findByUserId(tutorUserId);
    if (!profile) {
      throw new AppError('Perfil de tutor no encontrado.', 404, 'TUTOR_NOT_FOUND');
    }

    await tutorProfileRepository.update(profile, {
      status: TUTOR_STATUS.SUSPENDIDO,
      suspensionReason: cleanReason,
      suspensionNote: String(note || '').trim(),
      suspendedAt: new Date(),
    });

    const fresh = await tutorProfileRepository.findByUserId(tutorUserId);
    return formatTutorProfile(fresh);
  },

  async reactivateTutor(tutorUserId) {
    const profile = await tutorProfileRepository.findByUserId(tutorUserId);
    if (!profile) {
      throw new AppError('Perfil de tutor no encontrado.', 404, 'TUTOR_NOT_FOUND');
    }

    await tutorProfileRepository.update(profile, {
      status: TUTOR_STATUS.ACTIVO,
      suspensionReason: null,
      suspensionNote: null,
      suspendedAt: null,
    });

    const fresh = await tutorProfileRepository.findByUserId(tutorUserId);
    return formatTutorProfile(fresh);
  },

  async getUsersList({ search = '', role = '', status = '', page: pageParam = 1, pageSize: pageSizeParam = 10 } = {}) {
    const page = Math.max(1, Number(pageParam) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(pageSizeParam) || 10));

    const users = await userRepository.findAllWithTutorProfile();
    const enriched = users.map((u) => {
      const roleLabel =
        u.role === USER_ROLES.COORDINADOR
          ? 'Coordinador'
          : u.isTutor
          ? 'Estudiante · Tutor'
          : 'Estudiante';
      return {
        id: u.id,
        fullName: `${u.firstName} ${u.lastName}`,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        studentCode: u.studentCode,
        career: u.career,
        cycle: u.cycle,
        role: u.role,
        isTutor: u.isTutor,
        roleLabel,
        createdAt: u.createdAt,
        accountStatus: u.accountStatus,
        tutorStatus: u.tutorProfile?.status || null,
      };
    });

    const summary = {
      totalAccounts: enriched.length,
      blockedAccounts: enriched.filter((u) => u.accountStatus === ACCOUNT_STATUS.BLOQUEADO).length,
    };

    let filtered = enriched;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.career || '').toLowerCase().includes(q)
      );
    }

    if (role === 'estudiante') {
      filtered = filtered.filter((u) => u.role === USER_ROLES.ESTUDIANTE && !u.isTutor);
    } else if (role === 'tutor') {
      filtered = filtered.filter((u) => u.isTutor);
    } else if (role === 'coordinador') {
      filtered = filtered.filter((u) => u.role === USER_ROLES.COORDINADOR);
    }

    if (status.trim()) {
      filtered = filtered.filter((u) => u.accountStatus === status.trim());
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
      summary,
    };
  },

  async setUserAccountStatus(userId, targetStatus) {
    if (!Object.values(ACCOUNT_STATUS).includes(targetStatus)) {
      throw new AppError(
        'Estado de cuenta inválido. Usa "activo" o "bloqueado".',
        400,
        'INVALID_ACCOUNT_STATUS'
      );
    }

    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }
    if (user.role === USER_ROLES.COORDINADOR && targetStatus === ACCOUNT_STATUS.BLOQUEADO) {
      throw new AppError(
        'No se puede bloquear una cuenta de coordinador.',
        403,
        'COORDINATOR_BLOCK_FORBIDDEN'
      );
    }

    const updated = await userRepository.updateById(userId, {
      accountStatus: targetStatus,
      ...(targetStatus === ACCOUNT_STATUS.ACTIVO ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
    });

    return sanitizeUser(updated);
  },

  async toggleUserBlock(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }
    const nextStatus =
      user.accountStatus === ACCOUNT_STATUS.BLOQUEADO
        ? ACCOUNT_STATUS.ACTIVO
        : ACCOUNT_STATUS.BLOQUEADO;

    return this.setUserAccountStatus(userId, nextStatus);
  },

  async getMetrics({ dateFrom = '2026-05-01', dateTo = '2026-09-30' } = {}) {
    if (dateFrom && !isValidIsoDate(dateFrom)) {
      throw new AppError('dateFrom debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }
    if (dateTo && !isValidIsoDate(dateTo)) {
      throw new AppError('dateTo debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw new AppError('dateFrom no puede ser posterior a dateTo.', 400, 'INVALID_DATE_RANGE');
    }

    const [allSessions, allProfiles, allReviews] = await Promise.all([
      sessionRepository.findAllWithDetails(),
      tutorProfileRepository.findAllWithDetails(),
      reviewRepository.findAll(),
    ]);

    const periodSessions = allSessions.filter(
      (s) => (!dateFrom || s.date >= dateFrom) && (!dateTo || s.date <= dateTo)
    );

    const completed = periodSessions.filter((s) => s.status === SESSION_STATUS.REALIZADA);
    const cancelled = periodSessions.filter((s) => s.status === SESSION_STATUS.CANCELADA);
    const noShow = periodSessions.filter((s) => s.status === SESSION_STATUS.NO_ASISTIO);

    const closedDenominator = completed.length + noShow.length;
    const noShowRate =
      closedDenominator > 0 ? Math.round((noShow.length / closedDenominator) * 100) : 0;

    const totalHours = Number(
      (completed.reduce((acc, s) => acc + (s.durationMinutes || 60), 0) / 60).toFixed(1)
    );

    const activeTutorsCount = allProfiles.filter(
      (p) => p.isActive && p.status === TUTOR_STATUS.ACTIVO
    ).length;

    const periodReviews = allReviews.filter((r) => {
      const d = r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : '';
      return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
    });
    const avgProgramRating =
      periodReviews.length > 0
        ? Number(
            (
              periodReviews.reduce((acc, r) => acc + Number(r.overallRating || 0), 0) /
              periodReviews.length
            ).toFixed(1)
          )
        : 0;

    const byCourseMap = new Map();
    periodSessions.forEach((s) => {
      const key = `${s.courseCode} ${s.courseName}`;
      byCourseMap.set(key, (byCourseMap.get(key) || 0) + 1);
    });
    const byCourse = Array.from(byCourseMap.entries())
      .map(([name, sesiones]) => ({ name, sesiones }))
      .sort((a, b) => b.sesiones - a.sesiones);

    const byCareerMap = new Map();
    periodSessions.forEach((s) => {
      const career = s.student?.career || 'Otra carrera';
      byCareerMap.set(career, (byCareerMap.get(career) || 0) + 1);
    });
    const byCareer = Array.from(byCareerMap.entries())
      .map(([name, sesiones]) => ({ name, sesiones }))
      .sort((a, b) => b.sesiones - a.sesiones);

    return {
      dateFrom,
      dateTo,
      totalSessions: periodSessions.length,
      completedCount: completed.length,
      cancelledCount: cancelled.length,
      noShowCount: noShow.length,
      noShowRate,
      totalHours,
      activeTutorsCount,
      avgProgramRating,
      reviewCount: periodReviews.length,
      byCourse,
      byCareer,
    };
  },
};
