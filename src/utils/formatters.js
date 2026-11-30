import {
  ACCOUNT_STATUS,
  ACTIVE_BOOKING_STATUSES,
  SESSION_STATUS,
  TUTOR_STATUS,
} from './validators.js';
import {
  getCurrentWeekMondayIso,
  getWeekDates,
  isHourWithinException,
  isSlotInPast,
  slotsOverlap,
} from './dateUtils.js';

export function sanitizeUser(userInstance) {
  if (!userInstance) return null;
  const plain = typeof userInstance.toJSON === 'function' ? userInstance.toJSON() : userInstance;
  const {
    passwordHash,
    resetToken,
    resetTokenExpiresAt,
    emailVerificationCode,
    emailVerificationExpiresAt,
    failedLoginAttempts,
    lockedUntil,
    ...safe
  } = plain;
  return safe;
}

export function formatTutorProfile(profileInstance) {
  if (!profileInstance) return null;
  const plain =
    typeof profileInstance.toJSON === 'function' ? profileInstance.toJSON() : profileInstance;

  return {
    id: plain.id,
    userId: plain.userId,
    bio: plain.bio || '',
    modality: plain.modality,
    campus: plain.campus || '',
    isActive: Boolean(plain.isActive),
    status: plain.status,
    suspensionReason: plain.suspensionReason || null,
    suspensionNote: plain.suspensionNote || null,
    suspendedAt: plain.suspendedAt || null,
    publishedAt: plain.publishedAt || null,
    courses: (plain.courses || []).map((c) => ({
      id: c.id,
      courseCode: c.courseCode,
      courseName: c.courseName,
      level: c.level,
      experience: c.experience || '',
    })),
    weeklyAvailability: (plain.weeklyAvailability || []).map((b) => ({
      id: b.id,
      day: b.day,
      hour: b.hour,
    })),
    exceptions: (plain.exceptions || [])
      .map((ex) => ({
        id: ex.id,
        date: ex.date,
        range: ex.range,
        reason: ex.reason || '',
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
}

export function isPublishedTutor(profile, user) {
  if (!profile || !user) return false;
  return (
    user.accountStatus === ACCOUNT_STATUS.ACTIVO &&
    Boolean(profile.isActive) &&
    profile.status !== TUTOR_STATUS.SUSPENDIDO &&
    (profile.courses?.length || 0) > 0 &&
    (profile.weeklyAvailability?.length || 0) > 0
  );
}

export function computeReviewStats(reviews = []) {
  const totalReviews = reviews.length;
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

  if (totalReviews === 0) {
    return {
      averageRating: 0,
      totalReviews: 0,
      distribution,
      aspectsAverage: {
        clarity: 0,
        punctuality: 0,
        mastery: 0,
      },
    };
  }

  let overallSum = 0;
  let claritySum = 0;
  let punctualitySum = 0;
  let masterySum = 0;

  reviews.forEach((r) => {
    const rating = Math.min(5, Math.max(1, Number(r.overallRating) || 1));
    distribution[rating] = (distribution[rating] || 0) + 1;
    overallSum += rating;
    claritySum += Number(r.clarity) || rating;
    punctualitySum += Number(r.punctuality) || rating;
    masterySum += Number(r.mastery) || rating;
  });

  return {
    averageRating: Number((overallSum / totalReviews).toFixed(1)),
    totalReviews,
    distribution,
    aspectsAverage: {
      clarity: Number((claritySum / totalReviews).toFixed(1)),
      punctuality: Number((punctualitySum / totalReviews).toFixed(1)),
      mastery: Number((masterySum / totalReviews).toFixed(1)),
    },
  };
}

export function formatReview(reviewInstance) {
  if (!reviewInstance) return null;
  const r = typeof reviewInstance.toJSON === 'function' ? reviewInstance.toJSON() : reviewInstance;
  const student = r.student || null;
  const tutor = r.tutor || null;
  const session = r.session || null;

  return {
    id: r.id,
    sessionId: r.sessionId,
    tutorId: r.tutorId,
    studentId: r.studentId,
    courseCode: r.courseCode,
    courseName: r.courseName,
    overallRating: r.overallRating,
    aspects: {
      clarity: r.clarity,
      punctuality: r.punctuality,
      mastery: r.mastery,
    },
    clarity: r.clarity,
    punctuality: r.punctuality,
    mastery: r.mastery,
    comment: r.comment,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    studentName: student ? `${student.firstName} ${student.lastName}` : 'Estudiante ULima',
    studentPhoto: student?.photoUrl || '',
    tutorName: tutor ? `${tutor.firstName} ${tutor.lastName}` : 'Tutor ULima',
    tutorPhoto: tutor?.photoUrl || '',
    sessionDate: session?.date || (r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : ''),
    sessionCode: session?.code || '',
  };
}

export function formatSession(sessionInstance, tutorReviews = []) {
  if (!sessionInstance) return null;
  const s = typeof sessionInstance.toJSON === 'function' ? sessionInstance.toJSON() : sessionInstance;
  const student = s.student || null;
  const tutor = s.tutor || null;
  const tutorProfile = tutor?.tutorProfile || null;

  const tutorAvg =
    tutorReviews.length > 0
      ? Number(
          (
            tutorReviews.reduce((acc, r) => acc + Number(r.overallRating || 0), 0) /
            tutorReviews.length
          ).toFixed(1)
        )
      : 0;

  return {
    id: s.id,
    code: s.code,
    studentId: s.studentId,
    tutorId: s.tutorId,
    courseCode: s.courseCode,
    courseName: s.courseName,
    topic: s.topic,
    modality: s.modality,
    date: s.date,
    startHour: s.startHour,
    endHour: s.endHour,
    durationMinutes: s.durationMinutes,
    status: s.status,
    meetingUrl: s.meetingUrl || null,
    location: s.location || null,
    proposedSlot: s.proposedSlot || null,
    rejectionReason: s.rejectionReason || null,
    cancellationReason: s.cancellationReason || null,
    attendance: {
      studentAttended: s.studentAttended ?? null,
      tutorAttended: s.tutorAttended ?? null,
    },
    closureNotes: {
      workedOn: s.workedOn || '',
      pendingTopics: s.pendingTopics || '',
      closedAt: s.closedAt || null,
      isDraft: Boolean(s.closureIsDraft),
    },
    materials: (s.materials || []).map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description || '',
      url: m.url,
      createdAt: m.createdAt,
    })),
    history: (s.history || []).map((h) => ({
      id: h.id,
      action: h.action,
      timestamp: h.timestamp,
      actorName: h.actorName,
      note: h.note || '',
    })),
    review: s.review ? formatReview(s.review) : null,
    studentName: student ? `${student.firstName} ${student.lastName}` : 'Estudiante',
    studentCareer: student?.career || '',
    studentCycle: student?.cycle || '',
    studentPhoto: student?.photoUrl || '',
    tutorName: tutor ? `${tutor.firstName} ${tutor.lastName}` : 'Tutor',
    tutorCareer: tutor?.career || '',
    tutorCycle: tutor?.cycle || '',
    tutorPhoto: tutor?.photoUrl || '',
    tutorCampus: tutorProfile?.campus || '',
    tutorAvgRating: tutorAvg,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export function computeWeeklySchedule(profile, sessions = [], weekStart = getCurrentWeekMondayIso()) {
  const weekDays = getWeekDates(weekStart);
  const blocks = profile.weeklyAvailability || [];
  const exceptions = profile.exceptions || [];

  return weekDays.map((dayObj) => {
    const dayBlocks = blocks
      .filter((b) => b.day === dayObj.key)
      .sort((a, b) => a.hour.localeCompare(b.hour));

    const slots = dayBlocks.map((b) => {
      const endHour = `${String(Number(b.hour.split(':')[0]) + 1).padStart(2, '0')}:00`;
      const matchedEx = exceptions.find(
        (ex) => ex.date === dayObj.iso && isHourWithinException(b.hour, ex.range)
      );
      if (matchedEx) {
        return {
          hour: b.hour,
          endHour,
          status: 'excepcion',
          reason: matchedEx.reason || 'Excepción registrada',
        };
      }

      const matchedSession = sessions.find(
        (s) =>
          s.tutorId === profile.userId &&
          s.date === dayObj.iso &&
          ACTIVE_BOOKING_STATUSES.includes(s.status) &&
          slotsOverlap(b.hour, endHour, s.startHour, s.endHour)
      );
      if (matchedSession) {
        return {
          hour: b.hour,
          endHour,
          status: 'ocupado',
          sessionStatus: matchedSession.status,
        };
      }

      if (isSlotInPast(dayObj.iso, b.hour)) {
        return {
          hour: b.hour,
          endHour,
          status: 'pasado',
        };
      }

      return {
        hour: b.hour,
        endHour,
        status: 'disponible',
      };
    });

    return {
      ...dayObj,
      slots,
    };
  });
}

export function computeNextAvailableScore(profile, sessions = [], weekStart = getCurrentWeekMondayIso()) {
  const schedule = computeWeeklySchedule(profile, sessions, weekStart);
  for (let i = 0; i < schedule.length; i += 1) {
    const firstAvailable = schedule[i].slots.find((slot) => slot.status === 'disponible');
    if (firstAvailable) {
      return i * 100 + Number(firstAvailable.hour.split(':')[0]);
    }
  }
  return 9999;
}

export function hydrateDirectoryTutor(profileInstance, reviews = [], sessions = []) {
  const plain =
    typeof profileInstance.toJSON === 'function' ? profileInstance.toJSON() : profileInstance;
  const user = plain.user;
  if (!user) return null;

  const tutorReviews = reviews.filter((r) => r.tutorId === plain.userId);
  const completedSessions = sessions.filter(
    (s) => s.tutorId === plain.userId && s.status === SESSION_STATUS.REALIZADA
  );
  const stats = computeReviewStats(tutorReviews);
  const formattedProfile = formatTutorProfile(plain);

  return {
    id: formattedProfile.id,
    userId: formattedProfile.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`,
    email: user.email,
    career: user.career,
    cycle: user.cycle,
    photoUrl: user.photoUrl || '',
    bio: formattedProfile.bio,
    modality: formattedProfile.modality,
    campus: formattedProfile.campus,
    status: formattedProfile.status,
    isActive: formattedProfile.isActive,
    publishedAt: formattedProfile.publishedAt,
    courses: formattedProfile.courses,
    weeklyAvailability: formattedProfile.weeklyAvailability,
    exceptions: formattedProfile.exceptions,
    reviewCount: stats.totalReviews,
    averageRating: stats.averageRating,
    ratingStats: stats,
    completedSessionsCount: completedSessions.length,
    nextAvailableScore: computeNextAvailableScore(formattedProfile, sessions),
  };
}
